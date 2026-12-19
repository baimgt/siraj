import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { ZakatType } from '../schemas/zakat-calculation.schema';

export class CalculateZakatDto {
  @IsEnum(ZakatType)
  zakatType!: ZakatType;

  // Maal & Perdagangan
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000_000_000)
  totalAssetsIdr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000_000_000)
  shortTermDebtIdr?: number;

  @IsOptional()
  @IsBoolean()
  haulReached?: boolean;

  // Penghasilan
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000_000)
  monthlyIncomeIdr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000_000)
  monthlyBonusIdr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000_000)
  monthlyEssentialExpenseIdr?: number;

  // Emas & Perak
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  goldGrams?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10_000_000)
  silverGrams?: number;

  // Pertanian
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  harvestKg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  cropPricePerKgIdr?: number;

  @IsOptional()
  @IsEnum(['natural', 'paid_irrigation'])
  irrigationType?: 'natural' | 'paid_irrigation';

  // Fitrah
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  peopleCount?: number;
}
