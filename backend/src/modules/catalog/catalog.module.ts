import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ModuleEntry, ModuleEntrySchema } from './schemas/module-entry.schema';
import { SystemConfig, SystemConfigSchema } from './schemas/system-config.schema';
import { CatalogService } from './catalog.service';
import { CatalogController } from './catalog.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ModuleEntry.name, schema: ModuleEntrySchema },
      { name: SystemConfig.name, schema: SystemConfigSchema },
    ]),
  ],
  providers: [CatalogService],
  controllers: [CatalogController],
  exports: [CatalogService],
})
export class CatalogModule {}
