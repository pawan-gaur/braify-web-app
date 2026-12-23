/** Shipping and Delivery Policy: Braify is online only (payment providers require this page). */
import { Link } from 'react-router-dom'
import LegalDoc, { BillingEmail, Fact, Section } from '../components/legal/LegalDoc'

export default function ShippingPolicyPage() {
  return (
    <LegalDoc title="Shipping and Delivery Policy">
      <p className="mt-4 text-sm text-gray-600">
        Braify, provided by <Fact name="legalName" label="Braify Legal Entity" />, is an online service. We don’t sell or
        ship physical goods, so there are no shipping charges or delivery addresses.
      </p>

      <Section heading="1. How the service is delivered">
        <p>You use Braify in a web browser or through our API. A new workspace is available as soon as
          sign-up is complete, or once we approve your request if you asked us to set it up.</p>
      </Section>

      <Section heading="2. After you pay">
        <p>A paid plan normally becomes active within a few minutes of a successful payment. When you pay
          an invoice online, it is marked as paid once the payment provider confirms the payment. Bank
          transfers are recorded after we receive the money.</p>
      </Section>

      <Section heading="3. If something doesn’t arrive">
        <p>If your plan or payment isn’t showing after 24 hours, email <BillingEmail /> with your
          organisation’s name and payment reference. Refunds are covered by our{' '}
          <Link to="/refunds" className="text-accent-600 hover:underline">Refund and Cancellation Policy</Link>.</p>
      </Section>
    </LegalDoc>
  )
}
