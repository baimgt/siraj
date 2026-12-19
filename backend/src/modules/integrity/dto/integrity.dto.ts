import { IsEnum, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApprovalActionType } from '../schemas/admin-approval.schema';

export class CreateAdminApprovalDto {
  @IsEnum(ApprovalActionType)
  actionType!: ApprovalActionType;

  @IsString()
  @MinLength(2)
  @MaxLength(140)
  targetResource!: string;

  @IsObject()
  proposedPayload!: Record<string, unknown>;

  @IsString()
  @MinLength(10, { message: 'Alasan tindakan kritis minimal 10 karakter.' })
  @MaxLength(500)
  reason!: string;
}

export class DecideAdminApprovalDto {
  @IsEnum(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsString()
  @MinLength(5, { message: 'Catatan persetujuan/penolakan minimal 5 karakter.' })
  @MaxLength(500)
  decisionNote!: string;
}

export class TriageSecurityEventDto {
  @IsEnum(['investigating', 'resolved'])
  status!: 'investigating' | 'resolved';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolutionNote?: string;
}
