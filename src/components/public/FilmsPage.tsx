import React from 'react';
import { ArrowRight, Calendar, Clock, Film as FilmIcon } from 'lucide-react';
import {
  formatDisplayDate,
  type Film,
  type ScreeningSession,
  TEXTILE_PATTERN_IMAGE,
} from '../../types/festival';
import { FilmPosterCard } from './FilmPosterCard';

interface FilmsPageProps {
  activeSession: ScreeningSession | null;
  activeFilms: Film[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

export const FilmsPage: React.FC<FilmsPageProps> = ({
  activeSession,
  activeFilms,
  loading,
  onNavigate,
}) => {
  return (
    <div className="bg-white py-12 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative rounded-2xl overflow-hidden border border-neutral-200 p-6 sm:p-9 mb-10">
          <img
            src={TEXTILE_PATTERN_IMAGE}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover object-center scale-150"
          />
          <div className="absolute inset-0 bg-white/92 backdrop-blur-[2px]" aria-hidden="true" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <p className="text-sm font-bold text-orange-600 tracking-wide mb-2">
                {activeSession ? 'Active Screening Selection' : 'Thursday Program'}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-extrabold text-neutral-950 tracking-tight leading-[1.08] text-balance">
                {activeSession ? activeSession.title : 'Active Session Films'}
              </h1>
              {activeSession ? (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[17px] font-medium text-neutral-700">
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-neutral-500" />
                    {formatDisplayDate(activeSession.date)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <Clock className="w-4 h-4 text-neutral-500" />
                    {activeSession.time}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Three films presented for this evening</span>
                </div>
              ) : (
                <p className="mt-3 text-[17px] sm:text-[18px] font-medium text-neutral-700 max-w-2xl leading-relaxed">
                  Films are revealed one Thursday at a time when each screening evening becomes active.
                </p>
              )}
            </div>

            {activeSession?.votingOpen && activeFilms.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/vote')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-orange-500 text-white text-[16px] font-bold hover:bg-orange-600 transition-colors whitespace-nowrap shrink-0"
              >
                Rate These Films
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="border border-[#E8DEC8] rounded-2xl overflow-hidden bg-[#FBF6EC] animate-pulse"
              >
                <div className="p-5">
                  <div className="aspect-[2/3] bg-[#EAE0CA] rounded-xl" />
                </div>
                <div className="px-5 pb-6 space-y-3">
                  <div className="h-6 w-3/4 bg-[#EAE0CA] rounded" />
                  <div className="h-3 w-48 bg-[#EAE0CA] rounded" />
                  <div className="h-4 w-full bg-[#EAE0CA] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : activeSession && activeFilms.length > 0 ? (
          <div className="flex md:grid overflow-x-auto snap-x snap-mandatory gap-5 pb-4 md:pb-0 md:grid-cols-3 md:gap-8">
            {activeFilms.map((film) => (
              <div
                key={film.id}
                className="w-[84vw] max-w-[360px] shrink-0 snap-center md:w-auto md:max-w-none flex flex-col"
              >
                <FilmPosterCard
                  film={film}
                  session={activeSession}
                  slotLabel={`Film ${film.slotNumber} of 3`}
                  footerAction={
                    activeSession.votingOpen ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('/vote')}
                        className="w-full py-3 px-4 rounded-xl bg-neutral-950 text-white text-[15px] font-bold hover:bg-orange-500 transition-colors"
                      >
                        Rate Film
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-12 border border-neutral-200 rounded-2xl p-10 sm:p-14 bg-neutral-50 text-center max-w-2xl mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center mx-auto mb-5 text-orange-600">
              <FilmIcon className="w-7 h-7" />
            </div>
            <h2 className="font-display text-2xl sm:text-[28px] font-bold text-neutral-950">
              {activeSession
                ? 'Films Not Published Yet'
                : 'No Active Screening Session Right Now'}
            </h2>
            <p className="mt-3 text-[17px] font-medium text-neutral-700 leading-relaxed">
              {activeSession
                ? `Our team is finalizing the three published films for ${activeSession.title}. Please check back shortly.`
                : 'Future Thursday films remain private until that evening is activated by Fankeenna organizers.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mt-7 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-neutral-950 text-white text-[15px] font-bold hover:bg-neutral-800 transition-colors"
            >
              Return Home
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
