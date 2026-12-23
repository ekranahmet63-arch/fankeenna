import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Film as FilmIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteFilmBeforeVoting,
  isShortValidPosterUrl,
  saveFilm,
  toggleFilmPublished,
  uploadPosterImage,
} from '../../lib/festivalService';
import {
  FIELD_LIMITS,
  type Film,
  formatDisplayDate,
  getFilmPosterUrl,
  getSessionShortLabel,
  isSessionScheduledTimeReached,
  isTemporaryUploadPath,
  isTestDaySession,
  normalizePublicPosterUrl,
  type PosterMode,
  type ScreeningSession,
  type SessionId,
  SHORT_POSTER_PLACEHOLDER,
} from '../../types/festival';
import { ReliablePosterImage } from '../shared/ReliablePosterImage';

interface AdminFilmsTabProps {
  sessions: ScreeningSession[];
  films: Film[];
  actor: User;
  onRefresh: () => Promise<void>;
}

interface FilmFormState {
  slotNumber: 1 | 2 | 3;
  title: string;
  description: string;
  genre: string;
  director: string;
  durationMinutes: string;
  posterUrl: string;
  existingPosterUrl: string;
  posterMode: PosterMode;
  published: boolean;
  isExisting: boolean;
}

const EMPTY_FORM = (slot: 1 | 2 | 3): FilmFormState => ({
  slotNumber: slot,
  title: '',
  description: '',
  genre: '',
  director: '',
  durationMinutes: '',
  posterUrl: '',
  existingPosterUrl: '',
  posterMode: 'framed_image',
  published: false,
  isExisting: false,
});

interface AdminPosterImageProps {
  src?: string | null;
  alt: string;
  title?: string;
  emptyText: string;
  onImageError?: (badSrc: string) => void;
}

const AdminPosterImage: React.FC<AdminPosterImageProps> = ({
  src,
  alt,
  title,
  emptyText,
  onImageError,
}) => (
  <ReliablePosterImage
    src={src}
    alt={alt}
    title={title}
    emptyText={emptyText}
    errorText="Poster image failed to load"
    loading="eager"
    showAdminEmptyState
    onImageError={onImageError}
  />
);

