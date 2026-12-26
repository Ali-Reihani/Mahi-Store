import { defineStore } from 'pinia'
import { products } from '../data/products'
import type { Product } from '../types/product'

export interface CartItem {
  id: string
  productSlug: string
  quantity: number
  size: string
  color: string
}

export interface CartLine extends CartItem {
  product: Product
}

const STORAGE_KEY = 'style-cart-v1'

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== 'object' || value === null) return false
  if (!('id' in value) || !('productSlug' in value) || !('quantity' in value) || !('size' in value) || !('color' in value)) return false

  return typeof value.id === 'string'
    && typeof value.productSlug === 'string'
    && Number.isInteger(value.quantity)
    && Number(value.quantity) > 0
    && typeof value.size === 'string'
    && typeof value.color === 'string'
    && products.some(product => product.slug === value.productSlug)
}

function loadCart(): { items: CartItem[]; storageError: boolean } {
  let saved: string | null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
  } catch (error) {
    console.error('Unable to read the saved cart from local storage.', error)
    return { items: [], storageError: true }
  }

  if (!saved) return { items: [], storageError: false }

  try {
    const parsed: unknown = JSON.parse(saved)
    if (Array.isArray(parsed) && parsed.every(isCartItem)) {
      return { items: parsed, storageError: false }
    }

    console.error('Saved cart data is invalid and has been ignored.')
    return { items: [], storageError: true }
  } catch (error) {
    console.error('Unable to parse the saved cart from local storage.', error)
    return { items: [], storageError: true }
  }
}

export const useCartStore = defineStore('cart', {
  state: () => loadCart(),
  getters: {
    lines: state => state.items.flatMap(item => {
      const product = products.find(entry => entry.slug === item.productSlug)
      return product ? [{ ...item, product }] : []
    }),
    itemCount: state => state.items.reduce((count, item) => count + item.quantity, 0),
    subtotal(): number {
      return this.lines.reduce((total, item) => total + item.product.price * item.quantity, 0)
    },
  },
  actions: {
    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items))
        this.storageError = false
      } catch (error) {
        console.error('Unable to save the cart to local storage.', error)
        this.storageError = true
      }
    },
    addProduct(product: Product, size: string, color: string): boolean {
      if (!products.some(entry => entry.slug === product.slug)
        || !product.colors.includes(color)
        || (product.sizes.length > 0 && !product.sizes.includes(size))
        || product.unavailableSizes?.includes(size)
        || (product.sizes.length === 0 && size !== 'one-size')) return false

      const id = `${product.slug}:${size}:${color}`
      const existing = this.items.find(item => item.id === id)
      if (existing) {
        existing.quantity = Math.min(existing.quantity + 1, 99)
      } else {
        this.items.push({ id, productSlug: product.slug, quantity: 1, size, color })
      }

      this.persist()
      return true
    },
    setQuantity(id: string, quantity: number) {
      const item = this.items.find(entry => entry.id === id)
      if (!item || !Number.isInteger(quantity)) return

      item.quantity = Math.max(1, Math.min(quantity, 99))
      this.persist()
    },
    removeProduct(id: string) {
      this.items = this.items.filter(item => item.id !== id)
      this.persist()
    },
    clear() {
      this.items = []
      this.persist()
    },
    restoreItem(item: CartItem) {
      if (!products.some(product => product.slug === item.productSlug)) return

      const existing = this.items.find(entry => entry.id === item.id)
      if (existing) {
        existing.quantity = Math.min(existing.quantity + item.quantity, 99)
      } else {
        this.items.push({ ...item })
      }

      this.persist()
    },
  },
})
