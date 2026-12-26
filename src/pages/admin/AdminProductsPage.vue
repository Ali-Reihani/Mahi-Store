<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { brands } from '../../data/brands'
import { useLocaleStore } from '../../stores/locale'
import { useCatalogMediaStore } from '../../stores/catalogMedia'
import { supabase } from '../../services/supabase'
import BrandMark from '../../components/common/BrandMark.vue'

interface AdminCatalogProduct {
  id: string
  slug: string
  name_en: string
  name_fa: string
  brand_id: string
  category_id: string
  price_try: number | null
  status: 'draft' | 'published' | 'archived'
  price_verified: boolean
  source_url: string | null
}

interface CatalogOption {
  id: string
  slug: string
  name: string
}

interface ExistingImage {
  position: number
  object_path: string
  public_url: string
  sha256: string
}

const locale = useLocaleStore()
const media = useCatalogMediaStore()
const busyProduct = ref('')
const busyBrand = ref('')
const savingProduct = ref(false)
const errors = ref<Record<string, string>>({})
const success = ref<Record<string, string>>({})
const adminProducts = ref<AdminCatalogProduct[]>([])
const catalogBrands = ref<CatalogOption[]>([])
const categories = ref<CatalogOption[]>([])
const productForm = reactive({
  slug: '',
  brandId: '',
  categoryId: '',
  gender: 'women',
  nameEn: '',
  nameFa: '',
  nameTr: '',
  productType: '',
  descriptionEn: '',
  descriptionFa: '',
  priceTry: '',
  weightKg: '0',
  sourceUrl: '',
  colors: '',
  sizes: '',
  stock: '0',
})

onMounted(async () => {
  await loadAdminCatalog()
  if (!media.loaded) {
    void media.load().catch(error => {
      console.error('Unable to load current catalog media.', error)
      errors.value.catalog = locale.t('catalogMediaUnavailable')
    })
  }
})

async function loadAdminCatalog() {
  if (!supabase) {
    errors.value.catalog = locale.t('supabaseNotice')
    return
  }
  try {
    const [productResult, brandResult, categoryResult] = await Promise.all([
      supabase.from('products')
        .select('id,slug,name_en,name_fa,brand_id,category_id,price_try,status,price_verified,source_url')
        .order('updated_at', { ascending: false }),
      supabase.from('brands').select('id,slug,name').eq('is_active', true).order('name'),
      supabase.from('categories').select('id,slug,name_en').eq('is_active', true).order('sort_order'),
    ])
    if (productResult.error) throw productResult.error
    if (brandResult.error) throw brandResult.error
    if (categoryResult.error) throw categoryResult.error
    adminProducts.value = (productResult.data ?? []) as AdminCatalogProduct[]
    catalogBrands.value = (brandResult.data ?? []).map(row => ({ id: row.id, slug: row.slug, name: row.name }))
    categories.value = (categoryResult.data ?? []).map(row => ({ id: row.id, slug: row.slug, name: row.name_en }))
    if (!productForm.brandId) productForm.brandId = catalogBrands.value[0]?.id ?? ''
    if (!productForm.categoryId) productForm.categoryId = categories.value[0]?.id ?? ''
    errors.value.catalog = ''
  } catch (reason) {
    console.error('Unable to load admin catalog data.', reason)
    errors.value.catalog = locale.t('catalogMediaUnavailable')
  }
}

function splitList(value: string) {
  return [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))]
}

function productErrorMessage(reason: unknown) {
  const databaseError = reason as { code?: string; message?: string; details?: string }
  const message = `${databaseError.message ?? ''} ${databaseError.details ?? ''}`.toLowerCase()
  if (databaseError.code === '23502' && message.includes('brand_slug')) {
    return locale.t('productBrandRequired')
  }
  if (databaseError.code === '23505') return locale.t('productSlugExists')
  if (databaseError.code === '42501' || message.includes('row-level security')) {
    return locale.t('adminAccessRequired')
  }
  if (message.includes('upload at least three product images')) {
    return locale.t('productNeedsImages')
  }
  if (message.includes('verified pricing') || message.includes('secure source link')) {
    return locale.t('productNeedsVerifiedDetails')
  }
  if (message.includes('active product variant')) {
    return locale.t('productNeedsVariant')
  }
  return locale.t('productCreateFailed')
}

