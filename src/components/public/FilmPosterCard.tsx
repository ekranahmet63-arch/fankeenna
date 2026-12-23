import React from 'react';
import {
  type Film,
  formatPosterTimeLabel,
  formatShortPosterDate,
  getFilmPosterUrl,
  OFFICIAL_LOGO_IMAGE,
  type ScreeningSession,
} from '../../types/festival';
import { ReliablePosterImage } from '../shared/ReliablePosterImage';

interface FilmPosterCardProps {
  film: Film;
  session?: ScreeningSession | null;
  slotLabel?: string;
  footerAction?: React.ReactNode;
}

export const FilmPosterCard: React.FC<FilmPosterCardProps> = React.memo(({
  film,
  session,
  slotLabel,
  footerAction,
}) => {
  const posterMode = film.posterMode || 'framed_image';
  const posterSrc = getFilmPosterUrl(film);

  const dateText = session ? formatShortPosterDate(session.date) : 'DEC 2026';
  const timeText = session ? formatPosterTimeLabel(session.time) : 'STARTING 7 PM';
  const screeningLine = `${dateText} | ${timeText} | KHAAMIISTA AT FANKEENNA`;

  if (posterMode === 'complete_poster') {
    return (
      <article className="group flex flex-col bg-[#FBF6EC] border border-[#E8DEC8] rounded-2xl overflow-hidden shadow-sm transition-transform duration-200 hover:-translate-y-0.5">
        <div className="relative aspect-[2/3] w-full bg-[#FBF6EC]">
          <div className="absolute inset-2">
            <ReliablePosterImage
              src={posterSrc}
              alt={film.title}
              title={film.title}
              subtitle={film.genre}
              loading="eager"
            />
          </div>
        </div>

        <div className="bg-white border-t border-[#E8DEC8] p-5 sm:p-6 flex-1 flex flex-col">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold uppercase tracking-wider text-neutral-600 mb-1.5">
            {slotLabel && (
              <>
                <span className="text-orange-600">{slotLabel}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{film.genre}</span>
            {Number(film.durationMinutes) > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{film.durationMinutes} min</span>
              </>
            )}
          </div>

          <h3 className="font-display text-xl sm:text-2xl font-extrabold text-neutral-950 tracking-tight leading-snug">
            {film.title}
          </h3>

          {film.director && (
            <p className="text-sm font-semibold text-neutral-600 mt-1">
              Directed by <span className="text-neutral-950">{film.director}</span>
            </p>
          )}

          {film.description && film.description.trim() ? (
            <p className="mt-2.5 text-[15px] font-medium text-neutral-700 leading-relaxed flex-1">
              {film.description}
            </p>
          ) : (
            <div className="flex-1" />
          )}

          {footerAction && (
            <div className="mt-5 pt-4 border-t border-neutral-100">{footerAction}</div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col bg-[#FBF6EC] border border-[#E8DEC8] rounded-2xl overflow-hidden shadow-sm transition-transform duration-200 hover:-translate-y-0.5">
      {/* Top Cinema Poster Header: Fankeenna Logo + Signature 4-Color Brand Accents */}
      <div className="px-5 pt-5 pb-3.5 flex items-center justify-between gap-3">
        <img
          src={OFFICIAL_LOGO_IMAGE}
          alt="Fankeenna Film Fest logo"
          referrerPolicy="no-referrer"
          className="h-10 sm:h-11 w-auto max-w-full object-contain rounded-lg"
        />
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
          <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
          <span className="w-2.5 h-2.5 rounded-full bg-green-600" />
        </div>
      </div>

      {/* Central Film Artwork: Portrait 2:3 with object-contain so text/faces never crop */}
      <div className="px-5">
        <div className="relative aspect-[2/3] w-full bg-[#F3EBD8] border border-[#E3D6BC] rounded-xl overflow-hidden">
          <div className="absolute inset-1.5">
            <ReliablePosterImage
              src={posterSrc}
              alt={film.title}
              title={film.title}
              subtitle={film.genre}
              loading="eager"
            />
          </div>
        </div>
      </div>

      {/* Prominent Screening Poster Typography Block */}
      <div className="px-5 pt-5 pb-6 flex-1 flex flex-col">
        <div className="flex items-center gap-1 mb-2.5" aria-hidden="true">
          <span className="h-1 w-6 rounded-full bg-orange-500" />
          <span className="h-1 w-4 rounded-full bg-red-600" />
          <span className="h-1 w-4 rounded-full bg-yellow-500" />
          <span className="h-1 w-6 rounded-full bg-green-600" />
        </div>

        <h3 className="font-display text-2xl sm:text-[28px] font-extrabold uppercase text-neutral-950 tracking-tight leading-[1.08]">
          {film.title}
        </h3>

        <p className="mt-2.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-900">
          {screeningLine}
        </p>

        <div className="mt-3 pt-3 border-t border-[#E6DBC3] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-neutral-700">
          {slotLabel && (
            <>
              <span className="text-orange-700">{slotLabel}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{film.genre}</span>
          {Number(film.durationMinutes) > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{film.durationMinutes} min</span>
            </>
          )}
          {film.director && (
            <>
              <span aria-hidden="true">·</span>
              <span>Dir. {film.director}</span>
            </>
          )}
        </div>

        {film.description && film.description.trim() ? (
          <p className="mt-2.5 text-[15px] font-medium text-neutral-800 leading-relaxed flex-1">
            {film.description}
          </p>
        ) : (
          <div className="flex-1" />
        )}

        {footerAction && (
          <div className="mt-5 pt-4 border-t border-[#E6DBC3]">{footerAction}</div>
        )}
      </div>
    </article>
  );
});
