import { Readable } from 'node:stream';
import sharp from 'sharp';
import { InvoiceLogosService } from './invoice-logos.service';
import { PrismaService } from '../prisma/prisma.service';
import { ScopeService } from '../common/scope/scope.service';
import { RoleCode } from '../common/enums/role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('Invoice logo ownership and normalization', () => {
  const user = (role: RoleCode, salonId: string | null = 's1') =>
    ({ userId: 'u1', role, salonId, franchiseId: 'f1' }) as AuthenticatedUser;
  const makeDb = () => ({
    salon: {
      findUnique: jest.fn().mockResolvedValue({ franchiseId: 'f1' }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ franchiseId: 'f1' }),
    },
    invoiceLogo: {
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
  });
  let db: ReturnType<typeof makeDb>, logos: InvoiceLogosService;
  beforeEach(() => {
    db = makeDb();
    logos = new InvoiceLogosService(
      db as unknown as PrismaService,
      new ScopeService(db as unknown as PrismaService),
    );
  });
  it('uses salon override, then business default, then no logo', async () => {
    db.invoiceLogo.findMany.mockResolvedValue([
      { ownerKey: 'franchise:f1', png: Buffer.from('default') },
      { ownerKey: 'salon:s1', png: Buffer.from('override') },
    ]);
    expect(
      (await logos.get(user(RoleCode.MANAGER), 's1')).effectiveLogo,
    ).toContain(Buffer.from('override').toString('base64'));
    db.invoiceLogo.findMany.mockResolvedValue([
      { ownerKey: 'franchise:f1', png: Buffer.from('default') },
    ]);
    expect(
      (await logos.get(user(RoleCode.MANAGER), 's1')).effectiveLogo,
    ).toContain(Buffer.from('default').toString('base64'));
    db.invoiceLogo.findMany.mockResolvedValue([]);
    expect(
      (await logos.get(user(RoleCode.MANAGER), 's1')).effectiveLogo,
    ).toBeNull();
  });
  it('denies managers another salon and the business default', async () => {
    await expect(logos.get(user(RoleCode.MANAGER), 's2')).rejects.toThrow(
      'scope',
    );
    await expect(
      logos.remove(user(RoleCode.MANAGER), 's1', 'business'),
    ).rejects.toThrow('scope');
    expect(db.invoiceLogo.deleteMany).not.toHaveBeenCalled();
  });
  it('denies admins another business', async () => {
    db.salon.findUnique.mockResolvedValue({ franchiseId: 'f2' });
    await expect(logos.get(user(RoleCode.ADMIN), 's2')).rejects.toThrow(
      'franchise',
    );
    expect(db.invoiceLogo.findMany).not.toHaveBeenCalled();
  });
  it('restores inheritance by deleting only the scoped override', async () => {
    await logos.remove(user(RoleCode.MANAGER), 's1', 'salon');
    expect(db.invoiceLogo.deleteMany).toHaveBeenCalledWith({
      where: { ownerKey: 'salon:s1' },
    });
  });
  it('normalizes pixels and preserves transparency without stretching', async () => {
    const bytes = await sharp({
      create: {
        width: 2000,
        height: 200,
        channels: 4,
        background: { r: 10, g: 20, b: 30, alpha: 0.5 },
      },
    })
      .png()
      .toBuffer();
    await logos.upload(
      user(RoleCode.MANAGER),
      's1',
      'salon',
      Readable.from([bytes]),
      'image/png',
    );
    const uploads = db.invoiceLogo.upsert.mock.calls as unknown as [
      { create: { png: Uint8Array } },
    ][];
    const image = await sharp(Buffer.from(uploads[0][0].create.png)).metadata();
    expect([image.format, image.width, image.height, image.hasAlpha]).toEqual([
      'png',
      1600,
      160,
      true,
    ]);
  });
  it('rejects invalid and oversized image data before persistence', async () => {
    await expect(
      logos.upload(
        user(RoleCode.MANAGER),
        's1',
        'salon',
        Readable.from([Buffer.from('invalid')]),
        'image/png',
      ),
    ).rejects.toThrow();
    await expect(
      logos.upload(
        user(RoleCode.MANAGER),
        's1',
        'salon',
        Readable.from([Buffer.alloc(5 * 1024 * 1024 + 1)]),
        'image/png',
      ),
    ).rejects.toThrow('5 MB');
    expect(db.invoiceLogo.upsert).not.toHaveBeenCalled();
  });
});
