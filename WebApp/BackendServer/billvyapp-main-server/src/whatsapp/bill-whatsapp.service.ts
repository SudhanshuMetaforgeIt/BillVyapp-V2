import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { normalizePhone, phoneCountry } from '../common/phone';
import {
  billWhatsAppSettings,
  BILL_WHATSAPP_ENV_KEYS,
} from './bill-whatsapp.config';

@Injectable()
export class BillWhatsAppService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}
  settings() {
    return billWhatsAppSettings(
      Object.fromEntries(
        BILL_WHATSAPP_ENV_KEYS.map((key) => [key, this.config.get(key)]),
      ),
    );
  }
  async capture(): Promise<void> {
    const settings = this.settings();
    if (!settings.enabled || !settings.startAt) return;
    const cutoff = settings.startAt;
    const candidates = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT b.id FROM bills b WHERE b.status = 'COMPLETED' AND b.paymentStatus = 'PAID'
      AND b.paidAmount > 0 AND b.updatedAt >= ${cutoff}
      AND EXISTS (SELECT 1 FROM payments p WHERE p.billId = b.id AND p.status = 'SUCCESS' AND p.updatedAt >= ${cutoff})
      AND NOT EXISTS (SELECT 1 FROM whatsapp_outbox w WHERE w.eventKey = CONCAT('bill-paid:', b.id))
      ORDER BY b.updatedAt, b.id LIMIT 25`;
    for (const candidate of candidates)
      await this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM bills WHERE id = ${candidate.id} FOR UPDATE`;
          await this.queuePaidBill(tx, candidate.id);
        },
        { isolationLevel: 'ReadCommitted' },
      );
  }
  /** Caller holds the bill row lock; notification and immutable template snapshot commit together. */
  async queuePaidBill(tx: Prisma.TransactionClient, id: string): Promise<void> {
    const settings = this.settings();
    if (!settings.enabled || !settings.startAt) return;
    const eventKey = `bill-paid:${id}`;
    if (
      await tx.whatsAppOutbox.findUnique({
        where: { eventKey },
        select: { id: true },
      })
    )
      return;
    const bill = await tx.bill.findUniqueOrThrow({
      where: { id },
      include: {
        salon: { include: { franchise: { select: { preferences: true } } } },
        customer: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                phone: true,
                isActive: true,
              },
            },
          },
        },
        payments: {
          where: { status: 'SUCCESS', updatedAt: { gte: settings.startAt } },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (
      bill.status !== 'COMPLETED' ||
      bill.paymentStatus !== 'PAID' ||
      Number(bill.paidAmount) <= 0 ||
      bill.updatedAt < settings.startAt ||
      !bill.payments.length
    )
      return;
    const clean = (value: string) =>
      value
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/ {2,}/g, ' ')
        .trim();
    const bodyFields = [
      [bill.customer.user.firstName, bill.customer.user.lastName]
        .filter(Boolean)
        .join(' ') || 'Customer',
      bill.salon.name,
      bill.billNumber,
      new Intl.NumberFormat(bill.currency === 'USD' ? 'en-US' : 'en-IN', {
        style: 'currency',
        currency: bill.currency,
      }).format(Number(bill.paidAmount)),
    ].map(clean);
    let recipient = '',
      error: string | null = null;
    try {
      if (!bill.customer.user.isActive) throw new Error('Inactive customer');
      recipient = normalizePhone(
        bill.customer.whatsappNumber?.trim() || bill.customer.user.phone || '',
        phoneCountry(bill.salon.franchise.preferences),
      );
    } catch {
      error = 'Customer is inactive or has no valid WhatsApp phone number';
    }
    await tx.notification.create({
      data: {
        salonId: bill.salonId,
        customerId: bill.customerId,
        channel: 'WHATSAPP',
        notificationType: 'BILL_WHATSAPP_PAID',
        recipient,
        subject: `Payment confirmed: ${bill.billNumber}`.slice(0, 255),
        message: bodyFields.join(' | '),
        provider: 'sparklebot',
        status: error ? 'FAILED' : 'QUEUED',
        errorMessage: error,
        ...(error ? { failedAt: new Date() } : {}),
        whatsappDelivery: {
          create: {
            eventKey,
            recipient,
            templateName: settings.template,
            language: settings.language,
            bodyFields,
            status: error ? 'FAILED' : 'PENDING',
            errorMessage: error,
          },
        },
      },
    });
  }
}
