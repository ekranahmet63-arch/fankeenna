/**
 * Reference Firebase Cloud Functions (Gen 2) for Fankeenna Film Festival.
 * Note: Deploying Firebase Cloud Functions requires the Firebase Blaze (pay-as-you-go) plan.
 * The live Express server (server.ts) already handles CSPRNG winner selection and poster uploads
 * at zero extra billing cost on Spark / AI Studio Starter Tier.
 */

import * as crypto from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

initializeApp();
const db = getFirestore();

export const drawSessionWinner = onCall(async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified administrator authentication required.');
  }

  const callerEmail = request.auth.token.email;
  const adminDoc = await db.collection('admins').doc(request.auth.uid).get();
  if (callerEmail !== 'ekranahmet63@gmail.com' && !adminDoc.exists) {
    throw new HttpsError('permission-denied', 'Administrator privileges required.');
  }

  const sessionId = request.data?.sessionId as string | undefined;
  if (!sessionId || !/^thursday-[1-4]$/.test(sessionId)) {
    throw new HttpsError('invalid-argument', 'Valid sessionId (thursday-1..4) is required.');
  }

  const sessionSnap = await db.collection('screeningSessions').doc(sessionId).get();
  if (!sessionSnap.exists) {
    throw new HttpsError('not-found', 'Screening session not found.');
  }
  const sessionData = sessionSnap.data()!;
  if (sessionData.votingOpen === true) {
    throw new HttpsError('failed-precondition', 'Close voting before drawing a random winner.');
  }

  const existingWinner = await db.collection('winners').doc(sessionId).get();
  if (existingWinner.exists) {
    throw new HttpsError('already-exists', 'A winner has already been drawn for this session.');
  }

  const ratingsSnap = await db
    .collection('ratings')
    .where('sessionId', '==', sessionId)
    .get();

  const eligibleIds = Array.from(
    new Set(ratingsSnap.docs.map((d) => d.data().participantId as string))
  );

  if (eligibleIds.length === 0) {
    throw new HttpsError('failed-precondition', 'No eligible participants found for this session.');
  }

  const winnerIndex = crypto.randomInt(0, eligibleIds.length);
  const winnerParticipantId = eligibleIds[winnerIndex];
  const participantSnap = await db.collection('participants').doc(winnerParticipantId).get();
  const winnerName = (participantSnap.data()?.name as string) || 'Selected Participant';

  const drawProofHash = crypto
    .createHash('sha256')
    .update(`${sessionId}|${winnerParticipantId}|${eligibleIds.length}|${Date.now()}`)
    .digest('hex');

  const winnerRecord = {
    sessionId,
    sessionNumber: sessionData.sessionNumber,
    sessionTitle: sessionData.title,
    sessionDate: sessionData.date,
    winnerParticipantId,
    winnerName,
    eligibleCount: eligibleIds.length,
    drawProofHash,
    published: false,
    drawnByUid: request.auth.uid,
    drawnAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await db.collection('winners').doc(sessionId).set(winnerRecord);
  return { winnerName, eligibleCount: eligibleIds.length, drawProofHash };
});
