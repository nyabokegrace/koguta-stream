import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ShieldCheck,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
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
    ...(isAdmin
      ? [{ label: 'Admin', to: '/admin', icon: ShieldCheck, end: false }]
      : []),
  ]

  const initials = (user?.full_name || 'K')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="min-h-screen bg-white flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-white border-r border-[#EFEBE9] transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-18' : 'w-56'
        }`}
      >
        <div className="h-15 px-4 flex items-center justify-between border-b border-[#EFEBE9]">
          <Link to="/dashboard" className="overflow-hidden">
            <BrandLogo compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="p-1.5 rounded-lg text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] transition-colors cursor-pointer"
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
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#4E342E] text-white'
                      : 'text-[#5D4037] hover:bg-[#EFEBE9] hover:text-[#3E2723]'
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

        <div className="p-3 border-t border-[#EFEBE9] space-y-2">
          <div
            className={`flex items-center gap-2.5 px-1.5 py-1 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="h-8 w-8 shrink-0 rounded-full bg-[#4E342E] text-white flex items-center justify-center text-xs font-semibold">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#3E2723] truncate">
                  {user?.full_name}
                </p>
                <p className="text-[11px] text-[#8D6E63] truncate">
                  {user?.email}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#6D4C41] hover:text-[#3E2723] hover:bg-[#EFEBE9] transition-colors cursor-pointer ${
              collapsed ? 'justify-center px-2' : ''
            }`}
            title="Log out"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Log Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 bg-white border-b border-[#EFEBE9] flex items-center justify-between">
        <Link to="/dashboard">
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#5D4037] hover:bg-[#EFEBE9]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Log Out</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 bg-white pb-20 md:pb-10">{children}</main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#EFEBE9] px-2 py-1.5 flex items-center justify-around">
        <NavLink
          to="/dashboard"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-[11px] font-medium ${
              isActive ? 'text-[#4E342E] font-semibold' : 'text-[#8D6E63]'
            }`
          }
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>Dashboard</span>
        </NavLink>

        {isAdmin && (
          <NavLink
            to="/admin"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-[11px] font-medium ${
                isActive ? 'text-[#4E342E] font-semibold' : 'text-[#8D6E63]'
              }`
            }
          >
            <ShieldCheck className="h-5 w-5" />
            <span>Admin</span>
          </NavLink>
        )}
      </nav>
    </div>
  )
}
