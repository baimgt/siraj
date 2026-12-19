import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class SimulateFinanceGoalDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsInt()
  @Min(10000)
  @Max(100_000_000_000)
  targetAmountIdr!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000_000)
  savedAmountIdr?: number;

  @IsInt()
  @Min(1)
  @Max(360)
  targetMonths!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000_000)
  monthlyHouseholdExpenseIdr?: number;
}

export class CreateFamilyReminderDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title!: string;

  @IsEnum(['ibadah_keluarga', 'pendidikan_anak', 'komunikasi', 'tanggung_jawab'])
  category!: 'ibadah_keluarga' | 'pendidikan_anak' | 'komunikasi' | 'tanggung_jawab';

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  assignedTo!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  scheduleLabel!: string;
}
