import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import {
  renderInvoicePdf,
  invoiceFileName,
  type InvoiceBill,
} from './invoice-pdf';
import type { InvoiceBranding } from './invoice-branding';
describe('Branded invoice PDF renderer', () => {
  const brand: InvoiceBranding = {
    version: 1,
    name: 'Salon',
    businessName: 'Business',
    address: 'Main Road',
    phone: null,
    email: null,
    logo: null,
    timeZone: 'Asia/Kolkata',
  };
  const bill = (count: number): InvoiceBill =>
    ({
      id: 'b1',
      salonId: 's1',
      billNumber: 'BILL-1',
      billDate: new Date('2026-12-01'),
      createdAt: new Date('2026-12-01T11:02:00Z'),
      currency: 'INR',
      status: 'COMPLETED',
      paymentStatus: 'UNPAID',
      customer: {
        user: { firstName: 'Customer', lastName: null, phone: null },
      },
      appointment: null,
      appliedMembership: null,
      items: Array.from({ length: count }, (_, i) => ({
        description: `Hair cut ${i + 1}`,
        quantity: 1,
        unitPrice: 399,
        membershipDiscount: 0,
        discount: 0,
        taxAmount: 0,
        total: 399,
      })),
      payments: [],
      subtotal: 399 * count,
      discount: 199.5,
      membershipFee: 0,
      tax: 0,
      roundOff: 0,
      total: 399 * count - 199.5,
      paidAmount: 0,
      dueAmount: 399 * count - 199.5,
      notes: null,
    }) as unknown as InvoiceBill;
  it('embeds transparent logo pixels and supports rupee amounts', async () => {
    const png = await sharp({
      create: {
        width: 400,
        height: 100,
        channels: 4,
        background: { r: 5, g: 40, b: 60, alpha: 0.5 },
      },
    })
      .png()
      .toBuffer();
    const bytes = await renderInvoicePdf(bill(1), {
      ...brand,
      logo: png.toString('base64'),
    });
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe('Invoice BILL-1');
  });
  it('paginates many items and long unbroken descriptions', async () => {
    const data = bill(100);
    data.items[0].description = 'LongDescription'.repeat(20);
    const bytes = await renderInvoicePdf(data, brand);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(2);
    expect(doc.getPages().every((p) => p.getWidth() === 595.28)).toBe(true);
  });
  it('makes download names safe for HTTP headers and filesystems', () => {
    expect(invoiceFileName('../bill\r\n"')).toBe('invoice-___bill___.pdf');
  });
});
