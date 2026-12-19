import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TransactionType } from '../schemas/transaction.schema';

export class CreateTransactionDto {
  @IsEnum(TransactionType)
  type!: TransactionType;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category!: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000)
  amount!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(300)
  description!: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

/**
 * Only non-financial metadata can be updated on a posted transaction (PRD §3.3 & §8.6).
 * Financial corrections MUST use POST /api/transactions/:id/reversal.
 */
export class UpdateTransactionMetadataDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class ReverseTransactionDto {
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}
