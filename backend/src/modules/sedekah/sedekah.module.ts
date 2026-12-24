import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Campaign, CampaignSchema } from './schemas/campaign.schema';
import { Donation, DonationSchema } from './schemas/donation.schema';
import { PaymentEvent, PaymentEventSchema } from './schemas/payment-event.schema';
import { SedekahService } from './sedekah.service';
import { SedekahController } from './sedekah.controller';
import { ShopeePayGatewayService } from './shopeepay-gateway.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Campaign.name, schema: CampaignSchema },
      { name: Donation.name, schema: DonationSchema },
      { name: PaymentEvent.name, schema: PaymentEventSchema },
    ]),
  ],
  providers: [ShopeePayGatewayService, SedekahService],
  controllers: [SedekahController],
  exports: [SedekahService, ShopeePayGatewayService],
})
export class SedekahModule {}
