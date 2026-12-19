import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { FamilyFinanceService } from './family-finance.service';
import { CreateFamilyReminderDto, SimulateFinanceGoalDto } from './dto/family-finance.dto';

@Controller()
export class FamilyFinanceController {
  constructor(private readonly service: FamilyFinanceService) {}

  @Public()
  @Get('muslim-finance/education')
  getFinanceEducation() {
    return { success: true, data: this.service.getFinanceEducation() };
  }

  @Public()
  @Post('muslim-finance/simulate-goal')
  simulateGoal(@Body() dto: SimulateFinanceGoalDto) {
    return { success: true, data: this.service.simulateGoal(dto) };
  }

  @Get('muslim-finance/goals')
  async listGoals(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listGoals(user.sub) };
  }

  @Post('muslim-finance/goals')
  async createGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SimulateFinanceGoalDto,
  ) {
    return {
      success: true,
      message: 'Target keuangan syariah berhasil disimpan.',
      data: await this.service.createGoal(user.sub, user.role, dto),
    };
  }

  @Public()
  @Get('family/guides')
  getFamilyGuides() {
    return { success: true, data: this.service.getFamilyGuides() };
  }

  @Get('family/reminders')
  async listReminders(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, data: await this.service.listReminders(user.sub) };
  }

  @Post('family/reminders')
  async createReminder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFamilyReminderDto,
  ) {
    return {
      success: true,
      message: 'Agenda keluarga tersimpan secara privat.',
      data: await this.service.createReminder(user.sub, user.role, dto),
    };
  }

  @Patch('family/reminders/:id/toggle')
  async toggleReminder(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, data: await this.service.toggleReminder(user.sub, id) };
  }

  @Delete('family/reminders/:id')
  async deleteReminder(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, data: await this.service.deleteReminder(user.sub, id) };
  }
}
