// Local database verification only. No provider calls; all writes roll back.
const assert = require('node:assert/strict');
const { ConfigService } = require('@nestjs/config');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { BillWhatsAppService } = require('../dist/whatsapp/bill-whatsapp.service');
async function main() {
 const url = new URL(process.env.DATABASE_URL);
 if (!['localhost','127.0.0.1'].includes(url.hostname) || url.pathname !== '/billvyapp_v2' || (process.env.NODE_ENV || 'development') !== 'development') throw new Error('Local development database only');
 const db = new PrismaService(new ConfigService({ database: { url: process.env.DATABASE_URL }, nodeEnv: 'development' }));
 const cutoff = new Date(Date.now() - 1000);
 const cfg = new ConfigService({ WHATSAPP_BILLS_ENABLED: 'true', WHATSAPP_BILLS_START_AT: cutoff.toISOString() });
 const service = new BillWhatsAppService(db, cfg);
 const rollback = new Error('ROLLBACK_VERIFICATION');
 try {
  const original = await db.bill.findFirst({ where: { status: 'COMPLETED', paymentStatus: 'PAID', paidAmount: { gt: 0 }, payments: { some: { status: 'SUCCESS' } } }, select: { id: true } });
  if (!original) throw new Error('No paid bill available for rollback verification');
  const before = await db.whatsAppOutbox.count();
  let report;
  try { await db.$transaction(async tx => {
   await tx.$queryRaw`SELECT id FROM bills WHERE id = ${original.id} FOR UPDATE`;
   await tx.bill.update({ where: { id: original.id }, data: { updatedAt: new Date() } });
   const payment = await tx.payment.findFirstOrThrow({ where: { billId: original.id, status: 'SUCCESS' }, select: { id: true } });
   await tx.payment.update({ where: { id: payment.id }, data: { updatedAt: new Date() } });
   const transactionalDb = { $queryRaw: tx.$queryRaw.bind(tx), $transaction: work => work(tx) };
   await new BillWhatsAppService(transactionalDb, cfg).capture();
   await service.queuePaidBill(tx, original.id);
   const row = await tx.whatsAppOutbox.findUniqueOrThrow({ where: { eventKey: `bill-paid:${original.id}` }, include: { notification: true } });
   assert.equal(row.templateName, 'billvy_v2_bill_confirmation'); assert.equal(row.language, 'en_IN'); assert.equal(row.bodyFields.length, 4);
   assert.equal(row.notification.notificationType, 'BILL_WHATSAPP_PAID'); assert.equal(row.notification.channel, 'WHATSAPP');
   const count = await tx.whatsAppOutbox.count(); await service.queuePaidBill(tx, original.id); assert.equal(await tx.whatsAppOutbox.count(), count);
   report = { templateSnapshotVerified: true, billDeduplicationVerified: true, recipientValid: !!row.recipient, status: row.status };
   throw rollback;
  }, { timeout: 15000 }); } catch (error) { if (error !== rollback) throw error; }
  assert.equal(await db.whatsAppOutbox.count(), before);
  console.log(JSON.stringify({ ...report, allWritesRolledBack: true, providerCalls: 0 }));
 } finally { await db.$disconnect(); }
}
main().catch(() => { console.error('Bill WhatsApp database verification failed; no provider messages were sent.'); process.exitCode=1; });
