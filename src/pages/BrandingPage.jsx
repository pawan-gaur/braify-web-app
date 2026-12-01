import { useState, useEffect } from 'react'
import { useAuth, ROLES as USER_ROLES } from '../context/AuthContext'
import { ALL_FEATURES } from '../config/features'
import { useToast } from '../context/ToastContext'
import { getBranding, updateBranding, getCloudConfig, updateCloudConfig, testCloudConfig, getEsignReminderPolicy, updateEsignReminderPolicy, getOrgSmsConfig, updateOrgSmsConfig, testOrgSmsConfig, getOrgEmailConfig, updateOrgEmailConfig, testOrgEmailConfig } from '../services/api'
import SmsProviderForm from '../components/settings/SmsProviderForm'
import EmailProviderForm from '../components/settings/EmailProviderForm'
import SendingDomainPanel from '../components/settings/SendingDomainPanel'
import { Link } from 'react-router-dom'
import useDocumentTitle from '../hooks/useDocumentTitle'
import Breadcrumbs from '../components/ui/Breadcrumbs'
import LogoUpload from '../components/ui/LogoUpload'
import ColorPicker from '../components/ui/ColorPicker'
import { IconCheck, IconX, IconArrowRight } from '../components/ui/icons'

const CRUMBS = [
  { label: 'Dashboard', to: '/' },
  { label: 'Settings' },
  { label: 'Organization Settings' },
]

// Braify design tokens (tailwind.config.js brand / accent).
const DEFAULT_PRIMARY = '#0066FF'
const DEFAULT_ACCENT  = '#6D52E8'

/* ── Feature / role meta ─────────────────────────────────────── */
// From the shared feature list, so every feature (incl. File Storage) gets role access controls.
const FEATURES = ALL_FEATURES.map(f => ({ key: f.key, label: f.label, path: f.icon, description: f.description }))

const ROLES = [
  { key: 'ORG_ADMIN', label: 'Org Admin', locked: true,  desc: 'Always has full access' },
  { key: 'ADMIN',     label: 'Admin',     locked: false, desc: 'Can be restricted' },
  { key: 'USER',      label: 'User',      locked: false, desc: 'Can be restricted' },
]

/* ── Theme presets ───────────────────────────────────────────── */
const PRESETS = [
  { name: 'Braify',  primary: '#0066FF', accent: '#6D52E8' },
  { name: 'Indigo',  primary: '#6366f1', accent: '#818cf8' },
  { name: 'Blue',    primary: '#3b82f6', accent: '#60a5fa' },
  { name: 'Violet',  primary: '#7c3aed', accent: '#a78bfa' },
  { name: 'Rose',    primary: '#e11d48', accent: '#fb7185' },
  { name: 'Emerald', primary: '#059669', accent: '#34d399' },
  { name: 'Amber',   primary: '#d97706', accent: '#fbbf24' },
  { name: 'Cyan',    primary: '#0891b2', accent: '#22d3ee' },
  { name: 'Slate',   primary: '#475569', accent: '#94a3b8' },
]

