import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { NAV } from '../data.js'
import { Icon, Avatar } from './ui.jsx'
export default function Layout({ ctx }) {
  const { pathname } = useLocation()
  const current = NAV.find((n) => (n[0] === '/' ? pathname === '/' : pathname.startsWith(n[0])))
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><span>7</span>CodeArena<small>Recruiter</small></div>
        <nav aria-label="Main">
          {NAV.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className="nav"><Icon name={icon} />{label}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="top">
          <label className="search"><Icon name="search" /><input type="search" placeholder="Search candidates, jobs, assessments" aria-label="Search" /></label>
          <div className="row"><span className="muted hide-s">{current?.[1]}</span><Avatar name="Recruiter HR" /></div>
        </header>
        <main className="content"><Outlet context={ctx} /></main>
      </div>
    </div>
  )
}
