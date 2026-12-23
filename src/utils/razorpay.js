/** Razorpay's hosted checkout. The script must come from Razorpay itself (never bundled). */
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'
let loading = null

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve()
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT
    s.onload = resolve
    s.onerror = () => {
      loading = null   // so the next click tries again
      s.remove()
      reject(new Error('Could not load the payment window. Check your connection or ad blocker and try again.'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/**
 * Opens the payment window for a checkout returned by `myInvoicePay`.
 * @returns {Promise<boolean>} true when Razorpay reports success, false when the user closed it.
 *   "true" is only a hint: the server confirms the payment with Razorpay before recording it.
 */
export async function openRazorpay(checkout) {
  await loadRazorpay()
  return new Promise(resolve => {
    new window.Razorpay({
      key: checkout.key,
      order_id: checkout.orderId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: 'Braify',
      description: `Invoice ${checkout.invoiceNumber}`,
      prefill: { name: checkout.customerName || '', email: checkout.customerEmail || '' },
      theme: { color: '#0066FF' },
      handler: () => resolve(true),
      modal: { ondismiss: () => resolve(false), confirm_close: true },
    }).open()
  })
}
