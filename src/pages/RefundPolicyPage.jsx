/** Refund and Cancellation Policy (payment providers require this page). Terms: data/company.js. */
import { Link } from 'react-router-dom'
import LegalDoc, { BillingEmail, Fact, Section } from '../components/legal/LegalDoc'
import { REFUND_TERMS as T } from '../data/company'

export default function RefundPolicyPage() {
  return (
    <LegalDoc title="Refund and Cancellation Policy">
      <p className="mt-4 text-sm text-gray-600">
        This policy explains how to cancel Braify and when <Fact name="legalName" label="Braify Legal Entity" /> refunds
        a payment. It forms part of our <Link to="/terms" className="text-accent-600 hover:underline">Terms of Service</Link>.
        If a signed order with us says something different, the order applies.
      </p>

      <Section heading="1. Free trial">
        <p>New workspaces can try the Team plan free for 14 days without a card. If you don’t subscribe,
          the workspace moves to the Free plan and you are not charged.</p>
      </Section>

      <Section heading="2. Cancelling a subscription">
        <p>An organisation admin can cancel at any time from Settings → Plan &amp; Billing. You keep your
          plan until the end of the period you have paid for, and it does not renew after that. Your
          templates and documents are not deleted because you cancel.</p>
        <p>If you pay by invoice, email <BillingEmail /> to cancel. We invoice the service used up to the
          date it ends.</p>
      </Section>

      <Section heading="3. When we refund">
        <p>Fees are otherwise non-refundable, including for part of a billing period or for unused
          allowance. We refund you in full for the amount affected if:</p>
        <ul>
          <li>you were charged twice for the same invoice or period;</li>
          <li>you were charged the wrong amount, or after your cancellation took effect;</li>
          <li>you paid an invoice that we then cancelled; or</li>
          <li>the law gives you a right to a refund.</li>
        </ul>
      </Section>

      <Section heading="4. Asking for a refund">
        <p>Email <BillingEmail /> within {T.requestDays} days of the charge, with your organisation’s name, the
          invoice number or payment reference, and what went wrong. We reply within {T.replyDays} working days.
          This time limit doesn’t reduce any right the law gives you.</p>
      </Section>

      <Section heading="5. How refunds are paid">
        <p>We send refunds to the original payment method, in the currency you paid in. Once we issue a
          refund, it usually takes {T.bankDays} working days to reach you, depending on your bank. Your bank’s own
          exchange rates or fees may change the amount you see.</p>
      </Section>
    </LegalDoc>
  )
}
