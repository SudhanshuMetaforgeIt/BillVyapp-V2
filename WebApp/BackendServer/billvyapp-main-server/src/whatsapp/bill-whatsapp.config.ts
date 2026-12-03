export const BILL_WHATSAPP_ENV_KEYS = [
  'WHATSAPP_BILLS_ENABLED',
  'WHATSAPP_BILLS_START_AT',
  'WHATSAPP_BILL_TEMPLATE_NAME',
  'WHATSAPP_BILL_TEMPLATE_LANGUAGE',
] as const;
export function billWhatsAppSettings(env: Record<string, unknown>) {
  const value = (key: string, fallback = '') => {
    const raw = env[key] ?? fallback;
    if (typeof raw !== 'string') throw new Error(`Invalid ${key}`);
    return raw.trim();
  };
  const flag = value('WHATSAPP_BILLS_ENABLED', 'false');
  if (!['true', 'false'].includes(flag))
    throw new Error('WHATSAPP_BILLS_ENABLED must be true or false');
  const enabled = flag === 'true';
  const template = value(
    'WHATSAPP_BILL_TEMPLATE_NAME',
    'billvy_v2_bill_confirmation',
  );
  const language = value('WHATSAPP_BILL_TEMPLATE_LANGUAGE', 'en_IN');
  const date = value('WHATSAPP_BILLS_START_AT');
  if (!/^[a-z0-9_]{1,100}$/.test(template))
    throw new Error('Invalid bill WhatsApp template name');
  if (!/^[a-z]{2}(?:_[A-Z]{2})?$/.test(language))
    throw new Error('Invalid bill WhatsApp template language');
  if (
    enabled &&
    (!/^\d{4}-\d{2}-\d{2}T/.test(date) || !Number.isFinite(Date.parse(date)))
  )
    throw new Error(
      'WHATSAPP_BILLS_START_AT must be an ISO timestamp; historical bills are not sent automatically',
    );
  return { enabled, template, language, startAt: date ? new Date(date) : null };
}
