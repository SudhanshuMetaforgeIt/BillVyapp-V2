import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { MAIL_BILL_INCLUDE } from '../mail/bill-email';
import {
  captureInvoiceBranding,
  type InvoiceBranding,
} from './invoice-branding';
import { renderInvoicePdf, type InvoiceBill } from './invoice-pdf';

@Injectable()
export class InvoicePdfService {
  constructor(private readonly prisma: PrismaService) {}
  async branding(
    tx: Prisma.TransactionClient,
    bill: InvoiceBill,
  ): Promise<InvoiceBranding> {
    if (bill.invoiceBranding)
      return bill.invoiceBranding as unknown as InvoiceBranding;
    const brand = await captureInvoiceBranding(tx, bill.salonId);
    if (bill.status !== 'DRAFT') {
      // The caller holds the bill row lock. Internal backfill must not queue another email.
      await tx.$executeRaw`UPDATE bills SET invoiceBranding = ${JSON.stringify(brand)} WHERE id = ${bill.id} AND invoiceBranding IS NULL`;
    }
    return brand;
  }
  async generate(id: string) {
    const data = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bills WHERE id = ${id} FOR UPDATE`;
      const bill = await tx.bill.findUniqueOrThrow({
        where: { id },
        include: MAIL_BILL_INCLUDE,
      });
      return { bill, brand: await this.branding(tx, bill) };
    });
    return renderInvoicePdf(data.bill, data.brand);
  }
}
