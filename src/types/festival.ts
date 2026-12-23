export type MainSessionId = 'thursday-1' | 'thursday-2' | 'thursday-3';
export type SessionId = MainSessionId | 'thursday-4';

export const TEST_DAY_SESSION_ID: SessionId = 'thursday-4';
export const MAIN_SESSION_IDS: readonly MainSessionId[] = [
  'thursday-1',
  'thursday-2',
  'thursday-3',
];

export function isTestDaySession(sessionId: string | null | undefined): boolean {
  return sessionId === TEST_DAY_SESSION_ID;
}

export function isMainSession(sessionId: string | null | undefined): sessionId is MainSessionId {
  return (
    sessionId === 'thursday-1' ||
    sessionId === 'thursday-2' ||
    sessionId === 'thursday-3'
  );
}

export type FestivalStatus = 'upcoming' | 'live' | 'completed';

export interface FestivalSettings {
  festivalName: string;
  organization: string;
  tagline: string;
  websiteUrl: string;
  address: string;
  email: string;
  phone: string;
  socialHandle: string;
  defaultEventTime: string;
  festivalStatus: FestivalStatus;
  gpsEnabled?: boolean;
  venueLatitude?: number | null;
  venueLongitude?: number | null;
  allowedRadiusMeters?: number | null;
  updatedAt?: unknown;
}

export interface ScreeningSession {
  id: SessionId;
  sessionNumber: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  date: string; // YYYY-MM-DD
  time: string;
  isActive: boolean;
  votingOpen: boolean;
  hasStartedVoting: boolean;
  isCompleted: boolean;
  updatedAt?: unknown;
}

export type PosterMode = 'framed_image' | 'complete_poster';

