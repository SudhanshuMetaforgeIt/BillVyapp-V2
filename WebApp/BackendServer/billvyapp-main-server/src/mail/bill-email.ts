import type { Prisma } from '../generated/prisma/client';

export function escapeMail(value: string | number | null | undefined): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
}

export const MAIL_BILL_INCLUDE = {
  salon: { select: { name: true, addressLine1: true, addressLine2: true } },
  customer: {
    select: {
      user: {
        select: { firstName: true, lastName: true, email: true, phone: true },
      },
    },
  },
  appointment: {
    select: { staff: { select: { firstName: true, lastName: true } } },
  },
  items: { orderBy: { linePosition: 'asc' as const } },
  payments: { orderBy: { paymentDate: 'asc' as const } },
  qualifyingMembership: { select: { couponCode: true } },
  appliedMembership: { select: { couponCode: true } },
} satisfies Prisma.BillInclude;

export function billEmail(
  bill: Prisma.BillGetPayload<{ include: typeof MAIL_BILL_INCLUDE }>,
  salonName = bill.salon.name,
) {
  return {
    recipient: bill.customer.user.email,
    subject: `Bill ${bill.billNumber} - ${bill.paymentStatus}`.slice(0, 255),
    html: `<html><body style="font-family:Arial,sans-serif;color:#222"><p>Please find your invoice ${escapeMail(bill.billNumber)} attached as a PDF.</p><p>${escapeMail(salonName)}</p><p>Payment status: ${escapeMail(bill.paymentStatus)}. Please keep the attached invoice for your records.</p></body></html>`,
  };
}
