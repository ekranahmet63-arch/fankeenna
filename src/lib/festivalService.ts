import { signInAnonymously, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { generateSafeId, generateTicketCode } from './crypto';
import { auth, db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  type AdminUserRecord,
  type AuditLogEntry,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_FESTIVAL_SETTINGS,
  DEFAULT_SCREENING_SESSIONS,
  DEFAULT_TEST_DAY_SESSION,
  DEFAULT_VENUE_RADIUS_METERS,
  DEFAULT_VOTING_TICKET_LIMIT,
  FIELD_LIMITS,
  type FestivalSettings,
  type Film,
  isMainSession,
  isSessionScheduledTimeReached,
  isTestDaySession,
  normalizeFestivalSettings,
  normalizePublicPosterUrl,
  normalizeSessionForTestDay,
  type RatingRecord,
  type ScreeningSession,
  type SessionCounterRecord,
  type SessionId,
  SHORT_POSTER_PLACEHOLDER,
  sortSessionsTestDayFirst,
  TEST_DAY_SESSION_ID,
  type TicketRecord,
  type WinnerRecord,
} from '../types/festival';

const MAX_SHORT_POSTER_URL_LENGTH = FIELD_LIMITS.filmPosterUrlMax; // 1800 chars (well below Firestore's 2000 limit)

export function isShortValidPosterUrl(url: string | null | undefined): boolean {
  const normalized = normalizePublicPosterUrl(url);
  if (!normalized || normalized.length > MAX_SHORT_POSTER_URL_LENGTH) return false;
  if (/^https:\/\//i.test(normalized)) {
    try {
      const parsed = new URL(normalized);
      return parsed.protocol === 'https:' && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }
  return /^\/assets\/[a-zA-Z0-9_./-]+$/i.test(normalized);
}

export function resolveSafePosterUrl(
  candidateUrl?: string | null,
  existingUrl?: string | null
): string {
  const cleanCandidate = normalizePublicPosterUrl(candidateUrl);
  if (isShortValidPosterUrl(cleanCandidate)) {
    return cleanCandidate;
  }
  const cleanExisting = normalizePublicPosterUrl(existingUrl);
  if (isShortValidPosterUrl(cleanExisting)) {
    return cleanExisting;
  }
  return SHORT_POSTER_PLACEHOLDER;
}

export function formatFirebaseError(error: unknown): string {
  if (error && typeof error === 'object') {
    const errObj = error as { code?: unknown; message?: unknown };
    const code = typeof errObj.code === 'string' && errObj.code.trim() ? errObj.code.trim() : '';
    const message =
      typeof errObj.message === 'string' && errObj.message.trim()
        ? errObj.message.trim()
        : error instanceof Error
        ? error.message
        : String(error);

    if (code && message) {
      return message.includes(code) ? message : `${code}: ${message}`;
    }
    if (code) return code;
    if (message) return message;
  }
  return error instanceof Error ? error.message : String(error);
}

function throwWithRawFirebaseError(error: unknown): never {
  const formatted = formatFirebaseError(error);
  const out = new Error(formatted) as Error & { code?: string };
  if (error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string') {
    out.code = (error as { code: string }).code;
  }
  throw out;
}

// ---------------------------------------------------------------------------
// Public Data Reads
// ---------------------------------------------------------------------------

export async function fetchFestivalSettings(): Promise<FestivalSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'festival'));
    if (!snap.exists()) {
      return DEFAULT_FESTIVAL_SETTINGS;
    }
    return normalizeFestivalSettings(snap.data() as Partial<FestivalSettings>);
  } catch (error) {
    console.warn('Using default festival settings:', error);
    return DEFAULT_FESTIVAL_SETTINGS;
  }
}

export async function fetchScreeningSessions(): Promise<ScreeningSession[]> {
  try {
    const q = query(collection(db, 'screeningSessions'), orderBy('sessionNumber', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) {
      return DEFAULT_SCREENING_SESSIONS;
    }
    const fetched = snap.docs
      .map((d) =>
        normalizeSessionForTestDay({
          ...(d.data() as Omit<ScreeningSession, 'id'>),
          id: d.id as SessionId,
        })
      )
      .filter((s) => isTestDaySession(s.id) || isMainSession(s.id));

    const merged = DEFAULT_SCREENING_SESSIONS.map(
      (def) => fetched.find((item) => item.id === def.id) || def
    );
    return sortSessionsTestDayFirst(merged);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'screeningSessions');
  }
}

export async function fetchActiveSessionFilms(activeSessionId: SessionId): Promise<Film[]> {
  try {
    const q = query(
      collection(db, 'films'),
      where('published', '==', true),
      where('sessionId', '==', activeSessionId)
    );
    const snap = await getDocs(q);
    const films = snap.docs.map((d) => ({
      ...(d.data() as Omit<Film, 'id'>),
      id: d.id,
    }));
    return films.sort((a, b) => a.slotNumber - b.slotNumber).slice(0, 3);
  } catch {
    try {
      const fallbackQ = query(
        collection(db, 'films'),
        where('published', '==', true),
        where('sessionActive', '==', true),
        where('sessionId', '==', activeSessionId)
      );
      const snap = await getDocs(fallbackQ);
      const films = snap.docs.map((d) => ({
        ...(d.data() as Omit<Film, 'id'>),
        id: d.id,
      }));
      return films.sort((a, b) => a.slotNumber - b.slotNumber).slice(0, 3);
    } catch (fallbackError) {
      handleFirestoreError(fallbackError, OperationType.LIST, 'films');
    }
  }
}

export async function fetchPublishedWinners(): Promise<WinnerRecord[]> {
  try {
    const q = query(collection(db, 'winners'), where('published', '==', true));
    const snap = await getDocs(q);
    const winners = snap.docs
      .map((d) => ({
        ...(d.data() as Omit<WinnerRecord, 'id'>),
        id: d.id as SessionId,
      }))
      .filter((w) => isMainSession(w.sessionId));
    return winners.sort((a, b) => a.sessionNumber - b.sessionNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'winners');
  }
}

// ---------------------------------------------------------------------------
// Direct Anonymous Public Voting (No Access Codes, No Login)
// ---------------------------------------------------------------------------

let pendingAnonSignIn: Promise<User> | null = null;

export async function ensureAnonymousUser(): Promise<User> {
  if (auth.currentUser && auth.currentUser.isAnonymous) {
    return auth.currentUser;
  }
  if (!pendingAnonSignIn) {
    pendingAnonSignIn = signInAnonymously(auth)
      .then((cred) => cred.user)
      .finally(() => {
        pendingAnonSignIn = null;
      });
  }
  return pendingAnonSignIn;
}

