import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RevokeSessionDto {
  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsBoolean()
  revokeAll?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class ReportSecurityIncidentDto {
  @IsEnum(['suspicious_login', 'unauthorized_activity', 'phishing_or_fraud', 'data_integrity', 'other'])
  category!:
    | 'suspicious_login'
    | 'unauthorized_activity'
    | 'phishing_or_fraud'
    | 'data_integrity'
    | 'other';

  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  relatedModule?: string;
}
