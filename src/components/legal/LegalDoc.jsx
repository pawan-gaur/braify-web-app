/**
 * Shared shell for public legal pages (Privacy, Terms, Refunds, Delivery).
 * Renders a prominent DRAFT banner until COMPANY.policiesApproved is set (data/company.js).
 */
import { Link } from 'react-router-dom'
import { COMPANY } from '../../data/company'

/** A company fact, or a highlighted [blank] while it isn't filled in. */
export function Fact({ name, label }) {
  return COMPANY[name] ? <strong>{COMPANY[name]}</strong>
    : <strong className="bg-amber-100 text-amber-900">[{label}]</strong>
}

/** The billing mailbox as a link. */
export function BillingEmail() {
  return COMPANY.billingEmail
    ? <a href={`mailto:${COMPANY.billingEmail}`} className="text-accent-600 hover:underline">{COMPANY.billingEmail}</a>
    : <Fact name="billingEmail" label="billing email" />
}

export function Section({ heading, children }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold text-gray-900">{heading}</h2>
      <div className="mt-2 space-y-2 text-sm text-gray-600 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ul]:mt-1">
        {children}
      </div>
    </section>
  )
}

export default function LegalDoc({ title, children }) {
  return (
    <div className="min-h-screen bg-white text-gray-800">
      <header className="border-b border-gray-100">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="text-lg font-bold text-gray-900">Braify</Link>
          <Link to="/trust" className="text-sm text-accent-600 hover:underline">Trust Center</Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10">
        {/* Template notice — remove only once counsel has finalised and adopted the text. */}
        {!COMPANY.policiesApproved && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <strong>Template for legal review.</strong> This document is provided as a professionally
          structured starting point and does not constitute legal advice. Bracketed fields
          (e.g. <em>[Braify Legal Entity]</em>, <em>[Governing Law]</em>) must be completed, and the
          text reviewed and adopted, by qualified counsel before it is published or relied upon.
        </div>}

        <h1 className="mt-6 text-3xl font-bold text-gray-900">{title}</h1>
        <p className="mt-1 text-xs text-gray-400">Effective date: {COMPANY.effectiveDate || '[date]'}{!COMPANY.policiesApproved && ' · Draft for review'}</p>

        {children}
      </main>

      <footer className="border-t border-gray-100">
        <div className="max-w-3xl mx-auto px-6 py-6 text-xs text-gray-400">
          © {new Date().getFullYear()} Braify.{' '}
          {[['Terms', '/terms'], ['Privacy', '/privacy'], ['Refunds', '/refunds'], ['Delivery', '/shipping']].map(([l, to]) => (
            <Link key={to} to={to} className="ml-3 hover:underline">{l}</Link>
          ))}
        </div>
      </footer>
    </div>
  )
}
