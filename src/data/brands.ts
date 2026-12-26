import type { BrandTier } from '../types/product'

export interface Brand {
  slug: string
  name: string
  tier: BrandTier
  website: string
  logoSvg: string | null
  logoPath: string
}

export const brands: Brand[] = [
  { slug: 'zara', name: 'ZARA', tier: 'mid', website: 'https://www.zara.com', logoSvg: null, logoPath: '/images/brands/zara.png' },
  { slug: 'lc-waikiki', name: 'LC Waikiki', tier: 'budget', website: 'https://www.lcwaikiki.com', logoSvg: null, logoPath: '/images/brands/lc-waikiki.png' },
  { slug: 'mango', name: 'MANGO', tier: 'mid', website: 'https://shop.mango.com', logoSvg: null, logoPath: '/images/brands/mango.png' },
  { slug: 'h-and-m', name: 'H&M', tier: 'budget', website: 'https://www2.hm.com', logoSvg: null, logoPath: '/images/brands/h-and-m.png' },
  { slug: 'mavi', name: 'Mavi', tier: 'mid', website: 'https://www.mavi.com', logoSvg: null, logoPath: '/images/brands/mavi.png' },
  { slug: 'cos', name: 'COS', tier: 'premium', website: 'https://www.cos.com', logoSvg: null, logoPath: '/images/brands/cos.jpg' },
  { slug: 'massimo-dutti', name: 'Massimo Dutti', tier: 'premium', website: 'https://www.massimodutti.com', logoSvg: null, logoPath: '/images/brands/massimo-dutti.png' },
]
