/**
 * Fankeenna Film Festival - Security Rules Verification Specification
 * Verifies the 12 adversarial "Dirty Dozen" payloads against our Firestore rules invariants.
 * Run in Firebase Emulator Suite when testing locally with @firebase/rules-unit-testing.
 */

export const DIRTY_DOZEN_SCENARIOS = [
  {
    id: 1,
    name: 'Unauthenticated Admin Write',
    operation: 'write',
    path: 'screeningSessions/thursday-1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    operation: 'write',
    path: 'films/thursday-1_slot_1',
    auth: { uid: 'spoof-uid', email: 'ekranahmet63@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Public List on Ratings',
    operation: 'list',
    path: 'ratings',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Public List on Participants',
    operation: 'list',
    path: 'participants',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Public List on ParticipantLookup',
    operation: 'list',
    path: 'participantLookup',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Future Session Film Read',
    operation: 'get',
    path: 'films/thursday-2_slot_1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Fourth Film Slot Overflow',
    operation: 'create',
    path: 'films/thursday-1_slot_4',
    payload: { slotNumber: 4, sessionId: 'thursday-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Duplicate Rating Prevention',
    operation: 'create',
    path: 'ratings/thursday-1_thursday-1_slot_1_p1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Rating When Voting Closed',
    operation: 'create',
    path: 'ratings/thursday-1_thursday-1_slot_1_p2',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Out-of-Bounds Score (6 stars)',
    operation: 'create',
    path: 'ratings/thursday-1_thursday-1_slot_1_p2',
    payload: { score: 6 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Winner Draw Before Voting Closed',
    operation: 'create',
    path: 'winners/thursday-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Shadow Ghost Field Injection',
    operation: 'create',
    path: 'ratings/thursday-1_thursday-1_slot_1_p2',
    payload: { score: 5, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
];
