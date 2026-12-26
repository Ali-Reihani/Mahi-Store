import type { OrderRecord, OrderStatus } from '../types/order'

const activeOrderStatuses: OrderStatus[] = [
  'awaiting_payment',
  'slip_uploaded',
  'slip_rejected',
  'registered',
  'purchased',
  'shipped_from_turkey',
  'in_iran',
  'shipped',
]

export function sortNewestOrders<T extends Pick<OrderRecord, 'created_at'>>(orders: T[]): T[] {
  return [...orders].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
}

export function chooseAttentionOrder<T extends Pick<OrderRecord, 'created_at' | 'status'>>(orders: T[]): T | null {
  return sortNewestOrders(
    orders.filter(order => order.status === 'awaiting_payment' || order.status === 'slip_rejected'),
  )[0] ?? null
}

export function countActiveOrders(orders: Pick<OrderRecord, 'status'>[]): number {
  return orders.filter(order => activeOrderStatuses.includes(order.status)).length
}

export function accountOrderStep(status: OrderStatus): number {
  if (status === 'awaiting_payment' || status === 'slip_rejected' || status === 'slip_uploaded') return 0
  if (status === 'registered' || status === 'purchased') return 1
  if (status === 'shipped_from_turkey' || status === 'in_iran' || status === 'shipped') return 2
  return status === 'delivered' ? 3 : -1
}

export const ACCOUNT_STATUS_TRANSLATION_KEYS: Record<OrderStatus, string> = {
  awaiting_payment: 'statusAwaitingPayment',
  slip_uploaded: 'statusSlipUploaded',
  slip_rejected: 'statusSlipRejected',
  registered: 'statusRegistered',
  purchased: 'statusPurchased',
  shipped_from_turkey: 'statusShippedFromTurkey',
  in_iran: 'statusInIran',
  shipped: 'statusShipped',
  delivered: 'statusDelivered',
  cancelled: 'statusCancelled',
}

export function getAccountOrderStatusLabel(
  status: OrderStatus,
  translate: (key: string) => string,
): string {
  return translate(ACCOUNT_STATUS_TRANSLATION_KEYS[status])
}
