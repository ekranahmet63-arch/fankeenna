import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Calendar, Clock, Film as FilmIcon, MapPin, Star, Users } from 'lucide-react';
import {
  type FestivalSettings,
  type Film,
  formatDisplayDate,
  isMainSession,
  OFFICIAL_HERO_IMAGE,
  type ScreeningSession,
  TEXTILE_PATTERN_IMAGE,
  type WinnerRecord,
} from '../../types/festival';
import { FilmPosterCard } from './FilmPosterCard';
import { WinnerSpotlight } from './WinnerSpotlight';

interface HomePageProps {
  settings: FestivalSettings;
  sessions: ScreeningSession[];
  activeSession: ScreeningSession | null;
  activeFilms: Film[];
  publishedWinners: WinnerRecord[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  settings,
  sessions,
  activeSession,
  activeFilms,
  publishedWinners,
  loading,
  onNavigate,
}) => {
  const mainSessions = sessions.filter((s) => isMainSession(s.id));
  const nextOrActiveSession =
    activeSession ||
    mainSessions.find((s) => !s.isCompleted) ||
    mainSessions[0] ||
    null;

  return (
    <div className="bg-white">
      {/* Hero Section with Real Fankeenna Event Venue Photo */}
      <section className="relative bg-neutral-950 overflow-hidden">
        <div className="relative min-h-[560px] lg:min-h-[660px] flex items-end">
          <img
            src={OFFICIAL_HERO_IMAGE}
            alt="Fankeenna Film Festival venue, stage, and community audience in Hargeisa"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-neutral-950/95 via-neutral-950/60 to-neutral-950/30"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-4xl"
            >
              <p className="text-sm sm:text-base font-bold text-orange-400 tracking-wide mb-3">
                December 2026 · Hargeisa, Somaliland
              </p>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[64px] font-extrabold text-white tracking-tight leading-[1.06] text-balance">
                {settings.festivalName}
              </h1>

              <p className="mt-5 text-[18px] sm:text-[20px] font-medium text-neutral-100 leading-relaxed max-w-2xl">
                Celebrating stories, creativity, and local filmmakers. Join us every Thursday in
                December 2026 for three special evenings of cinema.
              </p>

              <div className="mt-7 flex flex-col sm:flex-row sm:flex-wrap gap-3.5 sm:gap-7 text-[15px] sm:text-[16px] font-medium text-neutral-200">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-yellow-400 shrink-0" />
                  <span>Thursdays in December 2026 · {settings.defaultEventTime}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-green-400 shrink-0" />
                  <span>{settings.address}</span>
                </div>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('/vote')}
                  className="inline-flex items-center gap-2.5 px-7 py-4 rounded-xl bg-orange-500 text-white text-[16px] font-bold hover:bg-orange-600 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
                >
                  <Star className="w-5 h-5" />
                  Rate Films
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/films')}
                  className="inline-flex items-center gap-2.5 px-7 py-4 rounded-xl bg-white text-neutral-950 text-[16px] font-bold hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Explore Films
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          </div>
        </div>
        <div className="h-1.5 w-full fankeenna-ribbon" />
      </section>

      {/* Festival Quick Overview Strip */}
      <section className="border-b border-neutral-200 bg-neutral-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-sm font-bold text-neutral-600">Screening Nights</p>
              <p className="mt-1 font-display text-2xl sm:text-[28px] font-extrabold text-neutral-950 tabular-nums">
                3 Thursdays
              </p>
              <p className="text-[15px] font-medium text-neutral-600 mt-1">December 3 – 17, 2026</p>
            </div>
            <div>
              <p className="text-sm font-bold text-neutral-600">Official Selection</p>
              <p className="mt-1 font-display text-2xl sm:text-[28px] font-extrabold text-neutral-950 tabular-nums">
                9 Films Total
              </p>
              <p className="text-[15px] font-medium text-neutral-600 mt-1">Three new films each evening</p>
            </div>
            <div>
              <p className="text-sm font-bold text-neutral-600">Doors &amp; Screening</p>
              <p className="mt-1 font-display text-2xl sm:text-[28px] font-extrabold text-neutral-950 tabular-nums">
                {settings.defaultEventTime}
              </p>
              <p className="text-[15px] font-medium text-neutral-600 mt-1">Followed by audience rating</p>
            </div>
            <div>
              <p className="text-sm font-bold text-neutral-600">Community Prize Draw</p>
              <p className="mt-1 font-display text-2xl sm:text-[28px] font-extrabold text-neutral-950 tabular-nums">
                3 Weekly Winners
              </p>
              <p className="text-[15px] font-medium text-neutral-600 mt-1">Rate at least 1 film to enter</p>
            </div>
          </div>
        </div>
      </section>

      {/* Active / Upcoming Screening Section with Selective Decorative Textile Strip */}
      <section className="py-16 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative rounded-2xl overflow-hidden border border-neutral-200 p-6 sm:p-8 mb-10">
            <img
              src={TEXTILE_PATTERN_IMAGE}
              alt=""
              aria-hidden="true"
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover object-center scale-150"
            />
            <div
              className="absolute inset-0 bg-white/92 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <p className="text-sm font-bold text-orange-600 tracking-wide mb-2">
                  {activeSession ? 'Currently Active Screening' : 'Upcoming Screening'}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold text-neutral-950 tracking-tight leading-[1.12]">
                  {nextOrActiveSession ? nextOrActiveSession.title : 'December 2026 Screenings'}
                </h2>
                {nextOrActiveSession && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[17px] font-medium text-neutral-700">
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-neutral-500" />
                      {formatDisplayDate(nextOrActiveSession.date)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-2">
                      <Clock className="w-4 h-4 text-neutral-500" />
                      {nextOrActiveSession.time}
                    </span>
                    {activeSession?.votingOpen && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-green-700">Audience Voting Open</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/films')}
                  className="px-5 py-3 rounded-xl bg-white border-2 border-neutral-300 text-[15px] font-bold text-neutral-900 hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Active Films
                </button>
                {activeSession?.votingOpen && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/vote')}
                    className="px-6 py-3 rounded-xl bg-orange-500 text-white text-[15px] font-bold hover:bg-orange-600 transition-colors whitespace-nowrap shrink-0"
                  >
                    Rate Tonight&apos;s Films
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 3 Screening Posters ONLY when active session has published films (3-col desktop, swipe carousel on mobile) */}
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
                          Rate This Film
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="border border-neutral-200 rounded-2xl p-8 sm:p-14 bg-neutral-50 text-center">
              <div className="w-14 h-14 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center mx-auto mb-5 text-orange-600">
                <FilmIcon className="w-7 h-7" />
              </div>
              <h3 className="font-display text-2xl sm:text-[28px] font-bold text-neutral-950">
                {activeSession
                  ? 'Program Lineup Preparing for Release'
                  : 'Thursday Screenings Reveal Weekly'}
              </h3>
              <p className="mt-3 text-[17px] sm:text-[18px] font-medium text-neutral-700 max-w-2xl mx-auto leading-relaxed">
                {activeSession
                  ? `Three curated films for ${activeSession.title} will appear here as soon as they are published by our programming team.`
                  : 'Each Thursday evening in December features three curated films revealed right here when that screening night goes live.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/films')}
                className="mt-7 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-neutral-950 text-white text-[15px] font-bold hover:bg-neutral-800 transition-colors"
              >
                Explore Active Films
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Published Winner Announcements (Shown ONLY if admin has published at least 1 winner) */}
      {publishedWinners.length > 0 && (
        <section className="py-16 bg-neutral-50 border-t border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-sm font-bold text-green-700 tracking-wide mb-2">
                  Official Audience Draw
                </p>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-extrabold text-neutral-950">
                  Winner Announcements
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/winners')}
                className="text-[16px] font-bold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1.5"
              >
                View All Published Winners
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-6">
              {publishedWinners.slice(-1).map((winner) => (
                <WinnerSpotlight key={winner.id} winner={winner} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* About Section with Decorative Textile Frame around Introduction */}
      <section className="py-16 sm:py-24 bg-white border-t border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 relative rounded-3xl overflow-hidden p-4 sm:p-5 border border-neutral-200">
              <img
                src={TEXTILE_PATTERN_IMAGE}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover object-center scale-150"
              />
              <div className="relative z-10 rounded-2xl bg-white/95 backdrop-blur-sm p-6 sm:p-8 shadow-sm">
                <p className="text-sm font-bold text-red-600 tracking-wide mb-2">
                  About {settings.organization}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-neutral-950 tracking-tight leading-[1.12] text-balance">
                  {settings.tagline}
                </h2>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6 text-[17px] sm:text-[18px] font-medium text-neutral-700 leading-relaxed">
              <p>
                Hosted at our open-air community courtyard in Hargeisa, the Fankeenna Film Festival
                brings together filmmakers, storytellers, artists, and over 130 neighbors each
                Thursday night in December 2026 to celebrate independent cinema and creative dialogue.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6 border-t border-neutral-200">
                <div>
                  <div className="flex items-center gap-2.5 text-neutral-950 font-bold text-[18px] mb-2">
                    <FilmIcon className="w-5 h-5 text-orange-500" />
                    <span>One Evening, Three Voices</span>
                  </div>
                  <p className="text-[17px] font-medium text-neutral-700 leading-relaxed">
                    Each Thursday highlights three carefully selected films, giving every story space
                    to be watched, discussed, and appreciated by the audience.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2.5 text-neutral-950 font-bold text-[18px] mb-2">
                    <Users className="w-5 h-5 text-green-600" />
                    <span>Community Participation</span>
                  </div>
                  <p className="text-[17px] font-medium text-neutral-700 leading-relaxed">
                    Attendees can scan the event QR code or tap Rate Films to rate the evening&apos;s
                    films anonymously and receive a ticket code for that Thursday&apos;s fair community
                    winner draw.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
