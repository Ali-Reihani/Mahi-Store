export type OrderStatusView = 'payment' | 'awaiting-review' | 'timeline' | 'cancelled'

export function orderStatusView(status: string): OrderStatusView {
  if (status === 'awaiting_payment' || status === 'slip_rejected') return 'payment'
  if (status === 'slip_uploaded') return 'awaiting-review'
  if (status === 'cancelled') return 'cancelled'
  return 'timeline'
}
