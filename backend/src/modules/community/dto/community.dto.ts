import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterVolunteerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  rolePreference?: string;
}
