import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import { useApp } from '../../context/AppContext'
import { useAuth, ROLES, roleAtLeast } from '../../context/AuthContext'
import { FEATURES } from '../../config/features'
import { getPendingOnboardingCount, signerGetCounts, supportTicketsSummary } from '../../services/api'
import CommandPalette, { useCommandPalette } from '../ui/CommandPalette'
import { BraiLogo } from './PublicNavbar'

/* ─────────────────────────────────────────────
   Nav structure — REAL ITEMS ONLY
   "Coming Soon" placeholders removed for a calmer sidebar.
───────────────────────────────────────────── */
const NAV_SECTIONS = [
  {
    section: null,
    links: [
      {
        to: '/dashboard', end: true, label: 'Dashboard', signer: true,
        icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
      },
      {
        // Documents other people sent to MY email for signature (any org) — not feature-gated.
        to: '/my-documents', label: 'My signatures', signaturesBadge: true, signer: true,
        icon: 'M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z',
      },
    ],
  },
  {
    section: 'Documents',
    links: [
      {
        to: '/templates', label: 'PDF Templates',
        feature: FEATURES.PDF_TEMPLATES,
        icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
      },
      {
        to: '/bulk-pdf', label: 'Bulk PDF',
        feature: FEATURES.PDF_TEMPLATES,
        icon: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2zM9 13h6M9 17h6M9 9h1',
      },
      {
        to: '/email-templates', label: 'Email Templates',
        feature: FEATURES.EMAIL_TEMPLATES,
        icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
      },
      {
        to: '/bulk-email', label: 'Bulk Email',
        feature: FEATURES.EMAIL_TEMPLATES,
        icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2zM8 12h8M8 16h4',
      },
      {
        to: '/esign', end: true, label: 'E-Sign',
        feature: FEATURES.E_SIGN,
        icon: 'M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z',
      },
      {
        to: '/files', end: true, label: 'Files',
        feature: FEATURES.FILE_STORAGE,
        icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z',
      },
      // {
      //   to: '/generate', label: 'Generate PDF',
      //   feature: FEATURES.PDF_TEMPLATES,
      //   icon: 'M12 10v6m0 0l-3-3m3 3l3-3M3 15v4a2 2 0 002 2h14a2 2 0 002-2v-4M7 10l5-7 5 7',
      // },
    ],
  },
  {
    section: 'Admin',
    minRole: ROLES.ADMIN,
    links: [
      {
        to: '/organizations', label: 'Organizations',
        minRole: ROLES.PLATFORM_ADMIN,
        icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
      },
      {
        to: '/onboarding-requests', label: 'Onboarding',
        minRole: ROLES.PLATFORM_ADMIN,
        pendingBadge: true,
        icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 8h6m-6 4h3',
      },
      {
        to: '/invoicing', label: 'Invoicing',
        minRole: ROLES.PLATFORM_ADMIN,
        icon: 'M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z',
      },
      {
        to: '/traffic', label: 'Traffic & locations',
        minRole: ROLES.PLATFORM_ADMIN,
        icon: 'M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      },
      {
        to: '/support-tickets', label: 'Support tickets',
        minRole: ROLES.PLATFORM_ADMIN,
        ticketsBadge: true,
        icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z',
      },
      {
        to: '/users', label: 'Users',
        minRole: ROLES.ADMIN,
        icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
      },
      {
        to: '/email-activity', label: 'Email Activity',
        minRole: ROLES.ORG_ADMIN,
        icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
      },
      {
        to: '/sessions', label: 'Sessions',
        icon: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
      },
      {
        to: '/shared-templates', label: 'Shared with us',
        icon: 'M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z',
      },
      {
        to: '/usage', label: 'Usage', minRole: ROLES.ORG_ADMIN,
        icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
      },
    ],
  },
  {
    section: 'Settings',
    links: [
      {
        to: '/settings/platform', label: 'Platform Settings',
        minRole: ROLES.PLATFORM_ADMIN,
        icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
      },
      {
        to: '/settings/org-settings', label: 'Organization',
        minRole: ROLES.ORG_ADMIN,   // every org-settings API is Org Admin+ (Admins got 403s on load and save)
        icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01',
      },
      {
        to: '/settings/billing', label: 'Plan & Billing',
        minRole: ROLES.ORG_ADMIN,
        icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
      },
      {
        to: '/settings/api-keys', label: 'API Keys',
        minRole: ROLES.ORG_ADMIN,
        icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z',
      },
      {
        to: '/settings/webhooks', label: 'Webhooks',
        minRole: ROLES.ORG_ADMIN,
        icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
      },
      {
        to: '/settings/placeholders', label: 'Global Placeholders',
        minRole: ROLES.ADMIN,
        icon: 'M7 20l4-16m2 16l4-16M6 9h14M4 15h14',
      },
      {
        to: '/api-docs', label: 'API Docs',
        minRole: ROLES.ADMIN,
        icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
      },
      {
        to: '/audit-log', label: 'Audit Log',
        icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01',
      },
    ],
  },
]

/* ── Icon helper ── */
function Icon({ d, className = 'w-[18px] h-[18px]' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d}/>
    </svg>
  )
}

