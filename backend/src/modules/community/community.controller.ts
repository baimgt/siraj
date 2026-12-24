import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { CommunityService } from './community.service';
import { RegisterVolunteerDto } from './dto/community.dto';

@Controller()
export class CommunityController {
  constructor(private readonly service: CommunityService) {}

  @Public()
  @Get('regions/provinces')
  async listProvinces() {
    return { success: true, data: await this.service.listProvinces() };
  }

  @Public()
  @Get('regions/regencies/:provinceCode')
  async listRegencies(@Param('provinceCode') provinceCode: string) {
    return { success: true, data: await this.service.listRegencies(provinceCode) };
  }

  @Public()
  @Get('regions/geocode')
  async geocodePlace(@Query('q') q?: string) {
    return { success: true, data: await this.service.geocodePlace(q || '') };
  }

  @Public()
  @Get('masjid')
  listMasjids(@Query('search') search?: string) {
    return { success: true, data: this.service.listMasjids(search) };
  }

  @Public()
  @Get('masjid/nearby')
  async nearbyMasjids(
    @Query('lat') lat?: string,
    @Query('lon') lon?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('search') search?: string,
  ) {
    const parsedLat = Number(lat);
    const parsedLon = Number(lon);
    const safeLat = Number.isFinite(parsedLat) ? parsedLat : -6.2088;
    const safeLon = Number.isFinite(parsedLon) ? parsedLon : 106.8456;
    const parsedRadius = Number(radiusKm);
    return {
      success: true,
      data: await this.service.findNearbyMasjids({
        lat: safeLat,
        lon: safeLon,
        radiusKm: Number.isFinite(parsedRadius) ? parsedRadius : 5,
        search,
      }),
    };
  }

  @Public()
  @Get('masjid/:slug')
  getMasjid(@Param('slug') slug: string) {
    return { success: true, data: this.service.getMasjidDetail(slug) };
  }

  @Public()
  @Get('kalender-muslim/overview')
  getKalender() {
    return { success: true, data: this.service.getKalenderOverview() };
  }

  @Public()
  @Get('volunteer/events')
  listVolunteerEvents() {
    return { success: true, data: this.service.listVolunteerEvents() };
  }

  @Post('volunteer/events/:slug/register')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  async registerVolunteer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('slug') slug: string,
    @Body() dto: RegisterVolunteerDto,
  ) {
    return {
      success: true,
      message: 'Pendaftaran relawan berhasil dicatat.',
      data: await this.service.registerVolunteer(user.sub, user.role, slug, dto.rolePreference),
    };
  }

  @Get('volunteer/my-registrations')
  async myRegistrations(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listMyVolunteerRegistrations(user.sub) };
  }
}
