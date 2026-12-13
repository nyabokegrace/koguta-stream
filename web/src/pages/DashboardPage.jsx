import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Play, Lock, ArrowRight } from 'lucide-react'
import AppShell from '../components/AppShell'
import MpesaCheckoutModal from '../components/MpesaCheckoutModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../lib/api'

export default function DashboardPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const [filter, setFilter] = useState('all') // 'all' | 'enrolled' | 'available'
  const [search, setSearch] = useState('')
  const [checkoutUnit, setCheckoutUnit] = useState(null)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['units'],
    queryFn: async () => {
      const res = await api.get('/api/units')
      return res.data
    },
  })

  // Verify Paystack return redirect
  useEffect(() => {
    const paymentState = searchParams.get('payment')
    const reference = searchParams.get('reference') || searchParams.get('trxref')
    if (paymentState === 'verify' && reference) {
      ;(async () => {
        try {
          const res = await api.get(`/api/payments/verify/${encodeURIComponent(reference)}`)
          if (res.data.status === 'success') {
            toast({
              title: 'Unit unlocked',
              description: 'Payment confirmed.',
              variant: 'success',
            })
            queryClient.invalidateQueries({ queryKey: ['units'] })
          } else {
            toast({
              title: 'Payment pending',
              description: 'Refresh shortly once M-PESA confirms.',
              variant: 'info',
            })
          }
        } catch (err) {
          toast({
            title: 'Verification pending',
            description: err.response?.data?.error || 'Refresh in a moment.',
            variant: 'error',
          })
        } finally {
          searchParams.delete('payment')
          searchParams.delete('reference')
          searchParams.delete('trxref')
          setSearchParams(searchParams, { replace: true })
        }
      })()
    }
  }, [searchParams, setSearchParams, queryClient, toast])

  const units = data?.units || []
  const continueWatching = data?.continue_watching || null

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return units.filter((u) => {
      const matches =
        !q ||
        u.code.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q)
      if (!matches) return false
      if (filter === 'enrolled') return u.is_enrolled
      if (filter === 'available') return !u.is_enrolled
      return true
    })
  }, [units, search, filter])

  const enrolledUnits = useMemo(
    () => filteredUnits.filter((u) => u.is_enrolled),
    [filteredUnits]
  )
  const availableUnits = useMemo(
    () => filteredUnits.filter((u) => !u.is_enrolled),
    [filteredUnits]
  )

  const firstName = (user?.full_name || 'Student').split(' ')[0]

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-7">
        {/* Clean Header + Filter + Search */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EFEBE9]">
          <div>
            <h1 className="text-2xl font-bold text-[#3E2723] tracking-tight">
              Hi, {firstName}
            </h1>
            <p className="text-xs text-[#8D6E63] mt-0.5">
              KSL ATP Units
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="inline-flex rounded-lg border border-[#D7CCC8] bg-white p-0.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'enrolled', label: 'My Units' },
                { id: 'available', label: 'Available' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#4E342E] text-white'
                      : 'text-[#6D4C41] hover:text-[#3E2723]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-52">
              <Search className="h-3.5 w-3.5 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search units..."
                className="w-full rounded-lg border border-[#D7CCC8] bg-white pl-8.5 pr-3 py-1.5 text-xs text-[#2B1B17] placeholder:text-[#8D6E63] focus:border-[#4E342E] focus:outline-none"
              />
            </div>
          </div>
        </header>

        {/* Compact Continue Watching Bar */}
        {continueWatching && (
          <section className="rounded-xl bg-[#4E342E] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-semibold shrink-0">
                {continueWatching.unit_code}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {continueWatching.lesson_title}
                </p>
                <p className="text-[11px] text-[#D7CCC8] truncate">
                  Continue watching &bull; {continueWatching.unit_title}
                </p>
              </div>
            </div>

            <Link
              to={`/units/${continueWatching.unit_id}?lesson=${continueWatching.lesson_id}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFEBE9] transition-colors shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-[#3E2723]" />
              <span>Resume</span>
            </Link>
          </section>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 rounded-xl border border-[#EFEBE9] bg-white p-5 animate-pulse space-y-3"
              >
                <div className="h-5 w-16 rounded bg-[#EFEBE9]" />
                <div className="h-4 w-3/4 rounded bg-[#EFEBE9]" />
                <div className="h-8 w-full rounded bg-[#EFEBE9] mt-4" />
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {isError && (
          <div className="rounded-xl border border-[#D7CCC8] bg-white p-6 text-center space-y-3">
            <p className="text-sm font-medium text-[#3E2723]">
              Could not load units.
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-lg bg-[#4E342E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3E2723]"
            >
              Retry
            </button>
          </div>
        )}

        {/* Enrolled Units */}
        {!isLoading && !isError && (filter === 'all' || filter === 'enrolled') && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#4E342E]">
                My Units ({enrolledUnits.length})
              </h2>
            </div>

            {enrolledUnits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D7CCC8] p-6 text-center text-xs text-[#8D6E63]">
                {search ? 'No matching enrolled units.' : 'No enrolled units yet.'}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {enrolledUnits.map((unit) => {
                  const pct =
                    unit.lesson_count > 0
                      ? Math.round((unit.completed_lessons / unit.lesson_count) * 100)
                      : 0
                  return (
                    <div
                      key={unit.id}
                      className="rounded-xl bg-white border border-[#D7CCC8] p-5 hover:border-[#4E342E] transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-[#4E342E] px-2 py-0.5 text-xs font-semibold text-white">
                            {unit.code}
                          </span>
                          {unit.expires_at && (
                            <span className="text-[11px] text-[#8D6E63]">
                              Till{' '}
                              {new Date(unit.expires_at).toLocaleDateString('en-KE', {
                                day: 'numeric',
                                month: 'short',
                              })}
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-[#3E2723] leading-snug">
                          {unit.title}
                        </h3>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-[#6D4C41]">
                            <span>
                              {unit.completed_lessons}/{unit.lesson_count} lessons
                            </span>
                            <span className="font-semibold text-[#3E2723]">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#EFEBE9] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#6D4C41]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <Link
                        to={`/units/${unit.id}`}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4E342E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3E2723] transition-colors"
                      >
                        <Play className="h-3.5 w-3.5 fill-white" />
                        <span>Resume Class</span>
                      </Link>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* Available Units */}
        {!isLoading && !isError && (filter === 'all' || filter === 'available') && (
          <section className="space-y-3.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#6D4C41]">
              Available ({availableUnits.length})
            </h2>

            {availableUnits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D7CCC8] p-6 text-center text-xs text-[#8D6E63]">
                {search ? 'No matching units.' : 'All units unlocked.'}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {availableUnits.map((unit) => (
                  <div
                    key={unit.id}
                    className="rounded-xl bg-white border border-[#D7CCC8] p-5 hover:border-[#4E342E] transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#D7CCC8] px-2 py-0.5 text-xs font-semibold text-[#4E342E]">
                          <Lock className="h-3 w-3" />
                          {unit.code}
                        </span>
                        <span className="text-sm font-bold text-[#3E2723]">
                          KES {Number(unit.price_kes).toLocaleString()}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-[#3E2723] leading-snug">
                        {unit.title}
                      </h3>

                      <p className="text-xs text-[#8D6E63]">
                        {unit.lesson_count}{' '}
                        {unit.lesson_count === 1 ? 'lesson' : 'lessons'} &bull;{' '}
                        {unit.access_duration_days || 180} days
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setCheckoutUnit(unit)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#4E342E] bg-white px-3.5 py-2 text-xs font-semibold text-[#4E342E] hover:bg-[#4E342E] hover:text-white transition-colors cursor-pointer"
                    >
                      <span>Unlock via M-PESA</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <MpesaCheckoutModal
        unit={checkoutUnit}
        onClose={() => setCheckoutUnit(null)}
      />
    </AppShell>
  )
}
