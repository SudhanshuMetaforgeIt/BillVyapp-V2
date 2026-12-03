import type { Prisma } from '../generated/prisma/client';
import { resolveBusinessTimezone } from '../common/datetime/datetime';
import { PLATFORM_SETTINGS_ID } from '../settings/settings.constants';

export type InvoiceBranding = {
  version: 1;
  name: string;
  businessName: string;
  address: string;
  phone: string | null;
  email: string | null;
  logo: string | null;
  timeZone: string;
};

/** Copy logo pixels, never a mutable gallery URL, into the issued bill. */
export async function captureInvoiceBranding(
  tx: Prisma.TransactionClient,
  salonId: string,
): Promise<InvoiceBranding> {
  const salon = await tx.salon.findUniqueOrThrow({
    where: { id: salonId },
    include: { franchise: true },
  });
  const logos = await tx.invoiceLogo.findMany({
    where: {
      ownerKey: { in: [`salon:${salon.id}`, `franchise:${salon.franchiseId}`] },
    },
  });
  const logo =
    logos.find((l) => l.ownerKey === `salon:${salon.id}`) ??
    logos.find((l) => l.ownerKey === `franchise:${salon.franchiseId}`);
  const preferences = salon.franchise.preferences as Record<
    string,
    unknown
  > | null;
  const platform = await tx.platformSettings.findUnique({
    where: { id: PLATFORM_SETTINGS_ID },
    select: { timezone: true },
  });
  return {
    version: 1,
    name: salon.name,
    businessName: salon.franchise.name,
    address: [
      salon.addressLine1,
      salon.addressLine2,
      salon.city,
      salon.state,
      salon.postalCode,
      salon.country,
    ]
      .filter(Boolean)
      .join(', '),
    phone: salon.phone,
    email: salon.email,
    logo: logo ? Buffer.from(logo.png).toString('base64') : null,
    timeZone: resolveBusinessTimezone({
      franchiseTimezone:
        typeof preferences?.timezone === 'string' ? preferences.timezone : null,
      platformTimezone: platform?.timezone,
    }),
  };
}
