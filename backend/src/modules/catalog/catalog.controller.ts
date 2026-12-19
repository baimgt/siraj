import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { CatalogService } from './catalog.service';

@Controller('modules')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @Get()
  async list(
    @Query('category') category?: string,
    @Query('tier') tier?: string,
    @Query('search') search?: string,
  ) {
    const data = await this.catalogService.listModules({ category, tier, search });
    return { success: true, data };
  }

  @Public()
  @Get(':slug')
  async getDetail(@Param('slug') slug: string) {
    const data = await this.catalogService.getModuleBySlug(slug);
    return { success: true, data };
  }
}
