import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { RoleCode } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import { ScopeService } from '../common/scope/scope.service';
import { validate } from 'class-validator';
import { CreateUserDto } from './dto/create-user.dto';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

const actor: AuthenticatedUser = {
  userId: 'sa-1',
  email: 'root@example.com',
  role: RoleCode.SUPER_ADMIN,
  franchiseId: null,
  salonId: null,
  sessionId: 's1',
};

const adminActor: AuthenticatedUser = {
  userId: 'admin-1',
  email: 'admin@example.com',
  role: RoleCode.ADMIN,
  franchiseId: 'fr-1',
  salonId: null,
  sessionId: 's1',
};

const superAdminRole = {
  id: 'role-sa',
  name: 'Super Admin',
  code: RoleCode.SUPER_ADMIN,
  isActive: true,
};

const ctx = { ipAddress: '127.0.0.1', userAgent: 'jest' };

const adminRole = {
  id: 'role-admin',
  name: 'Admin',
  code: RoleCode.ADMIN,
  isActive: true,
};
const managerRole = {
  id: 'role-manager',
  name: 'Manager',
  code: RoleCode.MANAGER,
  isActive: true,
};
const staffRole = {
  id: 'role-staff',
  name: 'Staff',
  code: RoleCode.STAFF,
  isActive: true,
};
const customerRole = {
  id: 'role-customer',
  name: 'Customer',
  code: RoleCode.CUSTOMER,
  isActive: true,
};

function userRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    roleId: adminRole.id,
    franchiseId: 'fr-1',
    salonId: null,
    firstName: 'Priya',
    lastName: 'Sharma',
    email: 'priya@billvyapp.com',
    phone: '9876543210',
    profilePhoto: null,
    salary: null,
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: adminRole.id, name: 'Admin', code: RoleCode.ADMIN },
    ...overrides,
  };
}