/* ── Tooltip wrapper (shown when sidebar is collapsed) ── */
function Tip({ label, children }) {
  return (
    <div className="relative group/tip">
      {children}
      <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3
                       whitespace-nowrap rounded-chip px-2.5 py-1.5 text-xs font-semibold
                       bg-ink text-white shadow-float
                       opacity-0 group-hover/tip:opacity-100
                       transition-opacity duration-150 z-[100]">
        {label}
      </span>
    </div>
  )
}

export default function Sidebar() {
  const { collapsed, setCollapsed } = useApp()
  const { user, hasFeature, isSigner } = useAuth()
  const navigate = useNavigate()
  const [pendingOnboarding, setPendingOnboarding] = useState(0)
  const [openTickets, setOpenTickets] = useState(0)
  const [pendingSignatures, setPendingSignatures] = useState(0)
  const { pathname } = useLocation()
  const palette = useCommandPalette()

  // Poll pending onboarding count for PLATFORM_ADMIN
  useEffect(() => {
    if (user?.role !== ROLES.PLATFORM_ADMIN) return
    const fetch = () =>
      getPendingOnboardingCount()
        .then(d => setPendingOnboarding(d.count ?? 0))
        .catch(() => {})
    fetch()
    const interval = setInterval(fetch, 60_000)
    return () => clearInterval(interval)
  }, [user?.role])

  // Open support tickets (new / reopened errors) for PLATFORM_ADMIN.
  useEffect(() => {
    if (user?.role !== ROLES.PLATFORM_ADMIN) return
    let cancelled = false
    const fetch = () =>
      supportTicketsSummary()
        .then(d => { if (!cancelled) setOpenTickets(Number(d?.counts?.OPEN) || 0) })
        .catch(() => {})
    fetch()
    const interval = setInterval(fetch, 60_000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [user?.role])

  // Documents awaiting MY signature — refreshed every minute and on navigation
  // (e.g. coming back from signing).
  // A 403 means "confirm your email first" (admin-set password) — stop asking until the user
  // verifies (VerifyEmailCard fires 'braify:email-verified') or a different user signs in.
  const countsBlocked = useRef(false)
  const [verifiedTick, setVerifiedTick] = useState(0)
  useEffect(() => { countsBlocked.current = false }, [user?.id])
  useEffect(() => {
    const onVerified = () => { countsBlocked.current = false; setVerifiedTick(t => t + 1) }
    window.addEventListener('braify:email-verified', onVerified)
    return () => window.removeEventListener('braify:email-verified', onVerified)
  }, [])
  useEffect(() => {
    if (!user) return
    let cancelled = false
    const fetch = () => {
      if (countsBlocked.current) return
      signerGetCounts()
        .then(c => { if (!cancelled) setPendingSignatures(c?.ACTION ?? 0) })
        .catch(e => { if (e?.status === 403) countsBlocked.current = true })
    }
    fetch()
    const interval = setInterval(fetch, 60_000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [user, pathname, verifiedTick])

  const visibleSections = NAV_SECTIONS
    // Signer-portal sessions only see the links flagged `signer`
    .map(s => isSigner ? { ...s, links: s.links.filter(l => l.signer) } : s)
    // Gate section by role
    .filter(s => !s.minRole || roleAtLeast(user?.role, s.minRole))
    .map(s => ({
      ...s,
      links: s.links
        // Gate link by role
        .filter(l => isSigner || !l.minRole || roleAtLeast(user?.role, l.minRole))
        // Gate link by feature
        .filter(l => !l.feature || hasFeature(l.feature)),
    }))
    .filter(s => s.links.length > 0)

  const w = collapsed ? 'w-16' : 'w-60'

  return (
    <>
      <aside
        className={`fixed left-0 top-0 h-screen ${w}
                    bg-gradient-to-b from-[#F4F1FC] via-white to-[#EDF2FE]
                    dark:from-sidebar dark:via-sidebar dark:to-sidebar
                    border-r border-ink-7 dark:border-sidebar-border
                    flex flex-col z-50
                    transition-[width] duration-300 ease-spring overflow-hidden`}
      >
        {/* ── Brand + collapse ── */}
        {collapsed ? (
          <div className="flex flex-col items-center gap-2 py-3 border-b border-ink-7 dark:border-sidebar-border shrink-0">
            <Tip label="Home">
              <button onClick={() => navigate('/')} className="hover:opacity-80 transition-opacity">
                <BraiLogo size={32} />
              </button>
            </Tip>
            <Tip label="Expand sidebar">
              <button
                onClick={() => setCollapsed(false)}
                className="w-9 h-9 flex items-center justify-center rounded-input
                           text-ink-3 dark:text-sidebar-muted
                           hover:text-brand dark:hover:text-white
                           hover:bg-brand-50 dark:hover:bg-sidebar-hover
                           transition-colors duration-150"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M13 5l7 7-7 7M5 5l7 7-7 7"/>
                </svg>
              </button>
            </Tip>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 px-4 py-4 border-b border-ink-7 dark:border-sidebar-border shrink-0">
            <button
              onClick={() => navigate('/')}
              className="shrink-0 hover:opacity-80 transition-opacity"
              title="Home"
            >
              <BraiLogo size={30} />
            </button>
            <span className="flex-1 font-semibold text-ink dark:text-white tracking-tight">
              Braify
            </span>
            <button
              onClick={() => setCollapsed(true)}
              title="Collapse"
              className="w-7 h-7 flex items-center justify-center rounded-chip shrink-0
                         text-ink-4 hover:text-ink hover:bg-ink-8
                         dark:text-sidebar-muted dark:hover:bg-sidebar-hover
                         transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"/>
              </svg>
            </button>
          </div>
        )}

        {/* ── ⌘K Search trigger ── */}
        <div className="px-3 pt-3 pb-1 shrink-0">
          {collapsed ? (
            <Tip label="Search (⌘K)">
              <button
                onClick={palette.openPalette}
                className="w-9 h-9 mx-auto flex items-center justify-center rounded-input
                           text-ink-3 hover:text-brand hover:bg-brand-50
                           dark:text-sidebar-muted dark:hover:bg-sidebar-hover
                           transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
              </button>
            </Tip>
          ) : (
            <button
              onClick={palette.openPalette}
              className="group w-full flex items-center gap-2 px-2.5 py-2 rounded-input
                         border border-ink-7 dark:border-sidebar-border
                         bg-ink-9 dark:bg-sidebar-hover
                         text-ink-4 dark:text-sidebar-muted
                         hover:border-ink-6 hover:text-ink-3
                         transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
              </svg>
              <span className="flex-1 text-left text-[13px]">Search…</span>
              <kbd className="kbd">⌘K</kbd>
            </button>
          )}
        </div>

        {/* ── Scrollable nav ── */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-2 sidebar-scroll">
          {visibleSections.map(({ section, links }, si) => (
            <div key={si}>
              {section && !collapsed && (
                <p className="text-ink-4 dark:text-sidebar-label
                              text-[10px] font-semibold uppercase tracking-[0.12em]
                              px-3 py-1.5 mb-0.5 select-none">
                  {section}
                </p>
              )}
              {section && collapsed && si > 0 && (
                <div className="my-2 mx-3 border-t border-ink-7 dark:border-sidebar-border/60" />
              )}

              <ul className="list-none m-0 p-0 space-y-0.5">
                {links.map((link) => (
                  <RealItem
                    key={link.to}
                    link={link}
                    collapsed={collapsed}
                    badge={link.pendingBadge ? pendingOnboarding
                         : link.ticketsBadge ? openTickets
                         : link.signaturesBadge ? pendingSignatures : 0}
                  />
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* ── Footer — Profile pinned to bottom ── */}
        <div className="border-t border-ink-7 dark:border-sidebar-border shrink-0">
          <button
            onClick={() => navigate(isSigner ? '/my-documents/account' : '/profile')}
            className={`group w-full flex items-center gap-2.5 px-3 py-3
                        hover:bg-ink-9 dark:hover:bg-sidebar-hover transition-colors
                        ${collapsed ? 'justify-center' : ''}`}
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center shrink-0
                            text-white text-xs font-bold shadow-soft">
              {((user?.firstName?.[0] ?? '') + (user?.lastName?.[0] ?? '')).toUpperCase()
                || (user?.email?.[0] ?? '').toUpperCase()}
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0 text-left">
                <p className="text-[13px] font-semibold text-ink dark:text-white truncate leading-tight">
                  {[user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email}
                </p>
                <p className="text-[11px] text-ink-4 dark:text-sidebar-muted truncate">
                  {isSigner ? 'signer' : user?.role?.toLowerCase().replace('_', ' ')}
                </p>
              </div>
            )}
            {!collapsed && (
              <svg className="w-4 h-4 text-ink-5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                   fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
              </svg>
            )}
          </button>
        </div>
      </aside>

      {/* ── Command Palette (global) ── */}
      <CommandPalette open={palette.open} onClose={palette.close} />
    </>
  )
}

/* ── Real NavLink item ── */
function RealItem({ link, collapsed, badge = 0 }) {
  const { to, end, label, icon } = link
  const inner = ({ isActive }) => (
    <span className={`group flex items-center gap-3 px-2.5 py-2 rounded-input text-[13px] font-medium
                      transition-all duration-200 ease-spring w-full
                      ${isActive
                        ? 'bg-gradient-accent text-white shadow-[0_4px_14px_rgba(79,91,240,0.35)]'
                        : 'text-ink-2 hover:text-brand hover:bg-brand-50/70 dark:text-sidebar-muted dark:hover:text-white dark:hover:bg-sidebar-hover'
                      }
                      ${collapsed ? 'justify-center' : ''}`}
    >
      <span className={`shrink-0 w-[18px] h-[18px] relative transition-colors
        ${isActive ? 'text-white' : 'text-ink-4 group-hover:text-brand dark:text-sidebar-label'}`}>
        <Icon d={icon} />
        {collapsed && badge > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full
                           bg-warning text-white text-[9px] font-bold flex items-center justify-center">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
      {!collapsed && badge > 0 && (
        <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold
                          flex items-center justify-center shrink-0
                          ${isActive ? 'bg-white/30 text-white' : 'bg-warning text-white'}`}>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </span>
  )

  if (collapsed) {
    return (
      <li>
        <Tip label={label}>
          <NavLink to={to} end={end} className="block">{inner}</NavLink>
        </Tip>
      </li>
    )
  }
  return (
    <li>
      <NavLink to={to} end={end} className="block">{inner}</NavLink>
    </li>
  )
}
