// Security rules verification test specification for Firestore
// Verifies the 12 adversarial payloads against /userPreferences/{userId} and /test/{docId}.
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated read', expected: 'PERMISSION_DENIED' },
  { name: 'Unauthenticated write', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user read', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user write', expected: 'PERMISSION_DENIED' },
  { name: 'Identity spoofing uid mismatch', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized path variable', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid ID characters', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection (isAdmin)', expected: 'PERMISSION_DENIED' },
  { name: 'Forged timestamp != request.time', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid compactMode type', expected: 'PERMISSION_DENIED' },
  { name: 'Unauthorized collection list', expected: 'PERMISSION_DENIED' },
] as const;
