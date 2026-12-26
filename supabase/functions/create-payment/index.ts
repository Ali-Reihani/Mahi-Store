import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders })
  }

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const authorization = request.headers.get('Authorization')
  if (!url || !anonKey || !serviceKey || !authorization) {
    return Response.json({ error: 'Payment is temporarily unavailable.' }, { status: 503, headers: corsHeaders })
  }

  try {
    const body = await request.json() as { order_id?: unknown }
    if (typeof body.order_id !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.order_id)) {
      return Response.json({ error: 'Invalid order.' }, { status: 400, headers: corsHeaders })
    }

    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
    const serviceClient = createClient(url, serviceKey)
    const { data: userResult, error: userError } = await userClient.auth.getUser()
    if (userError || !userResult.user) {
      return Response.json({ error: 'Sign in to continue to payment.' }, { status: 401, headers: corsHeaders })
    }

    const { data: order, error: orderError } = await serviceClient.from('orders')
      .select('id,user_id,order_number,total_toman,payment_status,status')
      .eq('id', body.order_id)
      .eq('user_id', userResult.user.id)
      .maybeSingle()
    if (orderError || !order) {
      return Response.json({ error: 'Order not found.' }, { status: 404, headers: corsHeaders })
    }
    if (order.payment_status === 'paid') {
      return Response.json({ paid: true, order_id: order.id }, { headers: corsHeaders })
    }
    if (!['pending_review', 'approved'].includes(order.status) || Number(order.total_toman) <= 0) {
      return Response.json({ error: 'This order is not ready for payment.' }, { status: 409, headers: corsHeaders })
    }

    const gateway = Deno.env.get('PAYMENT_GATEWAY')
    if (gateway !== 'mock') {
      return Response.json({ error: 'The payment provider is not configured.' }, { status: 503, headers: corsHeaders })
    }

    const idempotencyKey = `order:${order.id}:${order.total_toman}`
    const existingPayment = await serviceClient.from('payments')
      .select('id,amount_toman,status')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle()
    if (existingPayment.error) throw existingPayment.error
    let paymentData = existingPayment.data
    if (!paymentData) {
      const createdPayment = await serviceClient.from('payments')
        .insert({
          order_id: order.id,
          gateway: 'mock',
          amount_toman: order.total_toman,
          idempotency_key: idempotencyKey,
          status: 'unpaid',
          raw_response: { mode: 'mock' },
        })
        .select('id,amount_toman,status')
        .single()
      if (createdPayment.error) throw createdPayment.error
      paymentData = createdPayment.data
    }
    return Response.json({
      payment_id: paymentData.id,
      order_number: order.order_number,
      amount_toman: paymentData.amount_toman,
      status: paymentData.status,
      mode: 'mock',
    }, { headers: corsHeaders })
  } catch (error) {
    console.error('Payment request failed.', error instanceof Error ? error.name : 'unknown')
    return Response.json({ error: 'Payment is temporarily unavailable.' }, { status: 500, headers: corsHeaders })
  }
})
