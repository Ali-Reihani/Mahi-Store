export type CheckoutField = 'fullName' | 'phone' | 'province' | 'city' | 'postalCode' | 'address'

export interface CheckoutValues {
  fullName: string
  phone: string
  province: string
  city: string
  postalCode: string
  address: string
}

export type CheckoutFieldErrors = Partial<Record<CheckoutField, string>>

function replaceLocalizedDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
}

export function normalizeDigits(value: string) {
  return replaceLocalizedDigits(value).replace(/\D/g, '')
}

export function normalizeIranMobile(value: string) {
  const compact = replaceLocalizedDigits(value).trim().replace(/[\s()-]/g, '')
  if (/^09\d{9}$/.test(compact)) return `+98${compact.slice(1)}`
  if (/^\+989\d{9}$/.test(compact)) return compact
  return null
}

export function validateCheckoutFields(
  values: CheckoutValues,
  provinces: string[],
  citiesByProvince: Record<string, string[]>,
): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {}
  const fullName = values.fullName.trim()
  const provinceIsValid = provinces.includes(values.province)

  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = 'نام باید بین ۲ تا ۱۲۰ نویسه باشد.'
  }
  if (!normalizeIranMobile(values.phone)) {
    errors.phone = 'شماره موبایل را به صورت ۰۹xxxxxxxxx یا +۹۸۹xxxxxxxxx وارد کنید.'
  }
  if (!provinceIsValid) {
    errors.province = 'استان را از فهرست انتخاب کنید.'
  }
  if (!provinceIsValid) {
    errors.city = 'ابتدا استان معتبر را انتخاب کنید.'
  } else if (!citiesByProvince[values.province]?.includes(values.city)) {
    errors.city = 'شهر را از فهرست استان انتخاب کنید.'
  }
  if (!/^\d{10}$/.test(replaceLocalizedDigits(values.postalCode).trim())) {
    errors.postalCode = 'کد پستی باید دقیقاً ۱۰ رقم باشد.'
  }
  if (values.address.trim().length < 5) {
    errors.address = 'نشانی باید حداقل ۵ نویسه باشد.'
  }

  return errors
}
