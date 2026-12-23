import { ForbiddenException } from '@nestjs/common';
import { UsersService } from './users.service';
import { RoleCode } from '../common/enums/role.enum';
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('Billing staff lookup', () => {
  const prisma = { user: { findMany: jest.fn() } };
  const scope = { assertSalonAccess: jest.fn(), userTableScope: jest.fn() };
  const service = new UsersService(
    prisma as never,
    scope as never,
    {} as never,
    {} as never,
  );
  const actor = {
    userId: 'manager',
    role: RoleCode.MANAGER,
    salonId: 'branch-a',
    franchiseId: 'business',
    sessionId: 'session',
    email: '',
  };
  beforeEach(() => {
    jest.resetAllMocks();
    scope.userTableScope.mockReturnValue({ salonId: 'branch-a' });
  });

  it('searches active staff in the authorized branch and returns only names and IDs', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'staff', firstName: 'Priya', lastName: 'Sharma' },
    ]);
    await expect(
      service.staffOptions(actor, { salonId: 'branch-a', search: ' Pri Sha ' }),
    ).resolves.toHaveLength(1);
    expect(scope.assertSalonAccess).toHaveBeenCalledWith(actor, 'branch-a');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: true,
          role: { code: RoleCode.STAFF, isActive: true },
          AND: [
            { salonId: 'branch-a' },
            { salonId: 'branch-a' },
            {
              OR: [
                { firstName: { contains: 'Pri' } },
                { lastName: { contains: 'Pri' } },
              ],
            },
            {
              OR: [
                { firstName: { contains: 'Sha' } },
                { lastName: { contains: 'Sha' } },
              ],
            },
          ],
        },
        select: { id: true, firstName: true, lastName: true },
        take: 20,
      }),
    );
  });

  it('lists active staff in the authorized branch when search is omitted', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'staff', firstName: 'Amit', lastName: 'Kumar' },
    ]);
    await expect(
      service.staffOptions(actor, { salonId: 'branch-a' }),
    ).resolves.toHaveLength(1);
    expect(scope.assertSalonAccess).toHaveBeenCalledWith(actor, 'branch-a');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: true,
          role: { code: RoleCode.STAFF, isActive: true },
          AND: [{ salonId: 'branch-a' }, { salonId: 'branch-a' }],
        },
        select: { id: true, firstName: true, lastName: true },
        take: 100,
      }),
    );
  });

  it('rejects another branch before querying its staff', async () => {
    scope.assertSalonAccess.mockRejectedValue(new ForbiddenException());
    await expect(
      service.staffOptions(actor, { salonId: 'branch-b', search: 'Pr' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});
