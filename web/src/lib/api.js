import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Notify AuthContext whenever the server rejects a session (e.g., signed in on another device)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const code = error.response?.data?.code
    if (error.response?.status === 401 && code === 'SESSION_CONFLICT') {
      window.dispatchEvent(
        new CustomEvent('koguta:session-conflict', {
          detail: error.response?.data?.error || 'You were signed in on another device.',
        })
      )
    }
    return Promise.reject(error)
  }
)

export default api
