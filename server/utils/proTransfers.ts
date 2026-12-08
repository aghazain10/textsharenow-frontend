export const TRANSFER_OWNER_PREFIX = 'transfer:owner:'
export const TRANSFER_SUMMARY_PREFIX = 'transfer:summary:'
export const TRANSFER_PENDING_PREFIX = 'transfer:pending:'

export type TransferSummary = {
  owner: string
  count: number
  bytes: number
  ttl: number
  expiresAt: string
  createdAt: string
}

export function transferOwnerKey(licenseHash: string): string {
  return TRANSFER_OWNER_PREFIX + licenseHash
}

/**
 * Per-member index of transfers so an employee's dashboard can show only their
 * own links while the admin still sees the whole workspace.
 */
export function transferMemberOwnerKey(licenseHash: string, memberId: string): string {
  return `transfer:member:${licenseHash}:${memberId}`
}

export function transferSummaryKey(code: string): string {
  return TRANSFER_SUMMARY_PREFIX + code
}
