import type { OrderStatus } from '../types/order'
import { translateLocale } from '../stores/locale'
export { orderStatusView } from './orderStatusView'

export const orderProgress: OrderStatus[] = [
  'registered',
  'purchased',
  'shipped_from_turkey',
  'in_iran',
  'delivered',
]

export const orderStatusTranslation: Record<OrderStatus, string> = {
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

export function orderStatusLabelFa(status: OrderStatus): string {
  return translateLocale('fa', orderStatusTranslation[status])
}

