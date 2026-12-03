import { BillWhatsAppService } from './bill-whatsapp.service';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SparklebotService } from './sparklebot.service';
import { InstituteAppointmentWhatsAppService } from './institute-appointment-whatsapp.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';

@Module({
  imports: [ConfigModule],
  providers: [
    SparklebotService,
    BillWhatsAppService,
    InstituteAppointmentWhatsAppService,
    WhatsAppOutboxService,
  ],
  exports: [
    SparklebotService,
    BillWhatsAppService,
    InstituteAppointmentWhatsAppService,
    WhatsAppOutboxService,
  ],
})
export class WhatsAppModule {}
