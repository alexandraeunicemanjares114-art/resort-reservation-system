import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { AppRole, Profile, StaffPermission } from '@/types/database'
import { useTheme, type ThemePreference } from '@/features/theme/ThemeContext'

interface AuthContextValue {
  user: User | null
  session: Session | null
  profile: Profile | null
  role: AppRole | null
  staffPermissions: StaffPermission | null
  loading: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function getDashboardPathForRole(role: AppRole | null): string {
  switch (role) {
    case 'owner':
      return '/owner'
    case 'staff':
      return '/staff'
    case 'customer':
    default:
      return '/customer'
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [role, setRole] = useState<AppRole | null>(null)
  const [staffPermissions, setStaffPermissions] = useState<StaffPermission | null>(null)
  const [loading, setLoading] = useState(true)
  const { setTheme } = useTheme()

  const loadUserContext = useCallback(
    async (authUser: User | null) => {
      if (!authUser || !isSupabaseConfigured) {
        setProfile(null)
        setRole(null)
        setStaffPermissions(null)
        setLoading(false)
        return
      }

      try {
        const [{ data: profileData }, { data: roleData }] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
          supabase.from('user_roles').select('role').eq('user_id', authUser.id).maybeSingle(),
        ])

        const typedProfile = (profileData as Profile | null) ?? null
        const resolvedRole = (roleData?.role as AppRole | undefined) ?? 'customer'

        setProfile(typedProfile)
        setRole(resolvedRole)

        if (typedProfile?.theme_preference) {
          const pref = typedProfile.theme_preference as ThemePreference
          if (pref === 'light' || pref === 'dark' || pref === 'system') {
            setTheme(pref)
          }
        }

        if (resolvedRole === 'staff') {
          const { data: permData } = await supabase
            .from('staff_permissions')
            .select('*')
            .eq('staff_user_id', authUser.id)
            .maybeSingle()
          setStaffPermissions((permData as StaffPermission | null) ?? null)
        } else {
          setStaffPermissions(null)
        }
      } catch (err) {
        console.error('Failed to load user context:', err)
      } finally {
        setLoading(false)
      }
    },
    [setTheme]
  )

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setUser(data.session?.user ?? null)
      loadUserContext(data.session?.user ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setLoading(true)
      loadUserContext(nextSession?.user ?? null)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadUserContext])

  const refreshProfile = useCallback(async () => {
    await loadUserContext(user)
  }, [loadUserContext, user])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setUser(null)
    setSession(null)
    setProfile(null)
    setRole(null)
    setStaffPermissions(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      session,
      profile,
      role,
      staffPermissions,
      loading,
      refreshProfile,
      signOut,
    }),
    [user, session, profile, role, staffPermissions, loading, refreshProfile, signOut]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
