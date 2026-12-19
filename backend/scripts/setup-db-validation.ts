/**
 * MongoDB Native $jsonSchema Database-Level Validation Initializer (PRD §8.3)
 * Run via: npm run db:validate-schemas
 *
 * Adds strict database-level schema enforcement in MongoDB Atlas / local replica set
 * as a defense-in-depth layer beneath NestJS DTO & Mongoose validation.
 */
import * as path from 'path';
import * as fs from 'fs';
import mongoose from 'mongoose';

function loadEnvFallback() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

interface CollectionValidatorSpec {
  name: string;
  validator: Record<string, unknown>;
}

const VALIDATORS: CollectionValidatorSpec[] = [
  {
    name: 'users',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['name', 'email', 'passwordHash', 'role', 'isActive'],
        properties: {
          name: { bsonType: 'string', minLength: 2, maxLength: 100 },
          email: { bsonType: 'string', pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
          passwordHash: { bsonType: 'string', minLength: 20 },
          role: {
            enum: [
              'guest',
              'user',
              'admin',
              'content_reviewer',
              'partner_organization',
              'security_auditor',
            ],
          },
          isActive: { bsonType: 'bool' },
          mfaEnabled: { bsonType: 'bool' },
          failedLoginAttempts: { bsonType: 'int', minimum: 0 },
        },
      },
    },
  },
  {
    name: 'audit_logs',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: [
          'sequence',
          'activityId',
          'actorId',
          'actorRole',
          'action',
          'module',
          'resourceType',
          'status',
          'correlationId',
          'serverTimestamp',
          'previousHash',
          'entryHash',
        ],
        properties: {
          sequence: { bsonType: 'int', minimum: 1 },
          activityId: { bsonType: 'string', minLength: 8 },
          actorId: { bsonType: 'string', minLength: 1 },
          action: { bsonType: 'string', minLength: 2 },
          module: { bsonType: 'string', minLength: 2 },
          status: { enum: ['success', 'failure', 'denied'] },
          previousHash: { bsonType: 'string', pattern: '^[0-9a-f]{64}$' },
          entryHash: { bsonType: 'string', pattern: '^[0-9a-f]{64}$' },
          serverTimestamp: { bsonType: 'date' },
        },
      },
    },
  },
  {
    name: 'sessions',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['userId', 'tokenFamilyId', 'refreshTokenHash', 'expiresAt'],
        properties: {
          userId: { bsonType: 'objectId' },
          tokenFamilyId: { bsonType: 'string', minLength: 8 },
          refreshTokenHash: { bsonType: 'string', pattern: '^[0-9a-f]{64}$' },
          expiresAt: { bsonType: 'date' },
        },
      },
    },
  },
  {
    name: 'security_events',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['severity', 'eventType', 'summary', 'correlationId', 'status', 'serverTimestamp'],
        properties: {
          severity: { enum: ['informational', 'low', 'medium', 'high', 'critical'] },
          eventType: { bsonType: 'string', minLength: 2 },
          status: { enum: ['open', 'investigating', 'resolved'] },
          serverTimestamp: { bsonType: 'date' },
        },
      },
    },
  },
  {
    name: 'idempotency_records',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['key', 'actorScope', 'method', 'path', 'requestHash', 'state', 'expiresAt'],
        properties: {
          key: { bsonType: 'string', minLength: 8, maxLength: 128 },
          state: { enum: ['processing', 'completed'] },
          expiresAt: { bsonType: 'date' },
        },
      },
    },
  },
  // === Phase 2 & Phase 3 Hardened Financial, Private & Governance Collections ===
  {
    name: 'transactions',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['userId', 'referenceCode', 'type', 'category', 'amount', 'currency', 'status', 'date'],
        properties: {
          userId: { bsonType: 'objectId' },
          referenceCode: { bsonType: 'string', minLength: 6 },
          type: {
            enum: ['income', 'expense', 'debt', 'receivable', 'debt_payment', 'receivable_payment'],
          },
          amount: { bsonType: ['int', 'long', 'double'], minimum: 1 },
          status: { enum: ['posted', 'reversed'] },
          date: { bsonType: 'date' },
        },
      },
    },
  },
  {
    name: 'ledger_entries',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['userId', 'transactionId', 'entryType', 'direction', 'signedAmount', 'postedAt'],
        properties: {
          userId: { bsonType: 'objectId' },
          transactionId: { bsonType: 'objectId' },
          entryType: { enum: ['original', 'reversal'] },
          direction: { enum: ['credit', 'debit'] },
          signedAmount: { bsonType: ['int', 'long', 'double'] },
          postedAt: { bsonType: 'date' },
        },
      },
    },
  },
  {
    name: 'donations',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: [
          'paymentReference',
          'userId',
          'campaignId',
          'amountIdr',
          'paymentStatus',
          'disbursementStatus',
        ],
        properties: {
          userId: { bsonType: 'objectId' },
          campaignId: { bsonType: 'objectId' },
          amountIdr: { bsonType: ['int', 'long', 'double'], minimum: 1000 },
          paymentStatus: { enum: ['pending', 'verified_paid', 'failed', 'expired'] },
          disbursementStatus: {
            enum: ['awaiting_payment', 'awaiting_disbursement', 'in_progress', 'disbursed'],
          },
        },
      },
    },
  },
  {
    name: 'payment_events',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['providerEventId', 'paymentReference', 'eventStatus', 'verifiedAmountIdr', 'processedAt'],
        properties: {
          providerEventId: { bsonType: 'string', minLength: 6 },
          verifiedAmountIdr: { bsonType: ['int', 'long', 'double'], minimum: 1000 },
          processedAt: { bsonType: 'date' },
        },
      },
    },
  },
  {
    name: 'journals',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['userId', 'titleEncrypted', 'contentEncrypted', 'mood', 'entryDateKey'],
        properties: {
          userId: { bsonType: 'objectId' },
          titleEncrypted: { bsonType: 'string', pattern: '^v1:' },
          contentEncrypted: { bsonType: 'string', pattern: '^v1:' },
          mood: { enum: ['tenang', 'bersyukur', 'reflektif', 'lelah', 'berharap'] },
        },
      },
    },
  },
  {
    name: 'admin_approvals',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['actionType', 'targetResource', 'proposedPayload', 'reason', 'proposedBy', 'status', 'expiresAt'],
        properties: {
          actionType: {
            enum: [
              'UPDATE_CALCULATION_CONFIG',
              'MANUAL_PAYMENT_OVERRIDE',
              'SECURITY_CONFIG_CHANGE',
              'RESTRICT_RISKY_OPERATIONS',
            ],
          },
          status: { enum: ['pending', 'approved', 'rejected', 'expired'] },
          expiresAt: { bsonType: 'date' },
        },
      },
    },
  },
];

async function run() {
  loadEnvFallback();
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required to apply MongoDB $jsonSchema validation.');
  }

  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database handle unavailable.');

  const existingCols = new Set((await db.listCollections().toArray()).map((c) => c.name));

  for (const spec of VALIDATORS) {
    if (!existingCols.has(spec.name)) {
      await db.createCollection(spec.name, {
        validator: spec.validator,
        validationLevel: 'strict',
        validationAction: 'error',
      });
      console.log(`[CREATED + VALIDATED] ${spec.name}`);
    } else {
      await db.command({
        collMod: spec.name,
        validator: spec.validator,
        validationLevel: 'strict',
        validationAction: 'error',
      });
      console.log(`[UPDATED VALIDATOR] ${spec.name}`);
    }
  }

  await mongoose.disconnect();
  console.log('SIRAJ MongoDB native $jsonSchema validators applied successfully.');
}

run().catch((err) => {
  console.error('Failed to apply MongoDB schema validators:', err);
  process.exit(1);
});
