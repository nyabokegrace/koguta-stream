import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Loader2, ArrowRight, GraduationCap, ShieldCheck } from 'lucide-react'
import BrandLogo from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function LoginPage() {
  const [email, setEmail] = useState('wanjiku.mwangi@kslstudent.ac.ke')
  const [password, setPassword] = useState('KogutaDemo2026!')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { login, switchRole } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/dashboard'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = await login({ email, password })
      toast({ title: `Welcome, ${user.full_name.split(' ')[0]}`, variant: 'success' })
      navigate(user.role === 'admin' ? '/admin' : redirectTo, { replace: true })
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleQuickDemo = (role) => {
    switchRole(role)
    navigate(role === 'admin' ? '/admin' : '/dashboard', { replace: true })
  }

  return (
    <div className="min-h-screen w-full bg-white grid md:grid-cols-12">
      {/* Left Full-Height Visual Panel */}
      <div className="hidden md:block md:col-span-6 lg:col-span-7 relative bg-[#3E2723]">
        <img
          src="/images/hero-academy.jpg"
          alt="Koguta Academy"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#231714]/85 via-[#231714]/20 to-transparent p-10 flex flex-col justify-between">
          <Link to="/">
            <BrandLogo light />
          </Link>
          <p className="font-serif text-3xl font-semibold text-white leading-snug max-w-md">
            Structured KSL Bar Exam revision.
          </p>
        </div>
      </div>

      {/* Right Full-Height Form Panel */}
      <div className="md:col-span-6 lg:col-span-5 bg-[#FAF7F5] px-6 sm:px-12 lg:px-16 py-12 flex flex-col justify-center">
        <div className="md:hidden mb-8">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>

        <h1 className="font-serif text-3xl font-bold text-[#3E2723]">Sign In</h1>
        <p className="text-xs text-[#8D6E63] mt-1 mb-6">
          Access your ATP classes &amp; PDF notes.
        </p>

        {error && (
          <div className="mb-4 rounded-xl border border-[#5D4037] bg-white px-3.5 py-2.5 text-xs text-[#3E2723]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-[#5D4037] mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-[#5D4037] mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] focus:border-[#3E2723] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors disabled:opacity-70 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#EFEBE9] grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleQuickDemo('student')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EFEBE9] bg-white px-3 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFEBE9] transition-colors cursor-pointer"
          >
            <GraduationCap className="h-3.5 w-3.5 text-[#5D4037]" />
            <span>Student Demo</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDemo('admin')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EFEBE9] bg-white px-3 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFEBE9] transition-colors cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#5D4037]" />
            <span>Siwolo Admin</span>
          </button>
        </div>

        <p className="mt-6 text-xs text-[#8D6E63]">
          New here?{' '}
          <Link to="/register" className="font-semibold text-[#3E2723] underline underline-offset-4">
            Register
          </Link>
        </p>
      </div>
    </div>
  )
}
