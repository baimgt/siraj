import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Campaign, CampaignSchema } from './schemas/campaign.schema';
import { Donation, DonationSchema } from './schemas/donation.schema';
import { PaymentEvent, PaymentEventSchema } from './schemas/payment-event.schema';
import { SedekahService } from './sedekah.service';
import { SedekahController } from './sedekah.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Campaign.name, schema: CampaignSchema },
      { name: Donation.name, schema: DonationSchema },
      { name: PaymentEvent.name, schema: PaymentEventSchema },
    ]),
  ],
  providers: [SedekahService],
  controllers: [SedekahController],
  exports: [SedekahService],
})
export class SedekahModule {}
