import React, { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { AppProvider, useApp }  from './context/AppContext'
import { AuthProvider, useAuth, ROLES, roleAtLeast } from './context/AuthContext'
import { safeAppPath } from './utils/safeRedirect'
import { ToastProvider } from './context/ToastContext'
import { NetworkStatusProvider } from './context/NetworkStatusContext'
import ConnectionBanner from './components/ui/ConnectionBanner'
import { FEATURES } from './config/features'
import ToastContainer   from './components/ui/ToastContainer'
import ProtectedRoute   from './components/auth/ProtectedRoute'
import Sidebar          from './components/layout/Sidebar'
import Navbar           from './components/layout/Navbar'
import PageTransition        from './components/ui/PageTransition'
import TrialBanner           from './components/billing/TrialBanner'
import UpgradePrompt         from './components/billing/UpgradePrompt'
import LockedFeature         from './components/billing/LockedFeature'
import TitleManager          from './components/ui/TitleManager'

// ── Eager — public entry, kept in the main chunk for instant first paint ──
import LoginPage            from './pages/LoginPage'
import LandingPage          from './pages/LandingPage'
import WebsiteBeacon        from './components/analytics/WebsiteBeacon'

// ── Lazy — each page becomes its own chunk, loaded only when its route is hit.
//    This is what splits the former single ~4.4 MB bundle (grapesjs, swagger-ui,
//    xlsx, pdfjs all live behind their routes now). ──
const TemplatesPage          = lazy(() => import('./pages/TemplatesPage'))
const BuilderPage            = lazy(() => import('./pages/BuilderPage'))
const GeneratePage           = lazy(() => import('./pages/GeneratePage'))
const AuditLogPage           = lazy(() => import('./pages/AuditLogPage'))
const EmailTemplatesPage     = lazy(() => import('./pages/EmailTemplatesPage'))
const EmailBuilderPage       = lazy(() => import('./pages/EmailBuilderPage'))
const OrganizationsPage      = lazy(() => import('./pages/OrganizationsPage'))
const UsersPage              = lazy(() => import('./pages/UsersPage'))
const UserDetailPage         = lazy(() => import('./pages/UserDetailPage'))
const SessionsPage           = lazy(() => import('./pages/SessionsPage'))
const ProfilePage            = lazy(() => import('./pages/ProfilePage'))
const AcceptInvitePage       = lazy(() => import('./pages/AcceptInvitePage'))
const ForgotPasswordPage     = lazy(() => import('./pages/ForgotPasswordPage'))
const ResetPasswordPage      = lazy(() => import('./pages/ResetPasswordPage'))
const DashboardPage          = lazy(() => import('./pages/DashboardPage'))
const ESignDocumentsPage     = lazy(() => import('./pages/ESignDocumentsPage'))
const ESignBuilderPage       = lazy(() => import('./pages/ESignBuilderPage'))
const ESignBulkPage          = lazy(() => import('./pages/ESignBulkPage'))
const ESignDetailPage        = lazy(() => import('./pages/ESignDetailPage'))
const ESignSigningPage       = lazy(() => import('./pages/ESignSigningPage'))
const BulkEmailJobsPage      = lazy(() => import('./pages/BulkEmailJobsPage'))
const BulkEmailSendPage      = lazy(() => import('./pages/BulkEmailSendPage'))
const BulkEmailDetailPage    = lazy(() => import('./pages/BulkEmailDetailPage'))
const ESignVerifyPage        = lazy(() => import('./pages/ESignVerifyPage'))
const ESignUnsubscribePage   = lazy(() => import('./pages/ESignUnsubscribePage'))
const ESignViewPage          = lazy(() => import('./pages/ESignViewPage'))
const GetStartedPage         = lazy(() => import('./pages/GetStartedPage'))   // assisted onboarding request (Contact sales)
const SignupPage             = lazy(() => import('./pages/SignupPage'))       // instant self-serve sign-up
const OnboardingRequestsPage = lazy(() => import('./pages/OnboardingRequestsPage'))
const OrgSettingsPage        = lazy(() => import('./pages/BrandingPage'))
const UsagePage              = lazy(() => import('./pages/UsagePage'))
const SharedTemplatesPage    = lazy(() => import('./pages/SharedTemplatesPage'))
const ApiDocsPage            = lazy(() => import('./pages/ApiDocsPage'))
const OrgDetailPage          = lazy(() => import('./pages/OrgDetailPage'))
const ApiKeysPage            = lazy(() => import('./pages/ApiKeysPage'))
const GlobalPlaceholdersPage = lazy(() => import('./pages/GlobalPlaceholdersPage'))
const FilesPage              = lazy(() => import('./pages/FilesPage'))
const EmailActivityPage      = lazy(() => import('./pages/EmailActivityPage'))
const SupportTicketsPage     = lazy(() => import('./pages/SupportTicketsPage'))
const InvoicingPage          = lazy(() => import('./pages/InvoicingPage'))
const TrafficPage            = lazy(() => import('./pages/TrafficPage'))
const InvoiceDetailPage      = lazy(() => import('./pages/InvoiceDetailPage'))
const SupportTicketDetailPage = lazy(() => import('./pages/SupportTicketDetailPage'))
const loadFeatureDetailPage  = () => import('./pages/FeatureDetailPage')
const FeatureDetailPage      = lazy(loadFeatureDetailPage)
const PlatformSettingsPage         = lazy(() => import('./pages/PlatformSettingsPage'))
const PlatformSecurityPoliciesPage = lazy(() => import('./pages/PlatformSecurityPoliciesPage'))
const PlatformUserAccessPage       = lazy(() => import('./pages/PlatformUserAccessPage'))
const loadTrustPage          = () => import('./pages/TrustPage')
const TrustPage              = lazy(loadTrustPage)
const PrivacyPage            = lazy(() => import('./pages/PrivacyPage'))
const TermsPage              = lazy(() => import('./pages/TermsPage'))
const RefundPolicyPage       = lazy(() => import('./pages/RefundPolicyPage'))
const ShippingPolicyPage     = lazy(() => import('./pages/ShippingPolicyPage'))
const MyDocumentsPage        = lazy(() => import('./pages/MyDocumentsPage'))
const SignerAccountPage      = lazy(() => import('./pages/SignerAccountPage'))
const SignerDashboardPage    = lazy(() => import('./pages/SignerDashboardPage'))
const BillingPage            = lazy(() => import('./pages/BillingPage'))
const WebhooksPage           = lazy(() => import('./pages/WebhooksPage'))
const BulkPdfPage            = lazy(() => import('./pages/BulkPdfPage'))
const ShortLinkPage          = lazy(() => import('./pages/ShortLinkPage'))
const PlatformMessagingPage  = lazy(() => import('./pages/PlatformMessagingPage'))

/**
 * Loads the chunk of a pre-rendered lazy page (scripts/prerender.mjs) before the app mounts, so
 * main.jsx doesn't swap the static HTML for the route spinner while the chunk downloads.
 */
export function preloadPrerenderedRoute(pathname) {
  if (pathname.startsWith('/features/')) return loadFeatureDetailPage()
  if (pathname === '/trust' || pathname === '/security') return loadTrustPage()
  return Promise.resolve()
}

/* Centered spinner shown while a lazy route chunk loads. */
function RouteFallback() {
  return (
    <div className="flex justify-center items-center min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin"/>
    </div>
  )
}

/**
 * Smart router for /esign/:id
 * - DRAFT documents → builder (fields can still be placed / sent)
 * - Everything else  → detail/view page (read-only, signed PDF, audit trail)
 */
function ESignDocumentRouter() {
  const { id } = useParams()
  const [status, setStatus] = React.useState(null)

  React.useEffect(() => {
    import('./services/api').then(({ esignGetDocument }) =>
      esignGetDocument(id)
        .then(d => setStatus(d.status))
        .catch(() => setStatus('DRAFT')) // fallback to builder on error
    )
  }, [id])

  if (status === null) return (
    <div className="flex justify-center items-center min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin"/>
    </div>
  )

  // DRAFT → builder (still being authored: place fields / send).
  // Everything else (PENDING, IN_REVIEW, SIGNED, COMPLETED, …) → detail/view page.
  // Editing a still-editable sent document (PENDING / IN_REVIEW) is reached via the
  // explicit "Edit" button on the detail page → /esign/:id/edit (ESignBuilderPage).
  return status === 'DRAFT'
    ? <ESignBuilderPage initialDocStatus={status} />
    : <ESignDetailPage />
}

/**
 * FeatureRoute — renders `children` only if the user's org has the feature.
 * Redirects to /dashboard with a friendly "not available" if not.
 */
function FeatureRoute({ feature, children }) {
  const { hasFeature } = useAuth()
  if (!hasFeature(feature)) return <Navigate to="/dashboard" replace />
  return children
}

/**
 * RoleRoute — renders `children` only for users with at least `min` role; others go to the
 * dashboard. Mirrors the sidebar's role gates so typing an admin URL can't open the page.
 * (The backend enforces the same roles; this keeps the UI from showing pages that would 403.)
 */
function RoleRoute({ min, children }) {
  const { user } = useAuth()
  if (!roleAtLeast(user?.role, min)) return <Navigate to="/dashboard" replace />
  return children
}

/** BulkGate — bulk email / bulk e-sign are paid features (the API enforces this too). */
function BulkGate({ title, children }) {
  const { bulkEnabled } = useAuth()
  if (!bulkEnabled) {
    return <LockedFeature title={title}
      description="Send to hundreds of recipients at once from a spreadsheet. Bulk sending is included in the Team plan and above." />
  }
  return children
}

/* ── Authenticated layout: sidebar + navbar + page area ────────────────── */
function AppLayout({ children }) {
  const { collapsed } = useApp()
  const sideW = collapsed ? 'ml-16' : 'ml-60'

  return (
    <div className="flex min-h-screen bg-surface dark:bg-gray-900 transition-colors duration-300">
      <Sidebar />
      <Navbar  />
      <main className={`flex-1 ${sideW} pt-14 app-wash transition-[margin-left] duration-300 ease-spring min-w-0`}>
        <TrialBanner />
        <UpgradePrompt />
        <PageTransition>
        <Suspense fallback={<RouteFallback />}>
          {children}
        </Suspense>
        </PageTransition>
      </main>
    </div>
  )
}

/* ── Braify user app ───────────────────────────────────────────────────── */
function Shell() {
  return (
    <AppLayout>
        <Routes>
          <Route path="/"        element={<DashboardPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* ── PDF Templates (feature-gated) ── */}
          <Route path="/templates"   element={<FeatureRoute feature={FEATURES.PDF_TEMPLATES}><TemplatesPage /></FeatureRoute>} />
          <Route path="/builder"     element={<FeatureRoute feature={FEATURES.PDF_TEMPLATES}><BuilderPage /></FeatureRoute>} />
          <Route path="/builder/:id" element={<FeatureRoute feature={FEATURES.PDF_TEMPLATES}><BuilderPage /></FeatureRoute>} />
          <Route path="/generate"    element={<FeatureRoute feature={FEATURES.PDF_TEMPLATES}><GeneratePage /></FeatureRoute>} />

          {/* ── Email Templates (feature-gated) ── */}
          <Route path="/email-templates"   element={<FeatureRoute feature={FEATURES.EMAIL_TEMPLATES}><EmailTemplatesPage /></FeatureRoute>} />
          <Route path="/email-builder"     element={<FeatureRoute feature={FEATURES.EMAIL_TEMPLATES}><EmailBuilderPage /></FeatureRoute>} />
          <Route path="/email-builder/:id" element={<FeatureRoute feature={FEATURES.EMAIL_TEMPLATES}><EmailBuilderPage /></FeatureRoute>} />
          <Route path="/bulk-email"        element={<FeatureRoute feature={FEATURES.EMAIL_TEMPLATES}><BulkEmailJobsPage /></FeatureRoute>} />
          <Route path="/bulk-email/send"   element={<FeatureRoute feature={FEATURES.EMAIL_TEMPLATES}><BulkGate title="Bulk email campaigns"><BulkEmailSendPage /></BulkGate></FeatureRoute>} />
          <Route path="/bulk-email/:id"    element={<FeatureRoute feature={FEATURES.EMAIL_TEMPLATES}><BulkEmailDetailPage /></FeatureRoute>} />

          {/* ── E-Sign (feature-gated) ── */}
          <Route path="/esign"          element={<FeatureRoute feature={FEATURES.E_SIGN}><ESignDocumentsPage /></FeatureRoute>} />
          <Route path="/esign/new"      element={<FeatureRoute feature={FEATURES.E_SIGN}><ESignBuilderPage /></FeatureRoute>} />
          <Route path="/bulk-pdf"       element={<FeatureRoute feature={FEATURES.PDF_TEMPLATES}><BulkGate title="Bulk PDF generation"><BulkPdfPage /></BulkGate></FeatureRoute>} />
          <Route path="/esign/bulk"     element={<FeatureRoute feature={FEATURES.E_SIGN}><BulkGate title="Bulk e-signature"><ESignBulkPage /></BulkGate></FeatureRoute>} />
          <Route path="/esign/:id"      element={<FeatureRoute feature={FEATURES.E_SIGN}><ESignDocumentRouter /></FeatureRoute>} />
          <Route path="/esign/:id/edit" element={<FeatureRoute feature={FEATURES.E_SIGN}><ESignBuilderPage /></FeatureRoute>} />
          <Route path="/esign/:id/view" element={<FeatureRoute feature={FEATURES.E_SIGN}><ESignDetailPage /></FeatureRoute>} />

          {/* ── File Storage (feature-gated) ── */}
          <Route path="/files" element={<FeatureRoute feature={FEATURES.FILE_STORAGE}><FilesPage /></FeatureRoute>} />

          {/* ── Audit log (always available) ── */}
          <Route path="/audit-log" element={<AuditLogPage />} />

          {/* ── Email activity (Org_Admin: own org · Platform_Admin: all orgs) ── */}
          <Route path="/email-activity" element={<RoleRoute min={ROLES.ORG_ADMIN}><EmailActivityPage /></RoleRoute>} />

          {/* ── Admin pages ── */}
          <Route path="/organizations"              element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><OrganizationsPage /></RoleRoute>} />
          <Route path="/admin/organizations/:orgId" element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><OrgDetailPage /></RoleRoute>} />
          <Route path="/onboarding-requests"        element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><OnboardingRequestsPage /></RoleRoute>} />
          <Route path="/support-tickets"            element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><SupportTicketsPage /></RoleRoute>} />
          <Route path="/invoicing"                  element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><InvoicingPage /></RoleRoute>} />
          <Route path="/traffic"                    element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><TrafficPage /></RoleRoute>} />
          <Route path="/invoicing/invoices/:id"     element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><InvoiceDetailPage /></RoleRoute>} />
          <Route path="/support-tickets/:id"        element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><SupportTicketDetailPage /></RoleRoute>} />
          <Route path="/users"                 element={<RoleRoute min={ROLES.ADMIN}><UsersPage /></RoleRoute>} />
          <Route path="/users/:id"             element={<RoleRoute min={ROLES.ADMIN}><UserDetailPage /></RoleRoute>} />
          <Route path="/sessions"              element={<SessionsPage />} />

          {/* ── Signer inbox (documents sent to my email for signature) ── */}
          <Route path="/my-documents"         element={<MyDocumentsPage />} />
          <Route path="/my-documents/account" element={<Navigate to="/profile" replace />} />

          {/* ── Profile ── */}
          <Route path="/profile" element={<ProfilePage />} />

          {/* ── Settings ── */}
          <Route path="/settings/platform"          element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><PlatformSettingsPage /></RoleRoute>} />
          <Route path="/settings/platform/security" element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><PlatformSecurityPoliciesPage /></RoleRoute>} />
          <Route path="/settings/platform/access"   element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><PlatformUserAccessPage /></RoleRoute>} />
          <Route path="/settings/platform/messaging" element={<RoleRoute min={ROLES.PLATFORM_ADMIN}><PlatformMessagingPage /></RoleRoute>} />
          <Route path="/settings/org-settings" element={<RoleRoute min={ROLES.ORG_ADMIN}><OrgSettingsPage /></RoleRoute>} />
          <Route path="/settings/api-keys"   element={<RoleRoute min={ROLES.ORG_ADMIN}><ApiKeysPage /></RoleRoute>} />
          <Route path="/settings/billing"    element={<RoleRoute min={ROLES.ORG_ADMIN}><BillingPage /></RoleRoute>} />
          <Route path="/settings/webhooks"   element={<RoleRoute min={ROLES.ORG_ADMIN}><WebhooksPage /></RoleRoute>} />
          <Route path="/settings/placeholders" element={<RoleRoute min={ROLES.ADMIN}><GlobalPlaceholdersPage /></RoleRoute>} />
          <Route path="/usage"              element={<RoleRoute min={ROLES.ORG_ADMIN}><UsagePage /></RoleRoute>} />
          <Route path="/shared-templates"   element={<RoleRoute min={ROLES.ADMIN}><SharedTemplatesPage /></RoleRoute>} />
          <Route path="/api-docs"           element={<RoleRoute min={ROLES.ADMIN}><ApiDocsPage /></RoleRoute>} />

          {/* Catch-all inside shell */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    </AppLayout>
  )
}

