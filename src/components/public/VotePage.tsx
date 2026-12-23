import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  LocateFixed,
  Lock,
  MapPin,
  RefreshCw,
  Star,
  Ticket,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  ensureAnonymousUser,
  fetchAnonymousVotingState,
  formatFirebaseError,
  submitAnonymousRatings,
} from '../../lib/festivalService';
import {
  calculateHaversineDistanceMeters,
  DEFAULT_VENUE_RADIUS_METERS,
  DEFAULT_VOTING_TICKET_LIMIT,
  type FestivalSettings,
  type Film,
  formatDisplayDate,
  getFilmPosterUrl,
  type ScreeningSession,
  type TicketRecord,
} from '../../types/festival';
import { ReliablePosterImage } from '../shared/ReliablePosterImage';

interface VotePageProps {
  settings: FestivalSettings;
  activeSession: ScreeningSession | null;
  activeFilms: Film[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

function getLocalTicketKey(sessionId: string, uid: string): string {
  return `fankeenna_ticket_${sessionId}_${uid}`;
}

function readCachedTicket(sessionId: string, uid: string): TicketRecord | null {
  try {
    const raw = localStorage.getItem(getLocalTicketKey(sessionId, uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TicketRecord;
    if (parsed && parsed.ticketCode && parsed.sessionId === sessionId && parsed.uid === uid) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedTicket(ticket: TicketRecord): void {
  try {
    localStorage.setItem(
      getLocalTicketKey(ticket.sessionId, ticket.uid),
      JSON.stringify(ticket)
    );
  } catch {
    // Ignore storage quota errors
  }
}

interface VoteFilmCardProps {
  film: Film;
  selected: number;
  onSelectScore: (filmId: string, score: number) => void;
}

const VoteFilmCard: React.FC<VoteFilmCardProps> = React.memo(({
  film,
  selected,
  onSelectScore,
}) => {
  const [hovered, setHovered] = useState(0);
  const displayScore = hovered || selected;

  return (
    <article
      className={`border rounded-3xl overflow-hidden bg-white grid grid-cols-1 lg:grid-cols-12 transition-colors ${
        selected > 0 ? 'border-orange-300' : 'border-neutral-200'
      }`}
    >
      <div className="lg:col-span-4 bg-[#FBF6EC] p-4 sm:p-5 lg:p-3 border-b lg:border-b-0 lg:border-r border-[#E8DEC8] flex items-center justify-center">
        <div className="relative w-full max-w-[240px] sm:max-w-[280px] lg:max-w-none aspect-[2/3] rounded-xl overflow-hidden bg-[#F3EBD8] border border-[#E3D6BC]">
          <div className="absolute inset-0">
            <ReliablePosterImage
              src={getFilmPosterUrl(film)}
              alt={film.title}
              title={film.title}
              subtitle={film.genre}
              loading="eager"
            />
          </div>
        </div>
      </div>

      <div className="lg:col-span-8 p-5 sm:p-7 flex flex-col justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-neutral-600 mb-1.5">
            <span className="font-bold text-orange-600">
              Film {film.slotNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{film.genre}</span>
            {Number(film.durationMinutes) > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{film.durationMinutes} min</span>
              </>
            )}
          </div>

          <h3 className="font-display text-2xl font-bold text-neutral-950 leading-snug">
            {film.title}
          </h3>
          {film.director && (
            <p className="text-sm font-medium text-neutral-600 mt-1">
              Directed by <span className="font-bold text-neutral-900">{film.director}</span>
            </p>
          )}
          {film.description && film.description.trim() && (
            <p className="mt-2.5 text-sm sm:text-base font-medium text-neutral-700 leading-relaxed">
              {film.description}
            </p>
          )}
        </div>

        <div className="pt-4 border-t border-neutral-100">
          <p className="text-xs sm:text-sm font-bold text-neutral-800 mb-2">
            Tap Stars (1 to 5)
          </p>
          <div
            className="flex items-center gap-2"
            role="radiogroup"
            aria-label={`Rate ${film.title}`}
          >
            {[1, 2, 3, 4, 5].map((starValue) => {
              const active = starValue <= displayScore;
              return (
                <button
                  key={starValue}
                  type="button"
                  role="radio"
                  aria-checked={selected === starValue}
                  aria-label={`${starValue} ${starValue === 1 ? 'star' : 'stars'}`}
                  onClick={() => onSelectScore(film.id, starValue)}
                  onMouseEnter={() => setHovered(starValue)}
                  onMouseLeave={() => setHovered(0)}
                  className="w-12 h-12 rounded-xl border-2 border-neutral-200 flex items-center justify-center hover:border-yellow-400 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  <Star
                    className={`w-6 h-6 transition-colors ${
                      active
                        ? 'fill-yellow-400 text-yellow-500'
                        : 'text-neutral-300'
                    }`}
                  />
                </button>
              );
            })}
            {selected > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-sm font-bold text-green-700 tabular-nums">
                <CheckCircle2 className="w-4 h-4" />
                {selected} / 5
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

type GpsCheckStatus = 'idle' | 'checking' | 'verified' | 'outside' | 'denied' | 'misconfigured';

export const VotePage: React.FC<VotePageProps> = ({
  settings,
  activeSession,
  activeFilms,
  loading,
  onNavigate,
}) => {
  const [anonUid, setAnonUid] = useState<string | null>(() =>
    auth.currentUser && auth.currentUser.isAnonymous ? auth.currentUser.uid : null
  );
  const [authReady, setAuthReady] = useState<boolean>(() =>
    Boolean(auth.currentUser && auth.currentUser.isAnonymous)
  );
  const [authError, setAuthError] = useState<string | null>(null);

  const [checkingTicket, setCheckingTicket] = useState(true);
  const [ticket, setTicket] = useState<TicketRecord | null>(null);
  const [capacityFull, setCapacityFull] = useState(false);
  const [capacityLimit, setCapacityLimit] = useState(DEFAULT_VOTING_TICKET_LIMIT);

  const [gpsStatus, setGpsStatus] = useState<GpsCheckStatus>('idle');
  const [gpsDistanceMeters, setGpsDistanceMeters] = useState<number | null>(null);
  const [gpsCheckNonce, setGpsCheckNonce] = useState(0);

  const [selectedScores, setSelectedScores] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const activeSessionId = activeSession?.id || null;
  const gpsRequired = Boolean(settings.gpsEnabled);
  const venueLat =
    typeof settings.venueLatitude === 'number' && Number.isFinite(settings.venueLatitude)
      ? settings.venueLatitude
      : null;
  const venueLng =
    typeof settings.venueLongitude === 'number' && Number.isFinite(settings.venueLongitude)
      ? settings.venueLongitude
      : null;
  const venueRadiusMeters =
    typeof settings.allowedRadiusMeters === 'number' &&
    Number.isFinite(settings.allowedRadiusMeters) &&
    settings.allowedRadiusMeters > 0
      ? Math.round(settings.allowedRadiusMeters)
      : DEFAULT_VENUE_RADIUS_METERS;

  useEffect(() => {
    let active = true;
    const initSilentAuth = async () => {
      try {
        const user = await ensureAnonymousUser();
        if (active) {
          setAnonUid(user.uid);
          setAuthError(null);
          setAuthReady(true);
        }
      } catch (err) {
        if (active) {
          setAuthError(formatFirebaseError(err));
          setAuthReady(true);
          setCheckingTicket(false);
        }
      }
    };
    void initSilentAuth();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!authReady || !anonUid || !activeSessionId) {
      if (authReady && !activeSessionId) {
        setCheckingTicket(false);
      }
      return;
    }

    const loadState = async () => {
      setCheckingTicket(true);
      try {
        const state = await fetchAnonymousVotingState(activeSessionId, anonUid);
        if (!active) return;
        const cached = readCachedTicket(activeSessionId, anonUid);
        const resolvedTicket = state.existingTicket || cached;
        if (resolvedTicket) {
          writeCachedTicket(resolvedTicket);
          setTicket(resolvedTicket);
        } else {
          setTicket(null);
        }
        setCapacityLimit(state.limit);
        setCapacityFull(!resolvedTicket && state.count >= state.limit);
      } catch {
        if (!active) return;
        const cached = readCachedTicket(activeSessionId, anonUid);
        if (cached) {
          setTicket(cached);
        }
      } finally {
        if (active) setCheckingTicket(false);
      }
    };

    void loadState();
    return () => {
      active = false;
    };
  }, [authReady, anonUid, activeSessionId]);

  const canAttemptVote =
    !loading &&
    !checkingTicket &&
    Boolean(activeSession && activeSession.votingOpen && activeFilms.length > 0) &&
    !ticket &&
    !capacityFull;

  useEffect(() => {
    if (!gpsRequired) {
      setGpsStatus('verified');
      setGpsDistanceMeters(null);
      return;
    }
    if (!canAttemptVote) {
      return;
    }
    if (venueLat === null || venueLng === null) {
      setGpsStatus('misconfigured');
      setGpsDistanceMeters(null);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('denied');
      setGpsDistanceMeters(null);
      return;
    }

    let cancelled = false;
    setGpsStatus('checking');
    setGpsDistanceMeters(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return;
        const distance = calculateHaversineDistanceMeters(
          position.coords.latitude,
          position.coords.longitude,
          venueLat,
          venueLng
        );
        const roundedDistance = Math.round(distance);
        setGpsDistanceMeters(roundedDistance);
        setGpsStatus(distance <= venueRadiusMeters ? 'verified' : 'outside');
      },
      () => {
        if (cancelled) return;
        setGpsDistanceMeters(null);
        setGpsStatus('denied');
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );

    return () => {
      cancelled = true;
    };
  }, [gpsRequired, canAttemptVote, venueLat, venueLng, venueRadiusMeters, gpsCheckNonce]);

  const ratedCount = useMemo(
    () =>
      activeFilms.filter((f) => {
        const score = selectedScores[f.id];
        return typeof score === 'number' && score >= 1 && score <= 5;
      }).length,
    [activeFilms, selectedScores]
  );

  const handleSelectScore = useCallback((filmId: string, score: number) => {
    setSelectedScores((prev) => ({
      ...prev,
      [filmId]: score,
    }));
    setSubmitError(null);
  }, []);

  const handleSubmitAllRatings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || ticket) return;

    let uid =
      auth.currentUser && auth.currentUser.isAnonymous
        ? auth.currentUser.uid
        : anonUid;
    if (!auth.currentUser || !auth.currentUser.isAnonymous || !uid) {
      try {
        const user = await ensureAnonymousUser();
        uid = user.uid;
        setAnonUid(uid);
      } catch (err) {
        setSubmitError(formatFirebaseError(err));
        return;
      }
    }

    const ratingsPayload = activeFilms
      .map((film) => ({
        filmId: film.id,
        score: selectedScores[film.id] || 0,
      }))
      .filter((r) => r.score >= 1 && r.score <= 5);

    if (ratingsPayload.length === 0) {
      setSubmitError('Please tap 1 to 5 stars for at least one film before submitting.');
      return;
    }

    setSubmitError(null);
    setSubmitting(true);

    try {
      const result = await submitAnonymousRatings({
        sessionId: activeSession.id,
        uid,
        ratings: ratingsPayload,
      });
      writeCachedTicket(result.ticket);
      setTicket(result.ticket);
    } catch (err) {
      setSubmitError(formatFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || checkingTicket) {
    return (
      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="h-8 w-52 bg-neutral-200 rounded mx-auto animate-pulse mb-4" />
        <div className="h-4 w-72 bg-neutral-100 rounded mx-auto animate-pulse" />
      </div>
    );
  }

  if (!activeSession || !activeSession.votingOpen || activeFilms.length === 0) {
    return (
      <div className="bg-white py-14 sm:py-20">
        <div className="max-w-lg mx-auto px-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-neutral-100 border border-neutral-200 flex items-center justify-center mx-auto mb-5 text-neutral-800">
            {activeSession && !activeSession.votingOpen ? (
              <Lock className="w-7 h-7" />
            ) : (
              <Clock className="w-7 h-7" />
            )}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
            {!activeSession
              ? 'No Active Screening'
              : !activeSession.votingOpen
              ? 'Audience Voting Is Closed'
              : 'Films Coming Soon'}
          </h1>
          <p className="mt-3 text-base sm:text-lg font-medium text-neutral-700 leading-relaxed">
            {!activeSession
              ? 'Public voting opens during each Thursday screening night once organizers activate the session.'
              : !activeSession.votingOpen
              ? `Voting for ${activeSession.title} (${formatDisplayDate(activeSession.date)}) is currently closed.`
              : `No published films are ready to rate yet for ${activeSession.title}.`}
          </p>

          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/films')}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-bold hover:bg-neutral-800 transition-colors"
            >
              View Films
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="min-h-[48px] px-6 py-3 rounded-xl border-2 border-neutral-300 text-neutral-900 text-sm font-bold hover:bg-neutral-50 transition-colors"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Confirmation Screen (Immediate after submission or when returning from same browser)
  if (ticket) {
    return (
      <div className="bg-white py-10 sm:py-16">
        <div className="max-w-lg mx-auto px-4 sm:px-6 space-y-6">
          <section
            aria-label="Your prize draw ticket"
            className="rounded-3xl border-2 border-green-500 bg-green-50/70 p-6 sm:p-10 text-center space-y-6"
          >
            <div className="w-16 h-16 rounded-2xl bg-green-600 text-white flex items-center justify-center mx-auto">
              <Ticket className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-800">
                Vote Recorded · {activeSession.title}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
                Your Prize Draw Ticket
              </h1>
              <p className="text-sm font-medium text-neutral-700">
                Thank you for rating tonight&apos;s films! Each browser can vote once per session.
              </p>
            </div>

            <div className="bg-white border-2 border-neutral-950 rounded-2xl py-6 px-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500 mb-2">
                Ticket Code
              </p>
              <p className="font-mono text-5xl sm:text-6xl font-extrabold tracking-[0.2em] text-neutral-950 tabular-nums select-all">
                {ticket.ticketCode}
              </p>
            </div>

            <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 flex items-start gap-3 text-left">
              <Camera className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
              <p className="text-sm sm:text-base font-extrabold text-neutral-950 leading-snug">
                Take a screenshot of this ticket code to claim your prize if you win!
              </p>
            </div>

            <p className="text-xs sm:text-sm font-medium text-neutral-700">
              {activeSession.title} · {formatDisplayDate(activeSession.date)}
            </p>
          </section>

          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/films')}
              className="min-h-[48px] px-6 py-3 rounded-xl border-2 border-neutral-300 text-neutral-900 text-sm font-bold hover:bg-neutral-50 transition-colors"
            >
              View Films
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-bold hover:bg-neutral-800 transition-colors"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (capacityFull) {
    return (
      <div className="bg-white py-14 sm:py-20">
        <div className="max-w-lg mx-auto px-4 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center mx-auto text-orange-600">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950">
            Voting Capacity Reached
          </h1>
          <p className="text-base font-medium text-neutral-700 leading-relaxed">
            This screening session has reached its maximum of {capacityLimit} anonymous voter
            tickets for tonight.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-bold hover:bg-neutral-800 transition-colors"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (gpsRequired && gpsStatus !== 'verified') {
    const isChecking = gpsStatus === 'checking' || gpsStatus === 'idle';
    const isOutside = gpsStatus === 'outside';
    const isMisconfigured = gpsStatus === 'misconfigured';

    return (
      <div className="bg-white py-14 sm:py-20">
        <div className="max-w-lg mx-auto px-4 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center mx-auto text-orange-600">
            {isChecking ? (
              <LocateFixed className="w-7 h-7 animate-pulse" />
            ) : (
              <MapPin className="w-7 h-7" />
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
            {isChecking
              ? 'Verifying Venue Location...'
              : isMisconfigured
              ? 'Venue Location Not Set'
              : 'Voting Restricted to Venue Attendees'}
          </h1>

          <p className="text-base font-medium text-neutral-700 leading-relaxed">
            {isChecking
              ? 'Please allow location access in your browser so we can confirm you are attending the screening at the venue.'
              : isMisconfigured
              ? 'Venue GPS verification is enabled, but organizers have not set the venue coordinates yet.'
              : isOutside
              ? `Audience voting is restricted to attendees at the Fankeenna screening venue.${
                  gpsDistanceMeters !== null
                    ? ` Your current location appears to be about ${gpsDistanceMeters.toLocaleString()} meters away (within ${venueRadiusMeters.toLocaleString()} meters required).`
                    : ''
                }`
              : 'Audience voting is restricted to attendees at the venue, and browser location access is needed to verify your presence. Please enable location permissions and try again.'}
          </p>

          <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
            {!isChecking && (
              <button
                type="button"
                onClick={() => setGpsCheckNonce((n) => n + 1)}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Retry Location Check
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/films')}
              className="min-h-[48px] px-6 py-3 rounded-xl border-2 border-neutral-300 text-neutral-900 text-sm font-bold hover:bg-neutral-50 transition-colors"
            >
              View Films
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white py-8 sm:py-14">
      <div className="max-w-lg lg:max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Session Header */}
        <header className="pb-5 border-b border-neutral-200 space-y-1.5">
          <p className="text-xs sm:text-sm font-bold text-green-700">
            Voting Open · {formatDisplayDate(activeSession.date)} · {activeSession.time}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight leading-tight">
            Rate Tonight&apos;s Films
          </h1>
          <p className="text-sm sm:text-base font-medium text-neutral-600">
            {activeSession.title}. Tap 1 to 5 stars for the films you watched and submit once to
            receive your 6-character prize draw ticket. No login or personal info required.
          </p>
        </header>

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmitAllRatings} className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-bold text-neutral-950">
              Tonight&apos;s Films ({activeFilms.length})
            </h2>
            <span className="font-mono text-xs sm:text-sm font-bold text-orange-600 tabular-nums">
              {ratedCount} / {activeFilms.length} Rated
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5">
            {activeFilms.map((film) => (
              <VoteFilmCard
                key={film.id}
                film={film}
                selected={selectedScores[film.id] || 0}
                onSelectScore={handleSelectScore}
              />
            ))}
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold break-all sm:break-words"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span className="min-w-0 whitespace-pre-wrap break-all sm:break-words">{submitError}</span>
            </div>
          )}

          <div className="rounded-3xl border border-neutral-200 bg-neutral-50 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <span className="font-bold text-neutral-950">
                {ratedCount > 0
                  ? `${ratedCount} of ${activeFilms.length} film${ratedCount === 1 ? '' : 's'} rated`
                  : 'Select stars on at least 1 film above to submit'}
              </span>
              <span className="text-xs font-medium text-neutral-600">
                You will immediately receive your prize draw ticket code.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || ratedCount === 0 || Boolean(authError)}
              className="w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-orange-500 text-white text-base sm:text-lg font-extrabold hover:bg-orange-600 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed transition-all"
            >
              {submitting
                ? 'Submitting Ratings...'
                : 'Submit Ratings & Get Ticket Code'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
