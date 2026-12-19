import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { QuranHadithService } from './quran-hadith.service';
import {
  CalculateKhatamTargetDto,
  CreateHadithBookmarkDto,
  CreateQuranBookmarkDto,
} from './dto/quran-hadith.dto';

@Controller()
export class QuranHadithController {
  constructor(private readonly service: QuranHadithService) {}

  @Public()
  @Get('quran/surahs')
  listSurahs(@Query('search') search?: string) {
    return { success: true, data: this.service.listSurahs(search) };
  }

  @Public()
  @Get('quran/surahs/:number')
  async getSurah(@Param('number', ParseIntPipe) num: number) {
    return { success: true, data: await this.service.getSurahDetail(num) };
  }

  @Public()
  @Post('quran/khatam-target')
  calculateKhatam(@Body() dto: CalculateKhatamTargetDto) {
    return { success: true, data: this.service.calculateKhatamPlan(dto) };
  }

  @Get('quran/bookmarks')
  async listQuranBookmarks(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listQuranBookmarks(user.sub) };
  }

  @Post('quran/bookmarks')
  async saveQuranBookmark(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuranBookmarkDto,
  ) {
    return {
      success: true,
      message: 'Penanda ayat Al-Qur’an tersimpan.',
      data: await this.service.addQuranBookmark(user.sub, user.role, dto),
    };
  }

  @Delete('quran/bookmarks/:id')
  async deleteQuranBookmark(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return {
      success: true,
      message: 'Penanda ayat dihapus.',
      data: await this.service.deleteQuranBookmark(user.sub, id),
    };
  }

  // === Smart Hadith ===
  @Public()
  @Get('hadith')
  listHadiths(
    @Query('book') book?: string,
    @Query('topic') topic?: string,
    @Query('search') search?: string,
  ) {
    return { success: true, data: this.service.listHadiths({ book, topic, search }) };
  }

  @Get('hadith/bookmarks')
  async listHadithBookmarks(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listHadithBookmarks(user.sub) };
  }

  @Post('hadith/bookmarks')
  async toggleHadithBookmark(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateHadithBookmarkDto,
  ) {
    return {
      success: true,
      data: await this.service.toggleHadithBookmark(user.sub, dto.hadithId),
    };
  }
}
