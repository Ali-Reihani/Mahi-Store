import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders })

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const authorization = request.headers.get('Authorization')
  if (!url || !anonKey || !serviceKey || !authorization) {
    return Response.json({ error: 'Notification service is not configured' }, { status: 503, headers: corsHeaders })
  }

  try {
    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
    const adminClient = createClient(url, serviceKey)
    const { data: userResult, error: userError } = await userClient.auth.getUser()
    if (userError || !userResult.user) return Response.json({ error: 'Authentication required' }, { status: 401, headers: corsHeaders })

    const body = await request.json() as { order_id?: string; event?: string }
    if (!body.order_id || !['slip_uploaded', 'registered', 'slip_rejected'].includes(body.event ?? '')) {
      return Response.json({ error: 'Invalid notification event' }, { status: 400, headers: corsHeaders })
    }

    const { data: order, error: orderError } = await adminClient.from('orders')
      .select('id,code,customer_id,full_name,phone,total_toman,rejection_reason')
      .eq('id', body.order_id)
      .single()
    if (orderError || !order) return Response.json({ error: 'Order not found' }, { status: 404, headers: corsHeaders })

    const { data: role } = await adminClient.from('user_roles')
      .select('role').eq('user_id', userResult.user.id).maybeSingle()
    const isAdmin = role?.role === 'admin'
    if (body.event === 'slip_uploaded' && order.customer_id !== userResult.user.id) {
      return Response.json({ error: 'Not allowed to notify for this order' }, { status: 403, headers: corsHeaders })
    }
    if (body.event !== 'slip_uploaded' && (!isAdmin || order.customer_id === userResult.user.id)) {
      return Response.json({ error: 'Administrator access required' }, { status: 403, headers: corsHeaders })
    }

    const message = body.event === 'slip_uploaded'
      ? `Deposit slip uploaded for order ${order.code}. Total: ${Number(order.total_toman).toLocaleString()} Toman.`
      : body.event === 'registered'
        ? `Your payment slip for order ${order.code} was approved. The order is registered.`
        : `Your payment slip for order ${order.code} was rejected. Reason: ${order.rejection_reason ?? 'Please upload a new slip.'}`
    const sent: string[] = []
    const failures: string[] = []

    const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
    const telegramChat = Deno.env.get('TELEGRAM_CHAT_ID')
    if (body.event === 'slip_uploaded' && telegramToken && telegramChat) {
      const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: telegramChat, text: message }),
      })
      if (response.ok) sent.push('telegram')
      else failures.push(`Telegram returned ${response.status}`)
    }

    const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')
    const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN')
    const destination = body.event === 'slip_uploaded'
      ? Deno.env.get('ADMIN_WHATSAPP_NUMBER')
      : order.phone
    const graphVersion = Deno.env.get('WHATSAPP_GRAPH_API_VERSION') ?? 'v22.0'
    if (phoneNumberId && accessToken && destination) {
      const response = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: destination.replace(/\D/g, ''),
          type: 'text',
          text: { body: message },
        }),
      })
      if (response.ok) sent.push('whatsapp')
      else failures.push(`WhatsApp returned ${response.status}`)
    }

    return Response.json({ sent, configured: sent.length > 0, failures }, { headers: corsHeaders })
  } catch (error) {
    console.error('Order notification failed.', error)
    return Response.json({ error: 'Order notification failed' }, { status: 500, headers: corsHeaders })
  }
})
