import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ReportHalalProductDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  productName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  claimedCertificateNumber?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(600)
  notes!: string;
}

export class CreateWakafContributionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  projectSlug!: string;

  @IsInt()
  @Min(10000, { message: 'Nominal wakaf uang minimal Rp 10.000.' })
  @Max(1_000_000_000)
  amountIdr!: number;

  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  wakifDoa?: string;
}