export async function fetchAnonymousVotingState(
  sessionId: SessionId,
  uid: string
): Promise<{
  existingTicket: TicketRecord | null;
  count: number;
  limit: number;
}> {
  const ticketId = `${sessionId}_${uid}`;
  const counterRef = doc(db, 'sessionCounters', sessionId);
  const [ticketSnap, counterSnap] = await Promise.all([
    getDoc(doc(db, 'tickets', ticketId)).catch(() => null),
    getDoc(counterRef).catch(() => null),
  ]);

  if (counterSnap && !counterSnap.exists()) {
    await setDoc(counterRef, {
      count: 0,
      limit: DEFAULT_VOTING_TICKET_LIMIT,
    }).catch(() => {
      // Admin activation also initializes sessionCounters; ignore if rules disallow client creation
    });
  }

  const existingTicket: TicketRecord | null =
    ticketSnap && ticketSnap.exists()
      ? {
          ...(ticketSnap.data() as Omit<TicketRecord, 'id'>),
          id: ticketSnap.id,
        }
      : null;

  const count =
    counterSnap && counterSnap.exists()
      ? Number((counterSnap.data() as { count?: number }).count ?? 0)
      : 0;
  const limit =
    counterSnap && counterSnap.exists()
      ? Number((counterSnap.data() as { limit?: number }).limit ?? DEFAULT_VOTING_TICKET_LIMIT)
      : DEFAULT_VOTING_TICKET_LIMIT;

  return { existingTicket, count, limit };
}

export async function submitAnonymousRatings(params: {
  sessionId: SessionId;
  uid: string;
  ratings: Array<{ filmId: string; score: number }>;
}): Promise<{ alreadyVoted: boolean; ticket: TicketRecord }> {
  const { sessionId, ratings } = params;
  if (!ratings || ratings.length === 0) {
    throw new Error('Please rate at least one film before submitting.');
  }
  for (const r of ratings) {
    const numScore = Number(r.score);
    if (!Number.isInteger(numScore) || numScore < 1 || numScore > 5) {
      throw new Error('Every film rating must be between 1 and 5 stars.');
    }
  }

  let voterUid = params.uid;
  try {
    if (!auth.currentUser || !auth.currentUser.isAnonymous) {
      const anonUser = await ensureAnonymousUser();
      voterUid = anonUser.uid;
    } else {
      voterUid = auth.currentUser.uid;
    }
  } catch (error) {
    console.error('Failed ensuring anonymous voter auth:', error);
    throwWithRawFirebaseError(error);
  }

  let sessionSnap;
  try {
    sessionSnap = await getDoc(doc(db, 'screeningSessions', sessionId));
  } catch (error) {
    console.error('Failed reading screeningSession before submit:', error);
    throwWithRawFirebaseError(error);
  }

  if (!sessionSnap.exists()) {
    throw new Error(`Screening session "${sessionId}" not found.`);
  }
  const sessionData = sessionSnap.data() as {
    date?: string;
    time?: string;
    isActive?: boolean;
    votingOpen?: boolean;
    hasStartedVoting?: boolean;
    isCompleted?: boolean;
  };
  const isManuallyOpen = Boolean(sessionData.isActive && sessionData.votingOpen);
  const isScheduledLive =
    !sessionData.isCompleted &&
    !sessionData.hasStartedVoting &&
    typeof sessionData.date === 'string' &&
    typeof sessionData.time === 'string' &&
    isSessionScheduledTimeReached({
      date: sessionData.date,
      time: sessionData.time,
      isCompleted: Boolean(sessionData.isCompleted),
    });

  if (!isManuallyOpen && !isScheduledLive) {
    throw new Error('Voting is currently closed for this session.');
  }

  const ticketId = `${sessionId}_${voterUid}`;
  const ticketRef = doc(db, 'tickets', ticketId);
  const counterRef = doc(db, 'sessionCounters', sessionId);

  const [existingTicketSnap, counterSnap] = await Promise.all([
    getDoc(ticketRef).catch(() => null),
    getDoc(counterRef).catch(() => null),
  ]);

  if (existingTicketSnap && existingTicketSnap.exists()) {
    return {
      alreadyVoted: true,
      ticket: {
        ...(existingTicketSnap.data() as Omit<TicketRecord, 'id'>),
        id: existingTicketSnap.id,
      },
    };
  }

  const currentCount =
    counterSnap && counterSnap.exists()
      ? Number((counterSnap.data() as { count?: number }).count ?? 0)
      : 0;
  const currentLimit =
    counterSnap && counterSnap.exists()
      ? Number((counterSnap.data() as { limit?: number }).limit ?? DEFAULT_VOTING_TICKET_LIMIT)
      : DEFAULT_VOTING_TICKET_LIMIT;

  if (currentCount >= currentLimit) {
    throw new Error('Voting capacity for this session has been reached.');
  }

  const ticketCode = generateTicketCode();
  const batch = writeBatch(db);

  batch.set(ticketRef, {
    sessionId,
    uid: voterUid,
    ticketCode,
    createdAt: serverTimestamp(),
  });

  for (const item of ratings) {
    const ratingId = `${sessionId}_${item.filmId}_${voterUid}`;
    batch.set(doc(db, 'ratings', ratingId), {
      sessionId,
      filmId: item.filmId,
      voterUid,
      score: Number(item.score),
      createdAt: serverTimestamp(),
    });
  }

  batch.update(counterRef, {
    count: increment(1),
    limit: currentLimit,
  });

  try {
    await batch.commit();
  } catch (error) {
    console.error('Failed committing anonymous vote batch:', error);
    throwWithRawFirebaseError(error);
  }

  return {
    alreadyVoted: false,
    ticket: {
      id: ticketId,
      sessionId,
      uid: voterUid,
      ticketCode,
    },
  };
}

// ---------------------------------------------------------------------------
// Admin Authorization & Initialization
// ---------------------------------------------------------------------------

