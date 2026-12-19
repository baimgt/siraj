import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateQuranBookmarkDto {
  @IsInt()
  @Min(1)
  @Max(114)
  surahNumber!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  surahName!: string;

  @IsInt()
  @Min(1)
  @Max(286)
  ayahNumber!: number;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  reflectionNote?: string;
}

export class CalculateKhatamTargetDto {
  @IsInt()
  @Min(1)
  @Max(365)
  targetDays!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(604)
  completedPages?: number;
}

export class CreateHadithBookmarkDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  hadithId!: string;
}
