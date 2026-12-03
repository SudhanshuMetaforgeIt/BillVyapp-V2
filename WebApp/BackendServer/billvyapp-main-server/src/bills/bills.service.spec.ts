import { Gender } from '../common/enums/gender.enum';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import {
  BillItemType,
  BillPaymentStatus,
  BillStatus,
} from '../common/enums/bill-status.enum';
import { PaymentMethod, PaymentStatus } from '../common/enums/payment.enum';
import { RoleCode } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import { ScopeService } from '../common/scope/scope.service';
import { validate } from 'class-validator';
import { BillsController } from './bills.controller';
import { BillsService } from './bills.service';
import { CreateBillDto } from './dto/create-bill.dto';

jest.mock('../inventory/product-usage', () => ({
  ...jest.requireActual('../inventory/product-usage'),
  syncLowStock: jest.fn(),
}));
jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

function handlerRoles(
  controller: { prototype: object },
  method: string,
): RoleCode[] {
  const descriptor = Object.getOwnPropertyDescriptor(
    controller.prototype,
    method,
  );
  return (Reflect.getMetadata(ROLES_KEY, descriptor?.value as object) ??
    []) as RoleCode[];
}

function firstMockArg<T>(mockFn: jest.Mock): T {
  const calls = mockFn.mock.calls as unknown as T[][];
  return calls[0][0];
}

const superAdmin: AuthenticatedUser = {
  userId: 'sa-1',
  email: 'root@example.com',
  role: RoleCode.SUPER_ADMIN,
  franchiseId: null,
  salonId: null,
  sessionId: 's1',
};

const admin: AuthenticatedUser = {
  userId: 'admin-1',
  email: 'admin@example.com',
  role: RoleCode.ADMIN,
  franchiseId: 'fr-a',
  salonId: null,
  sessionId: 's1',
};

const manager: AuthenticatedUser = {
  userId: 'mgr-1',
  email: 'manager@example.com',
  role: RoleCode.MANAGER,
  franchiseId: 'fr-a',
  salonId: 'salon-a1',
  sessionId: 's1',
};

const customerActor: AuthenticatedUser = {
  userId: 'user-a',
  email: 'riya@example.com',
  role: RoleCode.CUSTOMER,
  franchiseId: null,
  salonId: null,
  sessionId: 's1',
};

const otherCustomer: AuthenticatedUser = {
  userId: 'user-b',
  email: 'other@example.com',
  role: RoleCode.CUSTOMER,
  franchiseId: null,
  salonId: null,
  sessionId: 's1',
};

const ctx = { ipAddress: '127.0.0.1', userAgent: 'jest' };

const createDto: CreateBillDto = {
  serviceGender: Gender.UNISEX,
  idempotencyKey: 'test-request-0001',
  salonId: 'salon-a1',
  customerId: 'cust-1',
  items: [
    {
      itemType: BillItemType.SERVICE,
      serviceId: 'svc-1',
      quantity: 1,
    },
  ],
};

function catalogService(overrides: Record<string, unknown> = {}) {
  return {
    salon: { franchise: { preferences: { defaultTaxRate: 18 } } },
    gender: Gender.UNISEX,
    id: 'svc-1',
    salonId: 'salon-a1',
    name: 'Haircut',
    price: '799.00',
    taxRate: '18.00',
    isActive: true,
    ...overrides,
  };
}

function catalogProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: 'prod-1',
    salonId: 'salon-a1',
    name: 'Shampoo',
    sellingPrice: '199.00',
    taxRate: '18.00',
    isActive: true,
    ...overrides,
  };
}

function billRow(overrides: Record<string, unknown> = {}) {
  return {
    serviceGender: Gender.UNISEX,
    id: 'bill-1',
    salonId: 'salon-a1',
    customerId: 'cust-1',
    billNumber: 'BILL-100',
    billDate: new Date(Date.UTC(2099, 7, 25)),
    subtotal: '799.00',
    discount: '0.00',
    tax: '143.82',
    roundOff: '0.00',
    total: '942.82',
    paidAmount: '0.00',
    dueAmount: '942.82',
    status: BillStatus.DRAFT,
    paymentStatus: BillPaymentStatus.UNPAID,
    notes: null,
    createdBy: 'mgr-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    items: [
      {
        id: 'item-1',
        itemType: BillItemType.SERVICE,
        serviceId: 'svc-1',
        productId: null,
        description: 'Haircut',
        quantity: 1,
        unitPrice: '799.00',
        discount: '0.00',
        taxRate: '18.00',
        taxAmount: '143.82',
        total: '942.82',
      },
    ],
    payments: [],
    ...overrides,
  };
}

