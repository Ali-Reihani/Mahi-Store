export type LocalePreference = 'fa' | 'en' | 'tr'

export function isLocalePreference(value: unknown): value is LocalePreference {
  return value === 'fa' || value === 'en' || value === 'tr'
}

export function resolveInitialLocale(
  savedLocale: unknown,
  profileLocale?: unknown,
): LocalePreference {
  if (isLocalePreference(savedLocale)) return savedLocale
  if (isLocalePreference(profileLocale)) return profileLocale
  return 'fa'
}

export function readSavedLocale(
  storage?: Pick<Storage, 'getItem'> | null,
): LocalePreference | null {
  try {
    const localeStorage = storage === undefined
      ? typeof localStorage === 'undefined' ? null : localStorage
      : storage
    const saved = localeStorage?.getItem('style-lang')
    return isLocalePreference(saved) ? saved : null
  } catch (error) {
    console.warn('Unable to read the saved language preference.', error)
    return null
  }
}
