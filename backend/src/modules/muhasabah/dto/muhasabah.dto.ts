import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateJournalDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  gratitudeNotes?: string;

  @IsEnum(['tenang', 'bersyukur', 'reflektif', 'lelah', 'berharap'])
  mood!: 'tenang' | 'bersyukur' | 'reflektif' | 'lelah' | 'berharap';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  positiveHabits?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  selfRating?: number;
}

export class UpdateJournalDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  gratitudeNotes?: string | null;

  @IsOptional()
  @IsEnum(['tenang', 'bersyukur', 'reflektif', 'lelah', 'berharap'])
  mood?: 'tenang' | 'bersyukur' | 'reflektif' | 'lelah' | 'berharap';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  positiveHabits?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  selfRating?: number;
}
