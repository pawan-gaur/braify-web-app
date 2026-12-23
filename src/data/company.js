/**
 * Facts about the business behind Braify, printed on every public policy page. A null shows as a
 * highlighted [blank] on the page. Fill all of them, have counsel review the text, then set
 * `policiesApproved` to remove the "template" notice.
 */
export const COMPANY = {
  legalName: 'Braify Labs', // registered name, exactly as in the KYC documents
  address: '140, Nazim Pura Bhoor, Bulandshahr, Uttar Pradesh 203001, India', // registered address, one line
  governingLaw: null,       // e.g. "India"
  courts: null,             // e.g. "New Delhi, India"
  dataContact: null,        // data protection / grievance contact (name and email)
  billingEmail: 'support@braify.com', // a mailbox someone reads: refunds and billing questions
  effectiveDate: null,      // e.g. "1 January 2027"
  policiesApproved: false,
}

/** Refund promises, used on the refund page. Change them here if you decide differently. */
export const REFUND_TERMS = {
  requestDays: 30,          // how long after a charge a customer can report a billing error
  replyDays: 5,             // working days to answer a request
  bankDays: '5 to 7',       // working days for the money to arrive (Razorpay's normal refund speed)
}
