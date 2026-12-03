import { billEmail } from './bill-email';
describe('PDF invoice email message', () => {
  const bill = { billNumber: 'BILL-1', paymentStatus: 'UNPAID', salon: { name: 'Current salon' }, customer: { user: { email: 'customer@example.com' } } };
  it('uses a short message referring to the attached invoice', () => {
    const message = billEmail(bill as never, 'Original salon');
    expect(message.recipient).toBe('customer@example.com');
    expect(message.html).toContain('attached as a PDF');
    expect(message.html).toContain('Original salon');
    expect(message.html).not.toContain('Current salon');
    expect(message.html).not.toContain('<table');
    expect(message.subject).toContain('UNPAID');
  });
  it('escapes untrusted bill numbers and branding', () => {
    const message = billEmail({ ...bill, billNumber: '<script>' } as never, '<img onerror="bad">');
    expect(message.html).not.toContain('<script>');
    expect(message.html).not.toContain('<img');
    expect(message.html).toContain('&lt;script&gt;');
  });
});
