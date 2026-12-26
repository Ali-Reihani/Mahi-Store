import { translateLocale } from '../stores/locale'

export const TRY_TO_TOMAN = 6000

export const convertTryToToman = (tryAmount: number): number =>
  Math.round(tryAmount * TRY_TO_TOMAN)

const numberLocale = (locale: string) => locale === 'fa' ? 'fa-IR' : locale === 'tr' ? 'tr-TR' : 'en-US'
const localeCode = (locale: string): 'fa' | 'en' | 'tr' =>
  locale === 'fa' || locale === 'tr' ? locale : 'en'
const label = (locale: string, key: string) => translateLocale(localeCode(locale), key)
const formatLocaleNumber = (value: number, locale: string, maximumFractionDigits?: number): string =>
  new Intl.NumberFormat(numberLocale(locale), { maximumFractionDigits }).format(value)

export const formatNumber = (value: number, locale = 'fa'): string =>
  formatLocaleNumber(value, locale)

export const formatToman = (tryAmount: number, locale = 'fa', rate = TRY_TO_TOMAN): string =>
  `${formatLocaleNumber(Math.round(tryAmount * rate), locale)} ${label(locale, 'toman')}`

export const formatTomanRate = (locale = 'fa', rate = TRY_TO_TOMAN): string =>
  `${formatLocaleNumber(rate, locale)} ${label(locale, 'toman')}`

export const formatTry = (tryAmount: number, locale = 'fa'): string =>
  `${formatLocaleNumber(tryAmount, locale, 2)} ${label(locale, 'currencyLira')}`

export const formatTomanApprox = (tryAmount: number, locale = 'fa', rate = TRY_TO_TOMAN): string =>
  `≈ ${formatLocaleNumber(Math.round(tryAmount * rate), locale)} ${label(locale, 'toman')}`

export const customerTotalTry = (
  itemPriceTry: number,
  _weightKg: number,
  serviceFeePercent: number,
  _shippingPerKgTry: number,
  serviceFeeFixedTry = 0,
): number => Math.round((itemPriceTry * (1 + serviceFeePercent / 100) + serviceFeeFixedTry) * 100) / 100
