import { describe, it, expect } from 'vitest';
import { parseAndValidateServicesCsv } from './bulk-upload-dialog';
import { SERVICES_CSV_HEADERS, SERVICES_CSV_TEMPLATE } from './services-template-export';
import { getRequestSchema } from '@/lib/validation/request-validation';
describe('Service import gender', () => {
  it('rejects the old template without a required gender column', () => {
    expect(parseAndValidateServicesCsv('Service Name,Category,Price,Duration (Minutes),Description\nCut,Hair,500,30,Test')).toEqual({ ok: false, reason: 'template' });
  });
  it.each(['MALE', 'FEMALE', 'OTHER', 'UNISEX'])('imports %s classification', gender => {
    expect(parseAndValidateServicesCsv(`${SERVICES_CSV_HEADERS}Cut,Hair,500,30,${gender},Test`)).toMatchObject({ ok: true, services: [{ gender }] });
  });
  it.each(['', 'INVALID', 'PREFER_NOT_TO_SAY'])('rejects an empty or invalid gender %s', gender => {
    expect(parseAndValidateServicesCsv(`${SERVICES_CSV_HEADERS}Cut,Hair,500,30,${gender},Test`)).toEqual({ ok: false, reason: 'rows' });
  });
  it('imports the downloaded examples and satisfies the backend upload contract', () => {
    const parsed = parseAndValidateServicesCsv(SERVICES_CSV_TEMPLATE);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error('Downloaded example template must be importable');
    expect(parsed.services).toHaveLength(4);
    expect(parsed.services[0]).toMatchObject({ name: 'Haircut', category: 'Hair', price: 399, durationMinutes: 30, gender: 'MALE', description: 'Haircut, wash and styling' });
    expect(parsed.services.map(service => service.gender)).toEqual(['MALE', 'FEMALE', 'UNISEX', 'OTHER']);
    expect(parsed.services[3].description).toBeUndefined();
    expect(getRequestSchema('BulkCreateServicesDto').safeParse({
      salonId: '02b764e0-dd52-45b1-87ba-a7dd7afc7c39',
      services: parsed.services,
    }).success).toBe(true);
  });
});
