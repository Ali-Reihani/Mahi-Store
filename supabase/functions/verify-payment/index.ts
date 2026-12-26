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
    return Response.json({ error: 'Payment verification is temporarily unavailable.' }, { status: 503, headers: corsHeaders })
  }

  try {
    const body = await request.json() as { payment_id?: unknown; result?: unknown }
    if (typeof body.payment_id !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.payment_id)
      || body.result !== 'success') {
      return Response.json({ error: 'Invalid payment result.' }, { status: 400, headers: corsHeaders })
    }
    if (Deno.env.get('PAYMENT_GATEWAY') !== 'mock') {
      return Response.json({ error: 'The payment provider is not configured.' }, { status: 503, headers: corsHeaders })
    }

    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
    const serviceClient = createClient(url, serviceKey)
    const { data: userResult, error: userError } = await userClient.auth.getUser()
    if (userError || !userResult.user) {
      return Response.json({ error: 'Sign in to verify this payment.' }, { status: 401, headers: corsHeaders })
    }
    const { data: payment, error: paymentError } = await serviceClient.from('payments')
      .select('id,order_id,gateway,status,reference_id')
      .eq('id', body.payment_id)
      .maybeSingle()
    if (paymentError || !payment || payment.gateway !== 'mock') {
      return Response.json({ error: 'Payment not found.' }, { status: 404, headers: corsHeaders })
    }
    const { data: order, error: orderError } = await serviceClient.from('orders')
      .select('id,user_id')
      .eq('id', payment.order_id)
      .maybeSingle()
    if (orderError || !order || order.user_id !== userResult.user.id) {
      return Response.json({ error: 'Payment not found.' }, { status: 404, headers: corsHeaders })
    }
    if (payment.status === 'paid') {
      return Response.json({ paid: true, order_id: order.id }, { headers: corsHeaders })
    }

    const { data: recorded, error: recordError } = await serviceClient.rpc('record_payment_result', {
      p_payment_id: payment.id,
      p_succeeded: true,
      p_reference_id: payment.reference_id ?? `MOCK-${payment.id}`,
      p_safe_response: { mode: 'mock', verified: true },
    })
    if (recordError) throw recordError
    return Response.json({ paid: recorded === true, order_id: order.id }, { headers: corsHeaders })
  } catch (error) {
    console.error('Payment verification failed.', error instanceof Error ? error.name : 'unknown')
    return Response.json({ error: 'Payment verification is temporarily unavailable.' }, { status: 500, headers: corsHeaders })
  }
})