export async function checkAdminAccess(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) {
    return false;
  }
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function writeAuditLog(
  action: string,
  actor: User,
  targetType: string,
  targetId: string,
  details: string
): Promise<void> {
  const logId = generateSafeId('log');
  const rawAction = action.trim().slice(0, 80);
  const cleanAction = rawAction.length >= 2 ? rawAction : 'ADMIN_ACTION';
  const rawEmail = (actor.email || 'admin@fankeenna.com').trim().slice(0, 160);
  const cleanEmail = rawEmail.length >= 3 ? rawEmail : 'admin@fankeenna.com';
  const rawTargetType = targetType.trim().slice(0, 60);
  const cleanTargetType = rawTargetType.length >= 2 ? rawTargetType : 'system';
  const sanitizedTargetId = targetId
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 128);
  const cleanTargetId = /^[a-zA-Z0-9_-]+$/.test(sanitizedTargetId)
    ? sanitizedTargetId
    : 'unknown';
  const cleanDetails = details.trim().slice(0, 500) || 'Administrative update.';

  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      action: cleanAction,
      actorUid: actor.uid,
      actorEmail: cleanEmail,
      targetType: cleanTargetType,
      targetId: cleanTargetId,
      details: cleanDetails,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${logId}`);
  }
}

const VALID_SESSION_IDS: readonly SessionId[] = [
  'thursday-4',
  'thursday-1',
  'thursday-2',
  'thursday-3',
];

function assertValidSessionId(sessionId: string): SessionId {
  if (!VALID_SESSION_IDS.includes(sessionId as SessionId)) {
    throw new Error(
      `Invalid screening session ID "${sessionId}". Must be thursday-1 to thursday-4.`
    );
  }
  return sessionId as SessionId;
}

function buildScreeningSessionWritePayload(session: {
  id: SessionId;
  sessionNumber?: number;
  title?: string;
  subtitle?: string;
  date?: string;
  time?: string;
  isActive?: boolean;
  votingOpen?: boolean;
  hasStartedVoting?: boolean;
  isCompleted?: boolean;
}) {
  const validId = assertValidSessionId(session.id);
  const fallback =
    DEFAULT_SCREENING_SESSIONS.find((s) => s.id === validId) || DEFAULT_SCREENING_SESSIONS[0];

  const cleanTitle = (session.title ?? fallback.title)
    .trim()
    .slice(0, FIELD_LIMITS.sessionTitleMax);
  const cleanSubtitle = (session.subtitle ?? fallback.subtitle)
    .trim()
    .slice(0, FIELD_LIMITS.sessionSubtitleMax);
  const rawDate = (session.date ?? fallback.date).trim();
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallback.date;
  const cleanTime = (session.time ?? fallback.time)
    .trim()
    .slice(0, FIELD_LIMITS.sessionTimeMax);

  return {
    sessionNumber: fallback.sessionNumber,
    title: cleanTitle.length >= 2 ? cleanTitle : fallback.title,
    subtitle: cleanSubtitle,
    date: cleanDate,
    time: cleanTime.length >= 3 ? cleanTime : fallback.time,
    isActive: Boolean(session.isActive),
    votingOpen: Boolean(session.votingOpen),
    hasStartedVoting: Boolean(session.hasStartedVoting),
    isCompleted: Boolean(session.isCompleted),
    updatedAt: serverTimestamp(),
  };
}

export async function bootstrapFestivalDataIfMissing(actor: User): Promise<void> {
  const settingsRef = doc(db, 'settings', 'festival');
  try {
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        ...DEFAULT_FESTIVAL_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const sessionSnaps = await Promise.all(
      DEFAULT_SCREENING_SESSIONS.map((s) => getDoc(doc(db, 'screeningSessions', s.id)))
    );

    const missingSessions = DEFAULT_SCREENING_SESSIONS.filter(
      (_, index) => !sessionSnaps[index].exists()
    );

    if (missingSessions.length > 0) {
      const batch = writeBatch(db);
      for (const s of missingSessions) {
        batch.set(
          doc(db, 'screeningSessions', s.id),
          buildScreeningSessionWritePayload(s)
        );
      }
      await batch.commit();
      await writeAuditLog(
        'INITIALIZE_FESTIVAL',
        actor,
        'screeningSessions',
        missingSessions[0].id,
        `Created missing screening session document(s): ${missingSessions.map((s) => s.id).join(', ')}.`
      );
    }

    // If thursday-4 already exists with legacy "Thursday 4" title or 2026-12-24 date, migrate it to Test Day
    const testDayIdx = DEFAULT_SCREENING_SESSIONS.findIndex((s) => s.id === TEST_DAY_SESSION_ID);
    const testDaySnap = testDayIdx >= 0 ? sessionSnaps[testDayIdx] : null;
    if (testDaySnap && testDaySnap.exists()) {
      const raw = testDaySnap.data() as Partial<ScreeningSession>;
      const isLegacy =
        typeof raw.title !== 'string' ||
        /^Thursday\s*4/i.test(raw.title.trim()) ||
        raw.date === '2026-12-24';
      if (isLegacy) {
        await setDoc(
          doc(db, 'screeningSessions', TEST_DAY_SESSION_ID),
          buildScreeningSessionWritePayload({
            ...raw,
            id: TEST_DAY_SESSION_ID,
            title: DEFAULT_TEST_DAY_SESSION.title,
            subtitle: DEFAULT_TEST_DAY_SESSION.subtitle,
            date: DEFAULT_TEST_DAY_SESSION.date,
          })
        );
      }
    }
    // Ensure sessionCounters/{sessionId} exists with { count: 0, limit: 150 } for each session
    const counterSnaps = await Promise.all(
      DEFAULT_SCREENING_SESSIONS.map((s) =>
        getDoc(doc(db, 'sessionCounters', s.id)).catch(() => null)
      )
    );
    const missingCounters = DEFAULT_SCREENING_SESSIONS.filter(
      (_, idx) => counterSnaps[idx] && !counterSnaps[idx]!.exists()
    );
    if (missingCounters.length > 0) {
      const counterBatch = writeBatch(db);
      for (const s of missingCounters) {
        counterBatch.set(doc(db, 'sessionCounters', s.id), {
          count: 0,
          limit: DEFAULT_VOTING_TICKET_LIMIT,
        });
      }
      await counterBatch.commit().catch(() => {
        // Ignore if counter initialization is deferred
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'screeningSessions');
  }
}

export interface AdminDashboardBundle {
  settings: FestivalSettings;
  sessions: ScreeningSession[];
  films: Film[];
  ratings: RatingRecord[];
  tickets: TicketRecord[];
  sessionCounters: Record<SessionId, SessionCounterRecord | null>;
  winners: WinnerRecord[];
  auditLogs: AuditLogEntry[];
  admins: AdminUserRecord[];
}

export async function fetchAllAdminData(): Promise<AdminDashboardBundle> {
  const [
    settingsSnap,
    sessionsSnap,
    filmsSnap,
    ratingsSnap,
    winnersSnap,
    logsSnap,
    adminsSnap,
    ticketsSnap,
    counterSnaps,
  ] = await Promise.all([
    getDoc(doc(db, 'settings', 'festival')).catch((e) =>
      handleFirestoreError(e, OperationType.GET, 'settings/festival')
    ),
    getDocs(query(collection(db, 'screeningSessions'), orderBy('sessionNumber', 'asc'))).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'screeningSessions')
    ),
    getDocs(collection(db, 'films')).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'films')
    ),
    getDocs(collection(db, 'ratings')).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'ratings')
    ),
    getDocs(collection(db, 'winners')).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'winners')
    ),
    getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'))).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'auditLogs')
    ),
    getDocs(collection(db, 'admins')).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'admins')
    ),
    getDocs(collection(db, 'tickets')).catch((err) => {
      console.warn('Unable to list tickets:', err);
      return null;
    }),
    Promise.all(
      VALID_SESSION_IDS.map((sid) =>
        getDoc(doc(db, 'sessionCounters', sid)).catch((err) => {
          console.warn(`Unable to read sessionCounters/${sid}:`, err);
          return null;
        })
      )
    ),
  ]);

  const settings = settingsSnap.exists()
    ? normalizeFestivalSettings(settingsSnap.data() as Partial<FestivalSettings>)
    : DEFAULT_FESTIVAL_SETTINGS;

  const fetchedSessions = sessionsSnap.empty
    ? []
    : sessionsSnap.docs
        .map((d) =>
          normalizeSessionForTestDay({
            ...(d.data() as Omit<ScreeningSession, 'id'>),
            id: d.id as SessionId,
          })
        )
        .filter((s) => isTestDaySession(s.id) || isMainSession(s.id));

  const sessions = sortSessionsTestDayFirst(
    DEFAULT_SCREENING_SESSIONS.map(
      (def) => fetchedSessions.find((item) => item.id === def.id) || def
    )
  );

  const films = filmsSnap.docs
    .map((d) => ({ ...(d.data() as Omit<Film, 'id'>), id: d.id }))
    .filter((f) => isTestDaySession(f.sessionId) || isMainSession(f.sessionId))
    .sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.slotNumber - b.slotNumber);

  const ratings = ratingsSnap.docs
    .map((d) => ({
      ...(d.data() as Omit<RatingRecord, 'id'>),
      id: d.id,
    }))
    .filter((r) => isTestDaySession(r.sessionId) || isMainSession(r.sessionId));

  const tickets: TicketRecord[] = ticketsSnap
    ? ticketsSnap.docs
        .map((d) => ({
          ...(d.data() as Omit<TicketRecord, 'id'>),
          id: d.id,
        }))
        .filter((t) => isTestDaySession(t.sessionId) || isMainSession(t.sessionId))
    : [];

  const sessionCounters = {} as Record<SessionId, SessionCounterRecord | null>;
  VALID_SESSION_IDS.forEach((sid, idx) => {
    const counterSnap = counterSnaps[idx];
    if (counterSnap && counterSnap.exists()) {
      const data = counterSnap.data() as { count?: number; limit?: number };
      sessionCounters[sid] = {
        sessionId: sid,
        count: Number(data.count ?? 0),
        limit: Number(data.limit ?? DEFAULT_VOTING_TICKET_LIMIT),
      };
    } else {
      sessionCounters[sid] = null;
    }
  });

  const winners = winnersSnap.docs
    .map((d) => ({ ...(d.data() as Omit<WinnerRecord, 'id'>), id: d.id as SessionId }))
    .filter((w) => isTestDaySession(w.sessionId) || isMainSession(w.sessionId))
    .sort((a, b) => {
      if (a.sessionId === TEST_DAY_SESSION_ID && b.sessionId !== TEST_DAY_SESSION_ID) return -1;
      if (b.sessionId === TEST_DAY_SESSION_ID && a.sessionId !== TEST_DAY_SESSION_ID) return 1;
      return a.sessionNumber - b.sessionNumber;
    });

  const auditLogs = logsSnap.docs.map((d) => ({
    ...(d.data() as Omit<AuditLogEntry, 'id'>),
    id: d.id,
  }));

  const admins = adminsSnap.docs.map((d) => ({
    ...(d.data() as Omit<AdminUserRecord, 'uid'>),
    uid: d.id,
  }));

  return {
    settings,
    sessions,
    films,
    ratings,
    tickets,
    sessionCounters,
    winners,
    auditLogs,
    admins,
  };
}

export async function updateSessionCounterLimit(
  sessionId: SessionId,
  newLimit: number,
  actor: User
): Promise<number> {
  const validSessionId = assertValidSessionId(sessionId);
  const cleanLimit = Math.trunc(newLimit);
  if (!Number.isInteger(cleanLimit) || cleanLimit < 1 || cleanLimit > 10000) {
    throw new Error('Voting limit must be a whole number between 1 and 10000.');
  }

  const counterRef = doc(db, 'sessionCounters', validSessionId);
  try {
    const snap = await getDoc(counterRef);
    if (snap.exists()) {
      await updateDoc(counterRef, {
        limit: cleanLimit,
      });
    } else {
      await setDoc(counterRef, {
        count: 0,
        limit: cleanLimit,
      });
    }
    await writeAuditLog(
      'UPDATE_VOTING_LIMIT',
      actor,
      'sessionCounters',
      validSessionId,
      `Updated anonymous voting capacity limit for ${validSessionId} to ${cleanLimit}.`
    );
    return cleanLimit;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sessionCounters/${validSessionId}`);
  }
}