/* ── Signer-portal app: same layout, but only the dashboard, inbox and account ── */
function SignerApp() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/dashboard"            element={<SignerDashboardPage />} />
        <Route path="/my-documents"         element={<MyDocumentsPage />} />
        <Route path="/my-documents/account" element={<SignerAccountPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppLayout>
  )
}

/**
 * Where an already-signed-in visitor of / or /login goes: signers to their inbox,
 * Braify users to ?next= (links from signing emails) or the dashboard.
 */
function HomeRedirect() {
  const { isSigner } = useAuth()
  const [params] = useSearchParams()
  const next = params.get('next')
  const safeNext = safeAppPath(next)
  const signerNext = safeNext && /^\/my-documents(\?|#|$)/.test(safeNext) ? safeNext : '/dashboard'
  return <Navigate to={isSigner ? signerNext : (safeNext || '/dashboard')} replace />
}

/* ── Root router ───────────────────────────────────────────────────────── */
function AppRoutes() {
  const { isAuthenticated, isSigner, loading } = useAuth()

  return (
    <Suspense fallback={<RouteFallback />}>
    {!loading && !isAuthenticated && <WebsiteBeacon />}
    <Routes>
      {/* Public landing page */}
      <Route
        path="/"
        element={
          !loading && isAuthenticated
            ? <HomeRedirect />
            : <LandingPage />
        }
      />

      {/* Public — no auth required */}
      <Route
        path="/login"
        element={
          !loading && isAuthenticated
            ? <HomeRedirect />
            : <LoginPage />
        }
      />
      <Route path="/get-started"      element={!loading && isAuthenticated ? <HomeRedirect /> : <SignupPage />} />
      <Route path="/contact-sales"    element={<GetStartedPage />} />
      <Route path="/features/:slug"   element={<FeatureDetailPage />} />
      {/* Trust / legal (public) */}
      <Route path="/trust"    element={<TrustPage />} />
      <Route path="/security" element={<TrustPage />} />
      <Route path="/privacy"  element={<PrivacyPage />} />
      <Route path="/terms"    element={<TermsPage />} />
      <Route path="/refunds"  element={<RefundPolicyPage />} />
      <Route path="/shipping" element={<ShippingPolicyPage />} />
      <Route path="/accept-invite"   element={<AcceptInvitePage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password"  element={<ResetPasswordPage />} />
      {/* E-Sign public routes */}
      <Route path="/sign/:token"        element={<ESignSigningPage />} />
      <Route path="/esign/view/:token"  element={<ESignViewPage />} />
      <Route path="/esign/unsubscribe/:token" element={<ESignUnsubscribePage />} />
      <Route path="/verify/:id"         element={<ESignVerifyPage />} />
      <Route path="/s/:code"            element={<ShortLinkPage />} />

      {/* Everything else is protected */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <AppProvider>
              {isSigner ? <SignerApp /> : <Shell />}
            </AppProvider>
          </ProtectedRoute>
        }
      />
    </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <TitleManager />
      <ToastProvider>
        <NetworkStatusProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
          {/* Global connectivity banner (offline / server-down) + toasts,
              rendered outside the auth/app tree so they survive route changes */}
          <ConnectionBanner />
          <ToastContainer />
        </NetworkStatusProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
