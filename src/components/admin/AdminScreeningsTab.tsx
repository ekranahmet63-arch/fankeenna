import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Lock,
  Monitor,
  PlayCircle,
  PowerOff,
  RotateCcw,
  Save,
  Unlock,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  activateSession,
  resetTestDaySession,
  toggleSessionCompleted,
  toggleSessionVoting,
  updateSessionCounterLimit,
  updateSessionDetails,
} from '../../lib/festivalService';
import {
  type AutoOpenSessionMap,
  DEFAULT_VOTING_TICKET_LIMIT,
  type Film,
  formatDisplayDate,
  getRatingVoterKey,
  isSessionScheduledTimeReached,
  isTestDaySession,
  type RatingRecord,
  type ScreeningSession,
  type SessionCounterRecord,
  type SessionId,
  TEST_DAY_SESSION_ID,
  type TicketRecord,
  type WinnerRecord,
} from '../../types/festival';

interface AdminScreeningsTabProps {
  sessions: ScreeningSession[];
  films: Film[];
  ratings: RatingRecord[];
  tickets: TicketRecord[];
  winners: WinnerRecord[];
  sessionCounters: Record<SessionId, SessionCounterRecord | null>;
  autoOpenMap: AutoOpenSessionMap;
  onToggleAutoOpen: (sessionId: SessionId, enabled: boolean) => void;
  actor: User;
  onRefresh: () => Promise<void>;
  onOpenProjector: (sessionId: SessionId) => void;
}

