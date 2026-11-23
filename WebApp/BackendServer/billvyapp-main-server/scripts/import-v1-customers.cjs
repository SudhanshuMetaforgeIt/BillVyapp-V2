// Dry-run by default. Never updates existing customer identities or branch ownership.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const argon2 = require('argon2');
const { PrismaMariaDb } = require('@prisma/adapter-mariadb');
const { PrismaClient } = require('../dist/generated/prisma/client.js');
const { buildMariaPoolConfig } = require('../dist/prisma/prisma.service.js');

async function main() {
  const flags = new Map();
  for (let i = 2; i < process.argv.length; i++) {
    const flag = process.argv[i];
    if (!['--list-branches', '--apply', '--skip-existing', '--file', '--database', '--franchise', '--madhapur', '--dlf', '--report'].includes(flag)) throw new Error('Unknown argument: ' + flag);
    if (flags.has(flag)) throw new Error('Duplicate argument: ' + flag);
    flags.set(flag, ['--apply', '--list-branches', '--skip-existing'].includes(flag) ? true : process.argv[++i]);
  }
  const backend = path.resolve(__dirname, '..');
  if (!process.env.DATABASE_URL) process.loadEnvFile(path.join(backend, '.env'));
  const database = new URL(process.env.DATABASE_URL).pathname.slice(1);
  const prisma = new PrismaClient({ adapter: new PrismaMariaDb(buildMariaPoolConfig(process.env.DATABASE_URL, {
    production: process.env.NODE_ENV === 'production', tlsMode: process.env.DATABASE_TLS_MODE, caPath: process.env.DATABASE_TLS_CA_PATH,
  })) });
  try {
    if (flags.has('--list-branches')) {
      console.log(JSON.stringify({ database, branches: await prisma.salon.findMany({
        select: { id: true, name: true, code: true, franchiseId: true, isActive: true, addressLine1: true },
      }) }, null, 2));
      return;
    }
    for (const key of ['--file', '--database', '--franchise', '--madhapur', '--dlf', '--report']) {
      if (typeof flags.get(key) !== 'string' || !flags.get(key)) throw new Error('Required argument: ' + key);
    }
    if (database !== flags.get('--database')) throw new Error('Database name does not match --database');
    const mapping = { Madhapur: flags.get('--madhapur'), DLF: flags.get('--dlf') };
    if (mapping.Madhapur === mapping.DLF) throw new Error('Branches must be different');
    const branches = await prisma.salon.findMany({ where: { id: { in: Object.values(mapping) } }, include: { franchise: true } });
    if (branches.length !== 2 || branches.some(b => !b.isActive || !b.franchise.isActive || b.franchiseId !== flags.get('--franchise'))) throw new Error('Both branches must be active in the selected active franchise');
    const role = await prisma.role.findUnique({ where: { code: 'CUSTOMER' } });
    if (!role?.isActive) throw new Error('Active CUSTOMER role required');
    const manifest = JSON.parse(fs.readFileSync(flags.get('--file'), 'utf8').replace(/^\uFEFF/, ''));
    if (manifest.version !== 1 || !/^[a-f0-9]{64}$/.test(manifest.source_sha256) || !Array.isArray(manifest.customers)) throw new Error('Invalid migration manifest');
    const seen = new Set();
    const records = manifest.customers.map(row => {
      const phone = row.normalized_phone;
      const name = String(row.name ?? '').trim();
      if (!/^\+91[6-9]\d{9}$/.test(phone) || !name || /\p{N}/u.test(name) || !mapping[row.target_branch] || !Number.isInteger(row.source_row)) throw new Error('Invalid migration record at source row ' + row.source_row);
      if (seen.has(phone)) throw new Error('Duplicate phone in manifest');
      seen.add(phone);
      const [firstName, ...rest] = name.split(/\s+/);
      const lastName = rest.join(' ');
      if (firstName.length > 100 || lastName.length > 100) throw new Error('Name exceeds V2 limits at source row ' + row.source_row);
      const key = crypto.createHash('sha256').update(phone).digest('hex').slice(0, 24);
      return { sourceRow: row.source_row, phone, firstName, lastName,
        salonId: mapping[row.target_branch], email: `v1-${key}@migration.invalid`, customerCode: `V1-${key}` };
    });
    const report = { mode: flags.has('--apply') ? 'apply' : 'dry-run', database, sourceSha256: manifest.source_sha256,
      branchMapping: branches.map(b => ({ id: b.id, name: b.name })), total: records.length,
      create: 0, alreadyImported: 0, conflicts: [], createdByBranch: {}, committed: false };
    const plan = async tx => {
      const existing = await tx.user.findMany({ where: { OR: [
        { phone: { in: records.map(r => r.phone) } }, { email: { in: records.map(r => r.email) } },
      ] }, select: { phone: true, email: true, salonId: true, franchiseId: true, roleId: true, customer: { select: { customerCode: true } } } });
      const phones = new Map(existing.map(u => [u.phone, u]));
      const emails = new Map(existing.map(u => [u.email, u]));
      const fresh = [];
      for (const record of records) {
        const user = phones.get(record.phone);
        if (user || emails.has(record.email)) {
          if (user?.customer?.customerCode === record.customerCode && user.email === record.email && user.salonId === record.salonId && user.franchiseId === flags.get('--franchise') && user.roleId === role.id) report.alreadyImported++;
          else report.conflicts.push({ sourceRow: record.sourceRow, reason: 'existing_identity_or_branch_conflict' });
        } else fresh.push(record);
      }
      report.create = fresh.length;
      for (const record of fresh) report.createdByBranch[record.salonId] = (report.createdByBranch[record.salonId] ?? 0) + 1;
      if (!flags.has('--apply') || (report.conflicts.length && !flags.has('--skip-existing'))) return;
      // A nonrecoverable random password; no known/default customer password is introduced.
      const passwordHash = await argon2.hash(crypto.randomBytes(48), { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
      const users = fresh.map(r => ({ id: crypto.randomUUID(), roleId: role.id, franchiseId: flags.get('--franchise'), salonId: r.salonId,
        firstName: r.firstName, lastName: r.lastName, email: r.email, phone: r.phone, passwordHash, isActive: true }));
      const customers = users.map((u, i) => ({ id: crypto.randomUUID(), userId: u.id, customerCode: fresh[i].customerCode, gender: 'OTHER' }));
      for (let offset = 0; offset < users.length; offset += 200) {
        await tx.user.createMany({ data: users.slice(offset, offset + 200) });
        await tx.customer.createMany({ data: customers.slice(offset, offset + 200) });
      }
      const persisted = await tx.customer.count({ where: { userId: { in: users.map(u => u.id) } } });
      if (persisted !== users.length) throw new Error('Imported row count mismatch; rolling back');
    };
    if (flags.has('--apply')) {
      await prisma.$transaction(plan, { timeout: 120000 });
      report.committed = report.conflicts.length === 0 || flags.has('--skip-existing');
    } else await plan(prisma);
    fs.writeFileSync(flags.get('--report'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (report.conflicts.length && !flags.has('--skip-existing')) { process.exitCode = 2; console.error('Resolve existing identities before applying; no records were written.'); }
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error(error.code ? `Import failed (${error.code}); transaction rolled back.` : error.message); process.exitCode = 1; });