export async function fetchProjectorSessionData(sessionId: string): Promise<{
  session: ScreeningSession;
  counter: SessionCounterRecord | null;
}> {
  const validSessionId = assertValidSessionId(sessionId);
  const [sessionSnap, counterSnap] = await Promise.all([
    getDoc(doc(db, 'screeningSessions', validSessionId)),
    getDoc(doc(db, 'sessionCounters', validSessionId)).catch(() => null),
  ]);

  const fallbackSession =
    DEFAULT_SCREENING_SESSIONS.find((s) => s.id === validSessionId) ||
    DEFAULT_SCREENING_SESSIONS[0];

  const session: ScreeningSession = sessionSnap.exists()
    ? { ...(sessionSnap.data() as Omit<ScreeningSession, 'id'>), id: validSessionId }
    : fallbackSession;

  const counter: SessionCounterRecord | null =
    counterSnap && counterSnap.exists()
      ? {
          sessionId: validSessionId,
          count: Number((counterSnap.data() as { count?: number }).count ?? 0),
          limit: Number(
            (counterSnap.data() as { limit?: number }).limit ?? DEFAULT_VOTING_TICKET_LIMIT
          ),
        }
      : null;

  return { session, counter };
}

// ---------------------------------------------------------------------------
// Admin Screening Session Actions
// ---------------------------------------------------------------------------

