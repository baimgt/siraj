/**
 * SIRAJ Role-Based Access Control (PRD §2.2 & §2.3)
 * Principles: RBAC, Ownership Validation, Least Privilege, Deny by Default.
 */
export enum Role {
  Guest = 'guest',
  User = 'user',
  Admin = 'admin',
  ContentReviewer = 'content_reviewer',
  PartnerOrganization = 'partner_organization',
  SecurityAuditor = 'security_auditor',
}

export interface RoleDefinition {
  code: Role;
  name: string;
  description: string;
  permissions: string[];
  requiresMfa: boolean;
}

export const DEFAULT_ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    code: Role.Guest,
    name: 'Guest',
    description: 'Mengakses fitur umum dan katalog publik tanpa akun.',
    permissions: ['catalog:read', 'dashboard:public', 'ibadah:public_schedule'],
    requiresMfa: false,
  },
  {
    code: Role.User,
    name: 'Registered User',
    description: 'Mengakses fitur personal, profil, sesi, dan riwayat miliknya sendiri.',
    permissions: [
      'catalog:read',
      'dashboard:read_own',
      'profile:read_own',
      'profile:write_own',
      'sessions:manage_own',
      'activity:read_own',
      'notifications:read_own',
      'security:report',
    ],
    requiresMfa: false,
  },
  {
    code: Role.ContentReviewer,
    name: 'Content Reviewer',
    description: 'Memeriksa dan menyetujui materi keislaman sebelum publikasi (tanpa akses jurnal pribadi).',
    permissions: ['catalog:read', 'content:review', 'content:approve', 'sources:verify'],
    requiresMfa: false,
  },
  {
    code: Role.PartnerOrganization,
    name: 'Partner Organization',
    description: 'Lembaga mitra dengan akses terbatas ke kampanye dan laporan penyaluran miliknya.',
    permissions: ['catalog:read', 'campaigns:manage_own', 'donations:report_own'],
    requiresMfa: false,
  },
  {
    code: Role.SecurityAuditor,
    name: 'Security Auditor',
    description: 'Memeriksa audit log, verifikasi hash chain, dan security alerts sesuai kewenangan.',
    permissions: ['audit:read', 'audit:verify', 'security_events:read', 'integrity:check'],
    requiresMfa: true,
  },
  {
    code: Role.Admin,
    name: 'Administrator',
    description: 'Mengelola sistem sesuai hak akses, wajib MFA, dan tunduk pada dual approval & audit.',
    permissions: [
      'catalog:manage',
      'users:read_summary',
      'audit:read',
      'audit:verify',
      'security_events:read',
      'security_events:triage',
      'config:propose_change',
      'approvals:review',
    ],
    requiresMfa: true,
  },
];
