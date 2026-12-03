import { Global, Module } from '@nestjs/common';
import { InvoiceLogosController } from './invoice-logos.controller';
import { InvoiceLogosService } from './invoice-logos.service';
import { InvoicePdfService } from './invoice-pdf.service';
@Global()
@Module({
  controllers: [InvoiceLogosController],
  providers: [InvoiceLogosService, InvoicePdfService],
  exports: [InvoicePdfService],
})
export class InvoicesModule {}
