import { NavLink, Outlet } from 'react-router-dom'
import { CalendarDays, FolderOpen, LayoutDashboard, LogOut, UsersRound } from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import BrandMark from './BrandMark.jsx'

const ROLE_NAV_ITEMS = {
  parent: [
    { to: '/parent', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/parent/specialists', label: 'Specialists', icon: UsersRound },
    { to: '/parent/documents', label: 'Documents', icon: FolderOpen },
  ],
  specialist: [{ to: '/specialist', label: 'My children', icon: UsersRound }],
  child: [{ to: '/child', label: 'My week', icon: CalendarDays }],
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const role = user.role[0].toUpperCase() + user.role.slice(1)
  const initials = user.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('')

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-content">
          <BrandMark />
          <nav className="nav-links" aria-label="Main navigation">
            {ROLE_NAV_ITEMS[user.role].map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end className="nav-link">
                <Icon size={18} /> {label}
              </NavLink>
            ))}
          </nav>
          <div className="account">
            <span className="avatar" aria-hidden="true">{initials}</span>
            <span className="account-name">{user.name} ({role})</span>
            <button type="button" className="logout" onClick={logout} aria-label="Log out" title="Log out">
              <LogOut size={18} /><span>Log out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  )
}