export const AdminFilmsTab: React.FC<AdminFilmsTabProps> = React.memo(({
  sessions,
  films,
  actor,
  onRefresh,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState<SessionId>(
    sessions.find((s) => s.isActive)?.id || sessions[0]?.id || 'thursday-4'
  );
  const [editingSlot, setEditingSlot] = useState<FilmFormState | null>(null);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const posterUrlInputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || sessions[0],
    [sessions, selectedSessionId]
  );

  const filmCountBySession = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of films) {
      counts[f.sessionId] = (counts[f.sessionId] || 0) + 1;
    }
    return counts;
  }, [films]);

  const sessionFilms = useMemo(
    () => films.filter((f) => f.sessionId === selectedSessionId),
    [films, selectedSessionId]
  );

  const openSlotEditor = (slot: 1 | 2 | 3) => {
    const existing = sessionFilms.find((f) => f.slotNumber === slot);
    setFeedback(null);
    if (existing) {
      const resolvedExisting = getFilmPosterUrl(existing);
      const safeExisting = isShortValidPosterUrl(resolvedExisting) ? resolvedExisting : '';
      if (isTemporaryUploadPath(existing.posterUrl)) {
        setFeedback({
          type: 'err',
          text: `This film currently uses a temporary "${existing.posterUrl}" path that fails on mobile devices. Please upload to Firebase Storage or paste a public https:// image URL and click "Save Film".`,
        });
      }
      setEditingSlot({
        slotNumber: slot,
        title: existing.title,
        description: (existing.description || '').trim(),
        genre: existing.genre,
        director: existing.director || '',
        durationMinutes:
          Number(existing.durationMinutes) > 0 ? String(existing.durationMinutes) : '',
        posterUrl: safeExisting,
        existingPosterUrl: safeExisting,
        posterMode: existing.posterMode || 'framed_image',
        published: existing.published,
        isExisting: true,
      });
    } else {
      setEditingSlot(EMPTY_FORM(slot));
    }
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingSlot) return;
    setUploadingPoster(true);
    setFeedback(null);
    try {
      const { posterUrl } = await uploadPosterImage(
        file,
        selectedSessionId,
        editingSlot.slotNumber
      );
      setEditingSlot((prev) =>
        prev
          ? {
              ...prev,
              posterUrl,
              existingPosterUrl: posterUrl,
            }
          : null
      );
      setFeedback({
        type: 'ok',
        text: 'Poster uploaded to Firebase Storage (public https:// URL ready). Click "Save Film" to save.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to upload poster image.',
      });
      posterUrlInputRef.current?.focus();
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSaveFilm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot || !selectedSession) return;

    const rawInputUrl = editingSlot.posterUrl.trim();
    const normalizedUrl = normalizePublicPosterUrl(rawInputUrl);
    if (rawInputUrl && !isShortValidPosterUrl(normalizedUrl)) {
      setFeedback({
        type: 'err',
        text: `Poster URL must be a full public https:// URL or Firebase Storage download URL (${FIELD_LIMITS.filmPosterUrlMax} chars max). Temporary /uploads/ paths and data: URLs are not supported.`,
      });
      return;
    }
    const rawUrl = normalizedUrl;

    const rawDuration = editingSlot.durationMinutes.trim();
    const parsedDuration = Number(rawDuration);
    if (
      !rawDuration ||
      !Number.isFinite(parsedDuration) ||
      Math.round(parsedDuration) < 1 ||
      Math.round(parsedDuration) > 300
    ) {
      setFeedback({
        type: 'err',
        text: 'Please enter a film duration between 1 and 300 minutes.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const sessionIsLive =
        selectedSession.isActive ||
        (!selectedSession.isCompleted &&
          !selectedSession.hasStartedVoting &&
          isSessionScheduledTimeReached(selectedSession));
      const finalPosterUrl = rawUrl || SHORT_POSTER_PLACEHOLDER;
      await saveFilm(
        {
          sessionId: selectedSessionId,
          slotNumber: editingSlot.slotNumber,
          title: editingSlot.title,
          description: editingSlot.description,
          genre: editingSlot.genre,
          director: editingSlot.director,
          durationMinutes: Math.round(parsedDuration),
          posterUrl: finalPosterUrl,
          posterMode: editingSlot.posterMode,
          published: editingSlot.published,
        },
        sessionIsLive,
        editingSlot.isExisting,
        actor,
        rawUrl ? editingSlot.existingPosterUrl : null
      );
      setEditingSlot(null);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Film saved successfully.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save film.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (film: Film) => {
    setFeedback(null);
    try {
      await toggleFilmPublished(film, !film.published, actor);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update publish status.',
      });
    }
  };

  const handleDeleteFilm = async (film: Film) => {
    const isTestDay = isTestDaySession(film.sessionId);
    if (!isTestDay && selectedSession?.hasStartedVoting) {
      setFeedback({
        type: 'err',
        text: 'Cannot delete a film once voting has begun for this session.',
      });
      return;
    }
    setFeedback(null);
    try {
      await deleteFilmBeforeVoting(film, actor, selectedSession);
      await onRefresh();
      setFeedback({ type: 'ok', text: `Deleted "${film.title}".` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete film.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-neutral-950">
          Film &amp; Poster Management
        </h2>
        <p className="text-sm text-neutral-600 mt-1">
          Test Day and each of the three Thursdays strictly support up to three films (Slots 1–3).
          Only published films in the currently active session appear publicly.
        </p>
      </div>

      {/* Session Selector Tabs (Test Day first, then Thursdays 1–3) */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-neutral-100 rounded-xl w-fit">
        {sessions.map((s) => {
          const count = filmCountBySession[s.id] || 0;
          const active = s.id === selectedSessionId;
          const label = isTestDaySession(s.id)
            ? 'Test Day — Nov 30, 2026'
            : `Thursday ${s.sessionNumber}`;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedSessionId(s.id);
                setEditingSlot(null);
                setFeedback(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              {label} ({count}/3)
              {s.isActive ? ' · Live' : ''}
            </button>
          );
        })}
      </div>

      {selectedSession && (
        <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-700">
          <div>
            <span className="font-semibold text-neutral-950">{selectedSession.title}</span>
            <span className="mx-2 text-neutral-400">·</span>
            <span>{formatDisplayDate(selectedSession.date)}</span>
            <span className="mx-2 text-neutral-400">·</span>
            <span>
              Public visibility:{' '}
              <strong className={selectedSession.isActive ? 'text-green-700' : 'text-neutral-700'}>
                {selectedSession.isActive ? 'Active (Published films visible)' : 'Hidden until activated'}
              </strong>
            </span>
          </div>
          {selectedSession.hasStartedVoting && !isTestDaySession(selectedSession.id) && (
            <span className="text-red-700 font-semibold">
              Voting has started — film deletion locked
            </span>
          )}
          {isTestDaySession(selectedSession.id) && (
            <span className="text-blue-700 font-semibold">
              Test Day — test films can be deleted anytime
            </span>
          )}
        </div>
      )}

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

      {/* Film Editor Drawer / Card */}
      {editingSlot && (
        <form
          onSubmit={handleSaveFilm}
          className="border border-orange-300 rounded-2xl p-6 bg-white space-y-5"
        >
          <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
            <h3 className="font-display text-lg font-bold text-neutral-950">
              {editingSlot.isExisting ? 'Edit' : 'Add'} Film — {selectedSession?.title} (Slot{' '}
              {editingSlot.slotNumber} of 3)
            </h3>
            <button
              type="button"
              onClick={() => setEditingSlot(null)}
              className="text-xs font-semibold text-neutral-500 hover:text-neutral-900"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Poster Preview & Upload */}
            <div className="lg:col-span-4 space-y-3">
              <label className="block text-xs font-semibold text-neutral-700">
                Film Poster (2:3 Portrait · Full Uncropped Display)
              </label>
              <div className="relative aspect-[2/3] rounded-xl border border-[#E8DEC8] bg-[#FBF6EC] overflow-hidden">
                <div className="absolute inset-2">
                  <AdminPosterImage
                    src={editingSlot.posterUrl}
                    alt={editingSlot.title || 'Poster preview'}
                    title={editingSlot.title || 'Poster preview'}
                    emptyText="Paste a public https:// poster URL below"
                    onImageError={(badSrc) => {
                      setFeedback({
                        type: 'err',
                        text: `Unable to load poster image from "${badSrc}". Please check that the https:// URL is publicly accessible and points to an image (Google Drive links must be shared with "Anyone with the link").`,
                      });
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-neutral-800">
                    Public Poster Image URL (https://...)
                  </label>
                  {editingSlot.posterUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingSlot((p) =>
                          p ? { ...p, posterUrl: '', existingPosterUrl: '' } : null
                        )
                      }
                      className="text-[11px] font-semibold text-orange-600 hover:text-orange-700"
                    >
                      Clear URL
                    </button>
                  )}
                </div>
                <input
                  ref={posterUrlInputRef}
                  type="url"
                  maxLength={FIELD_LIMITS.filmPosterUrlMax}
                  value={editingSlot.posterUrl}
                  onChange={(e) =>
                    setEditingSlot((p) => (p ? { ...p, posterUrl: e.target.value } : null))
                  }
                  placeholder="https://... (direct image, Google Drive, Dropbox, or Firebase Storage)"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono focus:border-orange-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-neutral-500 leading-snug">
                  Recommended for QR voting on mobile: paste any public{' '}
                  <code className="font-mono">https://</code> image URL (or Google Drive / Dropbox
                  share link). Leave blank to use the styled Fankeenna poster card.
                </p>
              </div>

              <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-800 cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                {uploadingPoster ? 'Uploading to Storage...' : 'Upload Image File (Firebase Storage)'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePosterFileChange}
                  disabled={uploadingPoster}
                  className="hidden"
                />
              </label>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                  Poster Display Style
                </label>
                <select
                  value={editingSlot.posterMode}
                  onChange={(e) =>
                    setEditingSlot((p) =>
                      p ? { ...p, posterMode: e.target.value as PosterMode } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-medium"
                >
                  <option value="framed_image">
                    Movie Image (Frame in Fankeenna Poster Layout)
                  </option>
                  <option value="complete_poster">
                    Complete Promotional Poster (Display as uploaded)
                  </option>
                </select>
              </div>
            </div>

            {/* Film Metadata Fields */}
            <div className="lg:col-span-8 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Film Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.filmTitleMax}
                  value={editingSlot.title}
                  onChange={(e) =>
                    setEditingSlot((p) => (p ? { ...p, title: e.target.value } : null))
                  }
                  placeholder="Enter film title"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Genre *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.filmGenreMax}
                    value={editingSlot.genre}
                    onChange={(e) =>
                      setEditingSlot((p) => (p ? { ...p, genre: e.target.value } : null))
                    }
                    placeholder="Drama, Documentary..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Director
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.filmDirectorMax}
                    value={editingSlot.director}
                    onChange={(e) =>
                      setEditingSlot((p) => (p ? { ...p, director: e.target.value } : null))
                    }
                    placeholder="Filmmaker name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Duration (minutes) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={300}
                    value={editingSlot.durationMinutes}
                    onChange={(e) =>
                      setEditingSlot((p) =>
                        p ? { ...p, durationMinutes: e.target.value } : null
                      )
                    }
                    placeholder="e.g. 15"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Short Synopsis / Description
                </label>
                <textarea
                  rows={4}
                  maxLength={FIELD_LIMITS.filmDescriptionMax}
                  value={editingSlot.description}
                  onChange={(e) =>
                    setEditingSlot((p) => (p ? { ...p, description: e.target.value } : null))
                  }
                  placeholder="Optional — describe the film story and creative context..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-sm text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingSlot.published}
                  onChange={(e) =>
                    setEditingSlot((p) => (p ? { ...p, published: e.target.checked } : null))
                  }
                  className="w-4 h-4 rounded border-neutral-300 text-orange-500 focus:ring-orange-500"
                />
                <span>
                  Publish film (visible publicly only when{' '}
                  {selectedSession ? getSessionShortLabel(selectedSession) : 'this session'} is active)
                </span>
              </label>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || uploadingPoster}
                  className="px-6 py-2.5 rounded-lg bg-orange-500 text-white text-sm font-semibold hover:bg-orange-600 disabled:opacity-50"
                >
                  {saving ? 'Saving Film...' : 'Save Film'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="px-4 py-2.5 rounded-lg border border-neutral-300 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Three Fixed Film Slots */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {([1, 2, 3] as const).map((slot) => {
          const film = sessionFilms.find((f) => f.slotNumber === slot);
          if (!film) {
            return (
              <div
                key={slot}
                className="border border-dashed border-neutral-300 rounded-2xl p-6 flex flex-col items-center justify-center text-center min-h-[340px] bg-neutral-50"
              >
                <div className="w-11 h-11 rounded-xl bg-white border border-neutral-200 flex items-center justify-center text-neutral-500 mb-3">
                  <FilmIcon className="w-5 h-5" />
                </div>
                <p className="font-display font-bold text-neutral-900">Slot {slot} of 3</p>
                <p className="text-xs text-neutral-500 mt-1 mb-5">
                  No film assigned to this screening slot yet.
                </p>
                <button
                  type="button"
                  onClick={() => openSlotEditor(slot)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-orange-500 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Film {slot}
                </button>
              </div>
            );
          }

          return (
            <div
              key={film.id}
              className="border border-neutral-200 rounded-2xl overflow-hidden bg-white flex flex-col"
            >
              <div className="aspect-[2/3] bg-[#FBF6EC] border-b border-[#E8DEC8] relative">
                <div className="absolute inset-2">
                  <AdminPosterImage
                    src={getFilmPosterUrl(film)}
                    alt={film.title}
                    title={film.title}
                    emptyText="No poster assigned"
                  />
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs mb-2">
                  <span className="font-semibold text-orange-600">Slot {slot}</span>
                  <span className={film.published ? 'text-green-700 font-semibold' : 'text-neutral-500'}>
                    {film.published ? 'Published' : 'Draft'}
                  </span>
                </div>

                <h3 className="font-display text-lg font-bold text-neutral-950">{film.title}</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {film.genre}
                  {Number(film.durationMinutes) > 0 && ` · ${film.durationMinutes} min`}
                </p>
                {isTemporaryUploadPath(film.posterUrl) && (
                  <p className="mt-2 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                    Temporary /uploads/ poster path won&apos;t load on mobile. Edit &amp; replace with a public https:// URL.
                  </p>
                )}

                {film.description && film.description.trim() ? (
                  <p className="text-xs text-neutral-600 mt-2 line-clamp-3 flex-1">
                    {film.description}
                  </p>
                ) : (
                  <div className="flex-1" />
                )}

                <div className="mt-5 pt-4 border-t border-neutral-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openSlotEditor(slot)}
                    className="flex-1 py-2 px-3 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(film)}
                    className={`inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg text-xs font-semibold ${
                      film.published
                        ? 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200'
                        : 'bg-green-600 text-white hover:bg-green-700'
                    }`}
                  >
                    {film.published ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Unpublish
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Publish
                      </>
                    )}
                  </button>
                  {(!selectedSession?.hasStartedVoting || isTestDaySession(selectedSession?.id)) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFilm(film)}
                      aria-label={`Delete ${film.title}`}
                      className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
