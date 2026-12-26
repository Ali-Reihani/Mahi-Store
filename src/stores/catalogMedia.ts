import { defineStore } from 'pinia'
import { supabase } from '../services/supabase'
import { brands as seededBrands } from '../data/brands'
import type { Product } from '../types/product'

const productsWithPlaceholderImages = new Set(['cashmere-knit-h-and-m'])

interface BrandMediaRow {
  slug: string
  logo_svg: string | null
}

interface ProductImageRow {
  product_slug: string
  position: number
  public_url: string
  is_primary?: boolean | null
  sort_order?: number | null
}

export const useCatalogMediaStore = defineStore('catalogMedia', {
  state: () => ({
    logos: Object.fromEntries(seededBrands.map(brand => [brand.slug, brand.logoSvg])) as Record<string, string | null>,
    images: {} as Record<string, string[]>,
    loaded: false,
    loadError: '',
  }),
  actions: {
    async load() {
      if (!supabase || this.loaded) return
      const [brandResult, imageResult] = await Promise.all([
        supabase.from('brands').select('slug,logo_svg'),
        supabase.from('product_images').select('product_slug,position,public_url,is_primary,sort_order').order('position'),
      ])
      if (brandResult.error) throw brandResult.error
      if (imageResult.error) throw imageResult.error

      for (const brand of brandResult.data as BrandMediaRow[]) this.logos[brand.slug] = brand.logo_svg
      const grouped: Record<string, ProductImageRow[]> = {}
      for (const image of imageResult.data as ProductImageRow[]) {
        (grouped[image.product_slug] ??= []).push(image)
      }
      this.images = Object.fromEntries(Object.entries(grouped).map(([slug, rows]) => [
        slug,
        rows
          .sort((a, b) =>
            Number(b.is_primary ?? false) - Number(a.is_primary ?? false)
            || (a.sort_order ?? a.position) - (b.sort_order ?? b.position)
            || a.position - b.position)
          .map(image => image.public_url)
          .filter(Boolean),
      ]))
      this.loaded = true
      this.loadError = ''
    },
    imagesFor(product: Product) {
      // This staged record uses a brand-logo sample instead of a product photo.
      if (productsWithPlaceholderImages.has(product.slug)) return []
      const uploaded = this.images[product.slug]
      if (!uploaded || uploaded.length < 3
        || !Array.from({ length: uploaded.length }, (_, index) => uploaded[index]).every(Boolean)) {
        return product.images
      }
      return uploaded
    },
    logoFor(brandSlug: string) {
      return this.logos[brandSlug] ?? null
    },
    setLogo(brandSlug: string, svg: string) {
      this.logos[brandSlug] = svg
    },
    setImages(productSlug: string, images: string[]) {
      this.images[productSlug] = images
    },
  },
})
