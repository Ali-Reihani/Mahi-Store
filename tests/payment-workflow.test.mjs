import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

async function loadTypeScriptModule(relativePath) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  })
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
}

const depositSlip = await loadTypeScriptModule('../src/utils/depositSlip.ts')
const orderView = await loadTypeScriptModule('../src/utils/orderStatusView.ts')
const checkoutValidation = await loadTypeScriptModule('../src/utils/checkoutValidation.ts')
const iranLocations = await loadTypeScriptModule('../src/data/iran-locations.ts')
const authIdentity = await loadTypeScriptModule('../src/utils/authIdentity.ts')
const contact = await loadTypeScriptModule('../src/constants/contact.ts')
const passwordVisibility = await loadTypeScriptModule('../src/utils/passwordVisibility.ts')
const phoneText = await loadTypeScriptModule('../src/utils/phoneText.ts')
const accountOrders = await loadTypeScriptModule('../src/utils/accountOrders.ts')
const localePreference = await loadTypeScriptModule('../src/utils/localePreference.ts')

test('contact support numbers use international digits and matching WhatsApp links', () => {
  for (const support of [contact.WHATSAPP_SUPPORT.iran, contact.WHATSAPP_SUPPORT.turkey]) {
    assert.match(support.internationalNumber, /^\d{11,15}$/)
    assert.equal(support.whatsappUrl, `https://wa.me/${support.internationalNumber}`)
  }
  assert.equal(contact.WHATSAPP_SUPPORT.iran.displayNumber, '+98 990 796 9947')
  assert.equal(contact.WHATSAPP_SUPPORT.turkey.displayNumber, '+90 582 560 1404')
  assert.deepEqual(contact.CONTACT_ADDRESS, {
    fa: 'خوی، خیابان امام، پاساژ شمس، طبقه منفی ۱',
    en: 'Khoy, Imam Street, Shams Passage, Floor -1 (basement)',
    tr: 'Hoy, İmam Caddesi, Şems Pasajı, Kat -1 (bodrum)',
  })
  assert.doesNotMatch(contact.CONTACT_ADDRESS.fa, /[-−]\s*[\u06f0-\u06f9]/u)
})

test('PhoneText renders numbers as an isolated, unbreakable LTR unit', () => {
  assert.equal(phoneText.PHONE_TEXT_ATTRIBUTES.dir, 'ltr')
  assert.equal(phoneText.PHONE_TEXT_ATTRIBUTES.style.whiteSpace, 'nowrap')
  assert.equal(phoneText.PHONE_TEXT_ATTRIBUTES.style.unicodeBidi, 'isolate')
  assert.equal(contact.WHATSAPP_SUPPORT.iran.displayNumber, '+98 990 796 9947')
  assert.equal(contact.WHATSAPP_SUPPORT.turkey.displayNumber, '+90 582 560 1404')
  const componentSource = readFileSync(new URL('../src/components/common/PhoneText.vue', import.meta.url), 'utf8')
  assert.match(componentSource, /v-bind="PHONE_TEXT_ATTRIBUTES"/)
  assert.match(componentSource, /<bdi/)
})

