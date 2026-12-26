import { defineStore } from 'pinia'

export interface OrderRequestDraft {
  code: string
  createdAt: string
}

const STORAGE_KEY = 'style-order-request-drafts-v1'

function isDraft(value: unknown): value is OrderRequestDraft {
  if (typeof value !== 'object' || value === null || !('code' in value) || !('createdAt' in value)) return false
  return typeof value.code === 'string' && typeof value.createdAt === 'string'
}

function loadDrafts(): OrderRequestDraft[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    if (Array.isArray(parsed) && parsed.every(isDraft)) return parsed
    console.error('Saved order-request drafts are invalid and have been ignored.')
  } catch (error) {
    console.error('Unable to load order-request drafts from this browser.', error)
  }
  return []
}

export const useOrderRequestsStore = defineStore('orderRequests', {
  state: () => ({ drafts: loadDrafts() }),
  actions: {
    createDraft(code: string): string {
      this.drafts.unshift({ code, createdAt: new Date().toISOString() })
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.drafts))
      } catch (error) {
        this.drafts.shift()
        console.error('Unable to save the order-request draft in this browser.', error)
        throw new Error('The tracking code could not be saved in this browser.', { cause: error })
      }
      return code
    },
    findDraft(code: string): OrderRequestDraft | undefined {
      return this.drafts.find(draft => draft.code.toLocaleUpperCase() === code.trim().toLocaleUpperCase())
    },
  },
})
