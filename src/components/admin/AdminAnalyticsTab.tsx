import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, Star, TrendingDown, TrendingUp, Trophy } from 'lucide-react';
import {
  type Film,
  getFilmPosterUrl,
  getRatingVoterKey,
  getSessionShortLabel,
  isMainSession,
  isTestDaySession,
  type RatingRecord,
  type ScreeningSession,
  type SessionId,
  type TicketRecord,
} from '../../types/festival';
import { ReliablePosterImage } from '../shared/ReliablePosterImage';

interface AdminAnalyticsTabProps {
  sessions: ScreeningSession[];
  films: Film[];
  ratings: RatingRecord[];
  tickets?: TicketRecord[];
}

interface FilmStat {
  film: Film;
  sessionNumber: number;
  votes: number;
  totalStars: number;
  averageRating: number;
  stars1: number;
  stars2: number;
  stars3: number;
  stars4: number;
  stars5: number;
}

function compareFilmStats(a: FilmStat, b: FilmStat): number {
  if (a.votes === 0 && b.votes === 0) {
    return a.sessionNumber - b.sessionNumber || a.film.slotNumber - b.film.slotNumber;
  }
  if (a.votes === 0) return 1;
  if (b.votes === 0) return -1;
  if (b.averageRating !== a.averageRating) {
    return b.averageRating - a.averageRating;
  }
  if (b.votes !== a.votes) {
    return b.votes - a.votes;
  }
  return b.totalStars - a.totalStars;
}

const AnalyticsPosterThumb: React.FC<{
  src?: string | null;
  title: string;
  className?: string;
}> = ({ src, title, className = 'w-full h-full object-contain' }) => (
  <ReliablePosterImage
    src={src}
    alt={title}
    title={title}
    compact
    loading="lazy"
    className={className}
  />
);

