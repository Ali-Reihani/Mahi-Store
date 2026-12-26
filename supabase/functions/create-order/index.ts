import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function hashKey(value: string) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    .then(digest => Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''))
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
    return Response.json({ error: 'Checkout is temporarily unavailable.' }, { status: 503, headers: corsHeaders })
  }

  try {
    const body = await request.json() as {
      address?: {
        recipient_name?: unknown
        phone?: unknown
        province?: unknown
        city?: unknown
        address_line?: unknown
        postal_code?: unknown
      }
      items?: unknown
      coupon_code?: unknown
    }
    const address = body.address
    const addressFields = [
      address?.recipient_name, address?.phone, address?.province,
      address?.city, address?.address_line, address?.postal_code,
    ]
    if (!address || addressFields.some(value => typeof value !== 'string')
      || (address.recipient_name as string).trim().length < 2
      || (address.recipient_name as string).length > 120
      || (address.phone as string).length > 20
      || (address.province as string).trim().length < 2
      || (address.city as string).trim().length < 2
      || (address.address_line as string).trim().length < 5
      || (address.address_line as string).length > 500
      || !/^\+?[0-9]{8,15}$/.test((address.phone as string).replace(/[\s()-]/g, ''))
      || !/^\d{10}$/.test(address.postal_code as string)
      || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50
      || body.items.some(item => {
        if (typeof item !== 'object' || item === null) return true
        const line = item as Record<string, unknown>
        return typeof line.slug !== 'string' || line.slug.length > 160
          || typeof line.color !== 'string' || line.color.length > 80
          || typeof line.size !== 'string' || line.size.length > 40
          || !Number.isInteger(line.quantity) || Number(line.quantity) < 1 || Number(line.quantity) > 99
          || typeof line.price_seen_try !== 'number' || !Number.isFinite(line.price_seen_try) || line.price_seen_try <= 0
      })
      || (body.coupon_code !== undefined && body.coupon_code !== null
        && (typeof body.coupon_code !== 'string' || body.coupon_code.length > 64))) {
      return Response.json({ error: 'Check the delivery details and cart items.' }, { status: 400, headers: corsHeaders })
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
    })
    const serviceClient = createClient(url, serviceKey)
    const { data: userResult, error: userError } = await userClient.auth.getUser()
    if (userError || !userResult.user) {
      return Response.json({ error: 'Sign in to place an order.' }, { status: 401, headers: corsHeaders })
    }

    const rateLimitHash = await hashKey(`${serviceKey}:${userResult.user.id}`)
    const { data: allowed, error: rateLimitError } = await serviceClient.rpc('consume_rate_limit', {
      p_scope: 'checkout',
      p_key_hash: rateLimitHash,
      p_limit: 5,
      p_window_seconds: 3600,
    })
    if (rateLimitError) {
      console.error('Checkout rate limiter failed.', rateLimitError.code)
      return Response.json({ error: 'Checkout is temporarily unavailable.' }, { status: 503, headers: corsHeaders })
    }
    if (!allowed) {
      return Response.json({ error: 'Too many checkout attempts. Please wait and try again.' }, { status: 429, headers: corsHeaders })
    }

    const requestedItems = body.items as Array<{
      slug: string
      color: string
      size: string
      quantity: number
      price_seen_try: number
    }>
    if (new Set(requestedItems.map(item => `${item.slug}:${item.color}:${item.size}`)).size !== requestedItems.length) {
      return Response.json({ error: 'Remove duplicate cart items and try again.' }, { status: 400, headers: corsHeaders })
    }
    const requestedSlugs = [...new Set(requestedItems.map(item => item.slug))]
    const { data: products, error: productError } = await serviceClient.from('products')
      .select('id,slug,price_try,status,price_verified,active')
      .in('slug', requestedSlugs)
    if (productError) throw productError
    if (!products || products.length !== requestedSlugs.length) {
      return Response.json({ error: 'A cart item is no longer available.' }, { status: 409, headers: corsHeaders })
    }
    const productBySlug = new Map(products.map(product => [product.slug, product]))
    const requestedProductIds = products.map(product => product.id)
    const { data: variants, error: variantError } = await serviceClient.from('product_variants')
      .select('id,product_id,color_name,size,stock_quantity,is_active')
      .in('product_id', requestedProductIds)
      .eq('is_active', true)
    if (variantError) throw variantError
    for (const item of requestedItems) {
      const product = productBySlug.get(item.slug)
      if (!product || product.status !== 'published' || !product.price_verified || !product.active) {
        return Response.json({ error: 'An item price or availability changed. Review your cart and try again.' }, { status: 409, headers: corsHeaders })
      }
      const variant = variants?.find(row => row.product_id === product.id
        && row.color_name === item.color && row.size === item.size)
      if (!variant) {
        return Response.json({ error: 'A selected color or size is no longer available.' }, { status: 409, headers: corsHeaders })
      }
    }

    const normalizedAddress = {
      recipient_name: (address.recipient_name as string).trim(),
      phone: (address.phone as string).trim(),
      province: (address.province as string).trim(),
      city: (address.city as string).trim(),
      address_line: (address.address_line as string).trim(),
      postal_code: (address.postal_code as string).trim(),
    }
    const { data: foundAddress, error: addressError } = await serviceClient.from('addresses')
      .select('id')
      .eq('user_id', userResult.user.id)
      .eq('recipient_name', normalizedAddress.recipient_name)
      .eq('phone', normalizedAddress.phone)
      .eq('province', normalizedAddress.province)
      .eq('city', normalizedAddress.city)
      .eq('address_line', normalizedAddress.address_line)
      .eq('postal_code', normalizedAddress.postal_code)
      .limit(1)
      .maybeSingle()
    if (addressError) throw addressError
    let addressId = foundAddress?.id
    if (!addressId) {
      const { data: createdAddress, error: createAddressError } = await serviceClient.from('addresses')
        .insert({ ...normalizedAddress, user_id: userResult.user.id, is_default: false })
        .select('id')
        .single()
      if (createAddressError) throw createAddressError
      addressId = createdAddress.id
    }

    const { data: existingCart, error: cartError } = await serviceClient.from('carts')
      .select('id')
      .eq('user_id', userResult.user.id)
      .eq('status', 'active')
      .maybeSingle()
    if (cartError) throw cartError
    let cartId = existingCart?.id
    if (!cartId) {
      const { data: createdCart, error: createCartError } = await serviceClient.from('carts')
        .insert({ user_id: userResult.user.id })
        .select('id')
        .single()
      if (createCartError) throw createCartError
      cartId = createdCart.id
    }
    const { error: clearCartError } = await serviceClient.from('cart_items').delete().eq('cart_id', cartId)
    if (clearCartError) throw clearCartError
    const cartRows = requestedItems.map(item => {
      const product = productBySlug.get(item.slug)!
      const variant = variants?.find(row => row.product_id === product.id
        && row.color_name === item.color && row.size === item.size)!
      return {
        cart_id: cartId,
        variant_id: variant.id,
        quantity: item.quantity,
        price_seen_try: item.price_seen_try,
      }
    })
    const { error: saveCartError } = await serviceClient.from('cart_items').insert(cartRows)
    if (saveCartError) throw saveCartError

    const { data, error } = await userClient.rpc('create_order', {
      p_address_id: addressId,
      p_coupon_code: typeof body.coupon_code === 'string' ? body.coupon_code.trim() || null : null,
    })
    if (error) {
      console.error('Order creation failed.', error.code)
      const code = error.message.includes('changed') || error.message.includes('stock')
        || error.message.includes('available') ? 409 : 400
      return Response.json({
        error: code === 409
          ? 'An item price or availability changed. Review your cart and try again.'
          : 'We could not place the order. Check your details and try again.',
      }, { status: code, headers: corsHeaders })
    }

    return Response.json({ order: data }, { status: 201, headers: corsHeaders })
  } catch (error) {
    console.error('Order creation request failed.', error instanceof Error ? error.name : 'unknown')
    return Response.json({ error: 'Checkout is temporarily unavailable.' }, { status: 500, headers: corsHeaders })
  }
})
