export type OrderStatus =
  | 'awaiting_payment'
  | 'slip_uploaded'
  | 'slip_rejected'
  | 'registered'
  | 'purchased'
  | 'shipped_from_turkey'
  | 'in_iran'
  | 'shipped'
  | 'delivered'
  | 'cancelled'

export interface OrderRecord {
  id: string
  order_number: string
  user_id: string
  full_name: string
  phone: string
  province: string
  city: string
  postal_code: string
  address: string
  status: OrderStatus
  rejection_reason: string | null
  subtotal_try: number
  service_fee_try: number
  shipping_try: number
  total_try: number
  exchange_rate_used: number
  total_toman: number
  created_at: string
  tracking_code?: string | null
  payment_status?: 'unpaid' | 'paid' | 'failed' | 'refunded'
}

export interface OrderItemRecord {
  id: string
  order_id: string
  product_slug: string
  brand_name: string
  product_name: string
  size: string
  color: string
  quantity: number
  unit_price_try: number
  weight_kg: number
  name_fa_snapshot?: string
  name_en_snapshot?: string
  brand_name_snapshot?: string
  image_url_snapshot?: string | null
  color_snapshot?: string
  size_snapshot?: string
}

export interface OrderStatusChange {
  id: number
  order_id: string
  old_status: OrderStatus | null
  new_status: OrderStatus
  reason: string | null
  changed_by: string | null
  changed_at: string
  from_status?: OrderStatus | null
  to_status?: OrderStatus
  note?: string | null
}

export interface OrderReceipt {
  id: string
  order_id: string
  object_path: string
  file_name: string
  mime_type: string
  file_size: number
  created_at: string
}