export const AdminAnalyticsTab: React.FC<AdminAnalyticsTabProps> = ({
  sessions,
  films,
  ratings,
  tickets = [],
}) => {
  const [scope, setScope] = useState<'overall' | SessionId>('overall');

  const mainSessions = useMemo(
    () => sessions.filter((s) => isMainSession(s.id)),
    [sessions]
  );

  const mainFilms = useMemo(
    () => films.filter((f) => isMainSession(f.sessionId)),
    [films]
  );

  const mainRatings = useMemo(
    () => ratings.filter((r) => isMainSession(r.sessionId)),
    [ratings]
  );

  const mainTickets = useMemo(
    () => tickets.filter((t) => isMainSession(t.sessionId)),
    [tickets]
  );

  const allFilmStats = useMemo<FilmStat[]>(() => {
    return films.map((film) => {
      const filmRatings = ratings.filter((r) => r.filmId === film.id);
      const votes = filmRatings.length;
      const totalStars = filmRatings.reduce((acc, r) => acc + r.score, 0);
      const averageRating = votes > 0 ? totalStars / votes : 0;
      const sessionNum =
        sessions.find((s) => s.id === film.sessionId)?.sessionNumber || 1;

      return {
        film,
        sessionNumber: sessionNum,
        votes,
        totalStars,
        averageRating,
        stars1: filmRatings.filter((r) => r.score === 1).length,
        stars2: filmRatings.filter((r) => r.score === 2).length,
        stars3: filmRatings.filter((r) => r.score === 3).length,
        stars4: filmRatings.filter((r) => r.score === 4).length,
        stars5: filmRatings.filter((r) => r.score === 5).length,
      };
    });
  }, [films, ratings, sessions]);

  const mainFilmStats = useMemo(
    () => allFilmStats.filter((s) => isMainSession(s.film.sessionId)),
    [allFilmStats]
  );

  const scopedFilmStats = useMemo(() => {
    const list =
      scope === 'overall'
        ? mainFilmStats
        : allFilmStats.filter((s) => s.film.sessionId === scope);
    return [...list].sort(compareFilmStats);
  }, [allFilmStats, mainFilmStats, scope]);

  const overallTopThree = useMemo(() => {
    return [...mainFilmStats].filter((s) => s.votes > 0).sort(compareFilmStats).slice(0, 3);
  }, [mainFilmStats]);

  const topFilmBySession = useMemo(() => {
    return mainSessions.map((session) => {
      const sessionFilms = mainFilmStats
        .filter((s) => s.film.sessionId === session.id && s.votes > 0)
        .sort(compareFilmStats);
      return {
        session,
        topFilm: sessionFilms.length > 0 ? sessionFilms[0] : null,
      };
    });
  }, [mainSessions, mainFilmStats]);

  const votedFilms = scopedFilmStats.filter((s) => s.votes > 0);
  const highestRated = votedFilms.length > 0 ? votedFilms[0] : null;
  const lowestRated =
    votedFilms.length > 0 ? votedFilms[votedFilms.length - 1] : null;

  const thursdayComparisonData = useMemo(() => {
    return mainSessions.map((s) => {
      const sRatings = mainRatings.filter((r) => r.sessionId === s.id);
      const uniqueParticipants = new Set(sRatings.map((r) => getRatingVoterKey(r))).size;
      const avg =
        sRatings.length > 0
          ? Number(
              (sRatings.reduce((acc, r) => acc + r.score, 0) / sRatings.length).toFixed(2)
            )
          : 0;
      return {
        name: `Thu ${s.sessionNumber}`,
        votes: sRatings.length,
        participants: uniqueParticipants,
        average: avg,
      };
    });
  }, [mainSessions, mainRatings]);

  const filmChartData = useMemo(() => {
    return scopedFilmStats.map((s) => ({
      name: s.film.title.length > 18 ? `${s.film.title.slice(0, 16)}…` : s.film.title,
      average: Number(s.averageRating.toFixed(2)),
      votes: s.votes,
      '1★': s.stars1,
      '2★': s.stars2,
      '3★': s.stars3,
      '4★': s.stars4,
      '5★': s.stars5,
    }));
  }, [scopedFilmStats]);

  const scopedRatings = useMemo(
    () => (scope === 'overall' ? mainRatings : ratings.filter((r) => r.sessionId === scope)),
    [mainRatings, ratings, scope]
  );

  const scopedRatingsCount = scopedRatings.length;

  const scopedVotersCount = useMemo(() => {
    return new Set(scopedRatings.map((r) => getRatingVoterKey(r))).size;
  }, [scopedRatings]);

  const scopedTicketsCount = useMemo(() => {
    return scope === 'overall'
      ? mainTickets.length
      : tickets.filter((t) => t.sessionId === scope).length;
  }, [mainTickets, tickets, scope]);

  const displayedTopSessions =
    scope === 'overall'
      ? topFilmBySession
      : isTestDaySession(scope)
      ? sessions
          .filter((s) => isTestDaySession(s.id))
          .map((session) => {
            const sessionFilms = allFilmStats
              .filter((s) => s.film.sessionId === session.id && s.votes > 0)
              .sort(compareFilmStats);
            return {
              session,
              topFilm: sessionFilms.length > 0 ? sessionFilms[0] : null,
            };
          })
      : topFilmBySession.filter((entry) => entry.session.id === scope);

  const placeLabels = ['1st Place', '2nd Place', '3rd Place'];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-neutral-950">
          Private Rating Analytics
        </h2>
        <p className="text-sm text-neutral-600 mt-1">
          Confidential administrator-only film rankings, star distributions, and participation
          telemetry. Public visitors never see these figures.
        </p>
      </div>

      {/* Scope Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-neutral-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setScope('overall')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            scope === 'overall'
              ? 'bg-white text-neutral-950 shadow-sm'
              : 'text-neutral-600 hover:text-neutral-950'
          }`}
        >
          Overall Festival
        </button>
        {sessions.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScope(s.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              scope === s.id
                ? 'bg-white text-neutral-950 shadow-sm'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            {isTestDaySession(s.id) ? 'Test Day (Isolated)' : `Thursday ${s.sessionNumber}`}
          </button>
        ))}
      </div>

      {/* Highlighted Top Film Card(s) per Thursday Session */}
      <div className="space-y-3">
        <h3 className="font-display text-base font-bold text-neutral-950">
          {scope === 'overall' ? 'Top Film by Thursday Session' : 'Session Top Film'}
        </h3>
        <div
          className={`grid gap-4 ${
            displayedTopSessions.length === 1
              ? 'grid-cols-1 max-w-xl'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {displayedTopSessions.map(({ session, topFilm }) => (
            <div
              key={session.id}
              className={`rounded-2xl border p-4 bg-white flex flex-col gap-3 ${
                topFilm ? 'border-orange-300 bg-orange-50/30' : 'border-neutral-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-700">
                  {getSessionShortLabel(session)}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-orange-700 bg-orange-100 px-2 py-0.5 rounded">
                  Top film
                </span>
              </div>

              {topFilm ? (
                <div className="flex items-center gap-3.5">
                  <div className="w-16 aspect-[2/3] rounded-lg bg-[#FBF6EC] border border-[#E8DEC8] overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                    <AnalyticsPosterThumb
                      src={getFilmPosterUrl(topFilm.film)}
                      title={topFilm.film.title}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-neutral-950 text-base leading-snug line-clamp-2">
                      {topFilm.film.title}
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1 text-sm font-bold text-neutral-950 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-500" />
                      {topFilm.averageRating.toFixed(2)} / 5.00
                    </p>
                    <p className="text-xs text-neutral-600 tabular-nums mt-0.5">
                      {topFilm.votes} {topFilm.votes === 1 ? 'rating' : 'ratings'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-sm text-neutral-400 font-medium">
                  No ratings yet
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Overall Top 3 Films Across All Thursdays */}
      <div className="border border-neutral-200 rounded-2xl p-5 sm:p-6 bg-white space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-orange-500" />
          <h3 className="font-display text-base font-bold text-neutral-950">
            Overall Top 3 Films Across All Thursdays
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((index) => {
            const entry = overallTopThree[index] || null;
            return (
              <div
                key={index}
                className={`rounded-xl border p-4 flex items-center gap-3.5 ${
                  index === 0 && entry
                    ? 'border-yellow-400 bg-yellow-50/40'
                    : 'border-neutral-200 bg-neutral-50/50'
                }`}
              >
                <div className="w-16 aspect-[2/3] rounded-lg bg-[#FBF6EC] border border-[#E8DEC8] overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                  <AnalyticsPosterThumb
                    src={getFilmPosterUrl(entry?.film)}
                    title={entry?.film.title || 'Film poster'}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
                    {placeLabels[index]}
                  </p>
                  {entry ? (
                    <>
                      <p className="font-display font-bold text-neutral-950 text-base truncate mt-0.5">
                        {entry.film.title}
                      </p>
                      <p className="text-xs text-neutral-500">Thursday {entry.sessionNumber}</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-neutral-950 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-500" />
                        {entry.averageRating.toFixed(2)} / 5.00
                      </p>
                      <p className="text-xs text-neutral-600 tabular-nums">
                        {entry.votes} {entry.votes === 1 ? 'rating' : 'ratings'} · Total{' '}
                        {entry.totalStars} pts
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-neutral-400">No ratings yet</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-neutral-200 rounded-xl p-5 bg-white">
          <p className="text-xs font-medium text-neutral-500">Valid Ratings</p>
          <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
            {scopedRatingsCount}
          </p>
          <p className="text-xs text-neutral-500 mt-1 tabular-nums">
            {scopedVotersCount} unique voters · {scopedTicketsCount} tickets issued
          </p>
        </div>

        <div className="border border-neutral-200 rounded-xl p-5 bg-white">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-neutral-500">Highest-Rated Film</p>
            <TrendingUp className="w-4 h-4 text-green-600" />
          </div>
          {highestRated ? (
            <>
              <p className="mt-1 font-display text-lg font-bold text-neutral-950 truncate">
                {highestRated.film.title}
              </p>
              <p className="text-xs text-green-700 font-semibold mt-1 tabular-nums">
                {highestRated.averageRating.toFixed(2)} / 5.00 ({highestRated.votes}{' '}
                {highestRated.votes === 1 ? 'rating' : 'ratings'})
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-neutral-400">No ratings yet</p>
          )}
        </div>

        <div className="border border-neutral-200 rounded-xl p-5 bg-white">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-neutral-500">Lowest-Rated Film</p>
            <TrendingDown className="w-4 h-4 text-red-600" />
          </div>
          {lowestRated ? (
            <>
              <p className="mt-1 font-display text-lg font-bold text-neutral-950 truncate">
                {lowestRated.film.title}
              </p>
              <p className="text-xs text-red-700 font-semibold mt-1 tabular-nums">
                {lowestRated.averageRating.toFixed(2)} / 5.00 ({lowestRated.votes}{' '}
                {lowestRated.votes === 1 ? 'rating' : 'ratings'})
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-neutral-400">No ratings yet</p>
          )}
        </div>

        <div className="border border-neutral-200 rounded-xl p-5 bg-white">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-neutral-500">Films Ranked</p>
            <Award className="w-4 h-4 text-orange-500" />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
            {scopedFilmStats.length}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            Avg rating, then rating count, then total score
          </p>
        </div>
      </div>

      {/* Recharts Visualizations */}
      {scopedFilmStats.length === 0 ? (
        <div className="border border-neutral-200 rounded-2xl p-12 bg-white text-center">
          <BarChart3 className="w-8 h-8 text-neutral-400 mx-auto mb-3" />
          <p className="font-display text-lg font-bold text-neutral-900">
            No Film Data Available
          </p>
          <p className="text-sm text-neutral-500 mt-1">
            Add films and collect anonymous audience ratings to populate charts and rankings.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Film Average Comparison Chart */}
            <div className="border border-neutral-200 rounded-2xl p-6 bg-white">
              <h3 className="font-display text-base font-bold text-neutral-950 mb-1">
                Film Average Rating Comparison
              </h3>
              <p className="text-xs text-neutral-500 mb-5">
                Average Rating = Total Stars / Number of Valid Ratings (1.00–5.00)
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filmChartData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} />
                    <YAxis domain={[0, 5]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="average" name="Avg Stars" fill="#f97316" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Star Distribution Chart */}
            <div className="border border-neutral-200 rounded-2xl p-6 bg-white">
              <h3 className="font-display text-base font-bold text-neutral-950 mb-1">
                Star Distribution Breakdown
              </h3>
              <p className="text-xs text-neutral-500 mb-5">
                Vote counts across 1-star through 5-star selections per film
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filmChartData} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="5★" stackId="stars" fill="#16a34a" />
                    <Bar dataKey="4★" stackId="stars" fill="#22c55e" />
                    <Bar dataKey="3★" stackId="stars" fill="#eab308" />
                    <Bar dataKey="2★" stackId="stars" fill="#f97316" />
                    <Bar dataKey="1★" stackId="stars" fill="#dc2626" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Thursday-by-Thursday Comparison */}
          <div className="border border-neutral-200 rounded-2xl p-6 bg-white">
            <h3 className="font-display text-base font-bold text-neutral-950 mb-1">
              Thursday-by-Thursday Participation &amp; Votes
            </h3>
            <p className="text-xs text-neutral-500 mb-5">
              Comparing total ratings submitted and eligible participating attendees across all 3 Thursdays
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={thursdayComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="votes" name="Total Ratings" fill="#f97316" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="participants" name="Unique Voters" fill="#16a34a" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Ranking & Star Distribution Table */}
          <div className="border border-neutral-200 rounded-2xl bg-white overflow-hidden">
            <div className="p-5 border-b border-neutral-200">
              <h3 className="font-display text-base font-bold text-neutral-950">
                Film Rankings &amp; Star Counts
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-600">
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-4">Film</th>
                    <th className="py-3 px-4">Session</th>
                    <th className="py-3 px-4 text-right">Avg Rating</th>
                    <th className="py-3 px-4 text-right">Ratings</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">1★</th>
                    <th className="py-3 px-4 text-right">2★</th>
                    <th className="py-3 px-4 text-right">3★</th>
                    <th className="py-3 px-4 text-right">4★</th>
                    <th className="py-3 px-4 text-right">5★</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 tabular-nums">
                  {scopedFilmStats.map((item, idx) => (
                    <tr key={item.film.id} className="hover:bg-neutral-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-11 rounded bg-[#FBF6EC] overflow-hidden flex items-center justify-center shrink-0">
                            <AnalyticsPosterThumb
                              src={getFilmPosterUrl(item.film)}
                              title={item.film.title}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div>
                            <p className="font-semibold text-neutral-950">{item.film.title}</p>
                            <p className="text-xs text-neutral-500">{item.film.genre}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-neutral-600">
                        {isTestDaySession(item.film.sessionId)
                          ? 'Test Day'
                          : `Thursday ${item.sessionNumber}`}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-neutral-950">
                        {item.votes > 0 ? (
                          <span className="inline-flex items-center gap-1 justify-end">
                            <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-500" />
                            {item.averageRating.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-neutral-400">
                            No ratings yet
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-medium">{item.votes}</td>
                      <td className="py-3 px-4 text-right text-neutral-600">{item.totalStars}</td>
                      <td className="py-3 px-4 text-right text-neutral-600">{item.stars1}</td>
                      <td className="py-3 px-4 text-right text-neutral-600">{item.stars2}</td>
                      <td className="py-3 px-4 text-right text-neutral-600">{item.stars3}</td>
                      <td className="py-3 px-4 text-right text-neutral-600">{item.stars4}</td>
                      <td className="py-3 px-4 text-right text-neutral-600">{item.stars5}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
