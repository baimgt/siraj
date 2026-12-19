import { ForbiddenException } from '@nestjs/common';

/**
 * Ownership Validation (PRD §8.4)
 * Ensures users can ONLY access or mutate resources that belong to them.
 */
export function assertOwnership(
  resourceOwnerId: string | { toString(): string } | null | undefined,
  currentUserId: string,
  resourceLabel = 'resource',
): void {
  const ownerStr = resourceOwnerId ? resourceOwnerId.toString() : '';
  if (!ownerStr || ownerStr !== currentUserId) {
    throw new ForbiddenException(`Anda tidak memiliki izin untuk mengakses ${resourceLabel} ini.`);
  }
}
