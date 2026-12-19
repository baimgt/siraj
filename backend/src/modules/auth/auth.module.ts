import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/schemas/user.schema';
import { Profile, ProfileSchema } from '../users/schemas/profile.schema';
import { Session, SessionSchema } from './schemas/session.schema';
import { OtpRecord, OtpRecordSchema } from './schemas/otp-record.schema';
import { OAuthState, OAuthStateSchema } from './schemas/oauth-state.schema';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { ResendMailService } from './resend-mail.service';
import { SESSION_VALIDATOR_TOKEN } from '../../common/guards/jwt-auth.guard';

@Module({
  imports: [
    JwtModule.register({}),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Profile.name, schema: ProfileSchema },
      { name: Session.name, schema: SessionSchema },
      { name: OtpRecord.name, schema: OtpRecordSchema },
      { name: OAuthState.name, schema: OAuthStateSchema },
    ]),
  ],
  providers: [
    ResendMailService,
    AuthService,
    {
      provide: SESSION_VALIDATOR_TOKEN,
      useExisting: AuthService,
    },
  ],
  controllers: [AuthController],
  exports: [AuthService, JwtModule, SESSION_VALIDATOR_TOKEN],
})
export class AuthModule {}
