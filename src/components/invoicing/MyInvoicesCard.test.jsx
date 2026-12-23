import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import MyInvoicesCard from './MyInvoicesCard'
import { myInvoices, myInvoicePay, myInvoicePayRefresh } from '../../services/api'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../services/api', () => ({
  myInvoices: vi.fn(), myCreditNotes: vi.fn(() => Promise.resolve([])), myInvoicePay: vi.fn(), myInvoicePayRefresh: vi.fn(),
  myInvoicePdf: vi.fn(), myInvoiceUsageXlsx: vi.fn(), myCreditNotePdf: vi.fn(),
}))

const inv = { id: 'i1', number: 'INV-2026-0001', status: 'ISSUED', periodFrom: '2026-11-01', periodTo: '2026-11-30',
  currency: 'USD', total: 100, balance: 100, dueDate: '2026-12-31', payableOnline: true }
let options

beforeEach(() => {
  vi.clearAllMocks()
  myInvoices.mockResolvedValue([inv])
  myInvoicePay.mockResolvedValue({ key: 'rzp_test', orderId: 'order_1', amount: 10000, currency: 'USD', invoiceNumber: inv.number })
  window.Razorpay = class { constructor(o) { options = o } open() {} }
  options = null
})
afterEach(cleanup)

const startPaying = async () => {
  render(<MyInvoicesCard />)
  fireEvent.click(await screen.findByText('Pay now'))
  await waitFor(() => expect(options).not.toBeNull())
}

describe('MyInvoicesCard online payment', () => {
  it('hides Pay now when the invoice is not payable online', async () => {
    myInvoices.mockResolvedValue([{ ...inv, payableOnline: false }])
    render(<MyInvoicesCard />)
    await screen.findByText(inv.number)
    expect(screen.queryByText('Pay now')).toBeNull()
  })

  it('shows the invoice as paid only after the server confirms it', async () => {
    myInvoicePayRefresh.mockResolvedValue({ ...inv, status: 'PAID', balance: 0, payableOnline: false })
    await startPaying()
    expect(options).toMatchObject({ key: 'rzp_test', order_id: 'order_1', amount: 10000, currency: 'USD' })
    options.handler({})
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(myInvoicePayRefresh).toHaveBeenCalledWith('i1')
    expect(screen.queryByText('Pay now')).toBeNull()
  })

  it('does nothing when the window is closed', async () => {
    await startPaying()
    options.modal.ondismiss()
    await screen.findByText('Pay now')
    expect(myInvoicePayRefresh).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('tells the customer not to pay again when confirmation fails', async () => {
    myInvoicePayRefresh.mockRejectedValue(new Error('offline'))
    await startPaying()
    options.handler({})
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('don’t pay again')))
    expect(toast.error).not.toHaveBeenCalled()
  })
})