describe('UsersService', () => {
  const prisma = {
    userSession: { updateMany: jest.fn() },
    user: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    role: { findUnique: jest.fn() },
    franchise: { findUnique: jest.fn() },
    salon: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  const scope = { userTableScope: jest.fn().mockReturnValue({}) };
  const audit = { record: jest.fn() };
  const passwords = {
    hash: jest.fn(),
    verify: jest.fn(),
    assertPolicy: jest.fn().mockResolvedValue(undefined),
  };
  let service: UsersService;

  beforeEach(() => {
    jest.resetAllMocks();
    scope.userTableScope.mockReturnValue({});
    audit.record.mockResolvedValue(undefined);
    passwords.hash.mockResolvedValue('argon2-hash');
    prisma.franchise.findUnique.mockResolvedValue({
      id: 'fr-1',
      isActive: true,
    });
    prisma.salon.findUnique.mockResolvedValue({
      id: 'salon-1',
      franchiseId: 'fr-1',
      isActive: true,
    });
    prisma.$transaction.mockImplementation((ops: Promise<unknown>[]) =>
      Promise.all(ops),
    );
    service = new UsersService(
      prisma as unknown as PrismaService,
      scope as unknown as ScopeService,
      audit as unknown as AuditService,
      passwords as unknown as PasswordService,
    );
  });

  it('excludes CUSTOMER from the default list', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    await service.list(actor, { page: 1, limit: 20 });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          role: { code: { not: RoleCode.CUSTOMER } },
        }) as Record<string, unknown>,
      }),
    );
  });

  it('persists staff edits and joining date without changing account creation time', async () => {
    const existing = userRecord({
      roleId: staffRole.id,
      role: staffRole,
      salonId: 'salon-1',
    });
    prisma.user.findFirst.mockResolvedValue(existing);
    prisma.role.findUnique.mockResolvedValue(managerRole);
    prisma.user.update.mockResolvedValue({ ...existing, role: managerRole });
    await service.update(
      adminActor,
      existing.id,
      {
        firstName: ' Updated ',
        lastName: ' Staff ',
        email: 'UPDATED@example.com',
        salonId: 'salon-2',
        roleId: managerRole.id,
        joinedAt: '2026-10-01',
        salary: 27000,
      },
      ctx,
    );
    const update = prisma.user.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(update.data).toMatchObject({
      firstName: 'Updated',
      lastName: 'Staff',
      email: 'updated@example.com',
      salonId: 'salon-2',
      roleId: managerRole.id,
      joinedAt: new Date('2026-10-01T00:00:00.000Z'),
      salary: '27000.00',
    });
    expect(update.data).not.toHaveProperty('createdAt');
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: existing.id, revokedAt: null },
      }),
    );
  });

  it.each([{ email: 'attacker@example.com' }, { phone: '9123456789' }])(
    'blocks alternate user-admin identifier changes for a customer: %o',
    async (dto) => {
      prisma.user.findFirst.mockResolvedValue(
        userRecord({ role: customerRole, roleId: customerRole.id }),
      );
      await expect(service.update(actor, 'user-1', dto, ctx)).rejects.toThrow(
        'ownership verification',
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    },
  );

  it('lists CUSTOMER accounts when filtered by roleId', async () => {
    const customer = userRecord({
      id: 'cust-1',
      roleId: customerRole.id,
      role: {
        id: customerRole.id,
        name: 'Customer',
        code: RoleCode.CUSTOMER,
      },
    });
    prisma.user.findMany.mockResolvedValue([customer]);
    prisma.user.count.mockResolvedValue(1);

    const result = await service.list(actor, {
      page: 1,
      limit: 20,
      roleId: customerRole.id,
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          roleId: customerRole.id,
        }) as Record<string, unknown>,
      }),
    );
    expect(
      (
        (prisma.user.findMany.mock.calls as [unknown][])[0][0] as {
          where: Record<string, unknown>;
        }
      ).where.role,
    ).toBeUndefined();
    expect(result.data).toEqual([customer]);
    expect(result.meta.total).toBe(1);
  });

  it('creates an ADMIN with franchise scope', async () => {
    prisma.role.findUnique.mockResolvedValue(adminRole);
    prisma.user.create.mockResolvedValue(userRecord());

    const result = await service.create(
      actor,
      {
        roleId: adminRole.id,
        franchiseId: 'fr-1',
        firstName: 'Priya',
        lastName: 'Sharma',
        email: 'priya@billvyapp.com',
        password: 'S3cure!Pass',
      },
      ctx,
    );

    expect(passwords.hash).toHaveBeenCalledWith('S3cure!Pass');
    expect(prisma.user.create).toHaveBeenCalled();
    expect(result).not.toHaveProperty('passwordHash');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_CREATED' }),
    );
  });

  it('creates a MANAGER with matching franchise and salon', async () => {
    prisma.role.findUnique.mockResolvedValue(managerRole);
    prisma.user.create.mockResolvedValue(
      userRecord({
        roleId: managerRole.id,
        salonId: 'salon-1',
        role: { id: managerRole.id, name: 'Manager', code: RoleCode.MANAGER },
      }),
    );

    const result = await service.create(
      actor,
      {
        roleId: managerRole.id,
        franchiseId: 'fr-1',
        salonId: 'salon-1',
        firstName: 'Maya',
        lastName: 'Manager',
        email: 'maya@billvyapp.com',
        password: 'S3cure!Pass',
      },
      ctx,
    );

    expect(result.role.code).toBe(RoleCode.MANAGER);
  });

  it('creates STAFF with matching franchise and salon', async () => {
    prisma.role.findUnique.mockResolvedValue(staffRole);
    prisma.user.create.mockResolvedValue(
      userRecord({
        roleId: staffRole.id,
        salonId: 'salon-1',
        role: { id: staffRole.id, name: 'Staff', code: RoleCode.STAFF },
      }),
    );

    await expect(
      service.create(
        actor,
        {
          roleId: staffRole.id,
          franchiseId: 'fr-1',
          salonId: 'salon-1',
          firstName: 'Sam',
          lastName: 'Staff',
          email: 'sam@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).resolves.toMatchObject({ role: { code: RoleCode.STAFF } });
  });

  it('rejects CUSTOMER creation', async () => {
    prisma.role.findUnique.mockResolvedValue(customerRole);

    await expect(
      service.create(
        actor,
        {
          roleId: customerRole.id,
          firstName: 'Cara',
          lastName: 'Customer',
          email: 'cara@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects ADMIN assigned to a salon', async () => {
    prisma.role.findUnique.mockResolvedValue(adminRole);

    await expect(
      service.create(
        actor,
        {
          roleId: adminRole.id,
          franchiseId: 'fr-1',
          salonId: 'salon-1',
          firstName: 'Priya',
          lastName: 'Sharma',
          email: 'priya@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).rejects.toThrow(/ADMIN requires a franchise/);
  });

  it('rejects a salon that does not belong to the franchise', async () => {
    prisma.role.findUnique.mockResolvedValue(managerRole);
    prisma.salon.findUnique.mockResolvedValue({
      id: 'salon-2',
      franchiseId: 'fr-b',
      isActive: true,
    });

    await expect(
      service.create(
        actor,
        {
          roleId: managerRole.id,
          franchiseId: 'fr-1',
          salonId: 'salon-2',
          firstName: 'Maya',
          lastName: 'Manager',
          email: 'maya@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).rejects.toThrow('Salon does not belong to the supplied franchise');
  });

  it('rejects a duplicate email', async () => {
    prisma.role.findUnique.mockResolvedValue(adminRole);
    prisma.user.create.mockRejectedValue({
      code: 'P2002',
      meta: { target: ['email'] },
    });

    await expect(
      service.create(
        actor,
        {
          roleId: adminRole.id,
          franchiseId: 'fr-1',
          firstName: 'Priya',
          lastName: 'Sharma',
          email: 'priya@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('hashes passwords with the password service', async () => {
    prisma.role.findUnique.mockResolvedValue(adminRole);
    prisma.user.create.mockResolvedValue(userRecord());

    await service.create(
      actor,
      {
        roleId: adminRole.id,
        franchiseId: 'fr-1',
        firstName: 'Priya',
        lastName: 'Sharma',
        email: 'priya@billvyapp.com',
        password: 'plaintext-secret',
      },
      ctx,
    );

    expect(passwords.hash).toHaveBeenCalledWith('plaintext-secret');
    expect(prisma.user.create).toHaveBeenCalled();
  });

  it('updates status', async () => {
    prisma.user.findFirst.mockResolvedValue(userRecord());
    prisma.user.update.mockResolvedValue(userRecord({ isActive: false }));

    const result = await service.updateStatus(
      actor,
      'user-1',
      { isActive: false },
      ctx,
    );

    expect(result.isActive).toBe(false);
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) as Date },
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_STATUS_CHANGED' }),
    );
  });

  it('lets ADMIN create MANAGER in their franchise', async () => {
    prisma.role.findUnique.mockResolvedValue(managerRole);
    prisma.user.create.mockResolvedValue(
      userRecord({
        roleId: managerRole.id,
        salonId: 'salon-1',
        role: { id: managerRole.id, name: 'Manager', code: RoleCode.MANAGER },
      }),
    );

    const result = await service.create(
      adminActor,
      {
        roleId: managerRole.id,
        salonId: 'salon-1',
        firstName: 'Maya',
        lastName: 'Manager',
        email: 'maya@billvyapp.com',
        password: 'S3cure!Pass',
      },
      ctx,
    );

    expect(result.role.code).toBe(RoleCode.MANAGER);
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ franchiseId: 'fr-1' }) as Record<
          string,
          unknown
        >,
      }),
    );
  });

  it('rejects ADMIN creating a SUPER_ADMIN', async () => {
    prisma.role.findUnique.mockResolvedValue(superAdminRole);

    await expect(
      service.create(
        adminActor,
        {
          roleId: superAdminRole.id,
          firstName: 'Root',
          lastName: 'Admin',
          email: 'root2@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects ADMIN creating another ADMIN', async () => {
    prisma.role.findUnique.mockResolvedValue(adminRole);

    await expect(
      service.create(
        adminActor,
        {
          roleId: adminRole.id,
          franchiseId: 'fr-1',
          firstName: 'Priya',
          lastName: 'Sharma',
          email: 'priya2@billvyapp.com',
          password: 'S3cure!Pass',
        },
        ctx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects deactivating the current Super Admin', async () => {
    prisma.user.findFirst.mockResolvedValue(
      userRecord({
        id: actor.userId,
        role: {
          id: 'role-sa',
          name: 'Super Admin',
          code: RoleCode.SUPER_ADMIN,
        },
      }),
    );

    await expect(
      service.updateStatus(actor, actor.userId, { isActive: false }, ctx),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('CreateUserDto phone validation', () => {
  it('rejects a phone that is not 10 digits', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      roleId: '11111111-1111-1111-1111-111111111111',
      firstName: 'A',
      lastName: 'B',
      email: 'a@b.com',
      password: 'password1',
      phone: '+919876543210',
    });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('accepts a 10-digit phone', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      roleId: '11111111-1111-1111-1111-111111111111',
      firstName: 'A',
      lastName: 'B',
      email: 'a@b.com',
      password: 'password1',
      phone: '9876543210',
    });
    const errors = await validate(dto);
    expect(errors.filter((e) => e.property === 'phone')).toHaveLength(0);
  });
});

describe('UsersController authorization', () => {
  it('requires SUPER_ADMIN or ADMIN', () => {
    expect(Reflect.getMetadata(ROLES_KEY, UsersController)).toEqual([
      RoleCode.SUPER_ADMIN,
      RoleCode.ADMIN,
    ]);
  });
});
