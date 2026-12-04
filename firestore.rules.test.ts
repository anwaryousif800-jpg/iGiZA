/**
 * Security Rules Specification Verification Matrix (Phase 0 TDD)
 * Validates the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated create on evaluations',
    operation: 'create',
    path: '/evaluations/eval-001',
    auth: null,
    payload: { facultyName: 'د. أحمد علي' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Email spoofing without email_verified == true',
    operation: 'list',
    path: '/evaluations',
    auth: { uid: 'spoof-uid', email: 'anwaryousif800@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing ownerId mismatch',
    operation: 'create',
    path: '/evaluations/eval-002',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-b', facultyName: 'د. محمد سعيد' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection',
    operation: 'create',
    path: '/evaluations/eval-003',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-a', isAdminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self-assigned admin role on user profile',
    operation: 'create',
    path: '/users/user-a',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { uid: 'user-a', role: 'admin', displayName: 'Attacker' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-user PII profile read',
    operation: 'get',
    path: '/users/user-b',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Blanket list on users collection',
    operation: 'list',
    path: '/users',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Document ID poisoning with illegal chars',
    operation: 'create',
    path: '/evaluations/bad$id!space',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Out-of-bounds score poisoning (> 100)',
    operation: 'create',
    path: '/evaluations/eval-009',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-a', performanceScore: 250 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/evaluations/eval-010',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-a', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state bypass on archived evaluation',
    operation: 'update',
    path: '/evaluations/eval-archived',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { status: 'active', performanceScore: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Oversized notes field DoW attempt',
    operation: 'create',
    path: '/evaluations/eval-012',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-a', notes: 'x'.repeat(50000) },
    expected: 'PERMISSION_DENIED',
  },
];