/* ─────────────────────────────────────────────────────────────── */
export default function OrgSettingsPage() {
  useDocumentTitle('Organization Settings')
  const { user, setFeatureRoleAccess, bulkEnabled } = useAuth()
  const toast = useToast()
  const orgId = user?.organizationId

  const [activeTab, setActiveTab] = useState('identity')
  const [loading,   setLoading]   = useState(true)
  const [saving,    setSaving]    = useState(false)
  const [savingCloud, setSavingCloud] = useState(false)
  const [managedStorage, setManagedStorage] = useState(false)
  const [savingReminders, setSavingReminders] = useState(false)
  const [orgFeatures, setOrgFeatures] = useState([])   // which features org has enabled

  /* E-sign reminder policy form state */
  const [reminderForm, setReminderForm] = useState({
    enabled: true,
    firstReminderAfterHours: 24,
    repeatEveryHours: 24,
    maxReminders: 10,
    smsEnabled: false,
  })

  /* Branding form state */
  const [form, setForm] = useState({
    logoFileId:      null,   // new upload, sent on save
    logoPreview:     null,   // its preview URL
    logoUrl:         null,
    primaryColor:    DEFAULT_PRIMARY,
    accentColor:     DEFAULT_ACCENT,
    emailSenderName: '',
    emailReplyTo:    '',
    footerText:      '',
    featureRoleAccess: null,  // null = no restrictions
  })

  /* Cloud config form state */
  const [cloudForm, setCloudForm] = useState({
    cloud:                  '',
    bucket:                 '',
    path:                   '',
    module:                 '',
    accessKey:              '',
    secretKey:              '',
    awsRegion:              '',
    allowedFileTypes:       [],
    maxUploadSizeMb:        '',
    retentionDays:          '',
    presignedUrlExpiration: '',
  })

  useEffect(() => {
    if (!orgId) return
    setLoading(true)
    Promise.allSettled([
      getBranding(orgId),
      getCloudConfig(orgId),
      getEsignReminderPolicy(orgId),
    ]).then(([brandingResult, cloudResult, reminderResult]) => {
      setOrgFeatures(user?.features ?? [])

      // Reminder policy (falls back to backend defaults on failure)
      if (reminderResult.status === 'fulfilled' && reminderResult.value) {
        const p = reminderResult.value
        setReminderForm({
          enabled: p.enabled ?? true,
          firstReminderAfterHours: p.firstReminderAfterHours ?? 24,
          repeatEveryHours: p.repeatEveryHours ?? 24,
          maxReminders: p.maxReminders ?? 10,
          smsEnabled: !!p.smsEnabled,
        })
      }

      // Branding
      if (brandingResult.status === 'fulfilled') {
        const data = brandingResult.value
        setForm({
          logoFileId:        null,
          logoPreview:       null,
          logoUrl:           data.logoUrl           || null,
          primaryColor:      data.primaryColor      || DEFAULT_PRIMARY,
          accentColor:       data.accentColor       || DEFAULT_ACCENT,
          emailSenderName:   data.emailSenderName   || '',
          emailReplyTo:      data.emailReplyTo      || '',
          footerText:        data.footerText        || '',
          featureRoleAccess: data.featureRoleAccess || buildDefaultAccess(user?.features ?? []),
        })
      } else {
        setForm(f => ({ ...f, featureRoleAccess: buildDefaultAccess(user?.features ?? []) }))
      }

      // Cloud config
      setManagedStorage(cloudResult.status === 'fulfilled' && !!cloudResult.value?.managedStorage)
      if (cloudResult.status === 'fulfilled' && cloudResult.value?.configured) {
        const c = cloudResult.value
        setCloudForm({
          cloud:                  c.cloud                  || '',
          bucket:                 c.bucket                 || '',
          path:                   c.path                   || '',
          module:                 c.module                 || '',
          accessKey:              '',   // always blank — masked value is shown separately
          secretKey:              '',
          awsRegion:              c.awsRegion              || '',
          allowedFileTypes:       c.allowedFileTypes       || [],
          maxUploadSizeMb:        c.maxUploadSizeMb        != null ? String(c.maxUploadSizeMb) : '',
          retentionDays:          c.retentionDays          != null ? String(c.retentionDays)   : '',
          presignedUrlExpiration: c.presignedUrlExpiration != null ? String(c.presignedUrlExpiration) : '',
        })
      }
    }).finally(() => setLoading(false))
  }, [orgId]) // eslint-disable-line react-hooks/exhaustive-deps

  const set         = (key, val) => setForm(f         => ({ ...f, [key]: val }))
  const setCloud    = (key, val) => setCloudForm(f    => ({ ...f, [key]: val }))
  const setReminder = (key, val) => setReminderForm(f => ({ ...f, [key]: val }))

  /* Save reminder policy */
  const handleSaveReminders = async () => {
    setSavingReminders(true)
    try {
      const payload = {
        enabled: !!reminderForm.enabled,
        firstReminderAfterHours: Number(reminderForm.firstReminderAfterHours) || 24,
        repeatEveryHours: Number(reminderForm.repeatEveryHours) || 24,
        maxReminders: Number(reminderForm.maxReminders) || 10,
        smsEnabled: !!reminderForm.smsEnabled,
      }
      const saved = await updateEsignReminderPolicy(orgId, payload)
      setReminderForm({
        enabled: saved.enabled ?? true,
        firstReminderAfterHours: saved.firstReminderAfterHours ?? 24,
        repeatEveryHours: saved.repeatEveryHours ?? 24,
        maxReminders: saved.maxReminders ?? 10,
        smsEnabled: !!saved.smsEnabled,
      })
      toast.success('Reminder policy saved.')
    } catch (err) {
      toast.error(err.message || 'Failed to save reminder policy.')
    } finally {
      setSavingReminders(false)
    }
  }

  /* Save branding */
  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await updateBranding(orgId, form)
      setFeatureRoleAccess(res.featureRoleAccess ?? null)
      // The upload is now the saved logo; keep only its stable URL.
      setForm(f => ({ ...f, logoFileId: null, logoPreview: null, logoUrl: res.logoUrl || null }))
      if (form.primaryColor) document.documentElement.style.setProperty('--brand-primary', form.primaryColor)
      if (form.accentColor)  document.documentElement.style.setProperty('--brand-accent',  form.accentColor)
      toast.success('Settings saved successfully.')
    } catch (err) {
      toast.error(err.message || 'Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  /* Save cloud config */
  const handleSaveCloud = async () => {
    setSavingCloud(true)
    try {
      const payload = {
        cloud:                  cloudForm.cloud   || null,
        bucket:                 cloudForm.bucket  || null,
        path:                   cloudForm.path    || null,
        module:                 cloudForm.module  || null,
        // Only send credentials if the user typed something new (non-empty = replace)
        accessKey:              cloudForm.accessKey  || null,
        secretKey:              cloudForm.secretKey  || null,
        awsRegion:              cloudForm.awsRegion  || null,
        allowedFileTypes:       cloudForm.allowedFileTypes.length ? cloudForm.allowedFileTypes : null,
        maxUploadSizeMb:        cloudForm.maxUploadSizeMb        ? Number(cloudForm.maxUploadSizeMb)        : null,
        retentionDays:          cloudForm.retentionDays          ? Number(cloudForm.retentionDays)          : null,
        presignedUrlExpiration: cloudForm.presignedUrlExpiration ? Number(cloudForm.presignedUrlExpiration) : null,
      }
      const saved = await updateCloudConfig(orgId, payload)
      // The server only saves after writing a test object to the bucket, so a save is a passed test.
      toast.success(payload.cloud ? 'Connected and saved — new files will be stored in your bucket.' : 'Saved — using Braify managed storage.')
      setManagedStorage(!!saved?.managedStorage || !payload.cloud)
    } catch (err) {
      toast.error(err.message || 'Failed to save cloud config.')
    } finally {
      setSavingCloud(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] gap-3 text-ink-4">
        <svg className="animate-spin h-5 w-5 text-brand-500" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
        </svg>
        Loading settings…
      </div>
    )
  }

  const TABS = [
    { id: 'identity', label: 'Identity',      icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'theme',    label: 'Theme & Colors', icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01' },
    { id: 'access',   label: 'Access Control', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
    ...(( user?.features ?? []).includes('E_SIGN')
      ? [{ id: 'reminders', label: 'E-Sign Reminders', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' }]
      : []),
    { id: 'cloud',    label: 'Cloud Storage',  icon: 'M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z' },
    ...(orgId && [USER_ROLES.ORG_ADMIN, USER_ROLES.PLATFORM_ADMIN].includes(user?.role)
      ? [{ id: 'email', label: 'Email', icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
         { id: 'sms', label: 'SMS', icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z' }]
      : []),
  ]

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <Breadcrumbs items={CRUMBS} />

      <div className="flex items-center justify-between mt-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-ink dark:text-white">Organization Settings</h1>
          <p className="text-sm text-ink-3 mt-1">
            Customise your logo, theme, cloud storage, and control who can access each feature.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-ink-8 dark:bg-gray-800 rounded-xl mb-8 w-fit">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all
              ${activeTab === tab.id
                ? 'bg-gradient-accent text-white shadow-soft'
                : 'text-ink-3 hover:text-ink dark:text-gray-400 dark:hover:text-gray-200'
              }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={tab.icon}/>
            </svg>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab: Identity ── */}
      {activeTab === 'identity' && (
        <IdentityTab form={form} set={set} saving={saving} onSave={handleSave} orgId={orgId} />
      )}

      {/* ── Tab: Theme & Colors ── */}
      {activeTab === 'theme' && (
        <ThemeTab form={form} set={set} saving={saving} onSave={handleSave} />
      )}

      {/* ── Tab: Access Control ── */}
      {activeTab === 'access' && (
        <AccessControlTab
          form={form}
          set={set}
          saving={saving}
          onSave={handleSave}
          orgFeatures={orgFeatures}
        />
      )}

      {/* ── Tab: E-Sign Reminders ── */}
      {activeTab === 'reminders' && (
        <RemindersTab
          form={reminderForm}
          set={setReminder}
          saving={savingReminders}
          onSave={handleSaveReminders}
          smsAllowed={bulkEnabled}
        />
      )}

      {/* ── Tab: Email provider ── */}
      {activeTab === 'email' && (
        <div className="max-w-3xl space-y-5">
          <div className="card p-6">
            <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Send from your own domain</h2>
            <p className="text-xs text-ink-3 mt-1 mb-4">
              Bulk campaigns, template emails, e-sign invitations and completion emails go out from your domain through Braify —
              no email provider account needed. Sign-in codes, invitations and password resets always come from Braify.
            </p>
            <SendingDomainPanel orgId={orgId} />
          </div>
          <div className="card p-6">
            <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Use your own email provider (advanced)</h2>
            <p className="text-xs text-ink-3 mt-1 mb-5">
              Already have Resend, SendGrid, Mailgun or an SMTP server? Configure it here and it is used instead of the domain above.
              Leave it on “Platform default” to use the domain above (or Braify's sender).
            </p>
            <EmailProviderForm noneLabel="Platform default"
              load={() => getOrgEmailConfig(orgId)} save={body => updateOrgEmailConfig(orgId, body)} test={to => testOrgEmailConfig(orgId, to)} />
          </div>
        </div>
      )}

      {/* ── Tab: SMS provider ── */}
      {activeTab === 'sms' && (
        <div className="max-w-2xl card p-6">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">SMS provider</h2>
          <p className="text-xs text-ink-3 mt-1 mb-5">
            Send SMS reminders through your own Twilio, Vonage or HTTP gateway account. Leave it on
            “Platform default” to use the provider Braify sets up.
          </p>
          <SmsProviderForm noneLabel="Platform default"
            load={() => getOrgSmsConfig(orgId)} save={body => updateOrgSmsConfig(orgId, body)} test={to => testOrgSmsConfig(orgId, to)} />
        </div>
      )}

      {/* ── Tab: Cloud Storage ── */}
      {activeTab === 'cloud' && (
        <CloudStorageTab
          managed={managedStorage}
          form={cloudForm}
          set={setCloud}
          saving={savingCloud}
          onSave={handleSaveCloud}
          onTest={() => testCloudConfig(orgId)}
        />
      )}
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Tab: E-Sign Reminders — automatic reminder schedule for the org
══════════════════════════════════════════════════════════════════ */
function RemindersTab({ form, set, saving, onSave, smsAllowed }) {
  const num = (key, val) => set(key, val === '' ? '' : Math.max(0, parseInt(val, 10) || 0))
  return (
    <div className="max-w-2xl space-y-6">
      <div className="card p-6 space-y-5">
        <div>
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Automatic reminders</h2>
          <p className="text-xs text-ink-3 mt-1">
            The default schedule for chasing signatures on documents in your organization. Senders can still
            opt an individual document out, or send a manual reminder any time.
          </p>
        </div>

        {/* Master toggle */}
        <label className="flex items-center justify-between gap-4 py-2">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
            Send automatic reminders
            <span className="block text-xs text-ink-3 font-normal">Turn off to disable scheduled reminders org-wide.</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={form.enabled}
            onClick={() => set('enabled', !form.enabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0
              ${form.enabled ? 'bg-gradient-accent' : 'bg-gray-300 dark:bg-gray-600'}`}
          >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform
              ${form.enabled ? 'translate-x-6' : 'translate-x-1'}`}/>
          </button>
        </label>

        <div className={`grid grid-cols-1 sm:grid-cols-3 gap-4 transition-opacity ${form.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <NumberField label="First reminder after" suffix="hours" value={form.firstReminderAfterHours}
            onChange={v => num('firstReminderAfterHours', v)} min={1} max={720}
            hint="Delay from send before the first reminder." />
          <NumberField label="Then repeat every" suffix="hours" value={form.repeatEveryHours}
            onChange={v => num('repeatEveryHours', v)} min={1} max={720}
            hint="Interval between follow-up reminders." />
          <NumberField label="Maximum reminders" suffix="total" value={form.maxReminders}
            onChange={v => num('maxReminders', v)} min={1} max={50}
            hint="Stop after this many per signer." />
        </div>

        <label className={`flex items-center justify-between gap-4 py-2 border-t border-ink-8 dark:border-gray-700 pt-4 ${smsAllowed ? '' : 'opacity-60'}`}>
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
            Also send reminders by SMS {!smsAllowed && <span className="badge badge-brand ml-1 align-middle">Pro</span>}
            <span className="block text-xs text-ink-3 font-normal">
              {smsAllowed
                ? 'Texts a short signing link to signatories who have a phone number. Uses your SMS provider (Settings → SMS) or the platform default.'
                : <>SMS reminders are on the Team plan and above. <Link to="/settings/billing" className="text-brand font-semibold">Upgrade</Link></>}
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={!!form.smsEnabled}
            disabled={!smsAllowed && !form.smsEnabled}   /* after a downgrade it can still be switched off */
            onClick={() => set('smsEnabled', !form.smsEnabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0
              ${form.smsEnabled ? 'bg-gradient-accent' : 'bg-gray-300 dark:bg-gray-600'}`}
          >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform
              ${form.smsEnabled ? 'translate-x-6' : 'translate-x-1'}`}/>
          </button>
        </label>

        <p className="text-xs text-ink-3">
          Reminders never extend a document’s expiry — they stop automatically once it’s signed or expires.
        </p>
      </div>

      <SaveBar saving={saving} onSave={onSave} />
    </div>
  )
}

function NumberField({ label, suffix, value, onChange, min, max, hint }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="number" min={min} max={max} value={value}
          onChange={e => onChange(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900
                     text-sm text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-accent-400"
        />
        <span className="text-xs text-ink-3 whitespace-nowrap">{suffix}</span>
      </div>
      {hint && <p className="text-[11px] text-ink-3 mt-1">{hint}</p>}
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Tab: Identity — Logo + Email Sender + Footer
══════════════════════════════════════════════════════════════════ */
function IdentityTab({ form, set, saving, onSave, orgId }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Left column */}
      <div className="space-y-6">
        {/* Logo */}
        <div className="card p-6">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-1">Organisation Logo</h2>
          <p className="text-xs text-gray-400 mb-4">
            Appears in PDF document headers, outgoing emails, and the web app navigation.
          </p>
          <LogoUpload
            logoPreview={form.logoPreview}
            logoUrl={form.logoUrl}
            orgId={orgId}
            onChange={({ fileId, preview, url }) => {
              set('logoFileId', fileId ?? null); set('logoPreview', preview ?? null); set('logoUrl', url ?? null)
            }}
            label=""
          />
        </div>

        {/* Email sender */}
        <div className="card p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Email Sender</h2>
            <p className="text-xs text-gray-400 mt-0.5">Shown in the From field of outgoing emails.</p>
          </div>
          <div>
            <label className="form-label">Sender Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="Acme Corp"
              value={form.emailSenderName}
              onChange={e => set('emailSenderName', e.target.value)}
              maxLength={100}
            />
          </div>
          <div>
            <label className="form-label">Reply-To Address</label>
            <input
              type="email"
              className="form-input"
              placeholder="hello@acme.com"
              value={form.emailReplyTo}
              onChange={e => set('emailReplyTo', e.target.value)}
            />
            <p className="text-[11px] text-gray-400 mt-1">
              Recipients will reply to this address. Leave blank to use the system default.
            </p>
          </div>
        </div>

        {/* Footer text */}
        <div className="card p-6">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-1">Custom Footer</h2>
          <p className="text-xs text-gray-400 mb-3">Appended to every generated PDF footer. HTML is not supported.</p>
          <textarea
            className="form-input resize-none"
            rows={3}
            maxLength={500}
            placeholder="© 2026 Acme Corp · All rights reserved · acme.com"
            value={form.footerText}
            onChange={e => set('footerText', e.target.value)}
          />
          <p className="text-[10px] text-gray-400 text-right mt-1">{form.footerText.length}/500</p>
        </div>

        <SaveBar saving={saving} onSave={onSave} />
      </div>

      {/* Right column: Live preview */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Live Preview</h2>
        <PdfPreview form={form} />
        <EmailPreview form={form} />
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Tab: Theme & Colors
══════════════════════════════════════════════════════════════════ */
function ThemeTab({ form, set, saving, onSave }) {
  const isActive = (preset) =>
    preset.primary === form.primaryColor && preset.accent === form.accentColor

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Left column */}
      <div className="space-y-6">
        {/* Preset themes */}
        <div className="card p-6">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-1">Theme Presets</h2>
          <p className="text-xs text-gray-400 mb-4">
            Pick a preset or customise the colors below. Affects PDF headers, email accents, and the application UI.
          </p>
          <div className="grid grid-cols-4 gap-3">
            {PRESETS.map(preset => (
              <button
                key={preset.name}
                type="button"
                onClick={() => { set('primaryColor', preset.primary); set('accentColor', preset.accent) }}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all
                  ${isActive(preset)
                    ? 'border-brand-400 dark:border-brand-500 shadow-md'
                    : 'border-ink-7 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-500'
                  }`}
                title={preset.name}
              >
                {/* Color swatch */}
                <div className="w-10 h-10 rounded-lg shadow-sm relative overflow-hidden">
                  <div className="absolute inset-0" style={{ background: preset.primary }} />
                  <div className="absolute bottom-0 right-0 w-5 h-5 rounded-tl-lg" style={{ background: preset.accent }} />
                </div>
                <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400">{preset.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom colors */}
        <div className="card p-6 space-y-5">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Custom Colors</h2>
          <div>
            <ColorPicker
              value={form.primaryColor}
              onChange={v => set('primaryColor', v)}
              label="Primary Color"
            />
            <p className="text-[11px] text-gray-400 mt-2">
              Used for headings, buttons, PDF borders, and email accents.
            </p>
          </div>
          <div>
            <ColorPicker
              value={form.accentColor}
              onChange={v => set('accentColor', v)}
              label="Accent / Secondary Color"
            />
            <p className="text-[11px] text-gray-400 mt-2">
              Used for highlights, badges, and secondary UI elements.
            </p>
          </div>
        </div>

        <SaveBar saving={saving} onSave={onSave} />
      </div>

      {/* Right column: App theme preview */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Theme Preview</h2>
        <AppThemePreview form={form} />
        <PdfPreview form={form} />
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Tab: Access Control
══════════════════════════════════════════════════════════════════ */
function AccessControlTab({ form, set, saving, onSave, orgFeatures }) {
  // Build access state from form (null = all roles allowed → convert to default)
  const access = form.featureRoleAccess || buildDefaultAccess(orgFeatures)

  const isAllowed = (featureKey, roleKey) => {
    const roles = access[featureKey]
    if (!roles) return true   // no entry = all allowed
    return roles.includes(roleKey)
  }

  const toggle = (featureKey, roleKey) => {
    if (roleKey === 'ORG_ADMIN') return   // ORG_ADMIN is always locked
    const current = access[featureKey] || ROLES.map(r => r.key)
    const next = current.includes(roleKey)
      ? current.filter(r => r !== roleKey)
      : [...current, roleKey]
    // Always keep ORG_ADMIN
    const safe = next.includes('ORG_ADMIN') ? next : ['ORG_ADMIN', ...next]
    set('featureRoleAccess', { ...access, [featureKey]: safe })
  }

  // Only show features the org has enabled
  const enabledFeatures = FEATURES.filter(f => orgFeatures.includes(f.key))

  return (
    <div className="space-y-6">
      {/* Info banner */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl px-5 py-4">
        <div className="flex items-start gap-3">
          <svg className="w-5 h-5 text-blue-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <div>
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">How access control works</p>
            <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
              Configure which user roles can access each platform feature. <strong>Org Admin</strong> always has full
              access and cannot be restricted. Changes take effect immediately — users will lose access to
              unchecked features on their next page load.
            </p>
          </div>
        </div>
      </div>

      {enabledFeatures.length === 0 ? (
        <div className="card p-12 text-center text-gray-400">
          <p className="text-sm">No features enabled for this organisation.</p>
          <p className="text-xs mt-1">Ask a Platform Admin to enable features first.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40">
                <th className="text-left px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider w-1/2">
                  Feature
                </th>
                {ROLES.map(role => (
                  <th key={role.key} className="px-4 py-4 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full
                        ${role.key === 'ORG_ADMIN' ? 'bg-accent-100 text-accent-700 dark:bg-accent-900/40 dark:text-accent-300'
                          : role.key === 'ADMIN'   ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {role.label}
                      </span>
                      {role.locked && (
                        <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                          </svg>
                          Always
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
              {enabledFeatures.map(feature => (
                <tr key={feature.key} className="hover:bg-gray-50/80 dark:hover:bg-gray-800/40 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 text-gray-500 dark:text-gray-400 shrink-0">
                        <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={feature.path}/>
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{feature.label}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{feature.description}</p>
                      </div>
                    </div>
                  </td>
                  {ROLES.map(role => (
                    <td key={role.key} className="px-4 py-4 text-center">
                      {role.locked ? (
                        /* ORG_ADMIN always allowed — locked checkbox */
                        <div className="flex justify-center">
                          <div className="w-5 h-5 rounded bg-accent-500 flex items-center justify-center cursor-not-allowed opacity-80">
                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>
                            </svg>
                          </div>
                        </div>
                      ) : (
                        /* Toggleable checkbox */
                        <div className="flex justify-center">
                          <button
                            type="button"
                            onClick={() => toggle(feature.key, role.key)}
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all
                              ${isAllowed(feature.key, role.key)
                                ? 'bg-brand-600 border-brand-600 hover:bg-brand-700'
                                : 'border-gray-300 dark:border-gray-600 hover:border-brand-400'
                              }`}
                          >
                            {isAllowed(feature.key, role.key) && (
                              <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>
                              </svg>
                            )}
                          </button>
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary */}
      {enabledFeatures.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Current Configuration</p>
          <div className="flex flex-wrap gap-2">
            {enabledFeatures.map(feature => {
              const roles = (access[feature.key] || ROLES.map(r => r.key))
                .filter(r => r !== 'ORG_ADMIN')
              const allOthers = roles.length === 2
              return (
                <div key={feature.key}
                  className="flex items-center gap-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2">
                  <div className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0">
                    <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={feature.path}/>
                    </svg>
                  </div>
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{feature.label}</span>
                  <IconArrowRight className="w-3.5 h-3.5 text-gray-400" />
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full
                    ${allOthers
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                    }`}>
                    {allOthers ? 'All roles' : roles.join(', ') || 'Org Admin only'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <SaveBar saving={saving} onSave={onSave} />
    </div>
  )
}

/* ── Save bar ─────────────────────────────────────────────────── */
function SaveBar({ saving, onSave }) {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="btn btn-primary px-8"
      >
        {saving ? (
          <span className="flex items-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
            </svg>
            Saving…
          </span>
        ) : 'Save Changes'}
      </button>
    </div>
  )
}

/* ── PDF document preview ─────────────────────────────────────── */
function PdfPreview({ form }) {
  return (
    <div className="card p-0 overflow-hidden">
      <div className="px-5 py-4 flex items-center gap-4 bg-white dark:bg-gray-800"
        style={{ borderBottom: `3px solid ${form.primaryColor}` }}>
        {(form.logoPreview || form.logoUrl) ? (
          <img src={form.logoPreview || form.logoUrl} alt="Logo" className="h-10 max-w-[100px] object-contain shrink-0" />
        ) : (
          <div className="w-14 h-10 rounded border-2 border-dashed border-gray-200 dark:border-gray-600
                          flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
          </div>
        )}
        <div>
          <p className="text-sm font-bold text-gray-800 dark:text-gray-100">Document Title</p>
          <p className="text-xs text-gray-400">Generated {new Date().toLocaleDateString()}</p>
        </div>
      </div>
      <div className="px-5 py-4 space-y-2 bg-white dark:bg-gray-800">
        <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded w-3/4" />
        <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded w-full" />
        <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded w-5/6" />
      </div>
      <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
        <p className="text-[10px] text-gray-400 text-center">
          {form.footerText || '© Your Organisation · All rights reserved'}
        </p>
      </div>
    </div>
  )
}

/* ── Email preview ───────────────────────────────────────────── */
function EmailPreview({ form }) {
  return (
    <div className="card overflow-hidden">
      <div className="h-1.5 w-full" style={{ background: form.primaryColor }} />
      <div className="p-5 bg-white dark:bg-gray-800">
        <div className="flex items-center gap-3 mb-4">
          {(form.logoPreview || form.logoUrl) ? (
            <img src={form.logoPreview || form.logoUrl} alt="Logo" className="h-8 max-w-[80px] object-contain" />
          ) : (
            <div className="w-10 h-8 rounded border-2 border-dashed border-gray-200 dark:border-gray-600
                            flex items-center justify-center">
              <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
            </div>
          )}
          <div>
            <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
              From: {form.emailSenderName || 'Your Organisation'}
            </p>
            {form.emailReplyTo && (
              <p className="text-[10px] text-gray-400">Reply-to: {form.emailReplyTo}</p>
            )}
          </div>
        </div>
        <div className="space-y-1.5 mb-4">
          <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded w-2/3" />
          <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded w-full" />
          <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded w-4/5" />
        </div>
        <div className="inline-block text-xs font-bold text-white px-4 py-2 rounded-lg"
          style={{ background: form.primaryColor }}>
          View Document
        </div>
        <p className="text-[10px] text-gray-400 mt-3 text-center">
          {form.footerText || '© Your Organisation · All rights reserved'}
        </p>
      </div>
    </div>
  )
}

/* ── App theme preview ───────────────────────────────────────── */
function AppThemePreview({ form }) {
  const p = form.primaryColor || DEFAULT_PRIMARY
  const a = form.accentColor  || DEFAULT_ACCENT

  return (
    <div className="card overflow-hidden">
      {/* Mock top nav */}
      <div className="px-4 py-3 flex items-center gap-3" style={{ background: p }}>
        {(form.logoPreview || form.logoUrl) ? (
          <img src={form.logoPreview || form.logoUrl} alt="Logo" className="h-7 max-w-[80px] object-contain" />
        ) : (
          <div className="flex items-center gap-1.5">
            <div className="w-6 h-6 rounded bg-white/20" />
            <span className="text-white text-sm font-bold">Your App</span>
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <div className="w-16 h-5 rounded bg-white/20" />
          <div className="w-7 h-7 rounded-full bg-white/30" />
        </div>
      </div>

      {/* Mock sidebar + content */}
      <div className="flex min-h-[120px]">
        <div className="w-28 border-r border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-3 space-y-1.5">
          {[true, false, false, false].map((active, i) => (
            <div key={i}
              className={`h-5 rounded-lg flex items-center px-2 text-[9px] font-bold
                ${active ? 'text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-400'}`}
              style={active ? { background: p } : {}}>
              {active ? 'Dashboard' : ''}
            </div>
          ))}
        </div>
        <div className="flex-1 p-4 space-y-3">
          <div className="flex gap-2">
            <div className="h-7 px-4 rounded-lg text-[10px] font-bold text-white flex items-center"
              style={{ background: p }}>
              Primary Button
            </div>
            <div className="h-7 px-4 rounded-lg text-[10px] font-bold text-white flex items-center"
              style={{ background: a }}>
              Accent
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: p }} />
            <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded flex-1" />
          </div>
          <div className="flex gap-2 items-center">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: a }} />
            <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded w-3/4" />
          </div>
        </div>
      </div>

      {/* Color chips */}
      <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-700 flex items-center gap-4 bg-white dark:bg-gray-800">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md shadow-sm" style={{ background: p }} />
          <div>
            <p className="text-[10px] font-bold text-gray-500 uppercase">Primary</p>
            <p className="text-xs font-mono text-gray-500 uppercase">{p}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md shadow-sm" style={{ background: a }} />
          <div>
            <p className="text-[10px] font-bold text-gray-500 uppercase">Accent</p>
            <p className="text-xs font-mono text-gray-500 uppercase">{a}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Tab: Cloud Storage — AWS / Azure / GCP credentials & upload policy
══════════════════════════════════════════════════════════════════ */

const CLOUD_PROVIDERS = [
  {
    key: 'AWS',
    label: 'Amazon Web Services',
    short: 'AWS',
    color: '#FF9900',
    icon: (
      <svg viewBox="0 0 40 24" className="w-10 h-6 fill-current">
        <text x="0" y="18" fontSize="16" fontWeight="bold" fontFamily="sans-serif">AWS</text>
      </svg>
    ),
  },
  {
    key: 'AZURE',
    label: 'Microsoft Azure',
    short: 'Azure',
    color: '#0078D4',
    icon: (
      <svg viewBox="0 0 40 24" className="w-10 h-6 fill-current">
        <text x="0" y="18" fontSize="11" fontWeight="bold" fontFamily="sans-serif">Azure</text>
      </svg>
    ),
  },
  {
    key: 'GCP',
    label: 'Google Cloud Platform',
    short: 'GCP',
    color: '#4285F4',
    icon: (
      <svg viewBox="0 0 40 24" className="w-10 h-6 fill-current">
        <text x="0" y="18" fontSize="13" fontWeight="bold" fontFamily="sans-serif">GCP</text>
      </svg>
    ),
  },
]

const COMMON_FILE_TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'zip']

function CloudStorageTab({ managed, form, set, saving, onSave, onTest }) {
  const [fileTypeInput, setFileTypeInput] = useState('')
  const [testing, setTesting]   = useState(false)
  const [testResult, setTestResult] = useState(null)   // { success, message }
  const runTest = async () => {
    setTesting(true); setTestResult(null)
    try { setTestResult(await onTest()) }
    catch (e) { setTestResult({ success: false, message: e.message }) }
    finally { setTesting(false) }
  }

  const addFileType = (type) => {
    const normalized = type.trim().toLowerCase().replace(/^\./, '')
    if (!normalized || form.allowedFileTypes.includes(normalized)) return
    set('allowedFileTypes', [...form.allowedFileTypes, normalized])
    setFileTypeInput('')
  }

  const removeFileType = (type) => {
    set('allowedFileTypes', form.allowedFileTypes.filter(t => t !== type))
  }

  const handleFileTypeKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addFileType(fileTypeInput)
    }
  }

  return (
    <div className="space-y-6">

      {/* Managed storage — no setup needed */}
      {managed && (
        <div className="alert-success border rounded-xl px-5 py-4 text-sm">
          <p className="font-semibold">Using Braify managed storage — no setup needed.</p>
          <p className="mt-1">Your files, e-sign documents and logo are stored securely by Braify. Configure your own bucket below only if you need data in your own cloud account; new files then go there, and existing files stay readable.</p>
        </div>
      )}

      {/* Own bucket: test the saved connection; switching back to managed storage */}
      {!managed && form.cloud && (
        <div className="card p-4 flex items-start justify-between gap-4 flex-wrap">
          <div className="text-sm text-ink-3 max-w-xl">
            Saving checks that Braify can write to the bucket first, so a wrong key or bucket name is never
            switched on. Files already stored stay readable if you change bucket later.
            {testResult && (
              <p className={`mt-2 font-medium ${testResult.success ? 'text-emerald-600' : 'text-rose-600'}`}>{testResult.message}</p>
            )}
          </div>
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="btn btn-outline btn-sm" onClick={runTest} disabled={testing}>
              {testing ? 'Testing…' : 'Test saved connection'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm"
              title="New files go back to Braify managed storage; files in your bucket stay readable"
              onClick={() => { set('cloud', ''); set('bucket', '') }}>
              Use managed storage instead
            </button>
          </div>
        </div>
      )}

      {/* Info banner */}
      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl px-5 py-4">
        <div className="flex items-start gap-3">
          <svg className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
          </svg>
          <div>
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Credentials are stored securely</p>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
              Access and secret keys are encrypted at rest and only displayed in masked form.
              Leave the credential fields blank to keep existing stored values unchanged.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ── Left column: Provider + Credentials ── */}
        <div className="space-y-6">

          {/* Cloud provider */}
          <div className="card p-6">
            <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-1">Cloud Provider</h2>
            <p className="text-xs text-gray-400 mb-4">Select the storage backend for this organisation's files.</p>
            <div className="grid grid-cols-3 gap-3">
              {CLOUD_PROVIDERS.map(provider => (
                <button
                  key={provider.key}
                  type="button"
                  onClick={() => {
                    set('cloud', provider.key)
                    if (provider.key !== 'AWS') set('awsRegion', '')
                  }}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all
                    ${form.cloud === provider.key
                      ? 'border-brand-400 dark:border-brand-500 bg-brand-50 dark:bg-brand-900/20 shadow-md'
                      : 'border-ink-7 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                    }`}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-black"
                    style={{ background: provider.color }}
                  >
                    {provider.short}
                  </div>
                  <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-400 text-center leading-tight">
                    {provider.label}
                  </span>
                  {form.cloud === provider.key && (
                    <div className="w-4 h-4 rounded-full bg-brand-500 flex items-center justify-center">
                      <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/>
                      </svg>
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Credentials */}
          <div className="card p-6 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Credentials</h2>
              <p className="text-xs text-gray-400 mt-0.5">Leave blank to keep the currently stored value.</p>
            </div>

            <div>
              <label className="form-label">Access Key</label>
              <input
                type="password"
                className="form-input font-mono"
                placeholder="Paste new access key to replace"
                value={form.accessKey}
                onChange={e => set('accessKey', e.target.value)}
                autoComplete="new-password"
              />
            </div>

            <div>
              <label className="form-label">Secret Key</label>
              <input
                type="password"
                className="form-input font-mono"
                placeholder="Paste new secret key to replace"
                value={form.secretKey}
                onChange={e => set('secretKey', e.target.value)}
                autoComplete="new-password"
              />
            </div>

            {/* AWS Region — only show for AWS */}
            {(form.cloud === 'AWS' || !form.cloud) && (
              <div>
                <label className="form-label">AWS Region</label>
                <select
                  className="form-input"
                  value={form.awsRegion}
                  onChange={e => set('awsRegion', e.target.value)}
                >
                  <option value="">— Select region —</option>
                  <option value="us-east-1">us-east-1 (N. Virginia)</option>
                  <option value="us-east-2">us-east-2 (Ohio)</option>
                  <option value="us-west-1">us-west-1 (N. California)</option>
                  <option value="us-west-2">us-west-2 (Oregon)</option>
                  <option value="eu-west-1">eu-west-1 (Ireland)</option>
                  <option value="eu-west-2">eu-west-2 (London)</option>
                  <option value="eu-central-1">eu-central-1 (Frankfurt)</option>
                  <option value="ap-south-1">ap-south-1 (Mumbai)</option>
                  <option value="ap-southeast-1">ap-southeast-1 (Singapore)</option>
                  <option value="ap-southeast-2">ap-southeast-2 (Sydney)</option>
                  <option value="ap-northeast-1">ap-northeast-1 (Tokyo)</option>
                  <option value="sa-east-1">sa-east-1 (São Paulo)</option>
                  <option value="ca-central-1">ca-central-1 (Canada)</option>
                  <option value="af-south-1">af-south-1 (Cape Town)</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* ── Right column: Storage + Upload Policy ── */}
        <div className="space-y-6">

          {/* Storage coordinates */}
          <div className="card p-6 space-y-4">
            <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Storage Location</h2>

            <div>
              <label className="form-label">Bucket / Container Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="my-company-documents"
                value={form.bucket}
                onChange={e => set('bucket', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">Path Prefix</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="org/docs"
                  value={form.path}
                  onChange={e => set('path', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Module</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="claims, kyc…"
                  value={form.module}
                  onChange={e => set('module', e.target.value)}
                />
                <p className="text-[10px] text-gray-400 mt-1">Domain grouping for routing logic.</p>
              </div>
            </div>
          </div>

          {/* Upload policy */}
          <div className="card p-6 space-y-4">
            <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">Upload Policy</h2>

            {/* Allowed file types */}
            <div>
              <label className="form-label">Allowed File Types</label>
              {/* Quick-add chips */}
              <div className="flex flex-wrap gap-1.5 mb-2">
                {COMMON_FILE_TYPES.map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addFileType(type)}
                    disabled={form.allowedFileTypes.includes(type)}
                    className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold transition-all
                      ${form.allowedFileTypes.includes(type)
                        ? 'bg-brand-100 text-brand-700 border-brand-300 dark:bg-brand-900/40 dark:text-brand-300 dark:border-brand-700 cursor-default'
                        : 'border-ink-7 text-ink-3 hover:border-brand-300 hover:text-brand-600 dark:border-gray-700 dark:text-gray-400'
                      }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {form.allowedFileTypes.includes(type)
                        ? <IconCheck className="w-3 h-3" />
                        : '+'}
                      {type}
                    </span>
                  </button>
                ))}
              </div>
              {/* Custom type input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  className="form-input flex-1"
                  placeholder="Custom type (e.g. heic)"
                  value={fileTypeInput}
                  onChange={e => setFileTypeInput(e.target.value)}
                  onKeyDown={handleFileTypeKeyDown}
                />
                <button
                  type="button"
                  onClick={() => addFileType(fileTypeInput)}
                  className="btn btn-secondary text-sm px-3"
                >
                  Add
                </button>
              </div>
              {/* Selected types */}
              {form.allowedFileTypes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {form.allowedFileTypes.map(type => (
                    <span key={type}
                      className="flex items-center gap-1 text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-2 py-0.5 rounded-full">
                      .{type}
                      <button
                        type="button"
                        onClick={() => removeFileType(type)}
                        className="text-gray-400 hover:text-red-500 transition-colors ml-0.5"
                      >
                        <IconX className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {form.allowedFileTypes.length === 0 && (
                <p className="text-[11px] text-gray-400 mt-1">No restriction — all file types accepted.</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">Max Upload Size (MB)</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  className="form-input"
                  placeholder="10"
                  value={form.maxUploadSizeMb}
                  onChange={e => set('maxUploadSizeMb', e.target.value)}
                />
                <p className="text-[11px] text-ink-4 mt-1">Up to 10 MB (the platform's upload limit).</p>
              </div>
            </div>

            <div>
              <label className="form-label">Pre-signed URL Expiry (Minutes)</label>
              <input
                type="number"
                min="1"
                className="form-input"
                placeholder="15"
                value={form.presignedUrlExpiration}
                onChange={e => set('presignedUrlExpiration', e.target.value)}
              />
              <p className="text-[11px] text-gray-400 mt-1">
                How long generated download/upload URLs stay valid.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Config summary */}
      {(form.cloud || form.bucket) && (
        <div className="bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-xl p-5">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Configuration Summary</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Provider',      value: form.cloud || '—' },
              { label: 'Bucket',        value: form.bucket || '—' },
              { label: 'Region',        value: form.awsRegion || (form.cloud === 'AWS' ? '—' : 'N/A') },
              { label: 'Max Upload',    value: form.maxUploadSizeMb ? `${form.maxUploadSizeMb} MB` : '—' },
              { label: 'Retention',     value: form.retentionDays ? `${form.retentionDays} days` : '—' },
              { label: 'URL Expiry',    value: form.presignedUrlExpiration ? `${form.presignedUrlExpiration} min` : '—' },
            ].map(item => (
              <div key={item.label}>
                <p className="text-[10px] text-gray-400 font-semibold uppercase">{item.label}</p>
                <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 mt-0.5">{item.value}</p>
              </div>
            ))}
          </div>
          {form.allowedFileTypes.length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] text-gray-400 font-semibold uppercase mb-1">Allowed Types</p>
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                {form.allowedFileTypes.map(t => `.${t}`).join(', ')}
              </p>
            </div>
          )}
        </div>
      )}

      <SaveBar saving={saving} onSave={onSave} />
    </div>
  )
}

/* ── Helper: build default access map (all roles allowed) ─────── */
function buildDefaultAccess(orgFeatures) {
  if (!orgFeatures?.length) return {}
  const allRoles = ROLES.map(r => r.key)
  return Object.fromEntries(orgFeatures.map(f => [f, allRoles]))
}

