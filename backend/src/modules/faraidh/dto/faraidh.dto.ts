import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class FaraidhHeirsDto {
  @IsInt()
  @Min(0)
  @Max(1)
  husband: number = 0;

  @IsInt()
  @Min(0)
  @Max(4)
  wife: number = 0;

  @IsInt()
  @Min(0)
  @Max(1)
  father: number = 0;

  @IsInt()
  @Min(0)
  @Max(1)
  mother: number = 0;

  @IsInt()
  @Min(0)
  @Max(30)
  sons: number = 0;

  @IsInt()
  @Min(0)
  @Max(30)
  daughters: number = 0;

  @IsInt()
  @Min(0)
  @Max(30)
  fullBrothers: number = 0;

  @IsInt()
  @Min(0)
  @Max(30)
  fullSisters: number = 0;
}

export class CalculateFaraidhDto {
  @IsOptional()
  @IsString()
  @MaxLength(140)
  caseLabel?: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000_000_000_000)
  estateAmountIdr!: number;

  @IsEnum(['male', 'female'])
  deceasedGender!: 'male' | 'female';

  @ValidateNested()
  @Type(() => FaraidhHeirsDto)
  heirs!: FaraidhHeirsDto;
}