export interface Film {
  id: string; // `${sessionId}_slot_${slotNumber}`
  sessionId: SessionId;
  slotNumber: 1 | 2 | 3;
  title: string;
  description: string;
  genre: string;
  director: string;
  durationMinutes: number;
  posterUrl: string;
  posterMode?: PosterMode;
  published: boolean;
  sessionActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RatingRecord {
  id: string;
  sessionId: SessionId;
  filmId: string;
  voterUid?: string;
  participantId?: string;
  score: number;
  createdAt?: unknown;
}

export function getRatingVoterKey(rating: RatingRecord): string {
  if (rating.voterUid) return `anon:${rating.voterUid}`;
  if (rating.participantId) return `legacy:${rating.participantId}`;
  return `doc:${rating.id}`;
}

export interface TicketRecord {
  id: string; // `${sessionId}_${uid}`
  sessionId: SessionId;
  uid: string;
  ticketCode: string;
  createdAt?: unknown;
}

export interface SessionCounterRecord {
  sessionId: SessionId;
  count: number;
  limit: number;
}

export const DEFAULT_VOTING_TICKET_LIMIT = 150;

export interface WinnerRecord {
  id: SessionId;
  sessionId: SessionId;
  sessionNumber: 1 | 2 | 3 | 4;
  sessionTitle: string;
  sessionDate: string;
  winnerParticipantId: string;
  winnerName: string;
  eligibleCount: number;
  drawProofHash: string;
  published: boolean;
  drawnByUid: string;
  drawnAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorUid: string;
  actorEmail: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  createdBy: string;
  createdAt?: unknown;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ekranahmet63@gmail.com';

export const OFFICIAL_HERO_IMAGE = '/assets/aistudio/image_071b8a41.png';
export const OFFICIAL_LOGO_IMAGE = '/assets/aistudio/image_95c3a2cf.png';
export const TEXTILE_PATTERN_IMAGE =
  '/src/assets/images/fankeenna_textile_pattern_1795979893742.jpg';

export const DEFAULT_VENUE_RADIUS_METERS = 250;

export const DEFAULT_FESTIVAL_SETTINGS: FestivalSettings = {
  festivalName: 'Fankeenna Film Festival',
  organization: 'Fankeenna',
  tagline: 'Fankeenna supports local creatives and communities.',
  websiteUrl: 'https://www.fankeenna.com/',
  address: 'Airport Road, Behind Gacalle Hotel, Calaamadaha, Hargeisa, Somaliland',
  email: 'info@fankeenna.com',
  phone: '+252 63 414 7246',
  socialHandle: '@fankeenna',
  defaultEventTime: '19:00 EAT',
  festivalStatus: 'upcoming',
  gpsEnabled: false,
  venueLatitude: null,
  venueLongitude: null,
  allowedRadiusMeters: DEFAULT_VENUE_RADIUS_METERS,
};

export function normalizeFestivalSettings(
  raw?: (Partial<FestivalSettings> & {
    gpsVerificationEnabled?: unknown;
    venueRadiusMeters?: unknown;
  }) | null
): FestivalSettings {
  const lat =
    typeof raw?.venueLatitude === 'number' && Number.isFinite(raw.venueLatitude)
      ? raw.venueLatitude
      : null;
  const lng =
    typeof raw?.venueLongitude === 'number' && Number.isFinite(raw.venueLongitude)
      ? raw.venueLongitude
      : null;
  const rawRadius =
    typeof raw?.allowedRadiusMeters === 'number'
      ? raw.allowedRadiusMeters
      : typeof raw?.venueRadiusMeters === 'number'
      ? raw.venueRadiusMeters
      : null;
  const radius =
    typeof rawRadius === 'number' && Number.isFinite(rawRadius) && rawRadius > 0
      ? Math.round(rawRadius)
      : DEFAULT_VENUE_RADIUS_METERS;
  const enabled =
    typeof raw?.gpsEnabled === 'boolean'
      ? raw.gpsEnabled
      : Boolean(raw?.gpsVerificationEnabled);

  return {
    ...DEFAULT_FESTIVAL_SETTINGS,
    ...(raw || {}),
    gpsEnabled: enabled,
    venueLatitude: lat,
    venueLongitude: lng,
    allowedRadiusMeters: radius,
  };
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const earthRadiusMeters = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

export const DEFAULT_TEST_DAY_SESSION: ScreeningSession = {
  id: 'thursday-4',
  sessionNumber: 4,
  title: 'Test Day — Nov 30, 2026',
  subtitle: 'Pre-Festival Dry Run & Audience Voting Test Session',
  date: '2026-11-30',
  time: '19:00 EAT',
  isActive: false,
  votingOpen: false,
  hasStartedVoting: false,
  isCompleted: false,
};

export const DEFAULT_MAIN_SESSIONS: ScreeningSession[] = [
  {
    id: 'thursday-1',
    sessionNumber: 1,
    title: 'Thursday 1 – Opening Night',
    subtitle: 'Festival Launch & Three Opening Short Films',
    date: '2026-12-03',
    time: '19:00 EAT',
    isActive: false,
    votingOpen: false,
    hasStartedVoting: false,
    isCompleted: false,
  },
  {
    id: 'thursday-2',
    sessionNumber: 2,
    title: 'Thursday 2',
    subtitle: 'Second Week Community Cinema Showcase',
    date: '2026-12-10',
    time: '19:00 EAT',
    isActive: false,
    votingOpen: false,
    hasStartedVoting: false,
    isCompleted: false,
  },
  {
    id: 'thursday-3',
    sessionNumber: 3,
    title: 'Thursday 3 – Closing Night',
    subtitle: 'Festival Finale & Closing Screenings',
    date: '2026-12-17',
    time: '19:00 EAT',
    isActive: false,
    votingOpen: false,
    hasStartedVoting: false,
    isCompleted: false,
  },
];

export const DEFAULT_SCREENING_SESSIONS: ScreeningSession[] = [
  DEFAULT_TEST_DAY_SESSION,
  ...DEFAULT_MAIN_SESSIONS,
];

export function normalizeSessionForTestDay(session: ScreeningSession): ScreeningSession {
  if (!isTestDaySession(session.id)) return session;
  const isLegacyThursday4 =
    /^Thursday\s*4/i.test(session.title.trim()) || session.date === '2026-12-24';
  if (!isLegacyThursday4) return session;
  return {
    ...session,
    title: DEFAULT_TEST_DAY_SESSION.title,
    subtitle: DEFAULT_TEST_DAY_SESSION.subtitle,
    date: DEFAULT_TEST_DAY_SESSION.date,
  };
}

export function sortSessionsTestDayFirst(sessions: ScreeningSession[]): ScreeningSession[] {
  return [...sessions]
    .filter((s) => isTestDaySession(s.id) || isMainSession(s.id))
    .sort((a, b) => {
      if (isTestDaySession(a.id) && !isTestDaySession(b.id)) return -1;
      if (isTestDaySession(b.id) && !isTestDaySession(a.id)) return 1;
      return a.sessionNumber - b.sessionNumber;
    });
}

export function getSessionShortLabel(session: Pick<ScreeningSession, 'id' | 'sessionNumber'>): string {
  if (isTestDaySession(session.id)) return 'Test Day';
  return `Thursday ${session.sessionNumber}`;
}

export const SHORT_POSTER_PLACEHOLDER = '/poster-placeholder';

export function isTemporaryUploadPath(url: unknown): boolean {
  return typeof url === 'string' && /^\/uploads\//i.test(url.trim());
}

export function normalizePublicPosterUrl(url: string | null | undefined): string {
  if (typeof url !== 'string') return '';
  let trimmed = url.trim();
  if (!trimmed || trimmed === SHORT_POSTER_PLACEHOLDER) return '';
  if (/^(data|blob):/i.test(trimmed)) return '';
  if (isTemporaryUploadPath(trimmed)) return '';

  // Normalize Google Drive share links to direct image delivery
  const driveFileMatch = /^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (driveFileMatch) {
    trimmed = `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  } else {
    const driveParamMatch = /^https:\/\/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i.exec(
      trimmed
    );
    if (driveParamMatch) {
      trimmed = `https://lh3.googleusercontent.com/d/${driveParamMatch[1]}`;
    }
  }

  // Normalize Dropbox share links to raw image delivery
  if (/^https:\/\/(?:www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      trimmed = parsed.toString();
    } catch {
      // Keep original URL if parsing fails
    }
  }

  return trimmed;
}

export function getFilmPosterUrl(
  film:
    | (Partial<Pick<Film, 'posterUrl'>> & { imageUrl?: unknown; poster?: unknown })
    | null
    | undefined
): string {
  if (!film) return '';
  const candidates = [film.posterUrl, film.imageUrl, film.poster];
  for (const value of candidates) {
    if (typeof value === 'string') {
      const normalized = normalizePublicPosterUrl(value);
      if (
        normalized &&
        (/^https:\/\//i.test(normalized) || /^\/assets\/[a-zA-Z0-9_./-]+$/i.test(normalized))
      ) {
        return normalized;
      }
    }
  }
  return '';
}

export const FIELD_LIMITS = {
  filmTitleMax: 140,
  filmDescriptionMax: 600,
  filmGenreMax: 60,
  filmDirectorMax: 120,
  filmPosterUrlMax: 1800,
  sessionTitleMax: 120,
  sessionSubtitleMax: 160,
  sessionTimeMax: 40,
} as const;

export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatShortPosterDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate.toUpperCase();
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(date)
    .toUpperCase();
  const day = String(parts[2]).padStart(2, '0');
  return `${month} ${day}`;
}

export function formatPosterTimeLabel(time: string): string {
  const trimmed = time.trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (match) {
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour >= 12) {
      const displayHour = hour === 12 ? 12 : hour - 12;
      return minute === 0 ? `STARTING ${displayHour} PM` : `STARTING ${displayHour}:${String(minute).padStart(2, '0')} PM`;
    }
    return `STARTING ${trimmed.toUpperCase()}`;
  }
  return `STARTING ${trimmed.toUpperCase()}`;
}

/**
 * Parses a session's date ("YYYY-MM-DD" or "MM/DD/YYYY") and time
 * (e.g., "18:55 EAT", "19:00 EAT", "7:00 PM EAT") in Africa/Mogadishu (UTC+3).
 * Returns UTC epoch milliseconds, or null if the date/time cannot be parsed.
 */
export function parseSessionScheduledTimestampMs(dateStr: string, timeStr: string): number | null {
  const cleanDate = (dateStr || '').trim();
  let year: number;
  let month: number;
  let day: number;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanDate);
  const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cleanDate);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (usMatch) {
    month = Number(usMatch[1]);
    day = Number(usMatch[2]);
    year = Number(usMatch[3]);
  } else {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const cleanTime = (timeStr || '').trim();
  const timeMatch = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i.exec(cleanTime);
  if (!timeMatch) {
    return null;
  }

  let hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const meridiem = timeMatch[3]?.toUpperCase();

  if (meridiem === 'PM' && hour < 12) {
    hour += 12;
  } else if (meridiem === 'AM' && hour === 12) {
    hour = 0;
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }

  // Africa/Mogadishu (EAT) is fixed UTC+3 year-round
  return Date.UTC(year, month - 1, day, hour - 3, minute, 0, 0);
}

