import React, { useEffect, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { fetchProjectorSessionData } from '../../lib/festivalService';
import {
  DEFAULT_VOTING_TICKET_LIMIT,
  formatDisplayDate,
  OFFICIAL_LOGO_IMAGE,
  type ScreeningSession,
  type SessionCounterRecord,
} from '../../types/festival';

interface AdminProjectorPageProps {
  sessionId: string;
  onBack: () => void;
}

export const AdminProjectorPage: React.FC<AdminProjectorPageProps> = ({
  sessionId,
  onBack,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<ScreeningSession | null>(null);
  const [counter, setCounter] = useState<SessionCounterRecord | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const voteUrl = `${window.location.origin}/vote`;

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProjectorSessionData(sessionId);
      setSession(data.session);
      setCounter(data.counter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load projector data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser/iframe policies
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col">
      <div className="h-2 w-full fankeenna-ribbon shrink-0" />

      {/* Minimal Top Bar */}
      <header className="px-6 sm:px-10 py-4 flex items-center justify-between gap-4 border-b border-white/10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Screenings
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-semibold text-white transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4" />
                Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                Fullscreen
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Projector Canvas */}
      <main className="flex-1 flex items-center justify-center px-6 py-10 sm:py-14">
        {loading ? (
          <p className="text-lg text-neutral-400">Loading projector display...</p>
        ) : error ? (
          <div className="max-w-md w-full p-6 rounded-2xl bg-red-950/60 border border-red-500/40 text-center space-y-4">
            <p className="text-base font-semibold text-red-200">{error}</p>
            <button
              type="button"
              onClick={onBack}
              className="px-5 py-2.5 rounded-xl bg-white text-neutral-950 text-sm font-bold"
            >
              Return to Dashboard
            </button>
          </div>
        ) : (
          <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left: Large Offline QR Code */}
            <div className="lg:col-span-6 flex flex-col items-center">
              <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-2xl">
                <QRCodeSVG
                  value={voteUrl}
                  size={360}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#0A0A0A"
                  className="w-64 h-64 sm:w-80 sm:h-80 lg:w-[360px] lg:h-[360px]"
                />
              </div>
              <p className="mt-5 font-mono text-sm sm:text-base text-neutral-300 tracking-wide text-center break-all">
                {voteUrl}
              </p>
            </div>

            {/* Right: Festival Info + Direct Anonymous Voting Instructions */}
            <div className="lg:col-span-6 space-y-8 text-center lg:text-left">
              <div className="space-y-3">
                <div className="inline-flex items-center">
                  <img
                    src={OFFICIAL_LOGO_IMAGE}
                    alt="Fankeenna Film Fest logo"
                    referrerPolicy="no-referrer"
                    className="h-10 sm:h-12 w-auto max-w-full object-contain rounded-lg"
                  />
                </div>
                {session && (
                  <>
                    <p className="text-sm sm:text-base font-bold text-orange-400 tracking-wide">
                      {formatDisplayDate(session.date)} · {session.time}
                    </p>
                    <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
                      {session.title}
                    </h1>
                  </>
                )}
              </div>

              <div className="rounded-3xl bg-white/5 border border-white/15 p-6 sm:p-8 space-y-3">
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  Scan QR Code to Vote
                </p>
                <p className="text-base sm:text-lg text-neutral-300 font-medium leading-relaxed">
                  No access code or login required. Rate tonight&apos;s films from 1 to 5 stars
                  and save a screenshot of your 6-character prize draw ticket.
                </p>
              </div>

              <p className="text-base font-mono text-neutral-300 tabular-nums">
                Anonymous Voters: {counter?.count ?? 0} /{' '}
                {counter?.limit ?? DEFAULT_VOTING_TICKET_LIMIT}
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