async function createProduct() {
  errors.value.newProduct = ''
  success.value.newProduct = ''
  if (!supabase) {
    errors.value.newProduct = locale.t('supabaseNotice')
    return
  }
  const slug = productForm.slug.trim().toLowerCase()
  const colors = splitList(productForm.colors)
  const sizes = splitList(productForm.sizes)
  const stock = Number(productForm.stock)
  const weight = Number(productForm.weightKg)
  const price = productForm.priceTry.trim() ? Number(productForm.priceTry) : null
  const brand = catalogBrands.value.find(item => item.id === productForm.brandId)
  const category = categories.value.find(item => item.id === productForm.categoryId)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    || !brand
    || !category
    || !productForm.nameEn.trim()
    || !productForm.nameFa.trim()
    || !productForm.nameTr.trim()
    || !productForm.productType.trim()
    || !colors.length
    || !Number.isInteger(stock)
    || stock < 0
    || !Number.isFinite(weight)
    || weight < 0
    || (price !== null && (!Number.isFinite(price) || price <= 0))
    || (productForm.sourceUrl.trim() && !/^https:\/\//i.test(productForm.sourceUrl.trim()))) {
    errors.value.newProduct = locale.t('invalidProductDetails')
    return
  }

  savingProduct.value = true
  let createdProductId: string | null = null
  try {
    const insertResult = await supabase.from('products').insert({
      slug,
      brand_id: brand.id,
      brand_slug: brand.slug,
      category_id: category.id,
      category: category.name,
      gender: productForm.gender,
      name_en: productForm.nameEn.trim(),
      name_fa: productForm.nameFa.trim(),
      name_tr: productForm.nameTr.trim(),
      product_type: productForm.productType.trim(),
      description_en: productForm.descriptionEn.trim() || null,
      description_fa: productForm.descriptionFa.trim() || null,
      price_try: price,
      weight_kg: weight,
      source_url: productForm.sourceUrl.trim() || null,
      colors,
      sizes,
      unavailable_sizes: [],
      status: 'draft',
      price_verified: false,
      active: false,
      is_featured: false,
    }).select('id').single()
    if (insertResult.error) throw insertResult.error
    createdProductId = insertResult.data.id

    const variantSizes = sizes.length ? sizes : ['one-size']
    const variants = colors.flatMap(color => variantSizes.map(size => ({
      product_id: createdProductId,
      color_name: color,
      size,
      stock_quantity: stock,
      reserved_quantity: 0,
      is_active: true,
    })))
    const variantResult = await supabase.from('product_variants').insert(variants)
    if (variantResult.error) throw variantResult.error

    success.value.newProduct = locale.t('productDraftCreated')
    productForm.slug = ''
    productForm.nameEn = ''
    productForm.nameFa = ''
    productForm.nameTr = ''
    productForm.productType = ''
    productForm.descriptionEn = ''
    productForm.descriptionFa = ''
    productForm.priceTry = ''
    productForm.sourceUrl = ''
    productForm.colors = ''
    productForm.sizes = ''
    productForm.stock = '0'
    productForm.weightKg = '0'
    await loadAdminCatalog()
  } catch (reason) {
    if (createdProductId) {
      const cleanup = await supabase.from('products').delete().eq('id', createdProductId)
      if (cleanup.error) console.error('Unable to remove the incomplete product draft.', cleanup.error)
    }
    console.error('Unable to create the catalog product.', reason)
    errors.value.newProduct = productErrorMessage(reason)
  } finally {
    savingProduct.value = false
  }
}

async function updateProduct(product: AdminCatalogProduct) {
  if (!supabase) return
  errors.value[product.slug] = ''
  success.value[product.slug] = ''
  try {
    const { error } = await supabase.from('products').update({
      price_try: product.price_try,
      status: product.status,
      price_verified: product.price_verified,
      source_url: product.source_url,
    }).eq('id', product.id)
    if (error) throw error
    success.value[product.slug] = locale.t('productSaved')
    await loadAdminCatalog()
  } catch (reason) {
    console.error('Unable to save product changes.', reason)
    errors.value[product.slug] = productErrorMessage(reason)
  }
}
async function toWebp(file: File) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error(locale.t('imageUploadFailed'))
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.86))
  if (!blob || blob.type !== 'image/webp') throw new Error(locale.t('imageUploadFailed'))
  return blob
}

