function createWhatsAppContact(displayNumber: string, internationalNumber: string) {
  return {
    displayNumber,
    internationalNumber,
    whatsappUrl: `https://wa.me/${internationalNumber}`,
  }
}

export const WHATSAPP_SUPPORT = {
  iran: createWhatsAppContact('+98 990 796 9947', '989907969947'),
  turkey: createWhatsAppContact('+90 582 560 1404', '905825601404'),
} as const

export const CONTACT_ADDRESS = {
  fa: 'خوی، خیابان امام، پاساژ شمس، طبقه منفی ۱',
  en: 'Khoy, Imam Street, Shams Passage, Floor -1 (basement)',
  tr: 'Hoy, İmam Caddesi, Şems Pasajı, Kat -1 (bodrum)',
} as const
