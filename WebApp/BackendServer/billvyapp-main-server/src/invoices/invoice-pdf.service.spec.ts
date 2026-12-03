import { InvoicePdfService } from './invoice-pdf.service';
import { captureInvoiceBranding } from './invoice-branding';
import type { InvoiceBill } from './invoice-pdf';
import { PrismaService } from '../prisma/prisma.service';
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('./invoice-branding', () => ({ captureInvoiceBranding: jest.fn() }));
describe('Issued invoice branding', () => {
  const service = new InvoicePdfService({} as PrismaService);
  const capture = jest.mocked(captureInvoiceBranding);
  const original = {
    version: 1,
    name: 'Original salon',
    businessName: 'Business',
    logo: 'original pixels',
    address: 'Original address',
    phone: null,
    email: null,
    timeZone: 'Asia/Kolkata',
  } as const;
  beforeEach(() => {
    jest.clearAllMocks();
    capture.mockResolvedValue(original);
  });
  it('keeps original branding without consulting changed business records', async () => {
    const bill = { invoiceBranding: original } as unknown as InvoiceBill;
    expect(await service.branding({} as never, bill)).toEqual(original);
    expect(capture).not.toHaveBeenCalled();
  });
  it('backfills a legacy issued invoice without changing updatedAt', async () => {
    const tx = { $executeRaw: jest.fn() };
    await service.branding(
      tx as never,
      {
        id: 'b1',
        salonId: 's1',
        status: 'COMPLETED',
        invoiceBranding: null,
      } as InvoiceBill,
    );
    expect(capture).toHaveBeenCalledWith(tx, 's1');
    const calls = tx.$executeRaw.mock.calls as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ][];
    const sql = calls[0][0].join('');
    expect(sql).toContain('invoiceBranding IS NULL');
    expect(sql).not.toContain('updatedAt');
  });
  it('previews drafts without freezing their branding', async () => {
    const tx = { $executeRaw: jest.fn() };
    await service.branding(
      tx as never,
      { salonId: 's1', status: 'DRAFT', invoiceBranding: null } as InvoiceBill,
    );
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
});
