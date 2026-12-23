import axios from 'axios'

const TOKEN_KEY = 'pdf-builder-token'

/**
 * Backend origin. Empty (the default) = same origin: nginx (prod) or the Vite proxy (dev)
 * forwards /api to the backend. Set VITE_API_ORIGIN only if the API lives on another domain.
 */
export const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/+$/, '')
export const API_BASE   = `${API_ORIGIN}/api`

export const http = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  // Send the httpOnly refresh cookie to /api/auth/refresh (same-origin, harmless elsewhere).
  withCredentials: true,
})

/**
 * Request interceptor — attach the JWT token stored in localStorage to every
 * outgoing request so authenticated endpoints work automatically. A request that
 * sets its own Authorization header (e-sign signing / view links carry their own
 * token) keeps it — the session token must not replace it.
 */
http.interceptors.request.use(config => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`
  return config
})

/* ── Silent-refresh coordination ─────────────────────────────────────────────
 * The access token is short-lived (~30 min). When it expires mid-work an API call
 * returns 401. Rather than bouncing the user to /login (which wipes unsaved work),
 * we transparently POST /api/auth/refresh ONCE — the httpOnly refresh cookie proves
 * the session is still alive — store the new access token, and replay the failed
 * request. Any other requests that 401 while a refresh is in flight queue behind it
 * and are replayed with the new token. Only if the refresh itself fails (session
 * truly expired/revoked) do we clear state and redirect to /login.
 */
let isRefreshing   = false
let refreshWaiters = []

/** Resolve/reject every queued request once the single in-flight refresh settles. */
const flushWaiters = (newToken) => {
  refreshWaiters.forEach(cb => cb(newToken))
  refreshWaiters = []
}

// Endpoints that must NEVER trigger a refresh attempt (pre-auth flows + refresh itself).
// Public e-sign links carry their own token: a 401 there means the LINK is invalid, not
// the session — never refresh-and-redirect an external signer to /login.
const NO_REFRESH = [
  '/auth/refresh', '/auth/login', '/auth/forgot-password',
  '/auth/reset-password', '/auth/accept-invite', '/auth/validate-token',
  '/auth/otp/', '/auth/signup/', '/esign/sign/', '/esign/view/', '/esign/verify/',
]

// Bare axios call (bypasses these interceptors) so the refresh request can't recurse.
const requestRefresh = () =>
  axios.post(`${API_BASE}/auth/refresh`, {}, { withCredentials: true }).then(r => r.data?.token)

/** Terminal failure — clear the access token and send the user to /login. */
const hardLogout = (message) => {
  localStorage.removeItem(TOKEN_KEY)
  if (window.location.pathname !== '/login') window.location.href = '/login'
  return Promise.reject(new Error(message || 'Session expired. Please log in again.'))
}

/* ── Backend connectivity signal ─────────────────────────────────────────────
 * Every real request doubles as a heartbeat. A response (even a 4xx) proves the
 * backend is reachable; no response at all — or a gateway 5xx (502/503/504) —
 * means it's down. We emit a window event only on transitions so the
 * NetworkStatusProvider can show/hide the "Server is down" banner without polling
 * during normal use. (Distinguishing this from "no internet" is done there via
 * navigator.onLine.)
 */
let serverReachable = true
const markServer = (up) => {
  if (serverReachable === up) return
  serverReachable = up
  window.dispatchEvent(new CustomEvent(up ? 'braify:server-up' : 'braify:server-down'))
}
const isUnreachable = (err) => {
  const s = err.response?.status
  return !err.response || err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED'
      || s === 502 || s === 503 || s === 504
}

/**
 * Lightweight reachability probe used to detect recovery while the banner is up.
 * Bypasses these interceptors (bare axios) and accepts ANY HTTP status as "reachable"
 * — a 404 from the backend still proves it's answering; only a gateway 5xx or a
 * network failure counts as down. Hits an /api path so it goes through the proxy
 * to the backend (not the static server).
 */
export const pingHealth = () =>
  axios.get(`${API_BASE}/health`, { timeout: 5000, validateStatus: () => true })
    .then(r => r.status < 500)
    .catch(() => false)

/**
 * Response interceptor — normalises every API error into a plain Error whose
 * .message is the text returned by the backend, and drives the silent-refresh flow.
 */
http.interceptors.response.use(
  res => { markServer(true); return res },
  async err => {
    let   data     = err.response?.data
    const status   = err.response?.status
    const original = err.config

    // Heartbeat for the connectivity banner: a clear no-response / gateway 5xx means
    // down; a normal response (incl. 4xx) means up. Ambiguous plain 500s (e.g. a dev
    // proxy answering 500 when the backend is refused) are left to the health probe.
    if (isUnreachable(err)) markServer(false)
    else if (status && status < 500) markServer(true)

    // Blob responses (PDF preview / download / export use responseType:'blob')
    // deliver JSON error bodies as a Blob, so `data.message` is invisible. Read
    // the Blob back to text and parse it so the backend message survives —
    // e.g. "Monthly documents quota exceeded (500/500)…".
    if (data instanceof Blob) {
      try {
        const text = await data.text()
        try { data = JSON.parse(text) } catch { data = text }
      } catch { /* keep the Blob if it can't be read */ }
    }

    const skipRefresh = NO_REFRESH.some(p => original?.url?.includes(p))

    // Unauthorised → try a single silent refresh, then replay the original request.
    if (status === 401 && original && !original._retry && !skipRefresh) {
      original._retry = true

      // A refresh is already running — queue this request behind it.
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          refreshWaiters.push(newToken => {
            if (!newToken) { reject(new Error('Session expired. Please log in again.')); return }
            original.headers.Authorization = `Bearer ${newToken}`
            resolve(http(original))
          })
        })
      }

      isRefreshing = true
      try {
        const newToken = await requestRefresh()
        if (!newToken) throw new Error('No token returned from refresh')
        localStorage.setItem(TOKEN_KEY, newToken)
        flushWaiters(newToken)
        original.headers.Authorization = `Bearer ${newToken}`
        return http(original)                       // replay the original request
      } catch {
        flushWaiters(null)                          // release queued callers as failed
        return hardLogout('Session expired. Please log in again.')
      } finally {
        isRefreshing = false
      }
    }

    // Prefer a real message from the backend (validation / business errors, sent as
    // { message, status, timestamp } by GlobalExceptionHandler). Otherwise show a
    // friendly connectivity/server message instead of axios's raw
    // "Request failed with status code N".
    const backendMsg =
      (data && typeof data === 'object' && typeof data.message === 'string' && data.message.trim())
        ? data.message.trim()
        : (typeof data === 'string' && data.trim() && !/^\s*</.test(data))  // skip HTML error pages
          ? data.trim()
          : null

    let message
    if (backendMsg) {
      message = backendMsg
    } else if (!navigator.onLine) {
      message = 'No network connection. Check your internet and try again.'
    } else if (status === 413) {
      // Rejected by the proxy (nginx client_max_body_size) before reaching the backend.
      message = 'The file is too large to upload. Please use a smaller file and try again.'
    } else if (isUnreachable(err) || (status && status >= 500)) {
      message = 'Unable to reach the server. Please try again in a moment.'
    } else {
      message = err.message || `Request failed${status ? ` (${status})` : ''}`
    }

    // Plan limit hit / paid-only feature → let the app shell show an upgrade prompt.
    // (The caller still gets the error and shows its own message as before.)
    const upgradeNeeded = (status === 403 && data?.reason === 'UPGRADE_REQUIRED')
      || (status === 429 && /quota|limit/i.test(message) && !original?.url?.includes('/auth/'))
    if (upgradeNeeded) {
      window.dispatchEvent(new CustomEvent('braify:upgrade-required', { detail: { message } }))
    }

    const normalised         = new Error(message)
    normalised.status        = status
    normalised.rawData       = data
    normalised.originalError = err
    return Promise.reject(normalised)
  }
)

// ── Templates ──────────────────────────────────────────────
export const getTemplates = () => http.get('/templates').then(r => r.data)
export const getTemplate  = (id) => http.get(`/templates/${id}`).then(r => r.data)
export const createTemplate = (payload) => http.post('/templates', payload).then(r => r.data)
export const updateTemplate = (id, payload) => http.put(`/templates/${id}`, payload).then(r => r.data)
export const deleteTemplate = (id) => http.delete(`/templates/${id}`)
export const cloneTemplate  = (id, body = {}) => http.post(`/templates/${id}/clone`, body).then(r => r.data)

// ── Email templates ────────────────────────────────────────
export const resetEmailTemplateDefault = (id) => http.post(`/email-templates/${id}/reset-default`).then(r => r.data)   // system templates (Platform Admin)
export const getEmailTemplates    = ()         => http.get('/email-templates').then(r => r.data)
export const getInternalEmailTemplates = ()    => http.get('/email-templates/internal').then(r => r.data)
export const getEmailTemplate     = (id)       => http.get(`/email-templates/${id}`).then(r => r.data)
export const createEmailTemplate  = (payload)  => http.post('/email-templates', payload).then(r => r.data)
export const updateEmailTemplate  = (id, p)    => http.put(`/email-templates/${id}`, p).then(r => r.data)
export const deleteEmailTemplate  = (id)       => http.delete(`/email-templates/${id}`)
export const cloneEmailTemplate   = (id, body = {}) => http.post(`/email-templates/${id}/clone`, body).then(r => r.data)
export const sendEmailTemplate    = (id, payload) => http.post(`/email-templates/${id}/send`, payload).then(r => r.data)

// ── Global placeholders (org-level, auto-injected into email + PDF) ─────────
export const getGlobalPlaceholders   = ()          => http.get('/global-placeholders').then(r => r.data)
export const createGlobalPlaceholder = (payload)   => http.post('/global-placeholders', payload).then(r => r.data)
export const updateGlobalPlaceholder = (id, p)     => http.put(`/global-placeholders/${id}`, p).then(r => r.data)
export const deleteGlobalPlaceholder = (id)        => http.delete(`/global-placeholders/${id}`)

// ── Email template versions ────────────────────────────────
export const getEmailTemplateVersions    = (id)    => http.get(`/email-templates/${id}/versions`).then(r => r.data)
export const getEmailTemplateVersion     = (id, v) => http.get(`/email-templates/${id}/versions/${v}`).then(r => r.data)
export const restoreEmailTemplateVersion = (id, v) => http.post(`/email-templates/${id}/versions/${v}/restore`).then(r => r.data)

// ── Version history ────────────────────────────────────────
export const getTemplateVersions    = (id)              => http.get(`/templates/${id}/versions`).then(r => r.data)
export const getTemplateVersion     = (id, v)           => http.get(`/templates/${id}/versions/${v}`).then(r => r.data)
export const restoreTemplateVersion = (id, v)           => http.post(`/templates/${id}/versions/${v}/restore`).then(r => r.data)

// ── Audit log ──────────────────────────────────────────────
export const getAuditLogs = (
  page = 0, size = 20,
  resourceType = null, orgId = null,
  action = null, performedBy = null,
  from = null, to = null,
) =>
  http.get('/audit-logs', {
    params: {
      page, size,
      ...(resourceType ? { resourceType } : {}),
      ...(orgId        ? { orgId }        : {}),
      ...(action       ? { action }       : {}),
      ...(performedBy  ? { performedBy }  : {}),
      ...(from         ? { from }         : {}),
      ...(to           ? { to }           : {}),
    },
  }).then(r => r.data)

// ── Traffic & locations (Platform Admin) ──
// params: { from, to (YYYY-MM-DD), type: WEBSITE|SIGN_IN|ESIGN|API, orgId, country, region, q }
export const getTrafficSummary   = (params = {}) => http.get('/platform/traffic/summary', { params }).then(r => r.data)
export const getTrafficEvents    = (params = {}) => http.get('/platform/traffic/events', { params }).then(r => r.data)
export const exportTrafficCsv    = (params = {}) => http.get('/platform/traffic/export', { params, responseType: 'blob' }).then(r => r.data)
export const importTrafficHistory = ()           => http.post('/platform/traffic/import-history').then(r => r.data)
export const refreshGeoIp        = ()            => http.post('/platform/traffic/geoip/refresh').then(r => r.data)

export const getAuditLogStats = (orgId = null) =>
  http.get('/audit-logs/stats', { params: orgId ? { orgId } : {} }).then(r => r.data)

export const exportAuditLogs = (params = {}) =>
  http.get('/audit-logs/export', { params, responseType: 'blob' }).then(r => r.data)

/** PLATFORM_ADMIN: verify the tamper-evidence hash chain. */
export const verifyAuditIntegrity = () =>
  http.get('/audit-logs/verify').then(r => r.data)


// ── Dashboard ──────────────────────────────────────────────
export const getDashboardStats = () => http.get('/dashboard').then(r => r.data)

/** Live, role-scoped, period-filtered analytics for the Analytics tab. */
export const getDashboardAnalytics = (days = 30) =>
  http.get('/dashboard/analytics', { params: { days } }).then(r => r.data)

// ── Onboarding Requests ─────────────────────────────────────
export const submitOnboardingRequest  = (data)           => http.post('/onboarding', data).then(r => r.data)
export const getOnboardingRequests    = (status = null)  => http.get('/onboarding', { params: status ? { status } : {} }).then(r => r.data)
export const getPendingOnboardingCount= ()               => http.get('/onboarding/count/pending').then(r => r.data)
export const reviewOnboardingRequest  = (id, payload)    => http.put(`/onboarding/${id}/review`, payload).then(r => r.data)

// ── Support tickets (Platform Admin) ───────────────────────
// Raised automatically for unexpected server errors; see feature/support in the backend.
const dropEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined))
export const supportTicketsList        = (params = {})       => http.get('/support-tickets', { params: dropEmpty(params) }).then(r => r.data)
export const supportTicketsSummary     = ()                  => http.get('/support-tickets/summary').then(r => r.data)
export const supportTicketAssignees    = ()                  => http.get('/support-tickets/assignees').then(r => r.data)
export const supportTicketLookup       = (reference)         => http.get('/support-tickets/lookup', { params: { reference } }).then(r => r.data)
export const supportTicketGet          = (id)                => http.get(`/support-tickets/${id}`).then(r => r.data)
export const supportTicketOccurrences  = (id, { page = 0, size = 20 } = {}) => http.get(`/support-tickets/${id}/occurrences`, { params: { page, size } }).then(r => r.data)
export const supportTicketSetStatus    = (id, status)        => http.patch(`/support-tickets/${id}/status`, { status }).then(r => r.data)
export const supportTicketAssign       = (id, assigneeId)    => http.patch(`/support-tickets/${id}/assignee`, { assigneeId: assigneeId || null }).then(r => r.data)
export const supportTicketAddNote      = (id, text)          => http.post(`/support-tickets/${id}/notes`, { text }).then(r => r.data)

// ── Invoicing (manual invoice billing) ─────────────────────
// Platform Admin: price lists, per-org billing settings, usage, seller details.
export const invoicingRateCards        = ()                => http.get('/invoicing/rate-cards').then(r => r.data)
export const invoicingCreateRateCard   = (card)            => http.post('/invoicing/rate-cards', card).then(r => r.data)
export const invoicingUpdateRateCard   = (id, card)        => http.put(`/invoicing/rate-cards/${id}`, card).then(r => r.data)
export const invoicingDeleteRateCard   = (id)              => http.delete(`/invoicing/rate-cards/${id}`).then(r => r.data)
export const invoicingOrgProfile       = (orgId)           => http.get(`/invoicing/orgs/${orgId}/profile`).then(r => r.data)
export const invoicingSaveOrgProfile   = (orgId, profile)  => http.put(`/invoicing/orgs/${orgId}/profile`, profile).then(r => r.data)
export const invoicingOrgRateCard      = (orgId)           => http.get(`/invoicing/orgs/${orgId}/rate-card`).then(r => r.data)
export const invoicingSaveOrgRateCard  = (orgId, card)     => http.put(`/invoicing/orgs/${orgId}/rate-card`, card).then(r => r.data)
export const invoicingDeleteOrgRateCard= (orgId)           => http.delete(`/invoicing/orgs/${orgId}/rate-card`).then(r => r.data)
export const invoicingOrgUsage         = (orgId, from, to) => http.get(`/invoicing/orgs/${orgId}/usage`, { params: { from, to } }).then(r => r.data)
export const invoicingSettings         = ()                => http.get('/invoicing/settings').then(r => r.data)
export const invoicingSaveSettings     = (settings)        => http.put('/invoicing/settings', settings).then(r => r.data)
export const invoicingSamplePdf       = ()                => http.get('/invoicing/settings/preview.pdf', { responseType: 'blob' }).then(r => r.data)
export const invoicingInvoicedOrgs    = ()                => http.get('/invoicing/orgs').then(r => r.data)
// Invoices (Platform Admin)
export const invoicesList              = (params = {})     => http.get('/invoicing/invoices', { params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null)) }).then(r => r.data)
export const invoicesCoverage          = (orgId)           => http.get('/invoicing/invoices/coverage', { params: { orgId } }).then(r => r.data)
export const invoiceGenerate           = (orgId, from, to) => http.post('/invoicing/invoices', { orgId, from, to }).then(r => r.data)
export const invoiceGet                = (id)              => http.get(`/invoicing/invoices/${id}`).then(r => r.data)
export const invoiceRecalculate        = (id)              => http.post(`/invoicing/invoices/${id}/recalculate`).then(r => r.data)
export const invoiceUpdate             = (id, data)        => http.put(`/invoicing/invoices/${id}`, data).then(r => r.data)
export const invoiceDelete             = (id)              => http.delete(`/invoicing/invoices/${id}`).then(r => r.data)
export const invoiceIssue              = (id, sendEmail)   => http.post(`/invoicing/invoices/${id}/issue`, { sendEmail }).then(r => r.data)
export const invoiceSend               = (id)              => http.post(`/invoicing/invoices/${id}/send`).then(r => r.data)
export const invoicePdf                = (id)              => http.get(`/invoicing/invoices/${id}/pdf`, { responseType: 'blob' }).then(r => r.data)
export const invoiceUsageXlsx          = (id)              => http.get(`/invoicing/invoices/${id}/usage.xlsx`, { responseType: 'blob' }).then(r => r.data)
export const invoicesSummary           = ()                => http.get('/invoicing/invoices/summary').then(r => r.data)
export const invoiceRecordPayment      = (id, payment)     => http.post(`/invoicing/invoices/${id}/payments`, payment).then(r => r.data)
export const invoiceDeletePayment      = (id, paymentId)   => http.delete(`/invoicing/invoices/${id}/payments/${paymentId}`).then(r => r.data)
export const invoiceSetReminders       = (id, paused)      => http.post(`/invoicing/invoices/${id}/reminders`, { paused }).then(r => r.data)
export const invoiceVoid               = (id, reason, sendEmail) => http.post(`/invoicing/invoices/${id}/void`, { reason, sendEmail }).then(r => r.data)
export const creditNotesList           = (orgId)           => http.get('/invoicing/credit-notes', { params: orgId ? { orgId } : {} }).then(r => r.data)
export const creditNotePdf             = (id)              => http.get(`/invoicing/credit-notes/${id}/pdf`, { responseType: 'blob' }).then(r => r.data)
export const creditNoteSend            = (id)              => http.post(`/invoicing/credit-notes/${id}/send`).then(r => r.data)
// Org Admin: own organisation's invoices from Braify.
export const myInvoices                = ()                => http.get('/my-invoices').then(r => r.data)
export const myInvoicePay              = (id)              => http.post(`/my-invoices/${id}/pay`).then(r => r.data)
export const myInvoicePayRefresh       = (id)              => http.post(`/my-invoices/${id}/pay/refresh`).then(r => r.data)
export const myCreditNotes             = ()                => http.get('/my-invoices/credit-notes').then(r => r.data)
export const myInvoicePdf              = (id)              => http.get(`/my-invoices/${id}/pdf`, { responseType: 'blob' }).then(r => r.data)
export const myInvoiceUsageXlsx        = (id)              => http.get(`/my-invoices/${id}/usage.xlsx`, { responseType: 'blob' }).then(r => r.data)
export const myCreditNotePdf           = (id)              => http.get(`/my-invoices/credit-notes/${id}/pdf`, { responseType: 'blob' }).then(r => r.data)
// Org Admin: own organisation's bill-to details and billing emails.
export const myBillingProfile          = ()                => http.get('/billing-profile').then(r => r.data)
export const mySaveBillingProfile      = (data)            => http.put('/billing-profile', data).then(r => r.data)

// ── Organizations (Platform Admin) ─────────────────────────
export const getOrganizations    = ()         => http.get('/organizations').then(r => r.data)
export const searchOrganizations = (q)        => http.get('/organizations/search', { params: { q } }).then(r => r.data)
/** Org admins find a share target by the exact email of someone in that organisation. */
export const findShareTargetOrg  = (email)    => http.get('/sharing/target-org', { params: { email } }).then(r => r.data)
export const createOrganization  = (payload)  => http.post('/organizations', payload).then(r => r.data)
export const updateOrganization  = (id, p)    => http.put(`/organizations/${id}`, p).then(r => r.data)
export const deleteOrganization  = (id)       => http.delete(`/organizations/${id}`)

// ── Organization Features ───────────────────────────────────
export const getOrgFeatures    = (id)         => http.get(`/organizations/${id}/features`).then(r => r.data)
export const updateOrgFeatures = (id, feats)  => http.put(`/organizations/${id}/features`, { features: feats }).then(r => r.data)

// ── Users (Platform Admin / Org Admin / Admin) ─────────────
export const getUsers       = ()                   => http.get('/users').then(r => r.data)
export const getUser        = (id)                 => http.get(`/users/${id}`).then(r => r.data)
export const getUserSummary = (id)                 => http.get(`/users/${id}/summary`).then(r => r.data)
export const searchUsers    = (q, orgId)           => http.get('/users/search', { params: { q, orgId } }).then(r => r.data)
export const createUser     = (payload)            => http.post('/users', payload).then(r => r.data)
export const updateUser     = (id, payload)        => http.put(`/users/${id}`, payload).then(r => r.data)
export const enableUser     = (id)                 => http.put(`/users/${id}/enable`)
export const disableUser    = (id)                 => http.put(`/users/${id}/disable`)
export const resendInvite   = (id)                 => http.post(`/users/${id}/resend-invite`)
export const resetUserMfa   = (id)                 => http.post(`/users/${id}/mfa/reset`)
export const unlockUser     = (id)                 => http.post(`/users/${id}/unlock`)
export const signOutUserEverywhere = (id)          => http.post(`/users/${id}/sessions/revoke`).then(r => r.data)   // { ended }
export const transferUserEsign = (id, toUserId)    => http.post(`/users/${id}/transfer-esign`, { toUserId }).then(r => r.data)   // { documents, batches }

// ── Sessions ───────────────────────────────────────────────
export const getSessions          = ()   => http.get('/sessions').then(r => r.data)
export const revokeSession        = (id) => http.delete(`/sessions/${id}`)
export const revokeOtherSessions  = ()   => http.delete('/sessions/me/others').then(r => r.data)

// ── Auth — invite / password reset ─────────────────────────
export const validateInviteToken = (token)            => http.get('/auth/validate-token', { params: { token } }).then(r => r.data)
export const acceptInvite        = (token, password)  => http.post('/auth/accept-invite', { token, password }).then(r => r.data)
export const forgotPassword      = (email)            => http.post('/auth/forgot-password', { email }).then(r => r.data)
export const resetPassword       = (token, password)  => http.post('/auth/reset-password', { token, password }).then(r => r.data)

// ── MFA / 2FA ──────────────────────────────────────────────
export const mfaSetup        = ()           => http.post('/auth/mfa/setup').then(r => r.data)
export const mfaEnable       = (code)       => http.post('/auth/mfa/enable', { code }).then(r => r.data)
export const mfaDisable      = (code)       => http.post('/auth/mfa/disable', { code })
export const mfaStatus       = ()           => http.get('/auth/mfa/status').then(r => r.data)
export const mfaRegenerate   = (code)       => http.post('/auth/mfa/recovery-codes/regenerate', { code }).then(r => r.data)
export const setOrgMfaPolicy = (id, policy) => http.put(`/organizations/${id}/mfa-policy`, { policy }).then(r => r.data)

// ── Profile (self) ─────────────────────────────────────────
export const updateProfile   = (payload) => http.put('/profile/me', payload).then(r => r.data)
export const changePassword  = (payload) => http.put('/profile/me/password', payload).then(r => r.data)
export const uploadAvatar    = (fileId)  => http.post('/profile/me/avatar', { fileId }).then(r => r.data)   // fileId from uploadToStorage(…, 'AVATAR'); null removes
export const getMyAuditLog   = ()        => http.get('/profile/me/audit').then(r => r.data)
export const getSignupStatus = () => http.get('/auth/signup/status').then(r => r.data)   // { open }
export const getMySummary    = ()        => http.get('/profile/me/summary').then(r => r.data)   // same shape as getUserSummary

// ── E-Sign (Creator) ───────────────────────────────────────
export const esignBulkCreate = (documents, sendImmediately = true, label, allowClientUpload = false, allowedClientUploadFileTypes = []) =>
  http.post('/esign/documents/bulk', { documents, sendImmediately, label, allowClientUpload, allowedClientUploadFileTypes }).then(r => r.data)

export const esignCreateDocument  = (payload)              => http.post('/esign/documents', payload).then(r => r.data)
export const esignSuggestContacts = ()                     => http.get('/esign/contacts').then(r => r.data)
export const esignListDocuments   = ({ page = 0, size = 20, status, search, dateFrom, dateTo } = {}) => {
  const params = new URLSearchParams({ page, size })
  if (status)   params.set('status', status)
  if (search)   params.set('search', search)
  // Send the picked local day-boundaries as absolute UTC instants so the range matches
  // what the user sees in the (local-time) grid — not UTC calendar days.
  if (dateFrom) params.set('dateFrom', new Date(`${dateFrom}T00:00:00`).toISOString())
  if (dateTo)   params.set('dateTo',   new Date(`${dateTo}T23:59:59.999`).toISOString())
  return http.get(`/esign/documents?${params}`).then(r => r.data)
}
export const esignGetDocument     = (id)                   => http.get(`/esign/documents/${id}`).then(r => r.data)
export const esignSaveFields      = (id, fields)           => http.put(`/esign/documents/${id}/fields`, fields).then(r => r.data)
export const esignSendDocument    = (id, days = 7)         => http.post(`/esign/documents/${id}/send?tokenValidDays=${days}`).then(r => r.data)
export const esignCancelDocument  = (id)                   => http.post(`/esign/documents/${id}/cancel`).then(r => r.data)
export const esignRevokeViewLinks = (id)                   => http.post(`/esign/documents/${id}/revoke-view-links`).then(r => r.data)
export const esignResendDocument  = (id, days = 7)         => http.post(`/esign/documents/${id}/resend?tokenValidDays=${days}`).then(r => r.data)
export const esignReactivateDocument = (id, days = 7)      => http.post(`/esign/documents/${id}/reactivate?tokenValidDays=${days}`).then(r => r.data)
export const esignFinalizeDocument   = (id)                => http.post(`/esign/documents/${id}/finalize`).then(r => r.data)
export const esignResendSignatory = (id, signatoryId, days = 7) => http.post(`/esign/documents/${id}/signatories/${signatoryId}/resend?tokenValidDays=${days}`).then(r => r.data)
export const esignRemoveSignatory  = (id, signatoryId, reason) => http.post(`/esign/documents/${id}/signatories/${signatoryId}/remove`, { reason: reason || null }).then(r => r.data)
export const esignRestoreSignatory = (id, signatoryId)         => http.post(`/esign/documents/${id}/signatories/${signatoryId}/restore`).then(r => r.data)
export const esignResendCopy      = (id)                   => http.post(`/esign/documents/${id}/resend-copy`).then(r => r.data)
export const esignResendCopyTo    = (id, email)            => http.post(`/esign/documents/${id}/resend-copy/recipient?email=${encodeURIComponent(email)}`).then(r => r.data)
export const emailLogsList = ({ page = 0, size = 20, orgId, category, status, recipientType, search, dateFrom, dateTo } = {}) => {
  const params = new URLSearchParams()
  params.set('page', page); params.set('size', size)
  if (orgId)         params.set('orgId', orgId)
  if (category)      params.set('category', category)
  if (status)        params.set('status', status)
  if (recipientType) params.set('recipientType', recipientType)
  if (search)        params.set('search', search)
  if (dateFrom)      params.set('dateFrom', dateFrom)
  if (dateTo)        params.set('dateTo', dateTo)
  return http.get(`/email-logs?${params}`).then(r => r.data)
}

// E-sign reminder policy (org-level; ORG_ADMIN own org · PLATFORM_ADMIN any)
export const getEsignReminderPolicy    = (orgId)         => http.get(`/organizations/${orgId}/esign-reminder-policy`).then(r => r.data)
export const updateEsignReminderPolicy = (orgId, policy) => http.put(`/organizations/${orgId}/esign-reminder-policy`, policy).then(r => r.data)

// ── SMS provider config (org override + platform default) ───────────────────
export const getOrgSmsConfig        = (orgId)       => http.get(`/organizations/${orgId}/sms-config`).then(r => r.data)
export const updateOrgSmsConfig     = (orgId, body) => http.put(`/organizations/${orgId}/sms-config`, body).then(r => r.data)
export const testOrgSmsConfig       = (orgId, to)   => http.post(`/organizations/${orgId}/sms-config/test`, { testRecipient: to }).then(r => r.data)
export const getPlatformSmsConfig   = ()            => http.get('/platform/sms-config').then(r => r.data)
export const updatePlatformSmsConfig = (body)       => http.put('/platform/sms-config', body).then(r => r.data)
export const testPlatformSmsConfig  = (to)          => http.post('/platform/sms-config/test', { testRecipient: to }).then(r => r.data)
export const getOrgEmailConfig        = (orgId)       => http.get(`/organizations/${orgId}/email-config`).then(r => r.data)
export const updateOrgEmailConfig     = (orgId, body) => http.put(`/organizations/${orgId}/email-config`, body).then(r => r.data)
export const testOrgEmailConfig       = (orgId, to)   => http.post(`/organizations/${orgId}/email-config/test`, { testRecipient: to }).then(r => r.data)
// Organisation sending domain on the platform Resend account
export const getOrgEmailDomain        = (orgId)       => http.get(`/organizations/${orgId}/email-domain`).then(r => r.data)
export const addOrgEmailDomain        = (orgId, body) => http.post(`/organizations/${orgId}/email-domain`, body).then(r => r.data)
export const updateOrgEmailDomain     = (orgId, body) => http.put(`/organizations/${orgId}/email-domain`, body).then(r => r.data)
export const verifyOrgEmailDomain     = (orgId)       => http.post(`/organizations/${orgId}/email-domain/verify`).then(r => r.data)
export const refreshOrgEmailDomain    = (orgId)       => http.post(`/organizations/${orgId}/email-domain/refresh`).then(r => r.data)
export const testOrgEmailDomain       = (orgId, to)   => http.post(`/organizations/${orgId}/email-domain/test`, { testRecipient: to }).then(r => r.data)
export const removeOrgEmailDomain     = (orgId)       => http.delete(`/organizations/${orgId}/email-domain`).then(r => r.data)
export const getPlatformEmailConfig   = ()            => http.get('/platform/email-config').then(r => r.data)
export const updatePlatformEmailConfig = (body)       => http.put('/platform/email-config', body).then(r => r.data)
export const testPlatformEmailConfig  = (to)          => http.post('/platform/email-config/test', { testRecipient: to }).then(r => r.data)

// ── Short links (SMS) — public ───────────────────────────────────────────────
export const resolveShortLink = (code) => http.get(`/s/${encodeURIComponent(code)}`).then(r => r.data)

// ── Bulk PDF generation ─────────────────────────────────────────────────────
export const createPdfBulkJob   = (body)              => http.post('/pdf/bulk-jobs', body).then(r => r.data)
export const listPdfBulkJobs    = (page = 0, size = 20) => http.get('/pdf/bulk-jobs', { params: { page, size } }).then(r => r.data)
export const getPdfBulkDownload = (id)                => http.get(`/pdf/bulk-jobs/${id}/download`).then(r => r.data)
export const fetchPdfBulkZip    = (id)                => http.get(`/pdf/bulk-jobs/${id}/zip`, { responseType: 'blob' }).then(r => r.data)

// ── E-sign templates (reusable PDF + field layout) ──────────────────────────
export const esignListTemplates   = ()                     => http.get('/esign/templates').then(r => r.data)
export const esignSaveAsTemplate  = (docId, body)          => http.post(`/esign/templates/from-document/${docId}`, body).then(r => r.data)
export const esignDeleteTemplate  = (id)                   => http.delete(`/esign/templates/${id}`)
export const esignUseTemplate     = (id, body)             => http.post(`/esign/templates/${id}/use`, body).then(r => r.data)

export const esignRemindNow       = (id)                   => http.post(`/esign/documents/${id}/remind`).then(r => r.data)
export const esignSetReminders    = (id, enabled)          => http.put(`/esign/documents/${id}/reminders?enabled=${enabled}`).then(r => r.data)
export const esignGetAudit        = (id)                   => http.get(`/esign/documents/${id}/audit`).then(r => r.data)
export const esignDownloadSigned  = (id)                   => http.get(`/esign/documents/${id}/signed-pdf`, { responseType: 'blob' }).then(r => r.data)
export const esignDownloadSource  = (id)                   => http.get(`/esign/documents/${id}/source-pdf`, { responseType: 'blob' }).then(r => r.data)
export const esignListAttachments = (id)                   => http.get(`/esign/documents/${id}/attachments`).then(r => r.data)
export const esignDownloadAttachment = (id, attachmentId)  => http.get(`/esign/documents/${id}/attachments/${attachmentId}`, { responseType: 'blob' }).then(r => r.data)

// ── E-Sign Bulk Batches ────────────────────────────────────
export const esignListBatches     = ({ page = 0, size = 20 } = {}) =>
  http.get(`/esign/batches?page=${page}&size=${size}`).then(r => r.data)
export const esignGetBatch        = (batchId)                       =>
  http.get(`/esign/batches/${batchId}`).then(r => r.data)
export const esignGetBatchDocuments = (batchId, { page = 0, size = 20 } = {}) =>
  http.get(`/esign/batches/${batchId}/documents?page=${page}&size=${size}`).then(r => r.data)

// ── E-Sign (Client — uses signing JWT directly in header) ──
export const esignOpenDocument    = (token)                => http.get(`/esign/sign/${token}`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignSignField       = (token, fieldId, body) => http.put(`/esign/sign/${token}/fields/${fieldId}`, body, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignSubmitDocument  = (token)                => http.post(`/esign/sign/${token}/submit`, {}, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignConsent         = (token)                => http.post(`/esign/sign/${token}/consent`, {}, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignUnsubscribeReminders = (token)           => http.post(`/esign/sign/${token}/unsubscribe`, {}, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignResubscribeReminders = (token)           => http.post(`/esign/sign/${token}/resubscribe`, {}, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignUploadAttachment = (token, file) => {
  const fd = new FormData(); fd.append('file', file)
  return http.post(`/esign/sign/${token}/attachments`, fd, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }).then(r => r.data)
}
export const esignDownloadSignSource = (token) =>
  http.get(`/esign/sign/${token}/source-pdf`, { headers: { Authorization: `Bearer ${token}` }, responseType: 'blob' }).then(r => r.data)

// ── Global search + notifications ───────────────────────────────────────────
export const searchAll                = (q)  => http.get('/search', { params: { q } }).then(r => r.data)
export const getNotifications         = (p = {}) => http.get('/notifications', { params: p }).then(r => r.data)
export const getUnreadNotificationCount = () => http.get('/notifications/unread-count').then(r => r.data.count)
export const markNotificationRead     = (id) => http.post(`/notifications/${id}/read`)
export const markAllNotificationsRead = ()   => http.post('/notifications/read-all')

// ── Webhooks (outgoing) ─────────────────────────────────────────────────────
export const getWebhookEventTypes = (orgId)          => http.get(`/organizations/${orgId}/webhooks/event-types`).then(r => r.data)
export const listWebhooks         = (orgId)          => http.get(`/organizations/${orgId}/webhooks`).then(r => r.data)
export const createWebhook        = (orgId, body)    => http.post(`/organizations/${orgId}/webhooks`, body).then(r => r.data)
export const updateWebhook        = (orgId, id, b)   => http.put(`/organizations/${orgId}/webhooks/${id}`, b).then(r => r.data)
export const deleteWebhook        = (orgId, id)      => http.delete(`/organizations/${orgId}/webhooks/${id}`)
export const rotateWebhookSecret  = (orgId, id)      => http.post(`/organizations/${orgId}/webhooks/${id}/rotate-secret`).then(r => r.data.secret)
export const testWebhook          = (orgId, id)      => http.post(`/organizations/${orgId}/webhooks/${id}/test`).then(r => r.data)
export const listWebhookDeliveries = (orgId, id, page = 0) => http.get(`/organizations/${orgId}/webhooks/${id}/deliveries`, { params: { page, size: 20 } }).then(r => r.data)
export const retryWebhookDelivery = (orgId, deliveryId) => http.post(`/organizations/${orgId}/webhooks/deliveries/${deliveryId}/retry`).then(r => r.data)

// ── Billing (plan, trial, Stripe checkout / portal) ────────────────────────
export const getBillingSummary = ()                 => http.get('/billing').then(r => r.data)
export const startCheckout     = (plan = 'TEAM', interval = 'MONTH') => http.post('/billing/checkout', { plan, interval }).then(r => r.data.url)
export const openBillingPortal = ()                 => http.post('/billing/portal').then(r => r.data.url)

// ── Signer inbox (documents addressed to the signed-in email, across orgs) ──
export const signerGetMe            = ()          => http.get('/signer/me').then(r => r.data)
export const signerSetPassword      = (body)      => http.put('/signer/me/password', body).then(r => r.data)
export const signerListDocuments    = (params)    => http.get('/signer/documents', { params }).then(r => r.data)
export const signerGetCounts        = ()          => http.get('/signer/documents/counts').then(r => r.data)
export const signerStartSigning     = (id)        => http.post(`/signer/documents/${id}/sign-session`).then(r => r.data.token)
export const signerStartViewing     = (id)        => http.post(`/signer/documents/${id}/view-session`).then(r => r.data.token)
export const signerDownloadSignedPdf = (id)       => http.get(`/signer/documents/${id}/signed-pdf`, { responseType: 'blob' }).then(r => r.data)
// Braify users confirm their mailbox once per session before the inbox opens.
export const signerRequestEmailCode = ()          => http.post('/signer/verify-email/request').then(r => r.data)
export const signerConfirmEmailCode = (code)      => http.post('/signer/verify-email/confirm', { code }).then(r => r.data)
/** True when an inbox call was refused because this session hasn't confirmed the mailbox. */
export const needsEmailVerification = (err) => err?.status === 403 && err?.rawData?.reason === 'EMAIL_VERIFICATION_REQUIRED'

// ── E-Sign View (read-only, CC recipients — uses VIEW token) ──
export const esignOpenView        = (token)                => http.get(`/esign/view/${token}`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data)
export const esignViewPdf         = (token)                => http.get(`/esign/view/${token}/pdf`, { headers: { Authorization: `Bearer ${token}` }, responseType: 'blob' }).then(r => r.data)

// ── E-Sign Verify (public) ─────────────────────────────────
export const esignVerifyDocument  = (id)                   => http.get(`/esign/verify/${id}`).then(r => r.data)

// ── Bulk Email Jobs ────────────────────────────────────────
export const bulkEmailCreateJob   = (payload)              => http.post('/bulk-email/jobs', payload).then(r => r.data)
export const bulkEmailListJobs    = ({ page = 0, size = 20 } = {}) =>
  http.get(`/bulk-email/jobs?page=${page}&size=${size}`).then(r => r.data)
export const bulkEmailGetJob      = (id)                   => http.get(`/bulk-email/jobs/${id}`).then(r => r.data)
export const bulkEmailGetStatus   = (id)                   => http.get(`/bulk-email/jobs/${id}/status`).then(r => r.data)
/** One page of a campaign's recipients: { content, page, size, totalElements, totalPages, counts }. */
export const bulkEmailGetRecipients = (id, { filter = 'ALL', search = '', page = 0, size = 100 } = {}) =>
  http.get(`/bulk-email/jobs/${id}/recipients`, {
    params: { filter, page, size, ...(search?.trim() ? { search: search.trim() } : {}) },
  }).then(r => r.data)
export const bulkEmailResend       = (id)                  => http.post(`/bulk-email/jobs/${id}/resend`).then(r => r.data)
export const bulkEmailRetryPending = (id)                  => http.post(`/bulk-email/jobs/${id}/retry-pending`).then(r => r.data)
export const bulkEmailCancelJob    = (id)                  => http.post(`/bulk-email/jobs/${id}/cancel`).then(r => r.data)
export const bulkEmailGetAudit     = (id)                  => http.get(`/bulk-email/jobs/${id}/audit`).then(r => r.data)
export const bulkEmailGetAnalytics = (id)                  => http.get(`/bulk-email/jobs/${id}/analytics`).then(r => r.data)
export const bulkEmailResendSegment = (id, segment, label) =>
  http.post(`/bulk-email/jobs/${id}/resend-segment`, null, { params: { segment, label: label || undefined } }).then(r => r.data)

// ── Bulk Email Suppressions (unsubscribe list) ─────────────
export const bulkEmailListSuppressions = ()      => http.get('/bulk-email/suppressions').then(r => r.data)
export const bulkEmailAddSuppression   = (email) => http.post('/bulk-email/suppressions', { email }).then(r => r.data)
export const bulkEmailRemoveSuppression = (id)   => http.delete(`/bulk-email/suppressions/${id}`).then(r => r.data)

// ── Subscription (Platform Admin) ──────────────────────────
export const getSubscription    = (orgId)           => http.get(`/organizations/${orgId}/subscription`).then(r => r.data)
export const assignSubscription = (orgId, payload)  => http.put(`/organizations/${orgId}/subscription`, payload).then(r => r.data)

// ── Quota config & usage ────────────────────────────────────
export const getQuotaConfig    = (orgId)          => http.get(`/organizations/${orgId}/quota/config`).then(r => r.data)
export const updateQuotaConfig = (orgId, payload) => http.put(`/organizations/${orgId}/quota/config`, payload).then(r => r.data)
export const getUsageHistory   = (orgId)          => http.get(`/organizations/${orgId}/quota/usage`).then(r => r.data)
/** PLATFORM_ADMIN: current-month usage for every organisation. */
export const getAllOrgUsage    = ()               => http.get('/admin/usage').then(r => r.data)

// ── AI Assist (PDF & email templates) ───────────────────────
export const getAiStatus       = ()        => http.get('/ai/status').then(r => r.data)
export const aiTemplateAssist  = (payload) => http.post('/ai/template-assist', payload).then(r => r.data)
/** Draft a template from an uploaded document (.docx/.pdf/.html/.txt). kind: 'PDF' | 'EMAIL'. Nothing is saved. */
export const aiTemplateFromDocument = (file, kind, instructions) => {
  const form = new FormData()
  form.append('file', file, file.name)
  form.append('kind', kind)
  if (instructions) form.append('instructions', instructions)
  return http.post('/ai/template-from-document', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 180000,   // long documents can take a minute or more
  }).then(r => r.data)
}

// ── Org Branding ────────────────────────────────────────────
export const getBranding    = (orgId)           => http.get(`/organizations/${orgId}/branding`).then(r => r.data)
export const updateBranding = (orgId, payload)  => http.put(`/organizations/${orgId}/branding`, payload).then(r => r.data)

// ── Org Cloud Config ────────────────────────────────────────
export const getCloudConfig    = (orgId)          => http.get(`/organizations/${orgId}/cloud-config`).then(r => r.data)
export const updateCloudConfig = (orgId, payload) => http.put(`/organizations/${orgId}/cloud-config`, payload).then(r => r.data)
export const testCloudConfig   = (orgId)          => http.post(`/organizations/${orgId}/cloud-config/test`).then(r => r.data)   // { success, message } — tests the SAVED config

// ── Template Sharing ────────────────────────────────────────
export const shareTemplate        = (payload)     => http.post('/sharing', payload).then(r => r.data)
export const revokeShare          = (id)          => http.delete(`/sharing/${id}`)
export const getReceivedShares    = ()            => http.get('/sharing/received').then(r => r.data)
export const getSentShares        = ()            => http.get('/sharing/sent').then(r => r.data)
export const getSharesForTemplate = (templateId) => http.get(`/sharing/template/${templateId}`).then(r => r.data)

// ── PDF Generation ─────────────────────────────────────────
export const generatePdf = async (templateId, data, filename) => {
  const response = await http.post(
    '/generate-pdf',
    { templateId, data, filename },
    { responseType: 'blob' }
  )
  // Trigger browser download
  const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'document.pdf'
  a.click()
  URL.revokeObjectURL(url)
}

export const previewPdfBlob = async (templateId, data) => {
  const response = await http.post(
    '/preview-pdf',
    { templateId, data },
    { responseType: 'blob' }
  )
  return URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
}

/** Renders a template into an e-sign source file on the server → { fileId } (bulk e-sign rows). */
export const esignRenderSource = (templateId, data) =>
  http.post('/esign/documents/render-source', { templateId, data }).then(r => r.data)

/** Same as previewPdfBlob but returns a base64 data-URL instead of an object URL.
 *  For on-screen previews only (field placement) — the output is watermarked PREVIEW. */
export const generatePdfAsBase64 = async (templateId, data) => {
  const response = await http.post(
    '/preview-pdf',
    { templateId, data },
    { responseType: 'blob' }
  )
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload  = e => resolve(e.target.result)
    reader.onerror = reject
    reader.readAsDataURL(response.data)
  })
}

// ── API Keys ───────────────────────────────────────────────────
export const getApiKeys     = (orgId)          => http.get(`/organizations/${orgId}/api-keys`).then(r => r.data)
export const getAllApiKeys   = ()               => http.get('/admin/api-keys').then(r => r.data)   // Platform Admin: all orgs
export const createApiKey   = (orgId, payload) => http.post(`/organizations/${orgId}/api-keys`, payload).then(r => r.data)
export const revokeApiKey   = (orgId, keyId)   => http.delete(`/organizations/${orgId}/api-keys/${keyId}`)
export const toggleApiKey   = (orgId, keyId)   => http.patch(`/organizations/${orgId}/api-keys/${keyId}/toggle`).then(r => r.data)
export const getApiKeyUsage = (orgId)          => http.get(`/organizations/${orgId}/api-keys/usage`).then(r => r.data)

// ── Org users (admin view via /users/search with orgId filter) ─
export const getUsersByOrg = (orgId) =>
  http.get('/users/search', { params: { q: '', orgId } }).then(r => r.data)

// ── Storage (every uploaded file; addressed by id) ─────────────
/**
 * Upload a file to the caller's organisation storage and get its id back.
 * Pass the id to the feature that uses it (e.g. `sourceFileId` on e-sign create).
 * @param {File|Blob} file
 * @param {'ESIGN_SOURCE'|'BRANDING_LOGO'|'AVATAR'|'TEMPLATE_IMAGE'|'BULK_EMAIL_ATTACHMENT'} purpose
 * @param {string} [filename] - name to use when `file` is a Blob
 * @param {string} [orgId]    - Platform Admin acting for an organisation (e.g. its logo)
 * @returns {Promise<{id, purpose, filename, contentType, sizeBytes, publicUrl}>}
 *          publicUrl is a stable login-free link for public purposes (logo, avatar, template image).
 */
export const uploadToStorage = (file, purpose, filename, orgId) => {
  const form = new FormData()
  form.append('file', file, filename || file.name || 'file')
  const params = new URLSearchParams({ purpose })
  if (orgId) params.set('orgId', orgId)
  return http.post(`/storage/upload?${params}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data)
}