describe('BillsService', () => {
  const prisma = {
    payment: { updateMany: jest.fn() },
    bill: {
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    membershipRedemption: {
      aggregate: jest.fn(),
      create: jest.fn(),
      groupBy: jest.fn(),
    },
    billItem: {
      update: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    salon: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn() },
    invoiceLogo: { findMany: jest.fn() },
    platformSettings: { findUnique: jest.fn() },
    customer: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
    },
    service: { findMany: jest.fn() },
    appointment: { findUnique: jest.fn() },
    product: { findMany: jest.fn() },
    inventory: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    stockMovement: { create: jest.fn() },
    $queryRaw: jest.fn(),
    membershipPlan: { findFirst: jest.fn(), findMany: jest.fn() },
    membership: {
      updateMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const scope = {
    salonScope: jest.fn().mockReturnValue({}),
    assertSalonAccess: jest.fn(),
    assertCustomerAccess: jest.fn(),
    requireOwnCustomerId: jest.fn(),
    assertOwnCustomerAccess: jest.fn(),
  };
  const audit = { record: jest.fn() };
  let service: BillsService;

  it.each([
    { status: BillStatus.DRAFT, appointmentId: 'group-booking' },
    { status: BillStatus.COMPLETED, appointmentId: null },
  ])('denies staff direct access to a draft or ordinary salon bill %j', async values => {
    prisma.bill.findUnique.mockResolvedValue(billRow(values));
    await expect(service.findOne({ ...manager, role: RoleCode.STAFF }, 'bill-1')).rejects.toThrow(ForbiddenException);
  });

  it('allows staff to read an issued institute invoice in their salon', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow({ status: BillStatus.COMPLETED, appointmentId: 'group-booking' }));
    const result = await service.findOne({ ...manager, role: RoleCode.STAFF }, 'bill-1');
    expect(result.appointmentId).toBe('group-booking');
    expect(scope.assertSalonAccess).toHaveBeenCalledWith(expect.objectContaining({ role: RoleCode.STAFF }), 'salon-a1');
  });

  it('rejects an institute invoice with a quantity different from the booked group', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ isGroupBooking: true, status: 'COMPLETED', salonId: createDto.salonId, customerId: createDto.customerId, studentGender: createDto.serviceGender, studentCount: 30, services: [{ serviceId: createDto.items[0].serviceId }] });
    await expect(service.create(manager, { ...createDto, appointmentId: 'group-booking' }, ctx)).rejects.toThrow('quantities must match');
    expect(prisma.bill.create).not.toHaveBeenCalled();
  });

  it('rejects services of a different gender before creating a bill', async () => {
    prisma.service.findMany.mockResolvedValue([
      catalogService({ gender: Gender.FEMALE }),
    ]);
    await expect(
      service.create(
        manager,
        { ...createDto, serviceGender: Gender.MALE },
        ctx,
      ),
    ).rejects.toThrow('does not match');
    expect(prisma.bill.create).not.toHaveBeenCalled();
  });
  it('rejects Unisex services when Male is selected', async () => {
    await expect(
      service.create(
        manager,
        { ...createDto, serviceGender: Gender.MALE },
        ctx,
      ),
    ).rejects.toThrow('does not match');
    expect(prisma.bill.create).not.toHaveBeenCalled();
  });
  it('persists the selected gender when services match exactly', async () => {
    prisma.service.findMany.mockResolvedValue([
      catalogService({ gender: Gender.MALE }),
    ]);
    prisma.bill.create.mockResolvedValue(
      billRow({ serviceGender: Gender.MALE }),
    );
    const result = await service.create(
      manager,
      { ...createDto, serviceGender: Gender.MALE },
      ctx,
    );
    expect(result.serviceGender).toBe(Gender.MALE);
    expect(prisma.bill.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ serviceGender: Gender.MALE }),
      }),
    );
  });
  it('computes manager line prices and taxes from the catalog for the supplied quantity', async () => {
    prisma.bill.create.mockResolvedValue(billRow());
    await service.create(
      manager,
      { ...createDto, items: [{ ...createDto.items[0], quantity: 2 }] },
      ctx,
    );
    const calls = prisma.bill.create.mock.calls as unknown as [
      { data: { total: string; subtotal: string; tax: string } },
    ][];
    expect(calls[0][0].data).toMatchObject({
      subtotal: '1598.00',
      tax: '287.64',
      total: '1885.64',
    });
  });
  it.each([{ discount: 800, tax: 1000 }, { roundOff: 1 }, { roundOff: -1 }])(
    'rejects excessive discount or rounding even for an approving manager (%o)',
    async (override) => {
      await expect(
        service.create(manager, { ...createDto, ...override }, ctx),
      ).rejects.toThrow();
      expect(prisma.bill.create).not.toHaveBeenCalled();
    },
  );
  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER])(
    'rejects invalid quantity %s before bill creation',
    async (quantity) => {
      await expect(
        service.create(
          manager,
          { ...createDto, items: [{ ...createDto.items[0], quantity }] },
          ctx,
        ),
      ).rejects.toThrow('Quantity');
      expect(prisma.bill.create).not.toHaveBeenCalled();
    },
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.salon.findUniqueOrThrow.mockResolvedValue({ id: 'salon-a1', franchiseId: 'fr-a', name: 'Original salon', addressLine1: 'Main Road', city: 'Hyderabad', franchise: { name: 'Business', preferences: null } });
    prisma.invoiceLogo.findMany.mockResolvedValue([]);
    prisma.platformSettings.findUnique.mockResolvedValue(null);
    prisma.membershipRedemption.groupBy.mockResolvedValue([]);
    prisma.membershipRedemption.aggregate.mockResolvedValue({
      _sum: { quantity: 0 },
    });
    prisma.membershipPlan.findFirst.mockResolvedValue(null);
    prisma.customer.findUniqueOrThrow.mockResolvedValue({
      id: 'cust-1',
      user: { phone: '9876543210', isActive: true },
    });
    prisma.bill.findUniqueOrThrow.mockImplementation(
      () =>
        prisma.bill.findUnique.mock.results.at(-1)?.value as Promise<
          ReturnType<typeof billRow>
        >,
    );
    scope.salonScope.mockReturnValue({});
    scope.assertSalonAccess.mockResolvedValue(undefined);
    scope.assertCustomerAccess.mockResolvedValue(undefined);
    scope.requireOwnCustomerId.mockResolvedValue('cust-1');
    scope.assertOwnCustomerAccess.mockResolvedValue(undefined);
    audit.record.mockResolvedValue(undefined);
    prisma.salon.findUnique.mockResolvedValue({
      id: 'salon-a1',
      isActive: true,
    });
    prisma.customer.findUnique.mockResolvedValue({
      id: 'cust-1',
      user: { isActive: true },
    });
    prisma.service.findMany.mockResolvedValue([catalogService()]);
    prisma.product.findMany.mockResolvedValue([catalogProduct()]);
    prisma.billItem.deleteMany.mockResolvedValue({ count: 0 });
    prisma.billItem.createMany.mockResolvedValue({ count: 1 });
    prisma.stockMovement.create.mockResolvedValue({ id: 'sm-1' });
    prisma.$transaction.mockImplementation((arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
      }
      return Promise.all(arg as Promise<unknown>[]);
    });
    service = new BillsService(
      prisma as unknown as PrismaService,
      scope as unknown as ScopeService,
      audit as unknown as AuditService,
      {
        resolveForUser: jest.fn().mockResolvedValue('Asia/Kolkata'),
        getPlatformTimezone: jest.fn().mockResolvedValue('Asia/Kolkata'),
      } as never,
    );
  });

  it.each([{ unitPrice: 1 }, { taxRate: 0 }, { discount: 1 }])(
    'rejects staff line overrides %j before writes',
    async (override) => {
      await expect(
        service.create(
          { ...manager, role: RoleCode.STAFF },
          {
            idempotencyKey: 'test-request-0001',
            ...createDto,
            items: [{ ...createDto.items[0], ...override }],
          },
          ctx,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.bill.create).not.toHaveBeenCalled();
    },
  );
  it.each([{ discount: 1 }, { tax: 0 }, { roundOff: 1 }])(
    'rejects staff total overrides %j before writes',
    async (override) => {
      await expect(
        service.create(
          { ...manager, role: RoleCode.STAFF },
          { idempotencyKey: 'test-request-0001', ...createDto, ...override },
          ctx,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.bill.create).not.toHaveBeenCalled();
    },
  );
  it('rejects staff refunds before changing a bill or payments', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({ status: BillStatus.COMPLETED }),
    );
    await expect(
      service.updateStatus(
        { ...manager, role: RoleCode.STAFF },
        'bill-1',
        { status: BillStatus.REFUNDED },
        ctx,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.bill.update).not.toHaveBeenCalled();
    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
  });

  it('completes normal billing without issuing any membership even when plans qualify', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    prisma.bill.update.mockResolvedValue(
      billRow({ status: BillStatus.COMPLETED }),
    );
    await service.updateStatus(
      manager,
      'bill-1',
      { status: BillStatus.COMPLETED },
      ctx,
    );
    expect(prisma.membershipPlan.findFirst).not.toHaveBeenCalled();
    expect(prisma.membership.create).not.toHaveBeenCalled();
    expect(prisma.customer.update).not.toHaveBeenCalled();
  });
  it('adds the chosen plan fee to a draft without enrolling or storing profile details yet', async () => {
    prisma.membershipPlan.findFirst.mockResolvedValue({
      id: 'plan',
      name: 'Paid Club',
      price: '100.00',
    });
    prisma.bill.create.mockResolvedValue(billRow());
    await service.create(
      manager,
      {
        idempotencyKey: 'test-request-0001',
        ...createDto,
        enrollmentPlanId: 'plan',
        enrollmentDetails: { nameConfirmed: true, whatsappSameAsBilling: true },
      },
      ctx,
    );
    expect(prisma.bill.create).toHaveBeenCalledWith(
      objectContaining({
        data: objectContaining({
          membershipFee: '100.00',
          total: '1042.82',
          enrollmentPlanId: 'plan',
        }),
      }),
    );
    expect(prisma.membership.create).not.toHaveBeenCalled();
    expect(prisma.customer.update).not.toHaveBeenCalled();
  });
  it('lists every qualifying active plan using the service bill amount', async () => {
    prisma.membershipPlan.findMany.mockResolvedValue([
      { id: 'one', price: '0' },
      { id: 'two', price: '100' },
    ]);
    const offers = await service.membershipOffers(manager, createDto);
    expect(offers.plans).toHaveLength(2);
    expect(prisma.membershipPlan.findMany).toHaveBeenCalledWith(
      objectContaining({
        where: {
          salonId: 'salon-a1',
          isActive: true,
          enrollmentThreshold: { not: null, lte: '942.82' },
        },
      }),
    );
  });
  it('rejects a selected inactive, foreign or unqualified plan', async () => {
    await expect(
      service.create(
        manager,
        {
          idempotencyKey: 'test-request-0001',
          ...createDto,
          enrollmentPlanId: 'plan',
          enrollmentDetails: {
            nameConfirmed: true,
            whatsappSameAsBilling: true,
          },
        },
        ctx,
      ),
    ).rejects.toThrow('no longer qualifies');
    expect(prisma.bill.create).not.toHaveBeenCalled();
  });

  it('enrolls after successful completion and audits the issued coupon', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        enrollmentPlanId: 'plan',
        membershipFee: '499.00',
        enrollmentDetails: { nameConfirmed: true, whatsappSameAsBilling: true },
        total: '1441.82',
        paidAmount: '1441.82',
        dueAmount: '0.00',
      }),
    );
    prisma.bill.update.mockResolvedValue(
      billRow({
        status: BillStatus.COMPLETED,
        enrollmentPlanId: 'plan',
        membershipFee: '499.00',
        enrollmentDetails: { nameConfirmed: true, whatsappSameAsBilling: true },
        total: '1441.82',
        paidAmount: '1441.82',
        dueAmount: '0.00',
      }),
    );
    prisma.membershipPlan.findFirst.mockResolvedValue({
      id: 'plan',
      salonId: 'salon-a1',
      name: 'Club',
      salon: { franchise: { code: 'STARR' } },
      price: '499.00',
      durationDays: 90,
      isActive: true,
      enrollmentThreshold: '499.00',
      eligibleServices: [],
    });
    prisma.membership.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'issued', ...data }),
    );
    await service.updateStatus(
      manager,
      'bill-1',
      { status: BillStatus.COMPLETED },
      ctx,
    );
    expect(prisma.membership.create).toHaveBeenCalledWith(
      objectContaining({
        data: objectContaining({
          qualifyingBillId: 'bill-1',
          couponCode: stringMatching(
            /^STARR-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/,
          ),
        }),
      }),
    );
    expect(prisma.bill.update.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.membership.create.mock.invocationCallOrder[0],
    );
    expect(audit.record).toHaveBeenCalledWith(
      objectContaining({
        action: 'MEMBERSHIP_CREATED',
        entityId: 'issued',
      }),
    );
  });

  it('does not repeat completion effects if another request already completed the locked bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    prisma.bill.findUniqueOrThrow.mockResolvedValue(
      billRow({ status: BillStatus.COMPLETED }),
    );
    await service.updateStatus(
      manager,
      'bill-1',
      { status: BillStatus.COMPLETED },
      ctx,
    );
    expect(prisma.bill.update).not.toHaveBeenCalled();
    expect(prisma.membershipPlan.findFirst).not.toHaveBeenCalled();
    expect(prisma.membership.create).not.toHaveBeenCalled();
    expect(prisma.stockMovement.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects a stale bill status rather than applying enrollment side effects', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    prisma.bill.findUniqueOrThrow.mockResolvedValue(
      billRow({ status: BillStatus.CANCELLED }),
    );
    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.COMPLETED },
        ctx,
      ),
    ).rejects.toThrow('Bill status changed');
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it('propagates enrollment write failure from the bill transaction without recording success', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        enrollmentPlanId: 'plan',
        membershipFee: '499.00',
        enrollmentDetails: { nameConfirmed: true, whatsappSameAsBilling: true },
        total: '1441.82',
        paidAmount: '1441.82',
        dueAmount: '0.00',
      }),
    );
    prisma.bill.update.mockResolvedValue(
      billRow({
        status: BillStatus.COMPLETED,
        enrollmentPlanId: 'plan',
        membershipFee: '499.00',
        enrollmentDetails: { nameConfirmed: true, whatsappSameAsBilling: true },
        total: '1441.82',
        paidAmount: '1441.82',
        dueAmount: '0.00',
      }),
    );
    prisma.membershipPlan.findFirst.mockResolvedValue({
      id: 'plan',
      name: 'Club',
      salon: { franchise: { code: 'STARR' } },
      price: '499.00',
      durationDays: 90,
      eligibleServices: [],
    });
    prisma.membership.create.mockRejectedValue(
      new Error('membership write failed'),
    );
    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.COMPLETED },
        ctx,
      ),
    ).rejects.toThrow('membership write failed');
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rechecks payments under the bill lock before cancellation', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    prisma.bill.findUniqueOrThrow.mockResolvedValue(
      billRow({ paidAmount: '100.00' }),
    );
    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.CANCELLED },
        ctx,
      ),
    ).rejects.toThrow('Cannot cancel a bill that has payments');
    expect(prisma.bill.update).not.toHaveBeenCalled();
  });

  it('supports an explicitly configured zero-percent coupon with the existing manual discount', async () => {
    prisma.membership.findFirst.mockResolvedValue({
      id: 'member',
      couponCode: 'CLUB-123',
      startDate: new Date('2000-01-01'),
      endDate: new Date('2099-12-31'),
      status: 'ACTIVE',
      planSnapshot: { name: 'Club' },
      membershipPlan: {
        name: 'Club',
        benefits: null,
        price: '0.00',
        enrollmentThreshold: null,
        benefitType: 'PERCENTAGE_DISCOUNT',
        discountPercentage: '0',
        eligibleServices: [{ id: 'svc-1', name: 'Haircut' }],
      },
    });
    prisma.bill.create.mockResolvedValue(
      billRow({
        appliedMembershipId: 'member',
        appliedMembership: { couponCode: 'CLUB-123' },
      }),
    );
    const result = await service.create(
      manager,
      {
        idempotencyKey: 'test-request-0001',
        ...createDto,
        couponCode: 'club-123',
        discount: 100,
      },
      ctx,
    );
    expect(result.couponCode).toBe('CLUB-123');
    expect(prisma.bill.create).toHaveBeenCalledWith(
      objectContaining({
        data: objectContaining({
          appliedMembershipId: 'member',
          discount: '100.00',
          total: '842.82',
        }),
      }),
    );
  });

  it('rejects a coupon that belongs to another customer or salon before saving a draft', async () => {
    prisma.membership.findFirst.mockResolvedValue(null);
    await expect(
      service.create(
        manager,
        {
          idempotencyKey: 'test-request-0001',
          ...createDto,
          couponCode: 'CLUB-123',
        },
        ctx,
      ),
    ).rejects.toThrow('not valid for this customer and salon');
    expect(prisma.bill.create).not.toHaveBeenCalled();
  });

  it('revalidates coupons at completion and rejects cancelled memberships', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        appliedMembershipId: 'member',
        appliedMembership: { couponCode: 'CLUB-123' },
      }),
    );
    prisma.membership.findFirst.mockResolvedValue({
      id: 'member',
      couponCode: 'CLUB-123',
      startDate: new Date('2000-01-01'),
      endDate: new Date('2099-12-31'),
      status: 'CANCELLED',
      membershipPlan: {
        price: '0.00',
        enrollmentThreshold: null,
        name: 'Club',
        eligibleServices: [],
      },
    });
    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.COMPLETED },
        ctx,
      ),
    ).rejects.toThrow('inactive');
    expect(prisma.bill.update).not.toHaveBeenCalled();
    expect(prisma.stockMovement.create).not.toHaveBeenCalled();
  });

  it('allows removing an expired coupon from a draft', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        appliedMembershipId: 'member',
        appliedMembership: { couponCode: 'CLUB-123' },
      }),
    );
    prisma.bill.update.mockResolvedValue(billRow());
    await service.update(manager, 'bill-1', { couponCode: null }, ctx);
    expect(prisma.membership.findFirst).not.toHaveBeenCalled();
    expect(prisma.bill.update).toHaveBeenCalledWith(
      objectContaining({
        data: objectContaining({ appliedMembershipId: null }),
      }),
    );
  });

  it('checks salon scope before looking up a submitted coupon', async () => {
    scope.assertSalonAccess.mockRejectedValue(
      new ForbiddenException('Salon outside your scope'),
    );
    await expect(
      service.validateCoupon(manager, {
        salonId: 'salon-x',
        customerId: 'cust-1',
        couponCode: 'CLUB-123',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.membership.findFirst).not.toHaveBeenCalled();
  });

  it('does not attach a coupon if the draft was concurrently completed', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    prisma.bill.findUniqueOrThrow.mockResolvedValue(
      billRow({ status: BillStatus.COMPLETED }),
    );
    await expect(
      service.update(manager, 'bill-1', { couponCode: 'CLUB-123' }, ctx),
    ).rejects.toThrow('Only DRAFT bills');
    expect(prisma.membership.findFirst).not.toHaveBeenCalled();
    expect(prisma.bill.update).not.toHaveBeenCalled();
  });

  it.each([0, 12.5, 100])('calculates new bills at the business rate %s even when the service has an old rate', async rate => {
    prisma.service.findMany.mockResolvedValue([catalogService({ taxRate: '0.00', salon: { franchise: { preferences: { defaultTaxRate: rate } } } })]);
    prisma.bill.create.mockResolvedValue(billRow());
    await service.create(manager, createDto, ctx);
    const { data } = firstMockArg<{ data: { tax: string; total: string; items: { create: Array<{ taxRate: string }> } } }>(prisma.bill.create);
    const tax = Math.round(799 * rate) / 100;
    expect(data.tax).toBe(tax.toFixed(2));
    expect(data.total).toBe((799 + tax).toFixed(2));
    expect(data.items.create[0].taxRate).toBe(rate.toFixed(2));
  });

  it('keeps the tax snapshot when reading an already-issued bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow({ status: BillStatus.COMPLETED }));
    prisma.service.findMany.mockResolvedValue([catalogService({ salon: { franchise: { preferences: { defaultTaxRate: 100 } } } })]);
    const result = await service.findOne(manager, 'bill-1');
    expect(result.tax).toBe('143.82');
    expect(result.items[0].taxRate).toBe('18.00');
    expect(prisma.service.findMany).not.toHaveBeenCalled();
  });

  it('creates a DRAFT bill with snapshotted service price and tax', async () => {
    prisma.bill.create.mockResolvedValue(billRow());

    const result = await service.create(manager, createDto, ctx);

    expect(result.status).toBe(BillStatus.DRAFT);
    expect(result.subtotal).toBe('799.00');
    expect(result.tax).toBe('143.82');
    expect(result.total).toBe('942.82');
    expect(result.items[0].unitPrice).toBe('799.00');
    expect(audit.record).toHaveBeenCalledWith(
      objectContaining({ action: 'BILL_CREATED' }),
    );
    const createArg = firstMockArg<{
      data: { status: string; createdBy: string };
    }>(prisma.bill.create);
    expect(createArg.data.status).toBe(BillStatus.DRAFT);
    expect(createArg.data.createdBy).toBe('mgr-1');
  });

  it('stores and returns billDate as YYYY-MM-DD without timezone shifting', async () => {
    prisma.bill.create.mockResolvedValue(
      billRow({ billDate: new Date(Date.UTC(2026, 9, 1)) }),
    );

    const result = await service.create(
      manager,
      {
        idempotencyKey: 'test-request-0001',
        ...createDto,
        billDate: '2026-10-01',
      },
      ctx,
    );

    const createArg = firstMockArg<{ data: { billDate: Date } }>(
      prisma.bill.create,
    );
    expect(createArg.data.billDate.toISOString()).toBe(
      '2026-10-01T00:00:00.000Z',
    );
    expect(result.billDate).toBe('2026-10-01');
  });

  it('creates a bill with a product line using sellingPrice', async () => {
    prisma.bill.create.mockResolvedValue(
      billRow({
        subtotal: '199.00',
        tax: '35.82',
        total: '234.82',
        dueAmount: '234.82',
        items: [
          {
            id: 'item-p',
            itemType: BillItemType.PRODUCT,
            serviceId: null,
            productId: 'prod-1',
            description: 'Shampoo',
            quantity: 1,
            unitPrice: '199.00',
            discount: '0.00',
            taxRate: '18.00',
            taxAmount: '35.82',
            total: '234.82',
          },
        ],
      }),
    );

    const result = await service.create(
      manager,
      {
        idempotencyKey: 'test-request-0001',
        salonId: 'salon-a1',
        customerId: 'cust-1',
        items: [
          {
            itemType: BillItemType.PRODUCT,
            productId: 'prod-1',
            quantity: 1,
          },
        ],
      },
      ctx,
    );

    expect(result.items[0].itemType).toBe(BillItemType.PRODUCT);
    expect(result.items[0].unitPrice).toBe('199.00');
  });

  it('rejects an invalid salon', async () => {
    prisma.salon.findUnique.mockResolvedValue(null);

    await expect(
      service.create(superAdmin, createDto, ctx),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a service from another salon', async () => {
    prisma.service.findMany.mockResolvedValue([
      catalogService({ salonId: 'salon-b1' }),
    ]);

    await expect(service.create(manager, createDto, ctx)).rejects.toThrow(
      'Service does not belong to the selected salon',
    );
  });

  it('lets a customer read their own bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());

    const result = await service.findOne(customerActor, 'bill-1');

    expect(scope.assertOwnCustomerAccess).toHaveBeenCalledWith(
      customerActor,
      'cust-1',
    );
    expect(result.id).toBe('bill-1');
  });

  it('rejects a customer accessing another customer bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    scope.assertOwnCustomerAccess.mockRejectedValue(
      new ForbiddenException('Customer record outside your scope'),
    );

    await expect(
      service.findOne(otherCustomer, 'bill-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forces CUSTOMER list to their own customerId', async () => {
    scope.requireOwnCustomerId.mockResolvedValue('cust-1');
    prisma.bill.findMany.mockResolvedValue([]);
    prisma.bill.count.mockResolvedValue(0);

    await service.list(customerActor, {
      page: 1,
      limit: 20,
      customerId: 'cust-other',
    });

    const listArg = firstMockArg<{
      where: { AND: Array<Record<string, unknown>> };
    }>(prisma.bill.findMany);
    expect(listArg.where.AND).toEqual(
      arrayContaining([{ customerId: 'cust-1' }]),
    );
  });

  it('applies MANAGER salon scope on list', async () => {
    scope.salonScope.mockReturnValue({ salonId: 'salon-a1' });
    prisma.bill.findMany.mockResolvedValue([]);
    prisma.bill.count.mockResolvedValue(0);

    await service.list(manager, { page: 1, limit: 20 });

    expect(scope.salonScope).toHaveBeenCalledWith(manager);
  });

  it('applies status, paymentStatus, search and date filters', async () => {
    prisma.bill.findMany.mockResolvedValue([]);
    prisma.bill.count.mockResolvedValue(0);

    await service.list(admin, {
      page: 1,
      limit: 20,
      salonId: 'salon-a1',
      status: BillStatus.DRAFT,
      paymentStatus: BillPaymentStatus.UNPAID,
      search: 'BILL-1',
      dateFrom: '2099-08-01',
      dateTo: '2099-08-31',
    });

    expect(scope.assertSalonAccess).toHaveBeenCalledWith(admin, 'salon-a1');
    const listArg = firstMockArg<{
      where: { AND: Array<Record<string, unknown>> };
    }>(prisma.bill.findMany);
    expect(listArg.where.AND).toEqual(
      arrayContaining([
        { salonId: 'salon-a1' },
        { status: BillStatus.DRAFT },
        { paymentStatus: BillPaymentStatus.UNPAID },
        objectContaining({
          OR: arrayContaining([{ billNumber: { contains: 'BILL-1' } }]),
        }),
      ]),
    );
  });

  it('updates a DRAFT bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());
    prisma.bill.update.mockResolvedValue(billRow({ notes: 'VIP' }));

    const result = await service.update(
      manager,
      'bill-1',
      { notes: 'VIP' },
      ctx,
    );

    expect(result.notes).toBe('VIP');
    expect(audit.record).toHaveBeenCalledWith(
      objectContaining({ action: 'BILL_UPDATED' }),
    );
  });

  it('rejects updating a non-DRAFT bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({ status: BillStatus.COMPLETED }),
    );

    await expect(
      service.update(manager, 'bill-1', { notes: 'nope' }, ctx),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('completes a bill and deducts product stock in a transaction', async () => {
    const draftWithProduct = billRow({
      items: [
        {
          id: 'item-p',
          itemType: BillItemType.PRODUCT,
          serviceId: null,
          productId: 'prod-1',
          description: 'Shampoo',
          quantity: 2,
          unitPrice: '199.00',
          discount: '0.00',
          taxRate: '18.00',
          taxAmount: '71.64',
          total: '469.64',
        },
      ],
    });
    prisma.bill.findUnique.mockResolvedValue(draftWithProduct);
    prisma.inventory.findUnique.mockResolvedValue({
      id: 'inv-1',
      quantityOnHand: 10,
      availableQuantity: 10,
      averageCost: '100.00',
    });
    prisma.inventory.update.mockResolvedValue({});
    prisma.bill.update.mockResolvedValue(
      billRow({
        status: BillStatus.COMPLETED,
        items: draftWithProduct.items,
      }),
    );

    const result = await service.updateStatus(
      manager,
      'bill-1',
      { status: BillStatus.COMPLETED },
      ctx,
    );

    expect(result.status).toBe(BillStatus.COMPLETED);
    expect(prisma.bill.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ invoiceBranding: expect.objectContaining({ version: 1, name: 'Original salon', businessName: 'Business' }) }) }));
    expect(prisma.inventory.update).toHaveBeenCalled();
    const movementArg = firstMockArg<{ data: Record<string, unknown> }>(
      prisma.stockMovement.create,
    );
    expect(movementArg.data).toMatchObject({
      movementType: 'SALE',
      quantity: 2,
      referenceType: 'BILL',
    });
    expect(audit.record).toHaveBeenCalledWith(
      objectContaining({ action: 'BILL_STATUS_CHANGED' }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      objectContaining({ action: 'INVENTORY_ADJUSTED' }),
    );
  });

  it('rejects completing when stock is insufficient', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        items: [
          {
            id: 'item-p',
            itemType: BillItemType.PRODUCT,
            serviceId: null,
            productId: 'prod-1',
            description: 'Shampoo',
            quantity: 5,
            unitPrice: '199.00',
            discount: '0.00',
            taxRate: '18.00',
            taxAmount: '179.10',
            total: '1174.10',
          },
        ],
      }),
    );
    prisma.inventory.findUnique.mockResolvedValue({
      id: 'inv-1',
      quantityOnHand: 2,
      availableQuantity: 2,
      averageCost: '100.00',
    });

    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.COMPLETED },
        ctx,
      ),
    ).rejects.toThrow('Insufficient stock');
  });

  it('refunds successful payments and clears collection and dues in the bill transaction', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        status: BillStatus.COMPLETED,
        paidAmount: '500.00',
        dueAmount: '442.82',
        paymentStatus: BillPaymentStatus.PARTIAL,
      }),
    );
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    prisma.bill.update.mockResolvedValue(
      billRow({
        status: BillStatus.REFUNDED,
        paidAmount: '0.00',
        dueAmount: '0.00',
        paymentStatus: BillPaymentStatus.REFUNDED,
      }),
    );
    const result = await service.updateStatus(
      manager,
      'bill-1',
      { status: BillStatus.REFUNDED },
      ctx,
    );
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: { billId: 'bill-1', status: PaymentStatus.SUCCESS },
      data: { status: PaymentStatus.REFUNDED },
    });
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: { billId: 'bill-1', status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.CANCELLED },
    });
    expect(prisma.bill.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          status: BillStatus.REFUNDED,
          paidAmount: '0.00',
          dueAmount: '0.00',
          paymentStatus: BillPaymentStatus.REFUNDED,
        },
      }),
    );
    expect(result.paidAmount).toBe('0.00');
    expect(result.dueAmount).toBe('0.00');
    expect(result.paymentStatus).toBe(BillPaymentStatus.REFUNDED);
  });

  it('does not update the bill when a refund payment update fails', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({ status: BillStatus.COMPLETED, paidAmount: '942.82' }),
    );
    prisma.payment.updateMany.mockRejectedValue(
      new Error('Database update failed'),
    );
    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.REFUNDED },
        ctx,
      ),
    ).rejects.toThrow('Database update failed');
    expect(prisma.bill.update).not.toHaveBeenCalled();
  });

  it('rejects cancelling a bill with payments', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        status: BillStatus.COMPLETED,
        paidAmount: '100.00',
        dueAmount: '842.82',
        paymentStatus: BillPaymentStatus.PARTIAL,
      }),
    );

    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.CANCELLED },
        ctx,
      ),
    ).rejects.toThrow('Cannot cancel a bill that has payments');
  });

  it('rejects an invalid status transition', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({ status: BillStatus.CANCELLED }),
    );

    await expect(
      service.updateStatus(
        manager,
        'bill-1',
        { status: BillStatus.DRAFT },
        ctx,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns money fields as strings', async () => {
    prisma.bill.findUnique.mockResolvedValue(billRow());

    const result = await service.findOne(manager, 'bill-1');

    expect(typeof result.total).toBe('string');
    expect(typeof result.items[0].unitPrice).toBe('string');
    expect(result.payments).toEqual([]);
  });

  it('includes payments summary on findOne', async () => {
    prisma.bill.findUnique.mockResolvedValue(
      billRow({
        payments: [
          {
            id: 'pay-1',
            amount: '100.00',
            provider: 'LOYALTY',
            paymentMethod: PaymentMethod.CASH,
            status: PaymentStatus.SUCCESS,
            paymentDate: new Date(),
          },
        ],
      }),
    );

    const result = await service.findOne(manager, 'bill-1');

    expect(result.payments).toHaveLength(1);
    expect(result.payments[0].amount).toBe('100.00');
    expect(result.payments[0].provider).toBe('LOYALTY');
    expect(prisma.bill.findUnique).toHaveBeenCalledWith(
      objectContaining({
        select: objectContaining({
          payments: objectContaining({
            select: objectContaining({ provider: true }),
          }),
        }),
      }),
    );
  });

  it('returns 404 for a missing bill', async () => {
    prisma.bill.findUnique.mockResolvedValue(null);

    await expect(service.findOne(superAdmin, 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('maps unique bill number conflicts to 409', async () => {
    prisma.bill.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.create(manager, createDto, ctx),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('CreateBillDto validation', () => {
  it('requires at least one item', async () => {
    const dto = Object.assign(new CreateBillDto(), {
      serviceGender: Gender.UNISEX,
      idempotencyKey: 'test-request-0001',
      salonId: '11111111-1111-4111-8111-111111111111',
      customerId: '22222222-2222-4222-8222-222222222222',
      items: [],
    });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'items')).toBe(true);
  });
});

describe('BillsController authorization', () => {
  it('allows CUSTOMER on list and findOne only', () => {
    expect(handlerRoles(BillsController, 'list')).toEqual(
      arrayContaining([
        RoleCode.SUPER_ADMIN,
        RoleCode.ADMIN,
        RoleCode.MANAGER,
        RoleCode.STAFF,
        RoleCode.CUSTOMER,
      ]),
    );
    expect(handlerRoles(BillsController, 'findOne')).toContain(
      RoleCode.CUSTOMER,
    );
    expect(handlerRoles(BillsController, 'create')).not.toContain(
      RoleCode.CUSTOMER,
    );
    expect(handlerRoles(BillsController, 'update')).not.toContain(
      RoleCode.CUSTOMER,
    );
  });

  it('restricts drafting and issuing bills to management', () => {
    expect(handlerRoles(BillsController, 'updateStatus')).toEqual(
      arrayContaining([
        RoleCode.SUPER_ADMIN,
        RoleCode.ADMIN,
        RoleCode.MANAGER,
      ]),
    );
    expect(handlerRoles(BillsController, 'updateStatus')).not.toContain(
      RoleCode.CUSTOMER,
    );
    expect(handlerRoles(BillsController, 'create')).not.toContain(RoleCode.STAFF);
    expect(handlerRoles(BillsController, 'update')).not.toContain(RoleCode.STAFF);
  });
});

function objectContaining(value: Record<string, unknown>): unknown {
  return expect.objectContaining(value) as unknown;
}

function arrayContaining(value: unknown[]): unknown {
  return expect.arrayContaining(value) as unknown;
}

function stringMatching(value: string | RegExp): unknown {
  return expect.stringMatching(value) as unknown;
}
