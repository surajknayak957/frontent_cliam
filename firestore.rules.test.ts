// Reference security rules test cases matching security_spec.md ("Dirty Dozen").
// To run with the Firebase Emulator Suite:
//   npx firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
import { readFileSync } from 'fs';

export const DIRTY_DOZEN_CASES = [
  '1. Unauthenticated write to /claims/c1 must fail',
  '2. Unverified admin email spoof must fail',
  '3. Owner spoofing (ownerId != auth.uid) must fail',
  '4. Shadow field injection (extra field isApprovedOverride) must fail',
  '5. Oversized / invalid ID poisoning must fail',
  '6. Client timestamp forgery (createdAt != request.time) must fail',
  '7. Updating immutable ownerId or createdAt must fail',
  '8. Updating a Closed claim as non-admin must fail',
  '9. Updating or deleting an auditEvents entry must fail',
  '10. Blanket list query on /users as non-admin must fail',
  '11. Reading another user private profile /users/other-uid must fail',
  '12. Self-escalating role to Administrator on /users/{uid} must fail',
];

export function loadRulesText(): string {
  return readFileSync('firestore.rules', 'utf8');
}
