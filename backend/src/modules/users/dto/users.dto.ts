import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class UpdatePreferencesDto {
  @IsOptional()
  @IsEnum(['light', 'dark', 'system'])
  theme?: 'light' | 'dark' | 'system';

  @IsOptional()
  @IsEnum(['id', 'en'])
  language?: 'id' | 'en';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  prayerCalculationMethod?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsBoolean()
  hideSensitiveOnLockScreen?: boolean;

  @IsOptional()
  @IsBoolean()
  prayerRemindersEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  securityAlertsEnabled?: boolean;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  bio?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpdatePreferencesDto)
  preferences?: UpdatePreferencesDto;
}

export class UploadAvatarDto {
  @IsString()
  @MaxLength(240_000, {
    message: 'Ukuran foto profil terlalu besar. Pilih gambar yang lebih kecil.',
  })
  imageDataUrl!: string;
}

export class DeleteAccountDto {
  @IsString()
  @MinLength(4, { message: 'Masukkan kata sandi Anda (atau ketik HAPUS untuk akun Google).' })
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
