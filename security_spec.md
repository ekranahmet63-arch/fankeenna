# Fankeenna Film Festival Security Specification

## 1. Data Invariants

1. **Admin Authority & Email Verification**: Only verified administrators (`request.auth != null && request.auth.token.email_verified == true` and either the bootstrapped super-admin email or an existing `/admins/{uid}` document) may access `/participants`, `/ratings`, `/auditLogs`, or mutate `/screeningSessions`, `/films`, `/winners`, `/settings`, and `/participantLookup`.
2. **Public Film Isolation**: Future and inactive Thursday films must never be readable by public visitors (`resource.data.published == true && resource.data.sessionActive == true`).
3. **Three-Film-Per-Thursday Cap**: Film document IDs are strictly enforced as `{sessionId}_slot_{1|2|3}` with `slotNumber in [1, 2, 3]` and `sessionId` matching `^thursday-[1-4]$`.
4. **Participant Code & PII Isolation**: `/participants` is strictly admin-only. Public code verification uses single-document `get` on `/participantLookup/{codeHash}` with `allow list: if false;` so codes cannot be enumerated.
5. **Private Rating Isolation & Duplicate Prevention**: `/ratings` has `allow read: if isAdmin();` so public users cannot read scores, averages, counts, or rankings. `/ratings` creation requires an active `participantLookup` entry, an active session with `votingOpen == true`, a published active-session film, `score` integer `1..5`, deterministic document ID `{sessionId}_{filmId}_{participantId}`, `createdAt == request.time`, and atomic companion creation of `/ratingReceipts/{sessionId}_{filmId}_{codeHash}` via `existsAfter()`.
6. **Winner Draw Integrity**: `/winners/{sessionId}` enforces one winner per Thursday (`sessionId` doc ID), requires `votingOpen == false` on the session before creation, and only exposes winners publicly when `published == true`.
7. **Film Deletion Guard**: Films cannot be deleted once `hasStartedVoting == true` on their parent session.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Admin Write**: Anonymous write to `/screeningSessions/thursday-1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Signed-in user with `email_verified: false` writing `/films/thursday-1_slot_1` -> `PERMISSION_DENIED`.
3. **Public List on Ratings**: Public `getDocs(collection(db, 'ratings'))` -> `PERMISSION_DENIED`.
4. **Public List on Participants**: Public `getDocs(collection(db, 'participants'))` -> `PERMISSION_DENIED`.
5. **Public List on ParticipantLookup**: Public `getDocs(collection(db, 'participantLookup'))` -> `PERMISSION_DENIED`.
6. **Future Session Film Read**: Public read of `/films/thursday-2_slot_1` when `sessionActive == false` -> `PERMISSION_DENIED`.
7. **Fourth Film Slot Overflow**: Admin attempt to create `/films/thursday-1_slot_4` with `slotNumber: 4` -> `PERMISSION_DENIED`.
8. **Duplicate Rating**: Creating `/ratings/thursday-1_thursday-1_slot_1_p1` a second time or with mismatched ID -> `PERMISSION_DENIED`.
9. **Rating on Closed Voting**: Creating a rating when `screeningSessions/thursday-1.votingOpen == false` -> `PERMISSION_DENIED`.
10. **Out-of-Bounds Score**: Creating a rating with `score: 6` or `score: 0` or `score: "5"` -> `PERMISSION_DENIED`.
11. **Winner Draw While Voting Open**: Creating `/winners/thursday-1` while `screeningSessions/thursday-1.votingOpen == true` -> `PERMISSION_DENIED`.
12. **Shadow / Ghost Field Injection**: Creating a rating or film with an undeclared field `isAdmin: true` -> `PERMISSION_DENIED`.
