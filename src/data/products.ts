import { reactive, ref } from 'vue'
import { supabase } from '../services/supabase'
import type { BrandTier, Product, ProductCategory } from '../types/product'

export const isDemoCatalog = !supabase && import.meta.env.DEV

interface ProductModel {
  type: string
  category: ProductCategory
  name: string
  nameFa: string
  nameTr: string
  price: number
  sizes: string[]
  weightKg: number
  colors: string[]
}

const brands: Array<{ slug: string; name: string; tier: BrandTier; multiplier: number }> = [
  { slug: 'zara', name: 'ZARA', tier: 'mid', multiplier: 1.08 },
  { slug: 'lc-waikiki', name: 'LC Waikiki', tier: 'budget', multiplier: 0.62 },
  { slug: 'mango', name: 'MANGO', tier: 'mid', multiplier: 1 },
  { slug: 'h-and-m', name: 'H&M', tier: 'budget', multiplier: 0.72 },
  { slug: 'mavi', name: 'Mavi', tier: 'mid', multiplier: 0.92 },
  { slug: 'cos', name: 'COS', tier: 'premium', multiplier: 1.28 },
  { slug: 'massimo-dutti', name: 'Massimo Dutti', tier: 'premium', multiplier: 1.22 },
]

const clothingSizes = ['XS', 'S', 'M', 'L', 'XL']
const footwearSizes = ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45']

const models: ProductModel[] = [
  {
    type: 'wool-coat', category: 'Women', name: 'Structured Wool Coat', nameFa: 'پالتو پشمی ساخت‌یافته', nameTr: 'Yapılandırılmış Yün Kaban',
    price: 1890,
    sizes: clothingSizes, weightKg: 1.2, colors: ['black', 'beige', 'brown'],
  },
  {
    type: 'trench-coat', category: 'Women', name: 'Tailored Trench Coat', nameFa: 'ترنچ کت دوخته‌شده', nameTr: 'Kesimli Trençkot',
    price: 2240,
    sizes: clothingSizes, weightKg: 1.1, colors: ['beige', 'black'],
  },
  {
    type: 'leather-handbag', category: 'Bags', name: 'Minimal Leather Handbag', nameFa: 'کیف دستی چرم مینیمال', nameTr: 'Minimal Deri El Çantası',
    price: 1750,
    sizes: [], weightKg: 0.8, colors: ['black', 'beige', 'brown'],
  },
  {
    type: 'linen-shirt', category: 'Men', name: 'Relaxed Linen Shirt', nameFa: 'پیراهن لینن آزاد', nameTr: 'Bol Kesim Keten Gömlek',
    price: 980,
    sizes: clothingSizes, weightKg: 0.35, colors: ['white', 'beige', 'blue'],
  },
  {
    type: 'ankle-boots', category: 'Shoes', name: 'Leather Ankle Boots', nameFa: 'بوت چرم مچی', nameTr: 'Deri Bilekte Bot',
    price: 2100,
    sizes: footwearSizes, weightKg: 1.4, colors: ['black', 'brown'],
  },
  {
    type: 'evening-dress', category: 'Women', name: 'Silk Evening Dress', nameFa: 'پیراهن مجلسی ابریشمی', nameTr: 'İpek Akşam Elbisesi',
    price: 2450,
    sizes: clothingSizes, weightKg: 0.7, colors: ['black', 'beige'],
  },
  {
    type: 'sunglasses', category: 'Accessories', name: 'Sculptural Sunglasses', nameFa: 'عینک آفتابی مجسمه‌ای', nameTr: 'Heykelsi Güneş Gözlüğü',
    price: 740,
    sizes: [], weightKg: 0.15, colors: ['black', 'brown'],
  },
  {
    type: 'cashmere-knit', category: 'Men', name: 'Soft Knit Sweater', nameFa: 'پلیور بافت نرم', nameTr: 'Yumuşak Triko Kazak',
    price: 1350,
    sizes: clothingSizes, weightKg: 0.65, colors: ['black', 'beige', 'blue'],
  },
  {
    type: 'white-tee', category: 'Women', name: 'Basic White T-Shirt', nameFa: 'تی‌شرت سفید ساده', nameTr: 'Basic Beyaz Tişört',
    price: 420,
    sizes: clothingSizes, weightKg: 0.2, colors: ['white', 'black'],
  },
  {
    type: 'straight-jeans', category: 'Women', name: 'Straight-Leg Jeans', nameFa: 'شلوار جین راسته', nameTr: 'Düz Paça Jean',
    price: 1250,
    sizes: clothingSizes, weightKg: 0.65, colors: ['blue', 'black'],
  },
]

const legacySlugs: Record<string, string> = {
  'wool-coat:MANGO': 'structured-wool-coat',
  'trench-coat:ZARA': 'tailored-trench',
  'leather-handbag:COS': 'minimal-leather-bag',
  'linen-shirt:Massimo Dutti': 'linen-relaxed-shirt',
  'ankle-boots:ZARA': 'leather-ankle-boots',
  'evening-dress:MANGO': 'silk-evening-dress',
  'sunglasses:COS': 'sculptural-sunglasses',
  'cashmere-knit:ZARA': 'cashmere-knit',
}

