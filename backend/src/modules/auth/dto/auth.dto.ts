import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;
const STRONG_PASSWORD_MSG =
  'Kata sandi minimal 8 karakter dan wajib mengandung huruf besar, huruf kecil, serta angka.';

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsEmail({}, { message: 'Format email tidak valid.' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Kode MFA harus terdiri dari 6 digit angka.' })
  mfaCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}

export class RefreshTokenDto {
  @IsString()
  @MinLength(20)
  refreshToken!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @MaxLength(254)
  email!: string;
}

export class VerifyOtpDto {
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Kode OTP harus terdiri dari 6 digit angka.' })
  otp!: string;

  @IsOptional()
  @IsIn(['password_reset', 'email_verification', 'login_otp'])
  purpose?: 'password_reset' | 'email_verification' | 'login_otp';

  @IsOptional()
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MSG })
  newPassword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}

export class SendOtpDto {
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @MaxLength(254)
  email!: string;

  @IsIn(['email_verification', 'login_otp', 'password_reset'], {
    message: 'Tujuan OTP harus email_verification, login_otp, atau password_reset.',
  })
  purpose!: 'email_verification' | 'login_otp' | 'password_reset';
}

export class GoogleExchangeDto {
  @IsString()
  @MinLength(24)
  @MaxLength(256)
  ticket!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}

export class GoogleIdTokenDto {
  @IsString()
  @MinLength(50)
  @MaxLength(4096)
  idToken!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}

export class VerifyMfaDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Kode MFA harus terdiri dari 6 digit angka.' })
  code!: string;
}
