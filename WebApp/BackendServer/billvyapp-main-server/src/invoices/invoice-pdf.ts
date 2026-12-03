import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Prisma } from '../generated/prisma/client';
import type { MAIL_BILL_INCLUDE } from '../mail/bill-email';
import type { InvoiceBranding } from './invoice-branding';

export type InvoiceBill = Prisma.BillGetPayload<{
  include: typeof MAIL_BILL_INCLUDE;
}>;
let fontBytes: Promise<Buffer> | undefined;
export const invoiceFileName = (number: string) =>
  `invoice-${number.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}.pdf`;

export async function renderInvoicePdf(
  bill: InvoiceBill,
  brand: InvoiceBranding,
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  fontBytes ??= readFile(join(__dirname, 'assets', 'NotoSans-Regular.ttf'));
  const font = await doc.embedFont(await fontBytes, { subset: true });
  const navy = rgb(0.015, 0.16, 0.23),
    gold = rgb(0.83, 0.59, 0.09),
    light = rgb(0.94, 0.96, 0.98),
    white = rgb(1, 1, 1);
  const supported = new Set(font.getCharacterSet());
  const safe = (value: unknown) =>
    Array.from(
      typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : '',
    )
      .map((c) => (c.codePointAt(0)! < 32 ? ' ' : c))
      .map((c) => (supported.has(c.codePointAt(0)!) ? c : '?'))
      .join('');
  const money = (value: unknown) =>
    new Intl.NumberFormat(bill.currency === 'USD' ? 'en-US' : 'en-IN', {
      style: 'currency',
      currency: bill.currency,
    }).format(Number(value));
  let page = doc.addPage([595.28, 841.89]);
  let y = 38;
  const text = (
    value: unknown,
    x: number,
    top: number,
    size = 10,
    color = navy,
  ) =>
    page.drawText(safe(value), {
      x,
      y: 841.89 - top - size,
      size,
      font,
      color,
    });
  const rect = (
    x: number,
    top: number,
    width: number,
    height: number,
    color = light,
  ) =>
    page.drawRectangle({ x, y: 841.89 - top - height, width, height, color });
  const line = (top: number) =>
    page.drawLine({
      start: { x: 30, y: 841.89 - top },
      end: { x: 565, y: 841.89 - top },
      color: gold,
      thickness: 1,
    });
  const wrap = (value: unknown, width: number, size: number) => {
    const result: string[] = [];
    let current = '';
    for (const word of safe(value).split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        current = candidate;
        continue;
      }
      if (current) {
        result.push(current);
        current = '';
      }
      for (const c of word) {
        if (font.widthOfTextAtSize(current + c, size) > width && current) {
          result.push(current);
          current = '';
        }
        current += c;
      }
    }
    if (current || !result.length) result.push(current);
    return result;
  };
  const newPage = () => {
    page = doc.addPage([595.28, 841.89]);
    y = 32;
    for (const row of wrap(
      `${brand.name} | Invoice ${bill.billNumber}`,
      535,
      10,
    )) {
      text(row, 30, y, 10);
      y += 15;
    }
    y += 15;
  };
  const ensure = (height: number) => {
    if (y + height > 791) newPage();
  };
  const paragraph = (value: unknown, size = 10, x = 30, width = 535) => {
    for (const row of wrap(value, width, size)) {
      ensure(size + 6);
      text(row, x, y, size);
      y += size + 5;
    }
  };
  if (brand.logo) {
    const logo = await doc.embedPng(Buffer.from(brand.logo, 'base64'));
    const scale = Math.min(330 / logo.width, 95 / logo.height);
    const w = logo.width * scale,
      h = logo.height * scale;
    page.drawImage(logo, {
      x: (595.28 - w) / 2,
      y: 841.89 - y - h,
      width: w,
      height: h,
    });
    y += h + 10;
  }
  const centered = (value: unknown, size: number) => {
    for (const row of wrap(value, 510, size)) {
      text(row, (595.28 - font.widthOfTextAtSize(row, size)) / 2, y, size);
      y += size + 5;
    }
  };
  centered(brand.name, 18);
  if (brand.businessName !== brand.name) centered(brand.businessName, 10);
  centered(brand.address, 9);
  if (brand.phone || brand.email)
    centered([brand.phone, brand.email].filter(Boolean).join(' | '), 9);
  y += 6;
  centered(bill.status === 'DRAFT' ? 'DRAFT INVOICE' : 'INVOICE', 23);
  y += 8;
  const date = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(bill.billDate);
  const time = new Intl.DateTimeFormat('en-IN', {
    timeStyle: 'short',
    timeZone: brand.timeZone,
  }).format(bill.createdAt);
  rect(30, y, 535, 53);
  text('Bill number', 42, y + 7, 9);
  wrap(bill.billNumber, 300, 11).forEach((row, i) =>
    text(row, 42, y + 23 + i * 13, 11),
  );
  text('Bill date', 360, y + 7, 9);
  text(`${date} | ${time}`, 360, y + 23, 10);
  y += 67;
  paragraph(
    `Customer: ${[bill.customer.user.firstName, bill.customer.user.lastName].filter(Boolean).join(' ')}`,
    12,
  );
  if (bill.customer.user.phone) paragraph(`Phone: ${bill.customer.user.phone}`);
  paragraph(`Status: ${bill.status}     Payment: ${bill.paymentStatus}`);
  if (bill.appointment?.staff)
    paragraph(
      `Stylist: ${[bill.appointment.staff.firstName, bill.appointment.staff.lastName].filter(Boolean).join(' ')}`,
    );
  if (bill.appliedMembership)
    paragraph(`Membership coupon: ${bill.appliedMembership.couponCode}`, 9);
  if (bill.qualifyingMembership)
    paragraph(
      `New membership coupon: ${bill.qualifyingMembership.couponCode}`,
      9,
    );
  y += 8;
  const widths = [153, 29, 70, 77, 65, 65, 76];
  const tableRow = (cells: string[], header = false) => {
    const size = header ? 8 : 9;
    const rows = cells.map((v, i) => wrap(v, widths[i] - 12, size));
    const height = Math.max(...rows.map((v) => v.length)) * 13 + 12;
    if (y + height > 791) {
      newPage();
      if (!header) tableHeader();
    }
    rect(30, y, 535, height, header ? navy : light);
    let x = 30;
    rows.forEach((values, i) => {
      values.forEach((v, j) =>
        text(v, x + 6, y + 6 + j * 13, size, header ? white : navy),
      );
      x += widths[i];
    });
    y += height + (header ? 0 : 2);
  };
  const tableHeader = () =>
    tableRow(
      [
        'Item',
        'Qty',
        'Rate',
        'Membership discount',
        'Other discount',
        'Tax',
        'Total',
      ],
      true,
    );
  tableHeader();
  for (const item of bill.items)
    tableRow([
      item.description || item.itemType,
      String(item.quantity),
      money(item.unitPrice),
      money(item.membershipDiscount),
      money(item.discount),
      money(item.taxAmount),
      money(item.total),
    ]);
  y += 14;
  const loyalty = bill.payments
    .filter((p) => p.status === 'SUCCESS' && p.provider === 'LOYALTY')
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const membership = bill.items.reduce(
    (sum, i) => sum + Number(i.membershipDiscount),
    0,
  );
  const discounts = bill.items.reduce((sum, i) => sum + Number(i.discount), 0);
  const normal = bill.items.reduce(
    (sum, i) => sum + Number(i.unitPrice) * i.quantity,
    0,
  );
  const total = (label: string, amount: unknown, emphasis = false) => {
    ensure(27);
    if (emphasis) line(y - 2);
    const size = emphasis ? 13 : 10;
    text(label, 195, y, size);
    const value = safe(money(amount));
    text(value, 555 - font.widthOfTextAtSize(value, size), y, size);
    y += emphasis ? 25 : 20;
  };
  total('Normal service/product amount', normal);
  if (membership) total('Membership discount', -membership);
  if (discounts) total('Item discounts', -discounts);
  total(`Subtotal (${bill.items.length} ${bill.items.length === 1 ? 'item' : 'items'})`, bill.subtotal);
  total('Bill discount', -Number(bill.discount));
  if (Number(bill.membershipFee))
    total('Membership enrollment fee', bill.membershipFee);
  total('Tax', bill.tax);
  total('Round off', bill.roundOff);
  total('Bill total', bill.total, true);
  if (loyalty) total('Loyalty credit', -loyalty);
  total(
    'Payment received excluding loyalty',
    Number(bill.paidAmount) - loyalty,
  );
  ensure(77);
  y += 6;
  rect(30, y, 535, 43, navy);
  text('AMOUNT DUE', 43, y + 10, 16, white);
  const due = safe(money(bill.dueAmount));
  const dueSize = Math.min(
    25,
    240 / Math.max(1, font.widthOfTextAtSize(due, 1)),
  );
  text(due, 550 - font.widthOfTextAtSize(due, dueSize), y + 7, dueSize, white);
  y += 54;
  total('You save', membership + discounts + Number(bill.discount));
  y += 8;
  ensure(60);
  paragraph('Payments', 16);
  line(y);
  y += 10;
  if (!bill.payments.length) paragraph('No payments recorded.');
  for (const payment of bill.payments) {
    const timestamp = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: brand.timeZone,
    }).format(payment.paymentDate);
    paragraph(
      `${payment.provider === 'LOYALTY' ? 'Loyalty points' : payment.paymentMethod} | ${timestamp} | ${payment.status} | ${money(payment.amount)}`,
      9,
    );
  }
  if (bill.notes) {
    y += 10;
    paragraph('Notes', 11);
    paragraph(bill.notes, 9);
  }
  for (const [index, p] of doc.getPages().entries())
    p.drawText(
      `Invoice ${safe(bill.billNumber)} | Page ${index + 1} of ${doc.getPageCount()}`,
      { x: 30, y: 22, size: 8, font, color: navy },
    );
  doc.setTitle(`Invoice ${bill.billNumber}`);
  doc.setAuthor(brand.businessName);
  return Buffer.from(await doc.save());
}