export async function activateSession(
  sessionId: SessionId | null,
  sessions: ScreeningSession[],
  allFilms: Film[],
  actor: User
): Promise<void> {
  if (sessionId !== null) {
    assertValidSessionId(sessionId);
  }
  const batch = writeBatch(db);
  for (const defaultSession of DEFAULT_SCREENING_SESSIONS) {
    const s = sessions.find((item) => item.id === defaultSession.id) || defaultSession;
    const active = sessionId !== null && defaultSession.id === sessionId;
    batch.set(
      doc(db, 'screeningSessions', defaultSession.id),
      buildScreeningSessionWritePayload({
        ...s,
        id: defaultSession.id,
        isActive: active,
        votingOpen: active ? true : false,
        hasStartedVoting: active ? true : s.hasStartedVoting,
      })
    );
  }
  for (const film of allFilms) {
    if (!isTestDaySession(film.sessionId) && !isMainSession(film.sessionId)) continue;
    const filmSessionActive = sessionId !== null && film.sessionId === sessionId;
    const safePoster = resolveSafePosterUrl(film.posterUrl);
    const needsPosterFix = safePoster !== film.posterUrl;
    if (film.sessionActive !== filmSessionActive || needsPosterFix) {
      batch.update(doc(db, 'films', film.id), {
        sessionActive: filmSessionActive,
        ...(needsPosterFix ? { posterUrl: safePoster } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  }
  if (sessionId !== null) {
    const counterRef = doc(db, 'sessionCounters', sessionId);
    const counterSnap = await getDoc(counterRef).catch(() => null);
    if (counterSnap && !counterSnap.exists()) {
      batch.set(counterRef, {
        count: 0,
        limit: DEFAULT_VOTING_TICKET_LIMIT,
      });
    }
  }
  try {
    await batch.commit();
    await writeAuditLog(
      sessionId ? 'ACTIVATE_SESSION' : 'DEACTIVATE_ALL_SESSIONS',
      actor,
      'screeningSessions',
      sessionId || 'none',
      sessionId
        ? `Activated ${sessionId} and opened audience voting; other session films remain isolated.`
        : 'Deactivated all active screening sessions and closed voting.'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'screeningSessions');
  }
}

export async function resetTestDaySession(
  sessions: ScreeningSession[],
  allRatings: RatingRecord[],
  allTickets: TicketRecord[],
  allFilms: Film[],
  currentCounter: SessionCounterRecord | null,
  actor: User
): Promise<void> {
  const testSession =
    sessions.find((s) => s.id === TEST_DAY_SESSION_ID) ||
    DEFAULT_SCREENING_SESSIONS.find((s) => s.id === TEST_DAY_SESSION_ID)!;

  const testRatings = allRatings.filter((r) => r.sessionId === TEST_DAY_SESSION_ID);
  const testTickets = allTickets.filter((t) => t.sessionId === TEST_DAY_SESSION_ID);
  const testFilms = allFilms.filter((f) => f.sessionId === TEST_DAY_SESSION_ID);

  try {
    // Delete test ratings & tickets in batches <= 400
    const deleteRefs = [
      ...testRatings.map((r) => doc(db, 'ratings', r.id)),
      ...testTickets.map((t) => doc(db, 'tickets', t.id)),
    ];

    for (let i = 0; i < deleteRefs.length; i += 400) {
      const chunk = deleteRefs.slice(i, i + 400);
      const delBatch = writeBatch(db);
      for (const refItem of chunk) {
        delBatch.delete(refItem);
      }
      await delBatch.commit();
    }

    // Remove test-day winner document if present
    await deleteDoc(doc(db, 'winners', TEST_DAY_SESSION_ID)).catch(() => {
      // Ignore if no test winner exists
    });

    // Reset session counter, session flags, and test-day film active flag
    const sessionRef = doc(db, 'screeningSessions', TEST_DAY_SESSION_ID);
    const counterRef = doc(db, 'sessionCounters', TEST_DAY_SESSION_ID);
    const [sessionSnap, counterSnap] = await Promise.all([
      getDoc(sessionRef).catch(() => null),
      getDoc(counterRef).catch(() => null),
    ]);

    const rawTitle = (testSession.title ?? DEFAULT_TEST_DAY_SESSION.title)
      .trim()
      .slice(0, FIELD_LIMITS.sessionTitleMax);
    const rawSubtitle = (testSession.subtitle ?? DEFAULT_TEST_DAY_SESSION.subtitle)
      .trim()
      .slice(0, FIELD_LIMITS.sessionSubtitleMax);
    const rawDate = (testSession.date ?? DEFAULT_TEST_DAY_SESSION.date).trim();
    const rawTime = (testSession.time ?? DEFAULT_TEST_DAY_SESSION.time)
      .trim()
      .slice(0, FIELD_LIMITS.sessionTimeMax);

    const allowedSessionUpdate = {
      title: rawTitle.length >= 2 ? rawTitle : DEFAULT_TEST_DAY_SESSION.title,
      subtitle: rawSubtitle.length >= 1 ? rawSubtitle : DEFAULT_TEST_DAY_SESSION.subtitle,
      date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : DEFAULT_TEST_DAY_SESSION.date,
      time: rawTime.length >= 3 ? rawTime : DEFAULT_TEST_DAY_SESSION.time,
      isActive: false,
      votingOpen: false,
      hasStartedVoting: false,
      isCompleted: false,
      updatedAt: serverTimestamp(),
    };

    const resetBatch = writeBatch(db);
    const counterPayload = {
      count: 0,
      limit: currentCounter?.limit ?? DEFAULT_VOTING_TICKET_LIMIT,
    };
    if (counterSnap && counterSnap.exists()) {
      resetBatch.update(counterRef, counterPayload);
    } else {
      resetBatch.set(counterRef, counterPayload);
    }

    if (sessionSnap && !sessionSnap.exists()) {
      resetBatch.set(sessionRef, {
        sessionNumber: DEFAULT_TEST_DAY_SESSION.sessionNumber,
        ...allowedSessionUpdate,
      });
    } else {
      resetBatch.update(sessionRef, allowedSessionUpdate);
    }

    for (const film of testFilms) {
      const safePoster = resolveSafePosterUrl(film.posterUrl);
      const needsPosterFix = safePoster !== film.posterUrl;
      if (film.sessionActive || needsPosterFix) {
        resetBatch.update(doc(db, 'films', film.id), {
          sessionActive: false,
          ...(needsPosterFix ? { posterUrl: safePoster } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await resetBatch.commit();

    await writeAuditLog(
      'RESET_TEST_DAY',
      actor,
      'screeningSessions',
      TEST_DAY_SESSION_ID,
      `Reset Test Day: cleared ${testRatings.length} rating(s), ${testTickets.length} ticket(s), winner, and counter.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `screeningSessions/${TEST_DAY_SESSION_ID}`);
  }
}

export async function toggleSessionVoting(
  session: ScreeningSession,
  votingOpen: boolean,
  actor: User
): Promise<void> {
  const validId = assertValidSessionId(session.id);
  try {
    await setDoc(
      doc(db, 'screeningSessions', validId),
      buildScreeningSessionWritePayload({
        ...session,
        id: validId,
        votingOpen,
        hasStartedVoting: votingOpen ? true : session.hasStartedVoting,
      })
    );
    await writeAuditLog(
      votingOpen ? 'OPEN_VOTING' : 'CLOSE_VOTING',
      actor,
      'screeningSessions',
      validId,
      `${votingOpen ? 'Opened' : 'Closed'} voting for ${session.title}.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `screeningSessions/${validId}`);
  }
}

export async function toggleSessionCompleted(
  session: ScreeningSession,
  isCompleted: boolean,
  actor: User
): Promise<void> {
  const validId = assertValidSessionId(session.id);
  try {
    await setDoc(
      doc(db, 'screeningSessions', validId),
      buildScreeningSessionWritePayload({
        ...session,
        id: validId,
        isCompleted,
        votingOpen: isCompleted ? false : session.votingOpen,
      })
    );
    await writeAuditLog(
      isCompleted ? 'COMPLETE_SESSION' : 'REOPEN_SESSION',
      actor,
      'screeningSessions',
      validId,
      `Marked ${session.title} as ${isCompleted ? 'completed' : 'in progress'}.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `screeningSessions/${validId}`);
  }
}

export async function updateSessionDetails(
  sessionId: SessionId,
  updates: { title: string; subtitle: string; date: string; time: string },
  actor: User
): Promise<void> {
  const validId = assertValidSessionId(sessionId);
  const cleanTitle = updates.title.trim().slice(0, FIELD_LIMITS.sessionTitleMax);
  const cleanSubtitle = updates.subtitle.trim().slice(0, FIELD_LIMITS.sessionSubtitleMax);
  const rawDate = updates.date.trim();
  let cleanDate = rawDate;
  const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(rawDate);
  if (usMatch) {
    cleanDate = `${usMatch[3]}-${usMatch[1].padStart(2, '0')}-${usMatch[2].padStart(2, '0')}`;
  }
  const cleanTime = updates.time.trim().slice(0, FIELD_LIMITS.sessionTimeMax);

  if (cleanTitle.length < 2) {
    throw new Error('Session title must be at least 2 characters.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error('Session date must be in YYYY-MM-DD format.');
  }
  if (cleanTime.length < 3) {
    throw new Error('Event time must be at least 3 characters.');
  }

  try {
    const sessionRef = doc(db, 'screeningSessions', validId);
    const snap = await getDoc(sessionRef);
    const existingData = snap.exists()
      ? (snap.data() as Partial<ScreeningSession>)
      : DEFAULT_SCREENING_SESSIONS.find((s) => s.id === validId);

    await setDoc(
      sessionRef,
      buildScreeningSessionWritePayload({
        ...existingData,
        id: validId,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        date: cleanDate,
        time: cleanTime,
      })
    );
    await writeAuditLog(
      'UPDATE_SESSION_DETAILS',
      actor,
      'screeningSessions',
      validId,
      `Updated schedule details for ${validId} (${cleanDate} at ${cleanTime}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `screeningSessions/${validId}`);
  }
}

// ---------------------------------------------------------------------------
// Admin Film & Poster Management
// ---------------------------------------------------------------------------

const MAX_POSTER_DIMENSION = 900;
const INITIAL_POSTER_JPEG_QUALITY = 0.72;
const TARGET_MAX_DATA_URL_CHARS = 480_000;

async function loadImageSource(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement if createImageBitmap cannot decode this format
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read the selected image file.'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function compressPosterImageToDataUrl(file: File): Promise<string> {
  const hasImageMime = file.type.startsWith('image/');
  const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name || '');
  if (!hasImageMime && !hasImageExt) {
    throw new Error('Poster must be an image file (JPEG, PNG, or WebP).');
  }
  if (file.size === 0) {
    throw new Error('Selected poster image file is empty.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Poster image file must be smaller than 20 MB.');
  }

  const source = await loadImageSource(file);
  try {
    const srcW = Math.max(1, source.width);
    const srcH = Math.max(1, source.height);
    const scale = Math.min(1, MAX_POSTER_DIMENSION / Math.max(srcW, srcH));
    let targetW = Math.max(1, Math.round(srcW * scale));
    let targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to process poster image in this browser.');
    }

    const renderJpegDataUrl = (w: number, h: number, quality: number): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      source.draw(ctx, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    };

    let dataUrl = renderJpegDataUrl(targetW, targetH, INITIAL_POSTER_JPEG_QUALITY);

    if (dataUrl.length > TARGET_MAX_DATA_URL_CHARS) {
      dataUrl = renderJpegDataUrl(targetW, targetH, 0.62);
    }
    if (dataUrl.length > TARGET_MAX_DATA_URL_CHARS) {
      targetW = Math.max(1, Math.round(targetW * 0.8));
      targetH = Math.max(1, Math.round(targetH * 0.8));
      dataUrl = renderJpegDataUrl(targetW, targetH, 0.62);
    }
    if (dataUrl.length > 750_000) {
      throw new Error(
        'Compressed poster image is still too large. Please try a smaller image or paste a direct image URL.'
      );
    }

    return dataUrl;
  } finally {
    source.cleanup();
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const base64 = parts[1] || '';
  const mimeMatch = /data:([^;]+);base64/i.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadPosterImage(
  file: File,
  sessionId: SessionId,
  slotNumber: 1 | 2 | 3,
  _idToken?: string
): Promise<{ posterUrl: string }> {
  const compressedDataUrl = await compressPosterImageToDataUrl(file);
  const blob = dataUrlToBlob(compressedDataUrl);

  const storageRef = ref(
    storage,
    `posters/${sessionId}_slot_${slotNumber}_${Date.now()}.jpg`
  );

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const uploadTask = (async () => {
      await uploadBytes(storageRef, blob, {
        contentType: 'image/jpeg',
        cacheControl: 'public,max-age=604800',
      });
      return getDownloadURL(storageRef);
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('storage/retry-limit-exceeded: Firebase Storage is not responding.'));
      }, 6_000);
    });

    const downloadUrl = await Promise.race([uploadTask, timeoutPromise]);
    const normalizedUrl = normalizePublicPosterUrl(downloadUrl);
    if (isShortValidPosterUrl(normalizedUrl)) {
      return { posterUrl: normalizedUrl };
    }
    throw new Error('Firebase Storage did not return a valid https:// download URL.');
  } catch (storageErr) {
    const storageMsg = formatFirebaseError(storageErr);
    if (
      storageMsg.includes('retry-limit-exceeded') ||
      storageMsg.includes('unauthorized') ||
      storageMsg.includes('unauthenticated') ||
      storageMsg.includes('bucket')
    ) {
      throw new Error(
        'Direct file upload is unavailable because Firebase Storage is not enabled on this project. Paste any full public https:// image URL into the Public Poster URL field instead.'
      );
    }
    throw new Error(
      `Poster upload failed (${storageMsg}). Paste a full public https:// poster image URL instead.`
    );
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export async function saveFilm(
  input: {
    sessionId: SessionId;
    slotNumber: 1 | 2 | 3;
    title: string;
    description: string;
    genre: string;
    director: string;
    durationMinutes: number;
    posterUrl: string;
    posterMode?: 'framed_image' | 'complete_poster';
    published: boolean;
  },
  sessionIsActive: boolean,
  isExisting: boolean,
  actor: User,
  existingPosterUrl?: string | null
): Promise<void> {
  const filmId = `${input.sessionId}_slot_${input.slotNumber}`;
  const cleanTitle = input.title.trim().slice(0, FIELD_LIMITS.filmTitleMax);
  if (!cleanTitle) {
    throw new Error('Film title is required.');
  }
  const cleanGenre = input.genre.trim().slice(0, FIELD_LIMITS.filmGenreMax);
  if (!cleanGenre) {
    throw new Error('Film genre is required.');
  }

  const rawDuration =
    typeof input.durationMinutes === 'number' && Number.isFinite(input.durationMinutes)
      ? Math.round(input.durationMinutes)
      : 0;
  if (rawDuration < 1 || rawDuration > 300) {
    throw new Error('Film duration must be between 1 and 300 minutes.');
  }

  const rawCandidatePoster = (input.posterUrl || '').trim();
  if (
    rawCandidatePoster &&
    rawCandidatePoster !== SHORT_POSTER_PLACEHOLDER &&
    !isShortValidPosterUrl(rawCandidatePoster)
  ) {
    throw new Error(
      `Poster URL must be a full public https:// URL or Firebase Storage download URL (${FIELD_LIMITS.filmPosterUrlMax} chars max). Temporary /uploads/ paths and data: URLs are not supported.`
    );
  }

  const safePosterUrl = resolveSafePosterUrl(
    rawCandidatePoster === SHORT_POSTER_PLACEHOLDER ? '' : rawCandidatePoster,
    existingPosterUrl
  );

  // Firestore rules enforce description.size() >= 1; preserve single space when optional synopsis is blank
  const trimmedDescription = (input.description || '')
    .trim()
    .slice(0, FIELD_LIMITS.filmDescriptionMax);
  const safeDescription = trimmedDescription.length >= 1 ? trimmedDescription : ' ';

  const mutableFields = {
    title: cleanTitle,
    description: safeDescription,
    genre: cleanGenre,
    director: (input.director || '').trim().slice(0, FIELD_LIMITS.filmDirectorMax),
    durationMinutes: rawDuration,
    posterUrl: safePosterUrl,
    posterMode: input.posterMode || 'framed_image',
    published: Boolean(input.published),
    sessionActive: Boolean(sessionIsActive),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isExisting) {
      await updateDoc(doc(db, 'films', filmId), mutableFields);
    } else {
      await setDoc(doc(db, 'films', filmId), {
        sessionId: input.sessionId,
        slotNumber: input.slotNumber,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
    await writeAuditLog(
      isExisting ? 'UPDATE_FILM' : 'CREATE_FILM',
      actor,
      'films',
      filmId,
      `${isExisting ? 'Updated' : 'Added'} film "${mutableFields.title}" in ${input.sessionId} Slot ${input.slotNumber}.`
    );
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, `films/${filmId}`);
  }
}

export async function toggleFilmPublished(film: Film, published: boolean, actor: User): Promise<void> {
  try {
    const safePosterUrl = resolveSafePosterUrl(film.posterUrl);
    const updates: Record<string, unknown> = {
      published,
      updatedAt: serverTimestamp(),
    };
    if (safePosterUrl !== film.posterUrl) {
      updates.posterUrl = safePosterUrl;
    }
    await updateDoc(doc(db, 'films', film.id), updates);
    await writeAuditLog(
      published ? 'PUBLISH_FILM' : 'UNPUBLISH_FILM',
      actor,
      'films',
      film.id,
      `${published ? 'Published' : 'Unpublished'} "${film.title}".`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `films/${film.id}`);
  }
}

export async function deleteFilmBeforeVoting(
  film: Film,
  actor: User,
  session?: ScreeningSession
): Promise<void> {
  try {
    try {
      await deleteDoc(doc(db, 'films', film.id));
    } catch (firstError) {
      if (isTestDaySession(film.sessionId) && session) {
        // Temporarily clear hasStartedVoting so strict Firestore film delete rule permits test film cleanup
        const sessionRef = doc(db, 'screeningSessions', TEST_DAY_SESSION_ID);
        await setDoc(
          sessionRef,
          buildScreeningSessionWritePayload({
            ...session,
            id: TEST_DAY_SESSION_ID,
            hasStartedVoting: false,
          })
        );
        await deleteDoc(doc(db, 'films', film.id));
        if (session.hasStartedVoting) {
          await setDoc(
            sessionRef,
            buildScreeningSessionWritePayload({
              ...session,
              id: TEST_DAY_SESSION_ID,
              hasStartedVoting: true,
            })
          );
        }
      } else {
        throw firstError;
      }
    }
    await writeAuditLog(
      'DELETE_FILM',
      actor,
      'films',
      film.id,
      `Deleted "${film.title}" from ${film.sessionId} Slot ${film.slotNumber}.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `films/${film.id}`);
  }
}

// ---------------------------------------------------------------------------
// Admin Winner Draw (Server-side CSPRNG) & Publishing
// ---------------------------------------------------------------------------

export async function drawRandomWinner(
  session: ScreeningSession,
  eligibleVoters: Array<{ id: string; name: string }>,
  actor: User,
  idToken: string
): Promise<WinnerRecord> {
  if (session.votingOpen) {
    throw new Error('Voting must be closed before drawing a random winner.');
  }
  if (eligibleVoters.length === 0) {
    throw new Error('No eligible anonymous tickets have submitted ratings in this session yet.');
  }

  const response = await fetch('/api/winners/draw', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      sessionId: session.id,
      eligibleParticipants: eligibleVoters,
    }),
  });

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Server winner draw failed.');
  }

  const drawResult = (await response.json()) as {
    sessionId: SessionId;
    winner: { id: string; name: string };
    eligibleCount: number;
    drawProofHash: string;
  };

  const winnerDoc = {
    sessionId: session.id,
    sessionNumber: session.sessionNumber,
    sessionTitle: session.title,
    sessionDate: session.date,
    winnerParticipantId: drawResult.winner.id,
    winnerName: drawResult.winner.name,
    eligibleCount: drawResult.eligibleCount,
    drawProofHash: drawResult.drawProofHash,
    published: false,
    drawnByUid: actor.uid,
    drawnAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'winners', session.id), winnerDoc);
    await writeAuditLog(
      'DRAW_WINNER',
      actor,
      'winners',
      session.id,
      `Selected random winner "${drawResult.winner.name}" from ${drawResult.eligibleCount} eligible ticket(s) (proof ${drawResult.drawProofHash.slice(0, 12)}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `winners/${session.id}`);
  }

  return {
    ...winnerDoc,
    id: session.id,
  };
}

export async function toggleWinnerPublished(
  winner: WinnerRecord,
  published: boolean,
  actor: User
): Promise<void> {
  try {
    await updateDoc(doc(db, 'winners', winner.sessionId), {
      published,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      published ? 'PUBLISH_WINNER' : 'UNPUBLISH_WINNER',
      actor,
      'winners',
      winner.sessionId,
      `${published ? 'Published' : 'Unpublished'} winner announcement for ${winner.sessionTitle} (${winner.winnerName}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `winners/${winner.sessionId}`);
  }
}

export async function resetWinnerDraw(sessionId: SessionId, actor: User): Promise<void> {
  try {
    await deleteDoc(doc(db, 'winners', sessionId));
    await writeAuditLog(
      'RESET_WINNER_DRAW',
      actor,
      'winners',
      sessionId,
      `Administrator explicitly reset the winner draw for ${sessionId}.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `winners/${sessionId}`);
  }
}

// ---------------------------------------------------------------------------
// Admin Settings & Co-Admin Access
// ---------------------------------------------------------------------------

function buildValidatedGpsFields(input: {
  gpsEnabled?: boolean;
  venueLatitude?: number | null;
  venueLongitude?: number | null;
  allowedRadiusMeters?: number | null;
}): {
  gpsEnabled: boolean;
  venueLatitude: number | null;
  venueLongitude: number | null;
  allowedRadiusMeters: number | null;
} {
  const gpsEnabled = Boolean(input.gpsEnabled);
  const rawLat = input.venueLatitude;
  const rawLng = input.venueLongitude;
  const venueLatitude =
    typeof rawLat === 'number' && Number.isFinite(rawLat) ? Number(rawLat.toFixed(6)) : null;
  const venueLongitude =
    typeof rawLng === 'number' && Number.isFinite(rawLng) ? Number(rawLng.toFixed(6)) : null;

  const rawRadius = input.allowedRadiusMeters;
  const allowedRadiusMeters =
    typeof rawRadius === 'number' && Number.isFinite(rawRadius) && rawRadius > 0
      ? Math.min(50000, Math.max(10, Math.round(rawRadius)))
      : gpsEnabled
      ? DEFAULT_VENUE_RADIUS_METERS
      : null;

  if (gpsEnabled) {
    if (
      venueLatitude === null ||
      venueLatitude < -90 ||
      venueLatitude > 90 ||
      venueLongitude === null ||
      venueLongitude < -180 ||
      venueLongitude > 180
    ) {
      throw new Error(
        'Please enter valid Venue Latitude (-90 to 90) and Venue Longitude (-180 to 180) before enabling Venue GPS Verification.'
      );
    }
  }

  return {
    gpsEnabled,
    venueLatitude,
    venueLongitude,
    allowedRadiusMeters,
  };
}

function throwSettingsSaveError(error: unknown, sentKeys: string[]): never {
  const errCode =
    error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : 'unknown';
  const rawErr = formatFirebaseError(error);
  console.error('Failed saving settings/festival:', { errCode, sentKeys, error });
  throw new Error(
    `Firestore error [${errCode}]: ${rawErr} | Field keys sent: ${sentKeys.join(', ')}`
  );
}

export async function saveVenueGpsSettings(
  gpsInput: {
    gpsEnabled: boolean;
    venueLatitude: number | null;
    venueLongitude: number | null;
    allowedRadiusMeters: number | null;
  },
  fallbackSettings: FestivalSettings,
  actor: User
): Promise<void> {
  const gpsFields = buildValidatedGpsFields(gpsInput);
  const settingsRef = doc(db, 'settings', 'festival');
  const updatePayload = {
    ...gpsFields,
    updatedAt: serverTimestamp(),
  };

  let sentKeys = Object.keys(updatePayload);
  try {
    const existingSnap = await getDoc(settingsRef);
    if (existingSnap.exists()) {
      await updateDoc(settingsRef, updatePayload);
    } else {
      const fullPayload: FestivalSettings = {
        festivalName: fallbackSettings.festivalName.trim().slice(0, 120),
        organization: fallbackSettings.organization.trim().slice(0, 120),
        tagline: fallbackSettings.tagline.trim().slice(0, 240),
        websiteUrl: fallbackSettings.websiteUrl.trim().slice(0, 200),
        address: fallbackSettings.address.trim().slice(0, 240),
        email: fallbackSettings.email.trim().slice(0, 160),
        phone: fallbackSettings.phone.trim().slice(0, 40),
        socialHandle: fallbackSettings.socialHandle.trim().slice(0, 80),
        defaultEventTime: fallbackSettings.defaultEventTime.trim().slice(0, 40),
        festivalStatus: fallbackSettings.festivalStatus,
        ...updatePayload,
      };
      sentKeys = Object.keys(fullPayload);
      await setDoc(settingsRef, fullPayload);
    }

    await writeAuditLog(
      'UPDATE_GPS_SETTINGS',
      actor,
      'settings',
      'festival',
      `Updated Venue GPS verification (${
        gpsFields.gpsEnabled ? `ON, radius ${gpsFields.allowedRadiusMeters ?? DEFAULT_VENUE_RADIUS_METERS}m` : 'OFF'
      }).`
    );
  } catch (error) {
    throwSettingsSaveError(error, sentKeys);
  }
}

export async function saveFestivalSettings(settings: FestivalSettings, actor: User): Promise<void> {
  const gpsFields = buildValidatedGpsFields(settings);

  const payload: FestivalSettings = {
    festivalName: settings.festivalName.trim().slice(0, 120),
    organization: settings.organization.trim().slice(0, 120),
    tagline: settings.tagline.trim().slice(0, 240),
    websiteUrl: settings.websiteUrl.trim().slice(0, 200),
    address: settings.address.trim().slice(0, 240),
    email: settings.email.trim().slice(0, 160),
    phone: settings.phone.trim().slice(0, 40),
    socialHandle: settings.socialHandle.trim().slice(0, 80),
    defaultEventTime: settings.defaultEventTime.trim().slice(0, 40),
    festivalStatus: settings.festivalStatus,
    ...gpsFields,
    updatedAt: serverTimestamp(),
  };
  const sentKeys = Object.keys(payload);

  try {
    await setDoc(doc(db, 'settings', 'festival'), payload);
    await writeAuditLog(
      'UPDATE_SETTINGS',
      actor,
      'settings',
      'festival',
      `Updated festival settings (status: ${payload.festivalStatus}, GPS verification: ${
        gpsFields.gpsEnabled ? `ON (${gpsFields.allowedRadiusMeters ?? DEFAULT_VENUE_RADIUS_METERS}m)` : 'OFF'
      }).`
    );
  } catch (error) {
    throwSettingsSaveError(error, sentKeys);
  }
}

export async function addCoAdmin(
  uid: string,
  email: string,
  displayName: string,
  actor: User
): Promise<void> {
  const cleanUid = uid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('Invalid Firebase UID format.');
  }
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: email.trim().slice(0, 254),
      displayName: displayName.trim().slice(0, 120),
      role: 'admin',
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(
      'ADD_ADMIN',
      actor,
      'admins',
      cleanUid,
      `Granted admin dashboard access to ${email} (${cleanUid}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

export async function removeCoAdmin(uid: string, actor: User): Promise<void> {
  if (uid === actor.uid) {
    throw new Error('You cannot remove your own active admin record.');
  }
  try {
    await deleteDoc(doc(db, 'admins', uid));
    await writeAuditLog('REMOVE_ADMIN', actor, 'admins', uid, `Revoked admin access for UID ${uid}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}