test('Persian is the default even when the browser language is Turkish and no choice is saved', () => {
  const browserLanguage = 'tr'
  const savedLanguage = localePreference.readSavedLocale({ getItem: () => null })
  assert.equal(browserLanguage, 'tr')
  assert.equal(localePreference.resolveInitialLocale(savedLanguage), 'fa')
  const localeSource = readFileSync(new URL('../src/stores/locale.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(localeSource, /navigator\.language/)
})

test('a saved visitor language wins over the signed-in profile language and Persian default', () => {
  const savedLanguage = localePreference.readSavedLocale({ getItem: () => 'en' })
  assert.equal(localePreference.resolveInitialLocale(savedLanguage, 'tr'), 'en')
  assert.equal(localePreference.resolveInitialLocale(null, 'tr'), 'tr')
  assert.equal(localePreference.resolveInitialLocale(null, 'invalid'), 'fa')
})

test('password visibility toggles between hidden and visible states', () => {
  assert.equal(passwordVisibility.togglePasswordVisibility(false), true)
  assert.equal(passwordVisibility.togglePasswordVisibility(true), false)
})

test('deposit slip accepts supported file types up to the exact 5 MiB limit', () => {
  for (const [name, type] of [
    ['receipt.jpg', 'image/jpeg'],
    ['receipt.jpeg', 'image/jpeg'],
    ['receipt.png', 'image/png'],
    ['receipt.pdf', 'application/pdf'],
  ]) {
    assert.deepEqual(
      depositSlip.validateDepositSlip({ name, type, size: depositSlip.MAX_DEPOSIT_SLIP_BYTES }),
      { valid: true, extension: type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'pdf' },
    )
  }
})

test('deposit slip accepts 5242880 bytes and rejects 5242881 bytes', () => {
  assert.deepEqual(depositSlip.validateDepositSlip({
    name: 'receipt.jpg',
    type: 'image/jpeg',
    size: 5242880,
  }), { valid: true, extension: 'jpg' })
  assert.deepEqual(depositSlip.validateDepositSlip({
    name: 'receipt.jpg',
    type: 'image/jpeg',
    size: 5242881,
  }), { valid: false, reason: 'size' })
})

test('deposit slip rejects unsupported or mismatched types and sizes', () => {
  assert.deepEqual(
    depositSlip.validateDepositSlip({ name: 'receipt.gif', type: 'image/gif', size: 100 }),
    { valid: false, reason: 'type' },
  )
  assert.deepEqual(
    depositSlip.validateDepositSlip({ name: 'receipt.png', type: 'image/jpeg', size: 100 }),
    { valid: false, reason: 'type' },
  )
  assert.deepEqual(
    depositSlip.validateDepositSlip({ name: 'receipt.pdf', type: 'application/pdf', size: 0 }),
    { valid: false, reason: 'empty' },
  )
  assert.deepEqual(
    depositSlip.validateDepositSlip({
      name: 'receipt.pdf',
      type: 'application/pdf',
      size: depositSlip.MAX_DEPOSIT_SLIP_BYTES + 1,
    }),
    { valid: false, reason: 'size' },
  )
})

test('oversized images shrink to a JPEG using the configured dimensions and quality', async () => {
  const file = new File([new Uint8Array([1, 2, 3])], 'receipt.png', {
    type: 'image/png',
    lastModified: 123,
  })
  let compressionOptions
  const compressed = await depositSlip.shrinkDepositSlipImage(file, async (source, maxSide, quality) => {
    compressionOptions = { source, maxSide, quality }
    return new Blob(['compressed jpeg'], { type: 'image/jpeg' })
  })

  assert.equal(compressionOptions.source, file)
  assert.equal(compressionOptions.maxSide, 2000)
  assert.equal(compressionOptions.quality, 0.8)
  assert.equal(compressed.name, 'receipt.jpg')
  assert.equal(compressed.type, 'image/jpeg')
  assert.equal(compressed.lastModified, 123)
  assert.deepEqual(depositSlip.fitImageDimensions(4000, 1000), { width: 2000, height: 500 })
  assert.deepEqual(depositSlip.fitImageDimensions(1000, 800), { width: 1000, height: 800 })
})

test('deposit slip storage path is scoped to the authenticated user and order', () => {
  assert.equal(
    depositSlip.createDepositSlipObjectPath('user-123', 'order-456', 'jpg', 'file-789'),
    'user-123/order-456/file-789.jpg',
  )
  assert.throws(() => depositSlip.createDepositSlipObjectPath('user/other', 'order-456', 'pdf', 'file-789'))
})

test('order statuses map to payment, review, timeline, and cancellation views', () => {
  for (const status of ['awaiting_payment', 'slip_rejected']) {
    assert.equal(orderView.orderStatusView(status), 'payment')
  }
  assert.equal(orderView.orderStatusView('slip_uploaded'), 'awaiting-review')
  for (const status of ['registered', 'purchased', 'shipped_from_turkey', 'in_iran', 'delivered']) {
    assert.equal(orderView.orderStatusView(status), 'timeline')
  }
  assert.equal(orderView.orderStatusView('cancelled'), 'cancelled')
})

test('Iran location data has 31 provinces with non-empty, alphabetically sorted city lists', () => {
  const collator = new Intl.Collator('fa')
  assert.equal(iranLocations.IRAN_LOCATIONS.length, 31)
  assert.equal(new Set(iranLocations.IRAN_PROVINCES).size, 31)
  assert.deepEqual(iranLocations.IRAN_PROVINCES, [...iranLocations.IRAN_PROVINCES].sort(collator.compare))
  for (const province of iranLocations.IRAN_LOCATIONS) {
    assert.ok(province.cities.length > 0)
    assert.deepEqual(province.cities, [...province.cities].sort(collator.compare))
    assert.equal(new Set(province.cities).size, province.cities.length)
  }
})

test('Iranian mobile numbers normalize to one +98 prefix', () => {
  assert.equal(checkoutValidation.normalizeIranMobile('۰۹۱۲۳۴۵۶۷۸۹'), '+989123456789')
  assert.equal(checkoutValidation.normalizeIranMobile('+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹'), '+989123456789')
  assert.equal(checkoutValidation.normalizeIranMobile('+۹۸+۹۱۲۳۴۵۶۷۸۹'), null)
  assert.equal(checkoutValidation.normalizeIranMobile('0912345678'), null)
})

test('checkout validation accepts exact field boundaries and rejects out-of-list cities', () => {
  const provinces = ['تهران']
  const cities = { تهران: ['تهران', 'ری'] }
  const valid = {
    fullName: 'علی رضایی',
    phone: '+989123456789',
    province: 'تهران',
    city: 'تهران',
    postalCode: '۱۲۳۴۵۶۷۸۹۰',
    address: 'خیابان نمونه',
  }
  assert.deepEqual(checkoutValidation.validateCheckoutFields(valid, provinces, cities), {})
  assert.deepEqual(checkoutValidation.validateCheckoutFields({
    ...valid,
    fullName: 'ن'.repeat(120),
    address: 'نشانی',
  }, provinces, cities), {})
  assert.deepEqual(checkoutValidation.validateCheckoutFields({
    ...valid,
    fullName: 'ع',
    phone: '0912345678',
    province: 'استان نامعتبر',
    city: 'شهر نامعتبر',
    postalCode: '۱۲۳۴۵۶۷۸۹۰x',
    address: 'کوچه',
  }, provinces, cities), {
    fullName: 'نام باید بین ۲ تا ۱۲۰ نویسه باشد.',
    phone: 'شماره موبایل را به صورت ۰۹xxxxxxxxx یا +۹۸۹xxxxxxxxx وارد کنید.',
    province: 'استان را از فهرست انتخاب کنید.',
    city: 'ابتدا استان معتبر را انتخاب کنید.',
    postalCode: 'کد پستی باید دقیقاً ۱۰ رقم باشد.',
    address: 'نشانی باید حداقل ۵ نویسه باشد.',
  })

  assert.equal(checkoutValidation.validateCheckoutFields({
    ...valid,
    fullName: 'ن'.repeat(121),
    city: 'کرج',
  }, provinces, cities).fullName, 'نام باید بین ۲ تا ۱۲۰ نویسه باشد.')
  assert.equal(checkoutValidation.validateCheckoutFields({
    ...valid,
    city: 'ری',
  }, provinces, cities).city, undefined)
  assert.equal(checkoutValidation.validateCheckoutFields({
    ...valid,
    city: 'کرج',
  }, provinces, cities).city, 'شهر را از فهرست استان انتخاب کنید.')
})

test('account order statuses map to localized Persian labels, including legacy shipped', () => {
  const persianLabels = {
    statusAwaitingPayment: 'در انتظار پرداخت',
    statusSlipUploaded: 'فیش ارسال شد',
    statusSlipRejected: 'فیش رد شد',
    statusRegistered: 'ثبت شد',
    statusPurchased: 'خریداری شد',
    statusShippedFromTurkey: 'ارسال از ترکیه',
    statusInIran: 'در ایران',
    statusShipped: 'ارسال شد',
    statusDelivered: 'تحویل شد',
    statusCancelled: 'لغو شد',
  }
  for (const [status, key] of Object.entries(accountOrders.ACCOUNT_STATUS_TRANSLATION_KEYS)) {
    assert.equal(accountOrders.getAccountOrderStatusLabel(status, translationKey => persianLabels[translationKey]), persianLabels[key])
  }
})

test('account attention order chooses the newest awaiting-payment or rejected slip', () => {
  const orders = [
    { id: 'old-payment', status: 'awaiting_payment', created_at: '2025-01-01T10:00:00Z' },
    { id: 'newest-in-progress', status: 'registered', created_at: '2025-01-04T10:00:00Z' },
    { id: 'new-rejected', status: 'slip_rejected', created_at: '2025-01-03T10:00:00Z' },
    { id: 'new-payment', status: 'awaiting_payment', created_at: '2025-01-02T10:00:00Z' },
  ]
  assert.equal(accountOrders.chooseAttentionOrder(orders)?.id, 'new-rejected')
  assert.equal(accountOrders.chooseAttentionOrder([{ ...orders[1], id: 'only-other-status' }]), null)
  assert.deepEqual(accountOrders.sortNewestOrders(orders).map(order => order.id), [
    'newest-in-progress', 'new-rejected', 'new-payment', 'old-payment',
  ])
})

test('phone auth accepts supported Iranian phone formats and Persian digits', () => {
  for (const input of [
    '09123456789',
    '9 123 456 789',
    '+98 9 123 456 789',
    '989123456789',
    '۰۹۱۲۳۴۵۶۷۸۹',
  ]) {
    assert.equal(authIdentity.normalizePhoneIdentity(input), '989123456789')
  }
  assert.equal(authIdentity.normalizePhoneIdentity('0912345678'), null)
  assert.equal(authIdentity.normalizePhoneIdentity('+1 202 555 0100'), null)
})

test('phone auth uses a synthetic email, while @ identities remain emails', () => {
  assert.equal(authIdentity.syntheticEmailForPhone('989123456789'), '989123456789@phone.mahi.invalid')
  assert.deepEqual(authIdentity.resolveAuthIdentity('+989123456789'), {
    kind: 'phone',
    normalizedPhone: '989123456789',
    phone: '+989123456789',
    email: '989123456789@phone.mahi.invalid',
  })
  assert.deepEqual(authIdentity.resolveAuthIdentity('Ali@Example.com'), {
    kind: 'email',
    email: 'ali@example.com',
  })
  assert.throws(() => authIdentity.syntheticEmailForPhone('9123456789'))
})
