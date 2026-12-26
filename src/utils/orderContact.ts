const whatsappNumber = (import.meta.env.VITE_ORDER_WHATSAPP_NUMBER ?? '').replace(/\D/g, '')

export function createWhatsAppUrl(message: string): string | null {
  if (whatsappNumber.length < 8 || whatsappNumber.length > 15) return null
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
}
