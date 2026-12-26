import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async request => {
  const expectedSecret = Deno.env.get('ORDER_DEADLINE_CRON_SECRET')
  const suppliedSecret = request.headers.get('x-cron-secret')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!expectedSecret || !serviceKey || !url || suppliedSecret !== expectedSecret) {
    return Response.json({ error: 'Unauthorized or not configured' }, { status: 401 })
  }
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 })

  try {
    const adminClient = createClient(url, serviceKey)
    const { data, error } = await adminClient.rpc('process_order_deadlines')
    if (error) throw error
    return Response.json({ notificationsAndCancellations: data })
  } catch (error) {
    console.error('Unable to process payment deadlines.', error)
    return Response.json({ error: 'Unable to process payment deadlines' }, { status: 500 })
  }
})