export const AdminScreeningsTab: React.FC<AdminScreeningsTabProps> = React.memo(({
  sessions,
  films,
  ratings,
  tickets,
  winners,
  sessionCounters,
  autoOpenMap,
  onToggleAutoOpen,
  actor,
  onRefresh,
  onOpenProjector,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<SessionId | null>(null);
  const [confirmResetTestDay, setConfirmResetTestDay] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', subtitle: '', date: '', time: '' });
  const [limitInputs, setLimitInputs] = useState<Record<SessionId, string>>({
    'thursday-4': String(DEFAULT_VOTING_TICKET_LIMIT),
    'thursday-1': String(DEFAULT_VOTING_TICKET_LIMIT),
    'thursday-2': String(DEFAULT_VOTING_TICKET_LIMIT),
    'thursday-3': String(DEFAULT_VOTING_TICKET_LIMIT),
  });
  const [copiedId, setCopiedId] = useState<SessionId | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const voteUrl = `${window.location.origin}/vote`;

  const filmsBySession = useMemo(() => {
    const map: Record<string, Film[]> = {};
    for (const f of films) {
      if (!map[f.sessionId]) map[f.sessionId] = [];
      map[f.sessionId].push(f);
    }
    return map;
  }, [films]);

  const ratingsBySession = useMemo(() => {
    const map: Record<string, RatingRecord[]> = {};
    for (const r of ratings) {
      if (!map[r.sessionId]) map[r.sessionId] = [];
      map[r.sessionId].push(r);
    }
    return map;
  }, [ratings]);

  const winnerBySession = useMemo(() => {
    const map: Record<string, WinnerRecord> = {};
    for (const w of winners) {
      map[w.sessionId] = w;
    }
    return map;
  }, [winners]);

  useEffect(() => {
    setLimitInputs({
      'thursday-4': String(sessionCounters['thursday-4']?.limit ?? DEFAULT_VOTING_TICKET_LIMIT),
      'thursday-1': String(sessionCounters['thursday-1']?.limit ?? DEFAULT_VOTING_TICKET_LIMIT),
      'thursday-2': String(sessionCounters['thursday-2']?.limit ?? DEFAULT_VOTING_TICKET_LIMIT),
      'thursday-3': String(sessionCounters['thursday-3']?.limit ?? DEFAULT_VOTING_TICKET_LIMIT),
    });
  }, [sessionCounters]);

  const startEditing = (s: ScreeningSession) => {
    setEditingId(s.id);
    setEditForm({ title: s.title, subtitle: s.subtitle, date: s.date, time: s.time });
    setFeedback(null);
  };

  const handleSaveDetails = async (e: React.FormEvent, sessionId: SessionId) => {
    e.preventDefault();
    setBusyId(sessionId);
    setFeedback(null);
    try {
      await updateSessionDetails(sessionId, editForm, actor);
      setEditingId(null);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Screening session schedule saved.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save session details.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleActivate = async (sessionId: SessionId | null) => {
    setBusyId(sessionId || 'deactivate');
    setFeedback(null);
    try {
      await activateSession(sessionId, sessions, films, actor);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: sessionId
          ? `Activated ${sessionId} and opened voting immediately. Published films in this session are now live on the public voting page.`
          : 'All screening sessions deactivated and closed from public view.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update active session.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleVoting = async (session: ScreeningSession, open: boolean) => {
    setBusyId(session.id);
    setFeedback(null);
    try {
      await toggleSessionVoting(session, open, actor);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: open
          ? `Anonymous public voting opened for ${session.title}.`
          : `Audience voting closed for ${session.title}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update voting state.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleComplete = async (session: ScreeningSession, completed: boolean) => {
    setBusyId(session.id);
    setFeedback(null);
    try {
      await toggleSessionCompleted(session, completed, actor);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `${session.title} marked as ${completed ? 'completed' : 'active/in progress'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update completion status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveLimit = async (session: ScreeningSession) => {
    const parsed = Number(limitInputs[session.id]);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10000) {
      setFeedback({
        type: 'err',
        text: 'Voting limit must be a whole number between 1 and 10000.',
      });
      return;
    }

    setBusyId(`limit_${session.id}`);
    setFeedback(null);
    try {
      const updated = await updateSessionCounterLimit(session.id, parsed, actor);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Updated anonymous voting limit for ${session.title} to ${updated}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update voting limit.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleResetTestDay = async () => {
    setBusyId('reset_test_day');
    setFeedback(null);
    try {
      await resetTestDaySession(
        sessions,
        ratings,
        tickets,
        films,
        sessionCounters[TEST_DAY_SESSION_ID] || null,
        actor
      );
      setConfirmResetTestDay(false);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Test Day reset: cleared all test ratings, tickets, winner, and counter, and returned Test Day flags to default.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset Test Day.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyVoteUrl = async (sessionId: SessionId) => {
    try {
      await navigator.clipboard.writeText(voteUrl);
      setCopiedId(sessionId);
      setTimeout(() => setCopiedId((prev) => (prev === sessionId ? null : prev)), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-neutral-950">
            Thursday Screening Sessions &amp; QR Voting
          </h2>
          <p className="text-sm text-neutral-600 mt-1">
            Operate one Thursday at a time. When active and open for voting, visitors can rate
            anonymously via the QR code or direct voting link with zero login required.
          </p>
        </div>

        {sessions.some((s) => s.isActive) && (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => handleActivate(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 whitespace-nowrap shrink-0"
          >
            <PowerOff className="w-3.5 h-3.5" />
            Deactivate Public Session
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5">
        {sessions.map((session) => {
          const isTestDay = isTestDaySession(session.id);
          const sessionFilms = filmsBySession[session.id] || [];
          const publishedCount = sessionFilms.filter((f) => f.published).length;
          const draftCount = sessionFilms.filter((f) => !f.published).length;
          const sessionRatings = ratingsBySession[session.id] || [];
          const eligibleCount = new Set(sessionRatings.map((r) => getRatingVoterKey(r))).size;
          const sessionWinner = winnerBySession[session.id];
          const sessionCounter = sessionCounters[session.id];
          const isEditing = editingId === session.id;
          const isBusy = busyId === session.id;
          const isLimitBusy = busyId === `limit_${session.id}`;
          const isResetBusy = busyId === 'reset_test_day';
          const autoOpenEnabled = isTestDay
            ? autoOpenMap[session.id] === true
            : autoOpenMap[session.id] !== false;
          const scheduledReached = isSessionScheduledTimeReached(session);

          return (
            <div
              key={session.id}
              className={`border rounded-2xl p-6 space-y-5 ${
                session.isActive
                  ? 'border-orange-400 bg-white'
                  : isTestDay
                  ? 'border-blue-200 bg-blue-50/25'
                  : 'border-neutral-200 bg-white'
              }`}
            >
              {isEditing ? (
                <form onSubmit={(e) => handleSaveDetails(e, session.id)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Session Title
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.title}
                        onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Subtitle
                      </label>
                      <input
                        type="text"
                        value={editForm.subtitle}
                        onChange={(e) => setEditForm((p) => ({ ...p, subtitle: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Date (YYYY-MM-DD)
                      </label>
                      <input
                        type="date"
                        required
                        value={editForm.date}
                        onChange={(e) => setEditForm((p) => ({ ...p, date: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Event Time
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.time}
                        onChange={(e) => setEditForm((p) => ({ ...p, time: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      {isTestDay ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                          Test Mode (Excluded from Festival Totals)
                        </span>
                      ) : (
                        <span className="text-neutral-500 tabular-nums">
                          Session {session.sessionNumber}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      {session.isActive ? (
                        <span className="text-orange-600">Active on Public Website</span>
                      ) : session.isCompleted ? (
                        <span className="text-neutral-600">Completed</span>
                      ) : (
                        <span className="text-neutral-400">Hidden (Scheduled)</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={session.votingOpen ? 'text-green-700' : 'text-neutral-500'}>
                        {session.votingOpen ? 'Voting Open' : 'Voting Closed'}
                      </span>
                    </div>

                    <h3 className="font-display text-xl font-bold text-neutral-950">
                      {session.title}
                    </h3>
                    <p className="text-sm text-neutral-600">{session.subtitle}</p>

                    <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                        {formatDisplayDate(session.date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-neutral-400" />
                        {session.time}
                      </span>
                      <span className="tabular-nums">
                        Films: {sessionFilms.length}/3 ({publishedCount} published)
                      </span>
                      <span className="tabular-nums">
                        Ratings: {sessionRatings.length} ({eligibleCount} anonymous voters)
                      </span>
                      {sessionWinner && (
                        <span className="text-green-700 font-semibold">
                          Winner: {sessionWinner.winnerName}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-neutral-700">
                        <input
                          type="checkbox"
                          checked={autoOpenEnabled}
                          onChange={(e) => onToggleAutoOpen(session.id, e.target.checked)}
                          className="h-4 w-4 rounded border-neutral-300 text-orange-600 focus:ring-orange-500"
                        />
                        <span>Auto-open at scheduled time</span>
                        <span
                          className={`text-[11px] font-medium ${
                            scheduledReached && !session.isCompleted
                              ? 'text-green-700'
                              : 'text-neutral-500'
                          }`}
                        >
                          ({scheduledReached && !session.isCompleted ? 'Scheduled time reached' : 'EAT / UTC+3'})
                        </span>
                      </label>

                      {draftCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          Publish your films in the Films tab before they appear publicly.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditing(session)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {!session.isActive && (
                      <button
                        type="button"
                        disabled={isBusy || isResetBusy}
                        onClick={() => handleActivate(session.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-50"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        {isTestDay ? 'Activate Test Day' : 'Activate Thursday'}
                      </button>
                    )}

                    {session.isActive && (
                      <button
                        type="button"
                        disabled={isBusy || isResetBusy}
                        onClick={() => handleToggleVoting(session, !session.votingOpen)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white transition-colors ${
                          session.votingOpen
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-green-600 hover:bg-green-700'
                        }`}
                      >
                        {session.votingOpen ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Close Voting
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            Open Voting
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy || isResetBusy}
                      onClick={() => handleToggleComplete(session, !session.isCompleted)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                        session.isCompleted
                          ? 'border-green-300 bg-green-50 text-green-800 hover:bg-green-100'
                          : 'border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {session.isCompleted ? 'Completed' : 'Mark Completed'}
                    </button>

                    {isTestDay && (
                      confirmResetTestDay ? (
                        <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                          <span className="text-[11px] font-semibold text-red-900">
                            Clear test data?
                          </span>
                          <button
                            type="button"
                            disabled={isResetBusy}
                            onClick={() => void handleResetTestDay()}
                            className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 disabled:opacity-50"
                          >
                            {isResetBusy ? 'Resetting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            disabled={isResetBusy}
                            onClick={() => setConfirmResetTestDay(false)}
                            className="px-2 py-1 rounded border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => setConfirmResetTestDay(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset Test Day
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Public QR Voting & Anonymous Voter Count Card */}
              <div className="pt-5 border-t border-neutral-100">
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
                  <div className="flex flex-wrap items-center gap-5">
                    <div className="bg-white p-2 rounded-lg border border-neutral-200 shrink-0">
                      <QRCodeSVG
                        value={voteUrl}
                        size={76}
                        level="M"
                        bgColor="#FFFFFF"
                        fgColor="#0A0A0A"
                      />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-bold text-neutral-500">
                        Public Anonymous Voting Link
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="text-xs font-mono font-semibold text-neutral-900 bg-white border border-neutral-200 px-2.5 py-1 rounded-md break-all">
                          {voteUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyVoteUrl(session.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100"
                        >
                          {copiedId === session.id ? (
                            <>
                              <Check className="w-3 h-3 text-green-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy Link
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        No codes or login needed — visitors vote directly and get a 6-char ticket.
                      </p>
                    </div>

                    <div className="h-8 w-px bg-neutral-200 hidden sm:block" aria-hidden="true" />

                    <div>
                      <p className="text-xs font-bold text-neutral-500">Anonymous Voters</p>
                      <p className="font-mono text-xl font-extrabold text-neutral-950 tabular-nums">
                        {sessionCounter?.count ?? 0} /{' '}
                        {sessionCounter?.limit ?? DEFAULT_VOTING_TICKET_LIMIT}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor={`limit-${session.id}`}
                        className="text-xs font-semibold text-neutral-600"
                      >
                        Limit:
                      </label>
                      <input
                        id={`limit-${session.id}`}
                        type="number"
                        min={1}
                        max={10000}
                        value={limitInputs[session.id] ?? String(DEFAULT_VOTING_TICKET_LIMIT)}
                        onChange={(e) =>
                          setLimitInputs((prev) => ({
                            ...prev,
                            [session.id]: e.target.value,
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white font-mono text-xs font-semibold text-neutral-950 tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isLimitBusy || busyId !== null}
                        onClick={() => handleSaveLimit(session)}
                        className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        {isLimitBusy ? 'Saving...' : 'Save Limit'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenProjector(session.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-orange-300 bg-orange-50 text-orange-800 text-xs font-bold hover:bg-orange-100 whitespace-nowrap"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      Projector view
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
