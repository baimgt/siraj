import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ModuleEntry, ModuleEntryDocument } from './schemas/module-entry.schema';
import { SystemConfig, SystemConfigDocument } from './schemas/system-config.schema';
import {
  MODULE_CATEGORIES,
  SIRAJ_MODULES_CATALOG,
} from '../../common/constants/modules.catalog';

@Injectable()
export class CatalogService implements OnModuleInit {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    @InjectModel(ModuleEntry.name)
    private readonly moduleModel: Model<ModuleEntryDocument>,
    @InjectModel(SystemConfig.name)
    private readonly systemConfigModel: Model<SystemConfigDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const item of SIRAJ_MODULES_CATALOG) {
        await this.moduleModel
          .updateOne({ slug: item.slug }, { $setOnInsert: item }, { upsert: true })
          .exec();
      }

      await this.systemConfigModel
        .updateOne(
          { key: 'platform_metadata' },
          {
            $setOnInsert: {
              key: 'platform_metadata',
              value: {
                appName: 'SIRAJ -- Smart Islamic Digital Ecosystem',
                prdVersion: '1.1',
                activePhase: 1,
                prayerMethodDefault: 'Kemenag RI',
              },
              version: 1,
              updatedBy: 'system-seed',
              sourceReference: 'PRD-SIRAJ-v1.1',
            },
          },
          { upsert: true },
        )
        .exec();
    } catch (err) {
      this.logger.warn(`Skipping catalog seed (DB may be disconnected): ${(err as Error).message}`);
    }
  }

  async listModules(params?: { category?: string; tier?: string; search?: string }) {
    const filter: Record<string, unknown> = { isEnabled: true };
    if (params?.category && params.category !== 'all') {
      filter.category = params.category;
    }
    if (params?.tier && params.tier !== 'all') {
      filter.tier = params.tier;
    }

    let modules = await this.moduleModel.find(filter).sort({ sortOrder: 1 }).lean().exec();

    // Fallback to static catalog if database is not yet seeded
    if (modules.length === 0 && !params?.search) {
      modules = SIRAJ_MODULES_CATALOG.filter((m) => {
        if (params?.category && params.category !== 'all' && m.category !== params.category) {
          return false;
        }
        if (params?.tier && params.tier !== 'all' && m.tier !== params.tier) {
          return false;
        }
        return true;
      }) as unknown as typeof modules;
    }

    if (params?.search) {
      const q = params.search.trim().toLowerCase();
      modules = modules.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.summary.toLowerCase().includes(q) ||
          m.integrationFocus.toLowerCase().includes(q),
      );
    }

    return {
      categories: MODULE_CATEGORIES,
      total: modules.length,
      items: modules,
    };
  }

  async getModuleBySlug(slug: string) {
    const found = await this.moduleModel.findOne({ slug, isEnabled: true }).lean().exec();
    if (found) return found;

    const fallback = SIRAJ_MODULES_CATALOG.find((m) => m.slug === slug);
    if (!fallback) {
      throw new NotFoundException('Modul SIRAJ tidak ditemukan.');
    }
    return fallback;
  }
}
