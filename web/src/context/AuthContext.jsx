import { createContext, useContext, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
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
    staleTime: 2 * 60 * 1000,
  })

  useEffect(() => {
    const handleSessionConflict = (event) => {
      queryClient.setQueryData(['auth', 'me'], null)
      queryClient.removeQueries({ queryKey: ['units'] })
      toast({
        title: 'Signed out automatically',
        description:
          event.detail ||
          'Your account was opened on another device. Only one active device is permitted at a time.',
        variant: 'error',
        duration: 7000,
      })
    }

    window.addEventListener('koguta:session-conflict', handleSessionConflict)
    return () => {
      window.removeEventListener('koguta:session-conflict', handleSessionConflict)
    }
  }, [queryClient, toast])

  const login = async (credentials) => {
    const res = await api.post('/api/auth/login', credentials)
    queryClient.setQueryData(['auth', 'me'], res.data.user)
    queryClient.invalidateQueries({ queryKey: ['units'] })
    return res.data.user
  }

  const register = async (payload) => {
    const res = await api.post('/api/auth/register', payload)
    queryClient.setQueryData(['auth', 'me'], res.data.user)
    queryClient.invalidateQueries({ queryKey: ['units'] })
    return res.data.user
  }

  const logout = async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      queryClient.setQueryData(['auth', 'me'], null)
      queryClient.clear()
    }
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
