import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Readable } from 'node:stream';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service';
import { ScopeService } from '../common/scope/scope.service';
import { RoleCode } from '../common/enums/role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { sanitizeImage } from '../media/image-sanitization';

@Injectable()
export class InvoiceLogosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  private async salon(user: AuthenticatedUser, salonId: string) {
    if (
      ![RoleCode.ADMIN, RoleCode.SUPER_ADMIN, RoleCode.MANAGER].includes(
        user.role,
      )
    )
      throw new ForbiddenException();
    await this.scope.assertSalonAccess(user, salonId);
    return this.prisma.salon.findUniqueOrThrow({
      where: { id: salonId },
      select: { franchiseId: true },
    });
  }
  async get(user: AuthenticatedUser, salonId: string) {
    const salon = await this.salon(user, salonId);
    const rows = await this.prisma.invoiceLogo.findMany({
      where: {
        ownerKey: {
          in: [`salon:${salonId}`, `franchise:${salon.franchiseId}`],
        },
      },
    });
    const url = (key: string) => {
      const row = rows.find((r) => r.ownerKey === key);
      return row
        ? `data:image/png;base64,${Buffer.from(row.png).toString('base64')}`
        : null;
    };
    const businessLogo = url(`franchise:${salon.franchiseId}`);
    const salonLogo = url(`salon:${salonId}`);
    return {
      businessLogo,
      salonLogo,
      effectiveLogo: salonLogo ?? businessLogo,
    };
  }
  private async key(user: AuthenticatedUser, salonId: string, target: string) {
    const salon = await this.salon(user, salonId);
    if (target === 'salon') return `salon:${salonId}`;
    if (target !== 'business')
      throw new BadRequestException('Unknown logo target');
    this.scope.assertFranchiseAccess(user, salon.franchiseId);
    return `franchise:${salon.franchiseId}`;
  }
  async upload(
    user: AuthenticatedUser,
    salonId: string,
    target: string,
    body: Readable,
    contentType: string,
  ) {
    const ownerKey = await this.key(user, salonId, target);
    const mime = contentType.split(';')[0].trim().toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime))
      throw new BadRequestException('Choose PNG, JPEG or WebP');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of body) {
      const bytes = Buffer.from(chunk as Uint8Array);
      size += bytes.length;
      if (size > 5 * 1024 * 1024)
        throw new BadRequestException('Logo must be no larger than 5 MB');
      chunks.push(bytes);
    }
    const safe = await sanitizeImage(
      Buffer.concat(chunks),
      mime,
      5 * 1024 * 1024,
    );
    const png = await sharp(safe)
      .resize({
        width: 1600,
        height: 800,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .png({ palette: true, colours: 256, compressionLevel: 9 })
      .toBuffer();
    await this.prisma.invoiceLogo.upsert({
      where: { ownerKey },
      create: { ownerKey, png: new Uint8Array(png) },
      update: { png: new Uint8Array(png) },
    });
    return this.get(user, salonId);
  }
  async remove(user: AuthenticatedUser, salonId: string, target: string) {
    const ownerKey = await this.key(user, salonId, target);
    await this.prisma.invoiceLogo.deleteMany({ where: { ownerKey } });
    return this.get(user, salonId);
  }
}