async function hashBlob(blob: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function uploadProductImages(productSlug: string, event: Event) {
  errors.value[productSlug] = ''
  success.value[productSlug] = ''
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!supabase) {
    errors.value[productSlug] = locale.t('supabaseNotice')
    return
  }
  if (files.length < 3 || files.length > 10 || files.some(file => !file.type.startsWith('image/'))) {
    errors.value[productSlug] = locale.t('imageSetRequired')
    input.value = ''
    return
  }

  busyProduct.value = productSlug
  const uploadedPaths: string[] = []
  try {
    const processed = await Promise.all(files.map(async file => {
      const blob = await toWebp(file)
      return { blob, hash: await hashBlob(blob), name: file.name }
    }))
    const hashes = processed.map(image => image.hash)
    if (new Set(hashes).size !== hashes.length) throw new Error(locale.t('imageDuplicateWarning'))

    const matches = await supabase.from('product_images')
      .select('sha256,product_slug,position')
      .in('sha256', hashes)
    if (matches.error) throw matches.error
    const previousResult = await supabase.from('product_images')
      .select('position,object_path,public_url,sha256')
      .eq('product_slug', productSlug)
    if (previousResult.error) throw previousResult.error
    const previous = previousResult.data as ExistingImage[]
    const duplicateAtOtherProduct = (matches.data ?? []).some(row => row.product_slug !== productSlug)
    if (duplicateAtOtherProduct) throw new Error(locale.t('imageDuplicateWarning'))

    const nextRows: Array<ExistingImage & { product_slug: string }> = []
    for (const [position, image] of processed.entries()) {
      const current = previous.find(row => row.position === position)
      if (current?.sha256 === image.hash) {
        nextRows.push({ ...current, product_slug: productSlug })
        continue
      }
      const objectPath = `${productSlug}/${position}-${image.hash}.webp`
      const storageResult = await supabase.storage.from('product-images').upload(objectPath, image.blob, {
        contentType: 'image/webp',
        upsert: false,
      })
      if (storageResult.error) throw storageResult.error
      uploadedPaths.push(objectPath)
      const publicUrl = supabase.storage.from('product-images').getPublicUrl(objectPath).data.publicUrl
      nextRows.push({
        position,
        object_path: objectPath,
        public_url: publicUrl,
        sha256: image.hash,
        product_slug: productSlug,
      })
    }

    const saveResult = await supabase.rpc('replace_product_images', {
      p_product_slug: productSlug,
      p_images: nextRows.map(({ position, object_path, public_url, sha256 }) => ({
        position,
        object_path,
        public_url,
        sha256,
      })),
    })
    if (saveResult.error) throw saveResult.error
    media.setImages(productSlug, nextRows.sort((a, b) => a.position - b.position).map(row => row.public_url))
    const newPaths = new Set(nextRows.map(row => row.object_path))
    const obsoletePaths = previous.map(row => row.object_path).filter(path => !newPaths.has(path))
    if (obsoletePaths.length) {
      const cleanup = await supabase.storage.from('product-images').remove(obsoletePaths)
      if (cleanup.error) console.error('Old product images could not be removed from storage.', cleanup.error)
    }
    success.value[productSlug] = locale.t('mediaSaved')
  } catch (reason) {
    for (const path of uploadedPaths) {
      const cleanup = await supabase.storage.from('product-images').remove([path])
      if (cleanup.error) console.error('Unable to clean up an incomplete product image upload.', cleanup.error)
    }
    console.error('Unable to save product images.', reason)
    errors.value[productSlug] = reason instanceof Error ? reason.message : locale.t('imageUploadFailed')
  } finally {
    busyProduct.value = ''
    input.value = ''
  }
}

async function sanitizeSvg(file: File) {
  if (file.size > 100 * 1024) throw new Error(locale.t('logoUploadFailed'))
  const source = await file.text()
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const root = parsed.documentElement
  if (root.tagName.toLowerCase() !== 'svg' || parsed.querySelector('parsererror')) {
    throw new Error(locale.t('logoUploadFailed'))
  }
  root.setAttribute('color', getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())
  root.setAttribute('fill', 'currentColor')
  root.querySelectorAll('script,style,foreignObject,image,iframe,object,embed,use').forEach(element => element.remove())
  for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      if (name.startsWith('on') || name === 'style' || name === 'href' || name.endsWith(':href')) {
        element.removeAttribute(attribute.name)
      } else if (name === 'fill' && attribute.value !== 'none') {
        element.setAttribute(attribute.name, 'currentColor')
      } else if (name === 'stroke' && attribute.value !== 'none') {
        element.setAttribute(attribute.name, 'currentColor')
      }
    }
  }
  return new XMLSerializer().serializeToString(root)
}

