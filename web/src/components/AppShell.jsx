import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ShieldCheck,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Home,
  Award,
} from 'lucide-react'
import BrandLogo from './BrandLogo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(false)
  const { user, isAdmin, logout } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    toast({ title: 'Signed out', variant: 'info' })
    navigate('/login')
  }

  const navItems = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, end: true },
    { label: 'Hall of Fame', to: '/hall-of-fame', icon: Award, end: true },
    ...(isAdmin
      ? [{ label: 'Admin', to: '/admin', icon: ShieldCheck, end: false }]
      : []),
    { label: 'Home', to: '/', icon: Home, end: true },
  ]

  const initials = (user?.full_name || 'K')
    .replace(/^Adv\.\s*/i, '')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="min-h-screen bg-[#FAF7F5] text-[#2B1B17] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-white border-r border-[#EFEBE9] transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[4.75rem]' : 'w-60'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#EFEBE9]">
          <Link to="/dashboard" className="overflow-hidden">
            <BrandLogo compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="p-1.5 rounded-lg text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-[#3E2723] text-white shadow-xs'
                      : item.to === '/hall-of-fame'
                      ? 'bg-[#FAF7F5] border border-[#C59B6D]/60 text-[#3E2723] hover:bg-[#EFEBE9]'
                      : 'text-[#5D4037] hover:bg-[#FAF7F5] hover:text-[#3E2723]'
                  } ${collapsed ? 'justify-center px-2' : ''}`
                }
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            )
          })}
        </nav>

        {/* Compact Sidebar Footer */}
        <div className="p-3 border-t border-[#EFEBE9] space-y-1.5">
          <div
            className={`flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-[#FAF7F5] ${
              collapsed ? 'justify-center px-1' : ''
            }`}
          >
            <div className="h-8 w-8 shrink-0 rounded-full bg-[#3E2723] text-white flex items-center justify-center font-mono text-[11px] font-semibold">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#3E2723] truncate">
                  {user?.full_name}
                </p>
                <p className="text-[11px] text-[#8D6E63] truncate">
                  {isAdmin ? 'Admin' : 'Student'}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-medium text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EFEBE9]">
          <div className="w-full px-4 h-13 flex items-center justify-between gap-2">
            <Link to="/dashboard">
              <BrandLogo compact />
            </Link>
            <div className="flex items-center gap-2">
              <Link
                to="/hall-of-fame"
                className="inline-flex items-center gap-1 rounded-full border border-[#C59B6D] bg-[#FAF7F5] px-3 py-1 text-[11px] font-bold text-[#3E2723]"
              >
                <Award className="h-3.5 w-3.5 text-[#C59B6D]" />
                <span>Hall of Fame</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EFEBE9] bg-[#FAF7F5] px-3 py-1 text-[11px] font-semibold text-[#5D4037] hover:text-[#3E2723] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 min-w-0 pb-20 md:pb-10">{children}</main>

        {/* Minimal Footer */}
        <footer className="hidden md:block border-t border-[#EFEBE9]/80">
          <div className="w-full px-5 sm:px-8 lg:px-10 py-4 flex items-center justify-between text-xs text-[#8D6E63]">
            <span className="font-serif font-semibold text-[#3E2723]">Koguta Academy</span>
            <span>Kenya School of Law &bull; ATP 100–108</span>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#EFEBE9] px-2 py-1.5 flex items-center justify-around">
        <NavLink
          to="/dashboard"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-[11px] font-medium ${
              isActive ? 'text-[#3E2723] font-semibold' : 'text-[#8D6E63]'
            }`
          }
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>Dashboard</span>
        </NavLink>

        <NavLink
          to="/hall-of-fame"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-[11px] font-medium ${
              isActive ? 'text-[#3E2723] font-semibold' : 'text-[#8D6E63]'
            }`
          }
        >
          <Award className="h-5 w-5" />
          <span>Hall of Fame</span>
        </NavLink>

        {isAdmin && (
          <NavLink
            to="/admin"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-[11px] font-medium ${
                isActive ? 'text-[#3E2723] font-semibold' : 'text-[#8D6E63]'
              }`
            }
          >
            <ShieldCheck className="h-5 w-5" />
            <span>Admin</span>
          </NavLink>
        )}

        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-[11px] font-medium ${
              isActive ? 'text-[#3E2723] font-semibold' : 'text-[#8D6E63]'
            }`
          }
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </NavLink>
      </nav>
    </div>
  )
}
