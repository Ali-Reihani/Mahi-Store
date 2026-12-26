export type AuthIdentity =
  | { kind: 'email'; email: string }
  | { kind: 'phone'; normalizedPhone: string; phone: string; email: string }

const PHONE_EMAIL_DOMAIN = 'phone.mahi.invalid'

function replaceLocalizedDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
}

export function normalizePhoneIdentity(value: string): string | null {
  const compact = replaceLocalizedDigits(value).trim().replace(/[\s().\-\u200c\u200f]/g, '')
  if (/^09\d{9}$/.test(compact)) return `98${compact.slice(1)}`
  if (/^9\d{9}$/.test(compact)) return `98${compact}`
  if (/^\+?989\d{9}$/.test(compact)) return compact.replace(/^\+/, '')
  return null
}

export function syntheticEmailForPhone(normalizedPhone: string): string {
  if (!/^989\d{9}$/.test(normalizedPhone)) throw new Error('invalidPhone')
  return `${normalizedPhone}@${PHONE_EMAIL_DOMAIN}`
}

export function resolveAuthIdentity(value: string): AuthIdentity | null {
  const identity = value.trim()
  if (identity.includes('@')) return { kind: 'email', email: identity.toLowerCase() }

  const normalizedPhone = normalizePhoneIdentity(identity)
  if (!normalizedPhone) return null

  return {
    kind: 'phone',
    normalizedPhone,
    phone: `+${normalizedPhone}`,
    email: syntheticEmailForPhone(normalizedPhone),
  }
}