export function isSessionScheduledTimeReached(
  session: Pick<ScreeningSession, 'date' | 'time' | 'isCompleted'>,
  nowMs: number = Date.now()
): boolean {
  if (session.isCompleted) return false;
  const scheduledMs = parseSessionScheduledTimestampMs(session.date, session.time);
  if (scheduledMs === null) return false;
  return nowMs >= scheduledMs;
}

export function resolveEffectiveActiveSession(
  sessions: ScreeningSession[],
  nowMs: number = Date.now()
): ScreeningSession | null {
  const validSessions = sessions.filter((s) => isTestDaySession(s.id) || isMainSession(s.id));
  const manualActive = validSessions.find((s) => s.isActive);
  if (manualActive) {
    if (
      isMainSession(manualActive.id) &&
      !manualActive.isCompleted &&
      !manualActive.votingOpen &&
      !manualActive.hasStartedVoting &&
      isSessionScheduledTimeReached(manualActive, nowMs)
    ) {
      return { ...manualActive, votingOpen: true };
    }
    return manualActive;
  }

  const scheduledDue = validSessions.filter(
    (s) =>
      isMainSession(s.id) &&
      !s.isCompleted &&
      !s.hasStartedVoting &&
      isSessionScheduledTimeReached(s, nowMs)
  );
  if (scheduledDue.length > 0) {
    const target = scheduledDue[scheduledDue.length - 1];
    return {
      ...target,
      isActive: true,
      votingOpen: true,
    };
  }

  return null;
}

const AUTO_OPEN_STORAGE_KEY = 'fankeenna_auto_open_sessions';

export type AutoOpenSessionMap = Record<SessionId, boolean>;

export function getAutoOpenSessionMap(): AutoOpenSessionMap {
  const defaults: AutoOpenSessionMap = {
    'thursday-4': false,
    'thursday-1': true,
    'thursday-2': true,
    'thursday-3': true,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(AUTO_OPEN_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<SessionId, boolean>>;
    return {
      'thursday-4': parsed['thursday-4'] === true,
      'thursday-1': parsed['thursday-1'] !== false,
      'thursday-2': parsed['thursday-2'] !== false,
      'thursday-3': parsed['thursday-3'] !== false,
    };
  } catch {
    return defaults;
  }
}

export function setAutoOpenForSession(sessionId: SessionId, enabled: boolean): AutoOpenSessionMap {
  const current = getAutoOpenSessionMap();
  const next: AutoOpenSessionMap = {
    ...current,
    [sessionId]: enabled,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(AUTO_OPEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

