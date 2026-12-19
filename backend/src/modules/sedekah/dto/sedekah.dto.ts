import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateDonationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  campaignSlug!: string;

  @IsInt()
  @Min(1000, { message: 'Nominal sedekah minimal Rp 1.000.' })
  @Max(1_000_000_000)
  amountIdr!: number;

  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  doaMessage?: string;
}

export class PaymentWebhookDto {
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  providerEventId!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(100)
  paymentReference!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(120)
  providerTransactionId!: string;

  @IsEnum(['paid', 'failed', 'expired'])
  status!: 'paid' | 'failed' | 'expired';

  @IsInt()
  @Min(1000)
  amountIdr!: number;

  @IsInt()
  timestampUnix!: number;
}