const categorySlugs: Record<string, string> = {
  Women: 'women', Men: 'men', Shoes: 'shoes', Bags: 'bags',
  Accessories: 'accessories', Kids: 'kids', Beauty: 'beauty',
}
const categoryNamesFa: Record<string, string> = {
  women: 'زنانه', men: 'مردانه', shoes: 'کفش', bags: 'کیف',
  accessories: 'اکسسوری', kids: 'کودک', beauty: 'زیبایی',
}
const categorySlugFor = (category: ProductCategory) => categorySlugs[category] ?? category.toLowerCase()

const demoProducts: Product[] = models.flatMap((model, modelIndex) =>
  brands.map((brand, brandIndex) => {
    const key = `${model.type}:${brand.name}`
    const slug = legacySlugs[key] ?? `${model.type}-${brand.slug}`
    const image = ''
    return {
      slug,
      brand: brand.name,
      brandSlug: brand.slug,
      tier: brand.tier,
      name: model.name,
      nameFa: model.nameFa,
      nameTr: model.nameTr,
      category: model.category,
      categorySlug: categorySlugFor(model.category),
      categoryFa: categoryNamesFa[categorySlugFor(model.category)] ?? model.category,
      productType: model.type,
      price: Math.round(model.price * brand.multiplier / 10) * 10,
      images: [],
      image,
      extra: [],
      colors: model.colors,
      sizes: model.sizes,
      unavailableSizes: brand.name === 'H&M' && model.sizes.includes('XS') ? ['XS'] : [],
      weightKg: model.weightKg,
      createdAt: new Date(Date.UTC(2026, 11, 1 + modelIndex + brandIndex)).toISOString(),
    }
  }),
)

export const productCatalogLoading = ref(!!supabase)
export const products = reactive<Product[]>(isDemoCatalog ? [...demoProducts] : [])

export async function loadPublishedProducts() {
  if (!supabase) {
    productCatalogLoading.value = false
    return
  }
  productCatalogLoading.value = true

  try {
    const { data: rows, error } = await supabase.from('products')
      .select('id,slug,brand_id,category_id,product_type,name_en,name_fa,name_tr,price_try,weight_kg,colors,sizes,unavailable_sizes,created_at')
      .eq('status', 'published')
      .eq('price_verified', true)
      .eq('active', true)
      .order('created_at', { ascending: false })
    if (error) throw error

    const productIds = (rows ?? []).map(row => row.id)
    const brandIds = [...new Set((rows ?? []).map(row => row.brand_id))]
    const categoryIds = [...new Set((rows ?? []).map(row => row.category_id))]
    if (!productIds.length) {
      products.splice(0, products.length)
      return
    }
    const [brandResult, categoryResult, imageResult, variantResult] = await Promise.all([
      supabase.from('brands').select('id,slug,name,tier').in('id', brandIds),
      supabase.from('categories').select('id,slug,name_en,name_fa').in('id', categoryIds),
      supabase.from('product_images').select('product_id,url,sort_order,is_primary')
        .in('product_id', productIds).order('sort_order'),
      supabase.from('product_variants')
        .select('product_id,color_name,size,stock_quantity,reserved_quantity,is_active')
        .in('product_id', productIds),
    ])
    for (const result of [brandResult, categoryResult, imageResult, variantResult]) {
      if (result.error) throw result.error
    }

    const brandById = new Map((brandResult.data ?? []).map(brand => [brand.id, brand]))
    const categoryById = new Map((categoryResult.data ?? []).map(category => [category.id, category]))
    const nextProducts = (rows ?? []).flatMap(row => {
      const brand = brandById.get(row.brand_id)
      const category = categoryById.get(row.category_id)
      if (!brand || !category || row.price_try === null) return []
      const rowImages = (imageResult.data ?? [])
        .filter(image => image.product_id === row.id)
        .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
      const imageUrls = rowImages.map(image => image.url)
      const rowVariants = (variantResult.data ?? []).filter(variant => variant.product_id === row.id && variant.is_active)
      const colors = [...new Set(rowVariants.map(variant => variant.color_name))]
      const sizes = [...new Set(rowVariants.map(variant => variant.size).filter(size => size !== 'one-size'))]
      const unavailableSizes = sizes.filter(size => rowVariants
        .filter(variant => variant.size === size)
        .every(variant => variant.stock_quantity <= variant.reserved_quantity))
      const tier = (['budget', 'mid', 'premium'].includes(brand.tier) ? brand.tier : 'mid') as BrandTier
      const image = imageUrls[0] ?? ''

      return [{
        slug: row.slug,
        brand: brand.name,
        brandSlug: brand.slug,
        tier,
        name: row.name_en,
        nameFa: row.name_fa,
        nameTr: row.name_tr,
        category: category.name_en,
        categorySlug: category.slug,
        categoryFa: category.name_fa,
        productType: row.product_type,
        price: Number(row.price_try),
        images: imageUrls,
        image,
        extra: imageUrls.slice(1),
        colors,
        sizes,
        unavailableSizes,
        weightKg: Number(row.weight_kg),
        createdAt: row.created_at,
      } satisfies Product]
    })
    products.splice(0, products.length, ...nextProducts)
  } catch (error) {
    products.splice(0, products.length)
    throw error
  } finally {
    productCatalogLoading.value = false
  }
}
