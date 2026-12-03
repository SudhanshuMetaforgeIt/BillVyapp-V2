import { ConfigService } from '@nestjs/config';
import { BillWhatsAppService } from './bill-whatsapp.service';
import { billWhatsAppSettings } from './bill-whatsapp.config';
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
const objectContaining = (value: Record<string, unknown>) =>
  expect.objectContaining(value) as Record<string, unknown>;
describe('Paid bill WhatsApp confirmation capture', () => {
  const settings = {
    WHATSAPP_BILLS_ENABLED: 'true',
    WHATSAPP_BILLS_START_AT: '2026-12-03T00:00:00Z',
  };
  function setup(overrides: Record<string, string> = {}) {
    const bill = {
      id: 'b1',
      salonId: 's1',
      customerId: 'c1',
      billNumber: 'BILL-1',
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      paidAmount: '399.00',
      updatedAt: new Date('2026-12-03T01:00:00Z'),
      currency: 'INR',
      salon: { name: 'Salon', franchise: { preferences: null as unknown } },
      customer: {
        whatsappNumber: '+919000000002' as string | null,
        user: {
          firstName: 'Test',
          lastName: 'Customer',
          phone: '9000000001' as string | null,
          isActive: true,
        },
      },
      payments: [{ id: 'p1' }],
    };
    const tx = {
      bill: { findUniqueOrThrow: jest.fn().mockResolvedValue(bill) },
      whatsAppOutbox: { findUnique: jest.fn().mockResolvedValue(null) },
      notification: { create: jest.fn() },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(),
    };
    const service = new BillWhatsAppService(
      tx as never,
      new ConfigService({ ...settings, ...overrides }),
    );
    return { bill, tx, service };
  }
  it('snapshots the approved four-field template using the WhatsApp number', async () => {
    const { tx, service } = setup();
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).toHaveBeenCalledWith({
      data: objectContaining({
        channel: 'WHATSAPP',
        notificationType: 'BILL_WHATSAPP_PAID',
        recipient: '+919000000002',
        status: 'QUEUED',
        whatsappDelivery: {
          create: objectContaining({
            eventKey: 'bill-paid:b1',
            templateName: 'billvy_v2_bill_confirmation',
            language: 'en_IN',
            bodyFields: ['Test Customer', 'Salon', 'BILL-1', '₹399.00'],
            status: 'PENDING',
          }),
        },
      }),
    });
  });
  it('falls back to the billing phone with the business calling code', async () => {
    const { bill, tx, service } = setup();
    bill.customer.whatsappNumber = null;
    bill.salon.franchise.preferences = { phoneCountry: 'US' };
    bill.currency = 'USD';
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).toHaveBeenCalledWith({
      data: objectContaining({ recipient: '+19000000001' }),
    });
  });
  it.each(['DRAFT', 'CANCELLED', 'REFUNDED'])(
    'does not confirm a %s bill',
    async (status) => {
      const { bill, tx, service } = setup();
      bill.status = status;
      await service.queuePaidBill(tx as never, 'b1');
      expect(tx.notification.create).not.toHaveBeenCalled();
    },
  );
  it.each(['UNPAID', 'PARTIAL'])(
    'does not confirm %s payment',
    async (status) => {
      const { bill, tx, service } = setup();
      bill.paymentStatus = status;
      await service.queuePaidBill(tx as never, 'b1');
      expect(tx.notification.create).not.toHaveBeenCalled();
    },
  );
  it('does not backfill payments made before activation or accept unconfirmed payments', async () => {
    const { bill, tx, service } = setup();
    bill.payments = [];
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).not.toHaveBeenCalled();
    bill.payments = [{ id: 'p1' }];
    bill.updatedAt = new Date('2020-01-01');
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).not.toHaveBeenCalled();
  });
  it('deduplicates at bill level even after phone or payment changes', async () => {
    const { tx, service } = setup();
    tx.whatsAppOutbox.findUnique.mockResolvedValue({ id: 'existing' });
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).not.toHaveBeenCalled();
  });
  it('records a failed notification for an invalid WhatsApp number', async () => {
    const { bill, tx, service } = setup();
    bill.customer.whatsappNumber = 'invalid';
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).toHaveBeenCalledWith({
      data: objectContaining({
        recipient: '',
        status: 'FAILED',
        errorMessage: expect.any(String) as string,
      }),
    });
  });
  it('does not stage inactive customer messages', async () => {
    const { bill, tx, service } = setup();
    bill.customer.user.isActive = false;
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.notification.create).toHaveBeenCalledWith({
      data: objectContaining({ recipient: '', status: 'FAILED' }),
    });
  });
  it('pauses capture and direct queueing when disabled', async () => {
    const { tx, service } = setup({ WHATSAPP_BILLS_ENABLED: 'false' });
    await service.capture();
    await service.queuePaidBill(tx as never, 'b1');
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });
  it('requires an explicit activation cutoff and validates template configuration', () => {
    expect(billWhatsAppSettings({}).enabled).toBe(false);
    expect(() =>
      billWhatsAppSettings({ WHATSAPP_BILLS_ENABLED: 'true' }),
    ).toThrow('START_AT');
    expect(() =>
      billWhatsAppSettings({
        ...settings,
        WHATSAPP_BILL_TEMPLATE_NAME: 'bad template',
      }),
    ).toThrow('template');
  });
  it('filters scanner candidates by successful recent payments and an absent outbox event', async () => {
    const { tx, service } = setup();
    await service.capture();
    const calls = tx.$queryRaw.mock.calls as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ][];
    const sql = calls[0][0].join('');
    expect(sql).toContain("p.status = 'SUCCESS'");
    expect(sql).toContain('p.updatedAt >=');
    expect(sql).toContain('NOT EXISTS');
  });
});
