export type ProductCategory = string

export type BrandTier = 'budget' | 'mid' | 'premium'

export interface Product {
  slug: string
  brand: string
  brandSlug: string
  tier: BrandTier
  name: string
  nameFa: string
  nameTr: string
  category: ProductCategory
  categorySlug: string
  categoryFa: string
  productType: string
  price: number
  images: string[]
  image: string
  extra: string[]
  colors: string[]
  sizes: string[]
  unavailableSizes?: string[]
  weightKg: number
  createdAt: string
}
