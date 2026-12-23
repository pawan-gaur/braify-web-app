/**
 * Build-time pre-rendering of the public marketing pages (`npm run build` → scripts/prerender.mjs).
 *
 * Crawlers that don't run JavaScript — most AI crawlers — otherwise get an empty <div id="root">.
 * This module is built with `vite build --ssr` and never ships to the browser. It renders the pages
 * straight from the same components and content the app uses, so the static HTML can't drift.
 *
 * To pre-render another page: add it to `pages()` and <Routes> below, to public/sitemap.xml and to
 * the nginx rule in braify-web-services/ops/nginx/braify-prerender.conf. The page must render
 * without AuthContext / browser globals at module or render time (effects are fine).
 */
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import { Routes, Route } from 'react-router-dom'
import LandingPage from '../pages/LandingPage'
import FeatureDetailPage, { FEATURES, featureTitle } from '../pages/FeatureDetailPage'
import TrustPage from '../pages/TrustPage'
import { FAQ } from '../components/landing/content'
import { PLAN_CATALOG, ENTERPRISE, PAY_AS_YOU_GO, PRICE_LIST, fmtLimit, fmtStorage, fmtUsd } from '../utils/plans'

export const SITE = 'https://braify.com'

const HOME_DESCRIPTION = 'Braify is an all-in-one document automation platform: design PDF templates with a drag-and-drop document builder, create branded email templates, collect legally binding e-signatures, store files and track every action with analytics and a full audit trail. Free plan available.'

function render(path) {
  return renderToString(
    <StaticRouter location={path}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/features/:slug" element={<FeatureDetailPage />} />
        <Route path="/trust" element={<TrustPage />} />
      </Routes>
    </StaticRouter>
  )
}

/** schema.org data for the home page: plans and FAQ come from the same source as the pricing section. */
function homeJsonLd() {
  return [
    {
      '@type': 'SoftwareApplication',
      name: 'Braify',
      url: SITE,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      description: 'Document automation platform: drag-and-drop PDF template builder, email template designer, legally binding e-signatures, file storage, analytics and a REST API for document generation.',
      featureList: Object.values(FEATURES).map(f => f.label),
      offers: PLAN_CATALOG.map(p => ({
        '@type': 'Offer',
        name: p.name,
        price: String(p.monthly),
        priceCurrency: 'USD',
        description: p.tagline,
        url: `${SITE}/get-started`,
      })),
      publisher: { '@id': `${SITE}/#organization` },
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQ.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
  ]
}

/** Every pre-rendered page: { path, title, description, html, jsonLd }. */
export function pages() {
  return [
    {
      path: '/',
      title: 'E-Signature, PDF & Email Template Builder — Braify',
      description: HOME_DESCRIPTION,
      jsonLd: homeJsonLd(),
    },
    ...Object.entries(FEATURES).map(([slug, f]) => ({
      path: `/features/${slug}`,
      title: featureTitle(f),
      description: f.desc,
      jsonLd: [],
    })),
    {
      path: '/trust',
      title: 'Security & Trust — Braify',
      description: 'How Braify protects documents and signatures: e-signature law support, encryption, access control, audit trails and the real status of each compliance framework.',
      jsonLd: [],
    },
  ].map(p => ({ ...p, html: render(p.path) }))
}

/** /llms.txt — a plain-text summary of the product for AI assistants (https://llmstxt.org). */
export function llmsTxt() {
  const plan = p => {
    const price = p.monthly === 0 ? 'free' : `${fmtUsd(p.monthly)}/month (${fmtUsd(p.yearlyPerMonth)}/month billed annually)`
    return `- ${p.name}: ${price}. ${p.users} users, ${fmtLimit(p.pdfs)} PDFs, ${fmtLimit(p.esign)} e-sign documents, `
      + `${fmtLimit(p.emails)} emails and ${fmtLimit(p.apiCalls)} API calls a month, ${fmtStorage(p.storageMb)} storage. ${p.tagline}`
  }
  const extra = PRICE_LIST.map(r => `${r.label} ${fmtUsd(r.team)} ${r.unit}`).join('; ')

  return `# Braify

> Braify is a web-based document automation platform. Teams design PDF templates and email templates in a drag-and-drop editor, generate documents from data, send them for legally binding e-signature, run bulk email campaigns, store files, and track everything with analytics and an audit log. A REST API covers document generation. There is a free plan.

Website: ${SITE}
Sign up (free, no credit card): ${SITE}/get-started

## What Braify does

${Object.entries(FEATURES).map(([slug, f]) => `- [${f.label}](${SITE}/features/${slug}): ${f.desc}`).join('\n')}

## Who it is for

Teams that create, send and sign documents regularly: invoices, receipts, quotations, contracts, offer letters, certificates and reports. Each organisation gets an isolated workspace with roles (Org Admin, Admin, User), per-role feature access and a full audit trail.

## Pricing (USD)

${PLAN_CATALOG.map(plan).join('\n')}
- ${PAY_AS_YOU_GO.name}: ${PAY_AS_YOU_GO.tagline}
- ${ENTERPRISE.name}: from ${fmtUsd(ENTERPRISE.fromMonthly)}/month. ${ENTERPRISE.tagline}

Every new workspace gets the Team plan free for 14 days. Annual billing saves 20%. On Team and Business, usage above the allowance is billed from a price list (Team rates: ${extra}).

## Common questions

${FAQ.map(({ q, a }) => `### ${q}\n${a}`).join('\n\n')}

## More

- [Security & trust](${SITE}/trust): compliance status, encryption, access control and audit trails
- [Privacy policy](${SITE}/privacy)
- [Terms of service](${SITE}/terms)
- [Refund and cancellation policy](${SITE}/refunds)
- [Shipping and delivery policy](${SITE}/shipping)
`
}
