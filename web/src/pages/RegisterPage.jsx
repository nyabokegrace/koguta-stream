import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2, ArrowRight, AlertCircle } from 'lucide-react'
import BrandLogo from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function RegisterPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { user, register } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true })
    }
  }, [user, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await register({ full_name: fullName.trim(), email: email.trim(), password })
      toast({ title: 'Account created', variant: 'success' })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Could not create account.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-white grid md:grid-cols-12">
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
            ATP 100–108 video revision &amp; notes.
          </p>
        </div>
      </div>

      <div className="md:col-span-6 lg:col-span-5 bg-[#FAF7F5] px-6 sm:px-12 lg:px-16 py-12 flex flex-col justify-center">
        <div className="md:hidden mb-8">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>

        <h1 className="font-serif text-3xl font-bold text-[#3E2723]">Create Account</h1>
        <p className="text-xs text-[#8D6E63] mt-1 mb-5">
          Start revising for the KSL Bar Exams.
        </p>

        {error && (
          <div className="mb-4 rounded-xl border border-red-300 bg-white px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="fullName" className="block text-xs font-semibold text-[#5D4037] mb-1">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Mercy Njoroge"
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
          </div>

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
              placeholder="you@kslstudent.ac.ke"
              className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 chars"
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-xs font-semibold text-[#5D4037] mb-1">
                Confirm
              </label>
              <input
                id="confirmPassword"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat"
                className="w-full rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2.5 text-sm text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#3E2723] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#3E2723] px-5 py-3 text-sm font-semibold text-white hover:bg-[#2B1B17] transition-colors disabled:opacity-70 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Register</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-xs text-[#8D6E63]">
          Have an account?{' '}
          <Link to="/login" className="font-semibold text-[#3E2723] underline underline-offset-4">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  )
}
