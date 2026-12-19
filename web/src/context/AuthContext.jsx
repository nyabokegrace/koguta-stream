import { createContext, useContext } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import api, { resetDemoState, switchDemoRole } from '../lib/api'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const {
    data: user,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const res = await api.get('/api/auth/me')
        return res.data.user
      } catch (err) {
        if (err.response?.status === 401) {
          return null
        }
        throw err
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

  const login = async (credentials) => {
    const res = await api.post('/api/auth/login', credentials)
    queryClient.setQueryData(['auth', 'me'], res.data.user)
    queryClient.invalidateQueries()
    return res.data.user
  }

  const register = async (payload) => {
    const res = await api.post('/api/auth/register', payload)
    queryClient.setQueryData(['auth', 'me'], res.data.user)
    queryClient.invalidateQueries()
    return res.data.user
  }

  const logout = async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      queryClient.setQueryData(['auth', 'me'], null)
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
    }
  }

  const switchRole = (role) => {
    const nextUser = switchDemoRole(role)
    queryClient.setQueryData(['auth', 'me'], nextUser)
    queryClient.invalidateQueries()
    toast({
      title:
        role === 'admin'
          ? 'Switched to Admin View (Siwolo)'
          : 'Switched to Student View',
      description:
        role === 'admin'
          ? 'Upload class recordings, edit ATP units, and manage student access.'
          : `Browsing as ${nextUser?.full_name || 'Wanjiku Mwangi'}.`,
      variant: 'info',
    })
    return nextUser
  }

  const resetDemo = () => {
    const fresh = resetDemoState()
    const freshUser =
      fresh.users.find((u) => u.id === fresh.currentUserId) || null
    queryClient.setQueryData(['auth', 'me'], freshUser)
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
    queryClient.invalidateQueries()
    toast({
      title: 'Demo state reset',
      description: 'All unlocks, uploaded recordings, unit edits, and progress restored.',
      variant: 'success',
    })
  }

  return (
    <AuthContext.Provider
      value={{
        user: user || null,
        isLoading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        switchRole,
        resetDemo,
        refetchUser: refetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
