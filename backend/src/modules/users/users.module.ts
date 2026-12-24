import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schemas/user.schema';
import { Profile, ProfileSchema } from './schemas/profile.schema';
import { RoleRecord, RoleRecordSchema } from './schemas/role.schema';
import { Session, SessionSchema } from '../auth/schemas/session.schema';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { CloudinaryService } from './cloudinary.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Profile.name, schema: ProfileSchema },
      { name: RoleRecord.name, schema: RoleRecordSchema },
      { name: Session.name, schema: SessionSchema },
    ]),
  ],
  providers: [CloudinaryService, UsersService],
  controllers: [UsersController],
  exports: [UsersService, CloudinaryService, MongooseModule],
})
export class UsersModule {}
