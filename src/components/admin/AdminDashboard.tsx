import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  Award,
  BarChart3,
  Calendar,
  ExternalLink,
  Film as FilmIcon,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  activateSession,
  type AdminDashboardBundle,
  bootstrapFestivalDataIfMissing,
  fetchAllAdminData,
} from '../../lib/festivalService';
import {
  type AutoOpenSessionMap,
  getAutoOpenSessionMap,
  getRatingVoterKey,
  isMainSession,
  isSessionScheduledTimeReached,
  isTestDaySession,
  OFFICIAL_LOGO_IMAGE,
  setAutoOpenForSession,
  type SessionId,
} from '../../types/festival';
import { AdminAnalyticsTab } from './AdminAnalyticsTab';
import { AdminFilmsTab } from './AdminFilmsTab';
import { AdminScreeningsTab } from './AdminScreeningsTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminWinnersTab } from './AdminWinnersTab';

type AdminTab =
  | 'overview'
  | 'screenings'
  | 'films'
  | 'analytics'
  | 'winners'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  user: User;
  onNavigatePublic: () => void;
  onOpenProjector: (sessionId: SessionId) => void;
}

const ADMIN_TAB_STORAGE_KEY = 'fankeenna_admin_tab';

const ADMIN_NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'screenings', label: 'Screenings', icon: <Calendar className="w-4 h-4" /> },
  { id: 'films', label: 'Films', icon: <FilmIcon className="w-4 h-4" /> },
  { id: 'analytics', label: 'Rating Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'winners', label: 'Winners & Draw', icon: <Award className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'audit', label: 'Audit Log', icon: <History className="w-4 h-4" /> },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  onNavigatePublic,
  onOpenProjector,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    const saved = sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY);
    if (
      saved === 'overview' ||
      saved === 'screenings' ||
      saved === 'films' ||
      saved === 'analytics' ||
      saved === 'winners' ||
      saved === 'settings' ||
      saved === 'audit'
    ) {
      return saved;
    }
    return 'overview';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bundle, setBundle] = useState<AdminDashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autoOpenMap, setAutoOpenMap] = useState<AutoOpenSessionMap>(() =>
    getAutoOpenSessionMap()
  );
  const autoActivatingRef = useRef(false);
  const bootstrappedRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoadError(null);
    try {
      if (!bootstrappedRef.current) {
        await bootstrapFestivalDataIfMissing(user);
        bootstrappedRef.current = true;
      }
      const data = await fetchAllAdminData();
      setBundle(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggleAutoOpen = useCallback((sessionId: SessionId, enabled: boolean) => {
    const next = setAutoOpenForSession(sessionId, enabled);
    setAutoOpenMap(next);
  }, []);

  // Automatically activate and open voting when a session's scheduled EAT date/time arrives (checked every 30s)
  useEffect(() => {
    if (!bundle) return;

    const checkAndAutoActivate = async () => {
      if (autoActivatingRef.current) return;
      const dueSession = bundle.sessions.find(
        (s) =>
          (isTestDaySession(s.id) ? autoOpenMap[s.id] === true : autoOpenMap[s.id] !== false) &&
          !s.isCompleted &&
          !s.hasStartedVoting &&
          (!s.isActive || !s.votingOpen) &&
          isSessionScheduledTimeReached(s)
      );
      if (!dueSession) return;

      autoActivatingRef.current = true;
      try {
        await activateSession(dueSession.id, bundle.sessions, bundle.films, user);
        await loadData();
      } catch {
        // Keep console responsive if an auto-activation write fails transiently
      } finally {
        autoActivatingRef.current = false;
      }
    };

    void checkAndAutoActivate();
    const intervalId = window.setInterval(() => {
      void checkAndAutoActivate();
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, [bundle, autoOpenMap, user, loadData]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    void loadData();
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const navItems = ADMIN_NAV_ITEMS;

  const activeSession = useMemo(
    () => bundle?.sessions.find((s) => s.isActive) || null,
    [bundle]
  );

  const mainSessions = useMemo(
    () => bundle?.sessions.filter((s) => isMainSession(s.id)) || [],
    [bundle]
  );

  const mainFilms = useMemo(
    () => bundle?.films.filter((f) => isMainSession(f.sessionId)) || [],
    [bundle]
  );

  const mainRatings = useMemo(
    () => bundle?.ratings.filter((r) => isMainSession(r.sessionId)) || [],
    [bundle]
  );

  const mainTickets = useMemo(
    () => bundle?.tickets.filter((t) => isMainSession(t.sessionId)) || [],
    [bundle]
  );

  const mainWinners = useMemo(
    () => bundle?.winners.filter((w) => isMainSession(w.sessionId)) || [],
    [bundle]
  );

  const completedSessionsCount = useMemo(
    () => mainSessions.filter((s) => s.isCompleted).length,
    [mainSessions]
  );

  const activeSessionEligibleCount = useMemo(() => {
    if (!bundle || !activeSession) return 0;
    const set = new Set(
      bundle.ratings
        .filter((r) => r.sessionId === activeSession.id)
        .map((r) => getRatingVoterKey(r))
    );
    return set.size;
  }, [bundle, activeSession]);

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-neutral-200">
        <div className="h-1.5 w-full fankeenna-ribbon" />
        <div className="p-5 border-b border-neutral-100">
          <img
            src={OFFICIAL_LOGO_IMAGE}
            alt="Fankeenna Film Fest logo"
            referrerPolicy="no-referrer"
            className="h-10 lg:h-12 w-auto max-w-full object-contain rounded-lg mb-2"
          />
          <p className="text-xs font-semibold text-neutral-500">Admin Console</p>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Admin Navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200 space-y-2">
          <div className="px-2 py-1">
            <p className="text-xs font-semibold text-neutral-900 truncate">
              {user.displayName || 'Administrator'}
            </p>
            <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onNavigatePublic}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Public Site
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Admin Header */}
        <header className="bg-white border-b border-neutral-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((p) => !p)}
              className="lg:hidden p-2 rounded-lg text-neutral-700 hover:bg-neutral-100"
              aria-label="Toggle admin menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="text-sm text-neutral-500 flex items-center gap-2">
              <span className="font-semibold text-neutral-900">Fankeenna Admin</span>
              <span aria-hidden="true">/</span>
              <span className="capitalize">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </header>

        {/* Mobile Admin Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-neutral-200 p-4 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                  activeTab === item.id
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
            <div className="pt-3 mt-2 border-t border-neutral-100 flex items-center justify-between">
              <button
                type="button"
                onClick={onNavigatePublic}
                className="text-xs font-semibold text-neutral-700"
              >
                View Public Site
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-xs font-semibold text-red-700"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Tab Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="py-16 text-center text-sm text-neutral-500">
              Loading Fankeenna festival console...
            </div>
          ) : loadError ? (
            <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm">
              <p className="font-semibold">Unable to load dashboard data</p>
              <p className="mt-1 text-xs">{loadError}</p>
            </div>
          ) : bundle ? (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-8">
                  <div>
                    <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
                      Festival Command Overview
                    </h1>
                    <p className="text-[16px] font-medium text-neutral-700 mt-1.5">
                      Live operational summary across all three Thursday screenings in December 2026.
                    </p>
                  </div>

                  {/* Overview Metrics */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Anonymous Tickets</p>
                      <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
                        {mainTickets.length}
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Total Valid Ratings</p>
                      <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
                        {mainRatings.length}
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Total Films Uploaded</p>
                      <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
                        {mainFilms.length} / 9
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Active Screening</p>
                      <p className="mt-1 font-display text-xl font-bold text-orange-600 truncate">
                        {activeSession
                          ? isTestDaySession(activeSession.id)
                            ? 'Test Day (Nov 30)'
                            : `Thursday ${activeSession.sessionNumber}`
                          : 'None Active'}
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Completed Sessions</p>
                      <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
                        {completedSessionsCount} / 3
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">
                        Active Session Voters
                      </p>
                      <p className="mt-1 font-display text-3xl font-bold text-green-700 tabular-nums">
                        {activeSessionEligibleCount}
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Winners Selected</p>
                      <p className="mt-1 font-display text-3xl font-bold text-neutral-950 tabular-nums">
                        {mainWinners.length} / 3
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-xl p-5 bg-white">
                      <p className="text-xs font-medium text-neutral-500">Festival Status</p>
                      <p className="mt-1 font-display text-xl font-bold text-neutral-950 capitalize">
                        {bundle.settings.festivalStatus}
                      </p>
                    </div>
                  </div>

                  {/* Quick Navigation Actions */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <button
                      type="button"
                      onClick={() => selectTab('screenings')}
                      className="text-left border border-neutral-200 rounded-xl p-5 bg-white hover:border-orange-400 transition-colors"
                    >
                      <p className="font-display font-bold text-neutral-950">
                        Manage Screenings &amp; QR Voting
                      </p>
                      <p className="text-xs text-neutral-600 mt-1">
                        Activate Thursday screenings, open voting, and project the public QR link.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('films')}
                      className="text-left border border-neutral-200 rounded-xl p-5 bg-white hover:border-orange-400 transition-colors"
                    >
                      <p className="font-display font-bold text-neutral-950">
                        Upload Films &amp; Posters
                      </p>
                      <p className="text-xs text-neutral-600 mt-1">
                        Assign up to 3 films per Thursday with posters and descriptions.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('winners')}
                      className="text-left border border-neutral-200 rounded-xl p-5 bg-white hover:border-orange-400 transition-colors"
                    >
                      <p className="font-display font-bold text-neutral-950">
                        Draw Session Winner
                      </p>
                      <p className="text-xs text-neutral-600 mt-1">
                        Run secure random ticket winner selection after voting closes.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'screenings' && (
                <AdminScreeningsTab
                  sessions={bundle.sessions}
                  films={bundle.films}
                  ratings={bundle.ratings}
                  tickets={bundle.tickets}
                  winners={bundle.winners}
                  sessionCounters={bundle.sessionCounters}
                  autoOpenMap={autoOpenMap}
                  onToggleAutoOpen={handleToggleAutoOpen}
                  actor={user}
                  onRefresh={loadData}
                  onOpenProjector={onOpenProjector}
                />
              )}

              {activeTab === 'films' && (
                <AdminFilmsTab
                  sessions={bundle.sessions}
                  films={bundle.films}
                  actor={user}
                  onRefresh={loadData}
                />
              )}

              {activeTab === 'analytics' && (
                <AdminAnalyticsTab
                  sessions={bundle.sessions}
                  films={bundle.films}
                  ratings={bundle.ratings}
                  tickets={bundle.tickets}
                />
              )}

              {activeTab === 'winners' && (
                <AdminWinnersTab
                  sessions={bundle.sessions}
                  tickets={bundle.tickets}
                  ratings={bundle.ratings}
                  winners={bundle.winners}
                  actor={user}
                  onRefresh={loadData}
                />
              )}

              {activeTab === 'settings' && (
                <AdminSettingsTab
                  settings={bundle.settings}
                  admins={bundle.admins}
                  actor={user}
                  onRefresh={loadData}
                />
              )}

              {activeTab === 'audit' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-neutral-950">
                      Administrative Audit Log
                    </h2>
                    <p className="text-sm text-neutral-600 mt-1">
                      Immutable log of session activations, voting state changes, winner draws,
                      and settings updates.
                    </p>
                  </div>

                  <div className="border border-neutral-200 rounded-2xl bg-white overflow-hidden">
                    {bundle.auditLogs.length === 0 ? (
                      <div className="p-8 text-center text-sm text-neutral-500">
                        No audit entries recorded yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-600">
                              <th className="py-3 px-4">Action</th>
                              <th className="py-3 px-4">Administrator</th>
                              <th className="py-3 px-4">Target</th>
                              <th className="py-3 px-4">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100 text-xs">
                            {bundle.auditLogs.map((log) => (
                              <tr key={log.id}>
                                <td className="py-3 px-4 font-mono font-semibold text-neutral-900">
                                  {log.action}
                                </td>
                                <td className="py-3 px-4 text-neutral-700">{log.actorEmail}</td>
                                <td className="py-3 px-4 font-mono text-neutral-500">
                                  {log.targetType}/{log.targetId}
                                </td>
                                <td className="py-3 px-4 text-neutral-700">{log.details}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
};
