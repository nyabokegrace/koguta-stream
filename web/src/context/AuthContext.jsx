import { createContext, useContext, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import api, { setSessionConflictHandler } from '../lib/api'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [sessionNotice, setSessionNotice] = useState('')

  useEffect(() => {
    setSessionConflictHandler((message) => {
      const notice =
        message || 'Your account was signed in on another device. Please sign in again.'
      setSessionNotice(notice)
      queryClient.setQueryData(['auth', 'me'], null)
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
      toast({
        title: 'Signed out on this device',
        description: notice,
        variant: 'error',
      })
    })
    return () => setSessionConflictHandler(null)
  }, [queryClient, toast])

  const {
    data: user,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const res = await api.get('/api/auth/me')
        return res.data.user || null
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
    setSessionNotice('')
    queryClient.setQueryData(['auth', 'me'], res.data.user)
    queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
    return res.data.user
  }

  const register = async (payload) => {
    const res = await api.post('/api/auth/register', payload)
    setSessionNotice('')
    queryClient.setQueryData(['auth', 'me'], res.data.user)
    queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
    return res.data.user
  }

  const logout = async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      setSessionNotice('')
      queryClient.setQueryData(['auth', 'me'], null)
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user: user || null,
        isLoading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(''),
        login,
        register,
        logout,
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