/**
 * A base64 data URL as a Blob (for uploading PDFs the app built or fetched in the browser).
 * `type` overrides the data URL's own type (fetched files often say application/octet-stream).
 */
export const dataUrlToBlob = (dataUrl, type) => {
  const [meta, b64] = dataUrl.split(',')
  type = type || meta.match(/^data:([^;]+)/)?.[1] || 'application/octet-stream'
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

// ── File Storage ───────────────────────────────────────────────
/**
 * Upload a file to the org's configured cloud storage.
 * @param {string} orgId - Organisation ID
 * @param {File}   file  - File object from an <input type="file">
 * @param {object} meta  - Optional: { folder, documentType, documentExpiryDate, description, tags }
 */
export const uploadFile = (orgId, file, meta = {}) => {
  const form = new FormData()
  form.append('file', file)
  if (meta.folder)              form.append('folder', meta.folder)
  if (meta.documentType)        form.append('documentType', meta.documentType)
  if (meta.documentExpiryDate)  form.append('documentExpiryDate', meta.documentExpiryDate)
  if (meta.description)         form.append('description', meta.description)
  if (meta.tags?.length)        meta.tags.forEach(t => form.append('tags', t))
  return http.post(`/organizations/${orgId}/files/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data)
}

export const getFileDownloadUrl = (orgId, fileId) =>
  http.get(`/organizations/${orgId}/files/${fileId}/download`).then(r => r.data)

export const listFiles = (orgId, params = {}) =>
  http.get(`/organizations/${orgId}/files`, { params }).then(r => r.data)


export const deleteFile = (orgId, fileId) =>
  http.delete(`/organizations/${orgId}/files/${fileId}`)

/** Platform Admin — cross-org file list with per-org storage stats. */
export const listAllFiles = (params = {}) =>
  http.get('/admin/files', { params }).then(r => r.data)
