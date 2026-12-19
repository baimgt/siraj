import { IsEnum, IsNumber, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { GreenActionCategory } from '../schemas/environmental-action.schema';

export class CreateGreenActionDto {
  @IsEnum(GreenActionCategory)
  category!: GreenActionCategory;

  @IsString()
  @MinLength(3)
  @MaxLength(140)
  title!: string;

  @IsNumber()
  @Min(0.1)
  @Max(10000)
  quantity!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  unit!: string;

  @IsString()
  @MinLength(8, { message: 'Deskripsi bukti kegiatan minimal 8 karakter.' })
  @MaxLength(500)
  evidenceNote!: string;
}
