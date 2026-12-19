import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminApproval, AdminApprovalSchema } from './schemas/admin-approval.schema';
import { IntegrityCheck, IntegrityCheckSchema } from './schemas/integrity-check.schema';
import { AuditLog, AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { SecurityEvent, SecurityEventSchema } from '../security/schemas/security-event.schema';
import { Transaction, TransactionSchema } from '../accounting/schemas/transaction.schema';
import { LedgerEntry, LedgerEntrySchema } from '../accounting/schemas/ledger-entry.schema';
import { Donation, DonationSchema } from '../sedekah/schemas/donation.schema';
import { PaymentEvent, PaymentEventSchema } from '../sedekah/schemas/payment-event.schema';
import { SystemConfig, SystemConfigSchema } from '../catalog/schemas/system-config.schema';
import { AdminApprovalsService } from './admin-approvals.service';
import { IntegrityMonitorService } from './integrity-monitor.service';
import { AdminSecurityController } from './admin-security.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AdminApproval.name, schema: AdminApprovalSchema },
      { name: IntegrityCheck.name, schema: IntegrityCheckSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
      { name: SecurityEvent.name, schema: SecurityEventSchema },
      { name: Transaction.name, schema: TransactionSchema },
      { name: LedgerEntry.name, schema: LedgerEntrySchema },
      { name: Donation.name, schema: DonationSchema },
      { name: PaymentEvent.name, schema: PaymentEventSchema },
      { name: SystemConfig.name, schema: SystemConfigSchema },
    ]),
  ],
  providers: [AdminApprovalsService, IntegrityMonitorService],
  controllers: [AdminSecurityController],
  exports: [AdminApprovalsService, IntegrityMonitorService],
})
export class IntegrityModule {}
