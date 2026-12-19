import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  VolunteerRegistration,
  VolunteerRegistrationSchema,
} from './schemas/volunteer-registration.schema';
import { CommunityService } from './community.service';
import { CommunityController } from './community.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: VolunteerRegistration.name, schema: VolunteerRegistrationSchema },
    ]),
  ],
  providers: [CommunityService],
  controllers: [CommunityController],
  exports: [CommunityService],
})
export class CommunityModule {}
