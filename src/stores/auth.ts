import { defineStore } from 'pinia'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../services/supabase'
import { resolveAuthIdentity } from '../utils/authIdentity'
import { useLocaleStore } from './locale'
import { isLocalePreference } from '../utils/localePreference'

function authErrorDetails(reason: unknown) {
  if (typeof reason !== 'object' || reason === null) return { code: '', message: '' }
  const code = 'code' in reason && typeof reason.code === 'string' ? reason.code : ''
  const message = 'message' in reason && typeof reason.message === 'string' ? reason.message : ''
  return { code, message: message.toLowerCase() }
}

function isDuplicateAuthError(reason: unknown) {
  const { code, message } = authErrorDetails(reason)
  return ['user_already_exists', 'email_exists'].includes(code)
    || /user already registered|already exists/.test(message)
}

function isInvalidCredentialsError(reason: unknown) {
  const { code, message } = authErrorDetails(reason)
  return ['invalid_credentials', 'invalid_grant'].includes(code)
    || /invalid login credentials|invalid email or password/.test(message)
}

function isWeakPasswordError(reason: unknown) {
  const { code, message } = authErrorDetails(reason)
  return code === 'weak_password' || /password.*(too short|at least|minimum)/.test(message)
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
    isAdmin: false,
    isStaff: false,
    isBlocked: false,
    isConfigured: !!supabase,
    initialized: false,
    loading: false,
    error: '',
  }),
  getters: {
    isAdminOrStaff: state => state.isAdmin || state.isStaff,
  },
  actions: {
    async loadRole(user: User | null) {
      this.user = user
      this.isAdmin = false
      this.isStaff = false
      this.isBlocked = false
      this.error = ''
      if (!user || !supabase) return
      const [{ data, error }, profile] = await Promise.all([
        supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
        supabase.from('profiles').select('is_blocked, language').eq('id', user.id).maybeSingle(),
      ])
      if (error || profile.error) {
        this.error = 'authUnavailable'
        console.error('Unable to verify the signed-in user.', error ?? profile.error)
        throw error ?? profile.error
      }
      this.isBlocked = profile.data?.is_blocked === true
      if (isLocalePreference(profile.data?.language)) {
        useLocaleStore().applyProfileLocale(profile.data.language)
      }
      if (this.isBlocked) {
        await supabase.auth.signOut()
        this.user = null
        this.error = 'accountBlocked'
        throw new Error('accountBlocked')
      }
      this.isAdmin = data?.role === 'admin'
      this.isStaff = data?.role === 'staff'
    },
    async initialize() {
      if (this.initialized || this.loading) return
      this.loading = true
      if (!supabase) {
        this.initialized = true
        this.loading = false
        return
      }
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        await this.loadRole(data.session?.user ?? null)
        supabase.auth.onAuthStateChange((_event, session) => {
          void this.loadRole(session?.user ?? null).catch(error => {
            console.error('Unable to refresh the signed-in user role.', error)
          })
        })
        this.initialized = true
      } catch (error) {
        this.error = 'authUnavailable'
        throw error
      } finally {
        this.loading = false
      }
    },
    async signIn(identity: string, password: string) {
      if (!supabase) throw new Error('authUnavailable')
      const parsedIdentity = resolveAuthIdentity(identity)
      if (!parsedIdentity) throw new Error('invalidPhone')
      const result = await supabase.auth.signInWithPassword({ email: parsedIdentity.email, password })
      if (result.error) {
        if (parsedIdentity.kind === 'phone' && isInvalidCredentialsError(result.error)) {
          throw new Error('wrongPhoneOrPassword')
        }
        throw result.error
      }
      await this.loadRole(result.data.user)
    },
    async signUp(identity: string, password: string, fullName: string): Promise<'email' | null> {
      if (!supabase) throw new Error('authUnavailable')
      const parsedIdentity = resolveAuthIdentity(identity)
      if (!parsedIdentity) throw new Error('invalidPhone')
      const metadata = parsedIdentity.kind === 'phone'
        ? { phone: parsedIdentity.phone, full_name: fullName.trim() }
        : { full_name: fullName.trim() }
      const result = await supabase.auth.signUp({
        email: parsedIdentity.email,
        password,
        options: { data: metadata },
      })
      if (result.error) {
        if (isWeakPasswordError(result.error)) throw new Error('passwordTooShort')
        if (parsedIdentity.kind === 'phone' && isDuplicateAuthError(result.error)) {
          throw new Error('phoneAlreadyRegistered')
        }
        throw result.error
      }
      if (parsedIdentity.kind === 'phone' && result.data.user?.identities?.length === 0) {
        throw new Error('phoneAlreadyRegistered')
      }
      if (parsedIdentity.kind === 'phone' && !result.data.session) {
        throw new Error('phoneEmailConfirmationRequired')
      }
      if (result.data.session) await this.loadRole(result.data.user)
      return result.data.session ? null : 'email'
    },
    async requestPasswordReset(identity: string) {
      if (!supabase) throw new Error('authUnavailable')
      const parsedIdentity = resolveAuthIdentity(identity)
      if (!parsedIdentity) throw new Error('invalidPhone')
      if (parsedIdentity.kind === 'phone') throw new Error('phonePasswordRecoverySupport')
      const { error } = await supabase.auth.resetPasswordForEmail(parsedIdentity.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (error) throw error
    },
    async updatePassword(password: string) {
      if (!supabase) throw new Error('authUnavailable')
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
    },
    async signOut() {
      if (!supabase) return
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      this.user = null
      this.isAdmin = false
      this.isStaff = false
      this.isBlocked = false
    },
  },
})