async function uploadBrandLogo(brandSlug: string, event: Event) {
  errors.value[brandSlug] = ''
  success.value[brandSlug] = ''
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!supabase || (!file.type.includes('svg') && !file.name.toLowerCase().endsWith('.svg'))) {
    errors.value[brandSlug] = !supabase ? locale.t('supabaseNotice') : locale.t('logoUploadFailed')
    input.value = ''
    return
  }
  busyBrand.value = brandSlug
  try {
    const svg = await sanitizeSvg(file)
    const { data, error } = await supabase.from('brands').update({ logo_svg: svg })
      .eq('slug', brandSlug).select('slug').single()
    if (error) throw error
    if (!data) throw new Error(locale.t('logoUploadFailed'))
    media.setLogo(brandSlug, svg)
    success.value[brandSlug] = locale.t('mediaSaved')
  } catch (reason) {
    console.error('Unable to save the brand logo.', reason)
    errors.value[brandSlug] = reason instanceof Error ? reason.message : locale.t('logoUploadFailed')
  } finally {
    busyBrand.value = ''
    input.value = ''
  }
}
</script>

<template>
  <div>
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{ locale.t('collection') }}</span>
        <h1 style="font:500 30px var(--serif)">{{ locale.t('collection') }}</h1>
      </div>
    </div>
    <p v-if="errors.catalog" class="notice" role="alert">{{ errors.catalog }}</p>

    <section class="summary-card" style="margin-top:16px">
      <h2>{{ locale.t('addProduct') }}</h2>
      <form class="pricing-settings-form" @submit.prevent="createProduct">
        <label class="field">
          <span>{{ locale.t('productSlug') }}</span>
          <input v-model="productForm.slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" autocomplete="off" />
        </label>
        <label class="field">
          <span>{{ locale.t('brands') }}</span>
          <select v-model="productForm.brandId" required>
            <option v-for="brand in catalogBrands" :key="brand.id" :value="brand.id">{{ brand.name }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ locale.t('categories') }}</span>
          <select v-model="productForm.categoryId" required>
            <option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ locale.t('gender') }}</span>
          <select v-model="productForm.gender">
            <option value="women">{{ locale.t('women') }}</option>
            <option value="men">{{ locale.t('men') }}</option>
            <option value="kids">{{ locale.t('kids') }}</option>
            <option value="unisex">{{ locale.t('unisex') }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ locale.t('nameEnglish') }}</span>
          <input v-model="productForm.nameEn" required />
        </label>
        <label class="field">
          <span>{{ locale.t('namePersian') }}</span>
          <input v-model="productForm.nameFa" required />
        </label>
        <label class="field">
          <span>{{ locale.t('nameTurkish') }}</span>
          <input v-model="productForm.nameTr" required />
        </label>
        <label class="field">
          <span>{{ locale.t('productType') }}</span>
          <input v-model="productForm.productType" required />
        </label>
        <label class="field">
          <span>{{ locale.t('priceTry') }}</span>
          <input v-model="productForm.priceTry" type="number" min="0.01" step="0.01" />
        </label>
        <label class="field">
          <span>{{ locale.t('weightKg') }}</span>
          <input v-model="productForm.weightKg" type="number" min="0" step="0.01" required />
        </label>
        <label class="field">
          <span>{{ locale.t('colorsCommaSeparated') }}</span>
          <input v-model="productForm.colors" required />
        </label>
        <label class="field">
          <span>{{ locale.t('sizesCommaSeparated') }}</span>
          <input v-model="productForm.sizes" :placeholder="locale.t('oneSizeOptional')" />
        </label>
        <label class="field">
          <span>{{ locale.t('stockPerVariant') }}</span>
          <input v-model="productForm.stock" type="number" min="0" step="1" required />
        </label>
        <label class="field">
          <span>{{ locale.t('sourceUrl') }}</span>
          <input v-model="productForm.sourceUrl" type="url" placeholder="https://" />
        </label>
        <label class="field">
          <span>{{ locale.t('descriptionEnglish') }}</span>
          <textarea v-model="productForm.descriptionEn" rows="3"></textarea>
        </label>
        <label class="field">
          <span>{{ locale.t('descriptionPersian') }}</span>
          <textarea v-model="productForm.descriptionFa" rows="3"></textarea>
        </label>
        <p class="muted">{{ locale.t('newProductsDraftNotice') }}</p>
        <button class="button button-dark" type="submit" :disabled="savingProduct">
          {{ savingProduct ? locale.t('loading') : locale.t('addProduct') }}
        </button>
      </form>
      <p v-if="errors.newProduct" class="notice" role="alert">{{ errors.newProduct }}</p>
      <p v-if="success.newProduct" class="muted" role="status">{{ success.newProduct }}</p>
    </section>

    <section class="summary-card" style="margin-top:16px">
      <h2>{{ locale.t('productManagement') }}</h2>
      <p class="muted">{{ locale.t('publishRequirements') }}</p>
      <p v-if="!adminProducts.length" class="muted">{{ locale.t('noCatalogProducts') }}</p>
      <div v-for="product in adminProducts" :key="product.id" class="product-upload-row">
        <div>
          <strong>{{ product.name_en }}</strong>
          <p class="muted">{{ product.name_fa }} · {{ product.slug }}</p>
          <p class="muted">{{ catalogBrands.find(brand => brand.id === product.brand_id)?.name }}</p>
        </div>
        <label class="field">
          <span>{{ locale.t('priceTry') }}</span>
          <input v-model.number="product.price_try" type="number" min="0.01" step="0.01" />
        </label>
        <label class="field">
          <span>{{ locale.t('sourceUrl') }}</span>
          <input v-model="product.source_url" type="url" placeholder="https://" />
        </label>
        <label class="field">
          <span>{{ locale.t('productStatus') }}</span>
          <select v-model="product.status">
            <option value="draft">{{ locale.t('draft') }}</option>
            <option value="published">{{ locale.t('published') }}</option>
            <option value="archived">{{ locale.t('archived') }}</option>
          </select>
        </label>
        <label class="field">
          <span><input v-model="product.price_verified" type="checkbox" /> {{ locale.t('verifiedPrice') }}</span>
        </label>
        <button class="button button-outline" type="button" @click="updateProduct(product)">
          {{ locale.t('saveChanges') }}
        </button>
        <p v-if="errors[product.slug]" class="notice" role="alert">{{ errors[product.slug] }}</p>
        <p v-if="success[product.slug]" class="muted" role="status">{{ success[product.slug] }}</p>
      </div>
    </section>

    <section class="summary-card admin-brand-manager">
      <h2>{{ locale.t('brands') }}</h2>
      <div v-for="brand in brands" :key="brand.slug" class="brand-upload-row">
        <div>
          <BrandMark :name="brand.name" :brand-slug="brand.slug" />
          <p class="muted">{{ locale.t(brand.tier) }} · <a :href="brand.website" target="_blank" rel="noopener noreferrer">{{ locale.t('brandWebsite') }}</a></p>
        </div>
        <label class="field">
          <span>{{ busyBrand === brand.slug ? locale.t('loading') : locale.t('uploadLogo') }}</span>
          <input class="admin-upload-input" type="file" accept=".svg,image/svg+xml" @change="uploadBrandLogo(brand.slug, $event)" />
        </label>
        <p v-if="errors[brand.slug]" class="notice" role="alert">{{ errors[brand.slug] }}</p>
        <p v-if="success[brand.slug]" class="muted" role="status">{{ success[brand.slug] }}</p>
      </div>
    </section>

    <section class="summary-card" style="margin-top:16px">
      <h2>{{ locale.t('productImages') }}</h2>
      <p class="muted">{{ locale.t('imageSetRequired') }} {{ locale.t('imageDuplicateWarning') }}</p>
      <div v-for="product in adminProducts" :key="product.slug" class="product-upload-row">
        <div class="product-upload-preview">
          <img v-for="(image, index) in media.images[product.slug] ?? []" :key="`${product.slug}-${index}`" :src="image" :alt="product.name_en" />
        </div>
        <div>
          <strong>{{ product.name_en }}</strong>
          <p class="muted"><BrandMark :name="catalogBrands.find(brand => brand.id === product.brand_id)?.name ?? ''" :brand-slug="catalogBrands.find(brand => brand.id === product.brand_id)?.slug ?? ''" /></p>
        </div>
        <label class="field">
          <span>{{ busyProduct === product.slug ? locale.t('loading') : locale.t('uploadImages') }}</span>
          <input class="admin-upload-input" type="file" accept="image/*" multiple @change="uploadProductImages(product.slug, $event)" />
        </label>
        <p v-if="errors[product.slug]" class="notice" role="alert">{{ errors[product.slug] }}</p>
        <p v-if="success[product.slug]" class="muted" role="status">{{ success[product.slug] }}</p>
      </div>
    </section>
  </div>
</template>
