import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateIbadahChecklistDto {
  @IsOptional()
  @IsBoolean()
  subuh?: boolean;

  @IsOptional()
  @IsBoolean()
  dzuhur?: boolean;

  @IsOptional()
  @IsBoolean()
  ashar?: boolean;

  @IsOptional()
  @IsBoolean()
  maghrib?: boolean;

  @IsOptional()
  @IsBoolean()
  isya?: boolean;

  @IsOptional()
  @IsBoolean()
  tilawah?: boolean;

  @IsOptional()
  @IsBoolean()
  dzikirPagiPetang?: boolean;

  @IsOptional()
  @IsBoolean()
  sedekahHarian?: boolean;

  @IsOptional()
  @IsBoolean()
  puasaSunah?: boolean;
}
