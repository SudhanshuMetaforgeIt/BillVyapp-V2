import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RoleCode } from '../common/enums/role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { InvoiceLogosService } from './invoice-logos.service';

@Controller('salons/:salonId/invoice-logo')
@Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.MANAGER)
export class InvoiceLogosController {
  constructor(private readonly logos: InvoiceLogosService) {}
  @Get()
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('salonId', ParseUUIDPipe) salonId: string,
  ) {
    return this.logos.get(user, salonId);
  }
  @Post(':target')
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('salonId', ParseUUIDPipe) salonId: string,
    @Param('target') target: string,
    @Req() req: Request,
  ) {
    return this.logos.upload(
      user,
      salonId,
      target,
      req,
      req.headers['content-type'] ?? '',
    );
  }
  @Delete(':target')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('salonId', ParseUUIDPipe) salonId: string,
    @Param('target') target: string,
  ) {
    return this.logos.remove(user, salonId, target);
  }
}
