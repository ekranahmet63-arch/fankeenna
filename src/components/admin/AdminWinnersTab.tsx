import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Award,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import {
  drawRandomWinner,
  resetWinnerDraw,
  toggleWinnerPublished,
} from '../../lib/festivalService';
import {
  formatDisplayDate,
  isTestDaySession,
  type RatingRecord,
  type ScreeningSession,
  type SessionId,
  type TicketRecord,
  type WinnerRecord,
} from '../../types/festival';

interface AdminWinnersTabProps {
  sessions: ScreeningSession[];
  tickets: TicketRecord[];
  ratings: RatingRecord[];
  winners: WinnerRecord[];
  actor: User;
  onRefresh: () => Promise<void>;
}

export const AdminWinnersTab: React.FC<AdminWinnersTabProps> = ({
  sessions,
  tickets,
  ratings,
  winners,
  actor,
  onRefresh,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState<SessionId>(
    sessions.find((s) => s.isActive)?.id || sessions[0]?.id || 'thursday-4'
  );
  const [drawing, setDrawing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revealedWinner, setRevealedWinner] = useState<WinnerRecord | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<SessionId | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0];
  const existingWinner = winners.find((w) => w.sessionId === selectedSessionId) || null;

  const ticketById = useMemo(
    () => new Map(tickets.map((t) => [t.id, t])),
    [tickets]
  );

  // Eligible pool: strictly anonymous tickets for this session whose uid submitted at least 1 rating
  const eligibleTicketPool = useMemo(() => {
    const sessionRatings = ratings.filter((r) => r.sessionId === selectedSessionId);
    const voterUidsWithRatings = new Set(
      sessionRatings
        .filter((r) => Boolean(r.voterUid))
        .map((r) => r.voterUid as string)
    );

    const list: Array<{ id: string; name: string }> = [];
    const seenIds = new Set<string>();

    for (const ticket of tickets) {
      if (
        ticket.sessionId === selectedSessionId &&
        voterUidsWithRatings.has(ticket.uid) &&
        !seenIds.has(ticket.id)
      ) {
        seenIds.add(ticket.id);
        list.push({
          id: ticket.id,
          name: `Ticket ${ticket.ticketCode}`,
        });
      }
    }

    return list;
  }, [tickets, ratings, selectedSessionId]);

  const existingWinnerTicket = existingWinner
    ? ticketById.get(existingWinner.winnerParticipantId) || null
    : null;
  const revealedWinnerTicket = revealedWinner
    ? ticketById.get(revealedWinner.winnerParticipantId) || null
    : null;

  const handleDrawWinner = async () => {
    if (!selectedSession) return;
    setFeedback(null);
    setDrawing(true);
    try {
      const idToken = await actor.getIdToken();
      const created = await drawRandomWinner(
        selectedSession,
        eligibleTicketPool,
        actor,
        idToken
      );
      await onRefresh();
      setRevealedWinner(created);
      setFeedback({
        type: 'ok',
        text: `Random winning ticket selected for ${selectedSession.title}: ${created.winnerName}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Winner selection failed.',
      });
    } finally {
      setDrawing(false);
    }
  };

  const handleTogglePublish = async (winner: WinnerRecord) => {
    setBusy(true);
    setFeedback(null);
    try {
      await toggleWinnerPublished(winner, !winner.published, actor);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: !winner.published
          ? `Published winning ticket for ${winner.sessionTitle} to the public website.`
          : `Unpublished winner announcement for ${winner.sessionTitle}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update publish status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!confirmResetId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await resetWinnerDraw(confirmResetId, actor);
      setConfirmResetId(null);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Winner draw reset and logged to audit trail.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset draw.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-neutral-950">
          Random Ticket Winner Selection &amp; History
        </h2>
        <p className="text-sm text-neutral-600 mt-1">
          Draw one random winner exclusively from anonymous voter tickets for that session. Ask
          the winner to present their ticket screenshot to verify the 6-character code.
        </p>
      </div>

      {/* Session Selector (Test Day first, then Thursdays 1–3) */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-neutral-100 rounded-xl w-fit">
        {sessions.map((s) => {
          const hasWinner = winners.some((w) => w.sessionId === s.id);
          const label = isTestDaySession(s.id)
            ? 'Test Day — Nov 30'
            : `Thursday ${s.sessionNumber}`;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedSessionId(s.id);
                setFeedback(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedSessionId === s.id
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              {label}
              {hasWinner ? ' · Drawn' : ''}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Draw Control Panel */}
      {selectedSession && (
        <div className="border border-neutral-200 rounded-2xl p-6 sm:p-8 bg-white space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-neutral-100">
            <div>
              <p className="text-xs font-semibold text-orange-600">
                {isTestDaySession(selectedSession.id)
                  ? 'Test Mode'
                  : `Session ${selectedSession.sessionNumber}`}{' '}
                · {formatDisplayDate(selectedSession.date)}
              </p>
              <h3 className="font-display text-2xl font-bold text-neutral-950 mt-1">
                {selectedSession.title}
              </h3>
            </div>

            <div className="flex items-center gap-6 text-sm">
              <div>
                <p className="text-xs text-neutral-500">Voting Status</p>
                <p
                  className={`font-semibold ${
                    selectedSession.votingOpen ? 'text-red-600' : 'text-green-700'
                  }`}
                >
                  {selectedSession.votingOpen ? 'Open (Close Before Draw)' : 'Closed (Ready)'}
                </p>
              </div>
              <div>
                <p className="text-xs text-neutral-500">Eligible Tickets</p>
                <p className="font-display text-xl font-bold text-neutral-950 tabular-nums flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-orange-500" />
                  {eligibleTicketPool.length}
                </p>
              </div>
            </div>
          </div>

          {existingWinner ? (
            <div className="rounded-2xl border border-green-200 bg-green-50/60 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <p className="text-xs font-semibold text-green-700 tracking-wide mb-1">
                  FANKEENNA FILM FESTIVAL · WINNING TICKET
                </p>
                <p className="font-mono text-3xl sm:text-4xl font-extrabold tracking-wider text-neutral-950">
                  {existingWinnerTicket ? existingWinnerTicket.ticketCode : existingWinner.winnerName}
                </p>
                <p className="text-sm font-semibold text-neutral-800 mt-1">
                  {existingWinner.winnerName}
                </p>
                <p className="text-xs text-neutral-600 mt-2 tabular-nums">
                  Drawn from {existingWinner.eligibleCount} eligible ticket(s) · Proof{' '}
                  <span className="font-mono">{existingWinner.drawProofHash.slice(0, 16)}…</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setRevealedWinner(existingWinner)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                  Show Reveal Screen
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleTogglePublish(existingWinner)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-white transition-colors ${
                    existingWinner.published
                      ? 'bg-neutral-800 hover:bg-neutral-900'
                      : 'bg-green-600 hover:bg-green-700'
                  }`}
                >
                  {existingWinner.published ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Unpublish Announcement
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Publish Winner Publicly
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmResetId(existingWinner.sessionId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Draw
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-xl border border-neutral-200 bg-neutral-50">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-neutral-950">
                  {selectedSession.votingOpen
                    ? 'Close voting in Screenings before drawing a winner'
                    : eligibleTicketPool.length === 0
                    ? 'Waiting for at least 1 submitted anonymous rating ticket in this session'
                    : `Ready to select 1 winning ticket from ${eligibleTicketPool.length} eligible voter(s)`}
                </p>
                <p className="text-xs text-neutral-600">
                  Every submitted ticket in this session has an equal 1/N chance of winning.
                </p>
              </div>

              <button
                type="button"
                disabled={
                  drawing ||
                  selectedSession.votingOpen ||
                  eligibleTicketPool.length === 0
                }
                onClick={handleDrawWinner}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                {selectedSession.votingOpen ? (
                  <>
                    <Lock className="w-4 h-4" />
                    Voting Still Open
                  </>
                ) : (
                  <>
                    <Award className="w-4 h-4" />
                    {drawing ? 'Selecting Ticket...' : 'DRAW RANDOM WINNER'}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Previous Winners History Table */}
      <div className="border border-neutral-200 rounded-2xl bg-white overflow-hidden">
        <div className="p-5 border-b border-neutral-200">
          <h3 className="font-display text-base font-bold text-neutral-950">
            Selected Winning Tickets History
          </h3>
        </div>
        {winners.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            No winners have been drawn yet. Complete voting for a Thursday session to draw its
            winning ticket.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-600">
                  <th className="py-3 px-4">Session</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Winning Ticket Code</th>
                  <th className="py-3 px-4 text-right">Eligible Tickets</th>
                  <th className="py-3 px-4">Public Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {winners.map((w) => {
                  const matchedTicket = ticketById.get(w.winnerParticipantId);
                  return (
                    <tr key={w.id}>
                      <td className="py-3 px-4 font-medium text-neutral-900">
                        {w.sessionTitle}
                        {isTestDaySession(w.sessionId) && (
                          <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                            Test Run
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600">
                        {formatDisplayDate(w.sessionDate)}
                      </td>
                      <td className="py-3 px-4 font-mono text-sm font-extrabold tracking-wider text-neutral-950">
                        {matchedTicket ? matchedTicket.ticketCode : w.winnerName}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-neutral-700">
                        {w.eligibleCount}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={w.published ? 'text-green-700' : 'text-neutral-500'}>
                          {w.published ? 'Published Publicly' : 'Private (Draft)'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Explicit Reset Confirmation Modal */}
      {confirmResetId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-neutral-200 space-y-4">
            <h3 className="font-display text-lg font-bold text-neutral-950">
              Confirm Winner Draw Reset
            </h3>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Resetting the winner draw permanently removes the current selected ticket for{' '}
              <strong>{confirmResetId}</strong> and records this reset in the administrative audit
              log. Proceed only if a verified re-draw is required.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetId(null)}
                className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmReset}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Animated Winner Reveal Modal */}
      <AnimatePresence>
        {revealedWinner && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-neutral-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="relative max-w-xl w-full bg-white rounded-3xl overflow-hidden border border-neutral-200 text-center"
            >
              <div className="h-2.5 w-full fankeenna-ribbon" />
              <button
                type="button"
                onClick={() => setRevealedWinner(null)}
                aria-label="Close reveal"
                className="absolute top-6 right-6 w-9 h-9 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-neutral-700"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="px-8 py-12 sm:py-14 space-y-5">
                <motion.div
                  initial={{ scale: 0.5, rotate: -12 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.15, type: 'spring', stiffness: 220 }}
                  className="w-16 h-16 rounded-2xl bg-orange-500 text-white flex items-center justify-center mx-auto"
                >
                  <Award className="w-8 h-8" />
                </motion.div>

                <p className="text-xs font-bold tracking-[0.2em] text-orange-600">
                  FANKEENNA FILM FESTIVAL
                </p>

                <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950">
                  CONGRATULATIONS!
                </h2>

                <p className="font-display text-xl font-bold text-green-700">
                  WINNING TICKET SELECTED!
                </p>

                <div className="py-6 px-6 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
                  <p className="text-xs text-neutral-500">Winning Ticket Code</p>
                  <p className="font-mono text-4xl sm:text-5xl font-extrabold tracking-[0.18em] text-neutral-950 tabular-nums">
                    {revealedWinnerTicket ? revealedWinnerTicket.ticketCode : revealedWinner.winnerName}
                  </p>
                  <p className="text-xs text-neutral-600 pt-2">
                    Present your ticket screenshot to verify and claim your prize!
                  </p>
                  <p className="text-xs text-neutral-500">
                    {revealedWinner.sessionTitle} · {formatDisplayDate(revealedWinner.sessionDate)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setRevealedWinner(null)}
                  className="px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 transition-colors"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
