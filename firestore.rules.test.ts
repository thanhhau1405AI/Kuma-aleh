/**
 * Phase 0 Security Test Specification for Kumo Atelier Firestore Rules.
 * Verifies that all 12 "Dirty Dozen" adversarial payloads are rejected
 * with PERMISSION_DENIED by firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unverified Email Spoofing',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'fake@example.com', email_verified: false },
    payload: { uid: 'userA', displayName: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Task Create',
    operation: 'create',
    path: '/workspaces/ws1/tasks/task1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      workspaceId: 'ws1',
      title: 'Style wig',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Orphaned Workspace Creation Without Member Batch',
    operation: 'create',
    path: '/workspaces/wsOrphan',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      name: 'Orphan Studio',
      description: '',
      ownerId: 'userA',
      inviteCode: 'ABC123',
      isPersonal: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Forged Invite Join Escalating to Owner',
    operation: 'create',
    path: '/workspaces/ws1/members/attacker',
    auth: { uid: 'attacker', email: 'atk@example.com', email_verified: true },
    payload: {
      uid: 'attacker',
      displayName: 'Attacker',
      photoURL: '',
      role: 'owner',
      specialty: 'All',
      inviteCode: 'WRONG1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self Role Escalation on Member Update',
    operation: 'update',
    path: '/workspaces/ws1/members/memberB',
    auth: { uid: 'memberB', email: 'b@example.com', email_verified: true },
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Cross-Workspace Task Injection',
    operation: 'create',
    path: '/workspaces/wsPrivate/tasks/t99',
    auth: { uid: 'outsider', email: 'out@example.com', email_verified: true },
    payload: { workspaceId: 'wsPrivate', title: 'Injected' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Document ID Poisoning',
    operation: 'create',
    path: '/workspaces/ws1/tasks/invalid$id!with*badchars',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { workspaceId: 'ws1', title: 'Poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Backdated Timestamp Forgery',
    operation: 'create',
    path: '/workspaces/ws1/tasks/taskTime',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded Checklist Array Attack (> 20 items)',
    operation: 'update',
    path: '/workspaces/ws1/tasks/task1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      checklist: Array.from({ length: 25 }, (_, i) => ({
        id: `c${i}`,
        text: 'spam',
        done: false,
      })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning on Whitelisted Status Key',
    operation: 'update',
    path: '/workspaces/ws1/tasks/task1',
    auth: { uid: 'memberB', email: 'b@example.com', email_verified: true },
    payload: { status: 'invalid_state' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Terminal Archived Task Mutation & Activity Delete',
    operation: 'delete',
    path: '/workspaces/ws1/activities/act1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
