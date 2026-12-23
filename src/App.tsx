import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminLoginPage } from './components/admin/AdminLoginPage';
import { AdminProjectorPage } from './components/admin/AdminProjectorPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FilmsPage } from './components/public/FilmsPage';
import { HomePage } from './components/public/HomePage';
import { PublicFooter } from './components/public/PublicFooter';
import { PublicNavbar } from './components/public/PublicNavbar';
import { VotePage } from './components/public/VotePage';
import { WinnersPage } from './components/public/WinnersPage';
import { auth } from './lib/firebase';
import {
  checkAdminAccess,
  ensureAnonymousUser,
  fetchActiveSessionFilms,
  fetchFestivalSettings,
  fetchPublishedWinners,
  fetchScreeningSessions,
} from './lib/festivalService';
import {
  DEFAULT_FESTIVAL_SETTINGS,
  DEFAULT_SCREENING_SESSIONS,
  resolveEffectiveActiveSession,
  type FestivalSettings,
  type Film,
  type ScreeningSession,
  type WinnerRecord,
} from './types/festival';

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean;
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );

  // Firebase Auth state (only needed for admin routes, kept out of public UI)
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Public festival state
  const [settings, setSettings] = useState<FestivalSettings>(DEFAULT_FESTIVAL_SETTINGS);
  const [sessions, setSessions] = useState<ScreeningSession[]>(DEFAULT_SCREENING_SESSIONS);
  const [activeFilms, setActiveFilms] = useState<Film[]>([]);
  const [publishedWinners, setPublishedWinners] = useState<WinnerRecord[]>([]);
  const [publicLoading, setPublicLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const publicLoadedAtRef = useRef<number>(0);
  const loadedFilmsSessionIdRef = useRef<string | null>(null);
  const loadingPublicPromiseRef = useRef<Promise<void> | null>(null);

  const navigate = useCallback((to: string) => {
    const target = normalizePath(to);
    if (target !== normalizePath(window.location.pathname)) {
      window.history.pushState({}, '', target);
    }
    setPathname(target);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const authorized = await checkAdminAccess(currentUser);
        setIsAdmin(authorized);
      } else {
        setIsAdmin(false);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const loadPublicData = useCallback(async (background = false) => {
    if (loadingPublicPromiseRef.current) {
      return loadingPublicPromiseRef.current;
    }
    if (!background) {
      setPublicLoading(true);
    }

    const task = (async () => {
      try {
        const [loadedSettings, loadedSessions, loadedWinners] = await Promise.all([
          fetchFestivalSettings(),
          fetchScreeningSessions(),
          fetchPublishedWinners().catch(() => [] as WinnerRecord[]),
        ]);
        setSettings(loadedSettings);
        setSessions(loadedSessions);
        setPublishedWinners(loadedWinners);

        const active = resolveEffectiveActiveSession(loadedSessions, Date.now());
        if (active) {
          const films = await fetchActiveSessionFilms(active.id).catch(() => [] as Film[]);
          loadedFilmsSessionIdRef.current = active.id;
          setActiveFilms(films);
        } else {
          loadedFilmsSessionIdRef.current = null;
          setActiveFilms([]);
        }
        publicLoadedAtRef.current = Date.now();
      } finally {
        setPublicLoading(false);
        loadingPublicPromiseRef.current = null;
      }
    })();

    loadingPublicPromiseRef.current = task;
    return task;
  }, []);

  const ADMIN_BASE_PATH = '/fankeenna-control-ekran';
  const ADMIN_DASHBOARD_PATH = `${ADMIN_BASE_PATH}/dashboard`;
  const ADMIN_LOGIN_PATH = `${ADMIN_BASE_PATH}/login`;
  const ADMIN_PROJECTOR_PREFIX = `${ADMIN_BASE_PATH}/projector/`;

  const isAdminRoute =
    pathname === ADMIN_BASE_PATH || pathname.startsWith(`${ADMIN_BASE_PATH}/`);
  const isProjectorRoute = pathname.startsWith(ADMIN_PROJECTOR_PREFIX);
  const projectorSessionId = isProjectorRoute
    ? pathname.slice(ADMIN_PROJECTOR_PREFIX.length)
    : '';

  useEffect(() => {
    if (isAdminRoute) {
      publicLoadedAtRef.current = 0;
      return;
    }
    const elapsed = Date.now() - publicLoadedAtRef.current;
    if (publicLoadedAtRef.current === 0) {
      void loadPublicData(false);
    } else if ((pathname === '/films' || pathname === '/vote' || pathname === '/rate') && elapsed > 5000) {
      // Quietly refresh active session and film posters when visiting /films or /vote
      void loadPublicData(true);
    }
  }, [isAdminRoute, pathname, loadPublicData]);

  // Enforce route protection for admin dashboard & projector view, and block legacy /admin paths
  useEffect(() => {
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      navigate('/');
    } else if (pathname === ADMIN_BASE_PATH) {
      navigate(ADMIN_DASHBOARD_PATH);
    } else if (
      (pathname === ADMIN_DASHBOARD_PATH || isProjectorRoute) &&
      !authLoading &&
      (!user || !isAdmin)
    ) {
      navigate(ADMIN_LOGIN_PATH);
    } else if (pathname === ADMIN_LOGIN_PATH && !authLoading && user && isAdmin) {
      navigate(ADMIN_DASHBOARD_PATH);
    }
  }, [
    pathname,
    authLoading,
    user,
    isAdmin,
    isProjectorRoute,
    navigate,
    ADMIN_BASE_PATH,
    ADMIN_DASHBOARD_PATH,
    ADMIN_LOGIN_PATH,
  ]);

  const activeSession = useMemo(
    () => resolveEffectiveActiveSession(sessions, nowMs),
    [sessions, nowMs]
  );
  const effectiveActiveSessionId = activeSession?.id || null;

  // Check scheduled time once every 30 seconds on public routes, only updating state when effective session changes
  useEffect(() => {
    if (isAdminRoute) return;
    const intervalId = window.setInterval(() => {
      const checkTime = Date.now();
      const next = resolveEffectiveActiveSession(sessions, checkTime);
      if (
        next?.id !== activeSession?.id ||
        Boolean(next?.votingOpen) !== Boolean(activeSession?.votingOpen)
      ) {
        setNowMs(checkTime);
      }
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, [isAdminRoute, sessions, activeSession?.id, activeSession?.votingOpen]);

  // Load films ONLY when a scheduled session transitions into active state (not duplicating initial load)
  useEffect(() => {
    if (
      isAdminRoute ||
      !effectiveActiveSessionId ||
      loadedFilmsSessionIdRef.current === effectiveActiveSessionId
    ) {
      return;
    }
    let cancelled = false;
    void fetchActiveSessionFilms(effectiveActiveSessionId)
      .then((films) => {
        if (!cancelled) {
          loadedFilmsSessionIdRef.current = effectiveActiveSessionId;
          setActiveFilms(films);
        }
      })
      .catch(() => {
        // Keep previously loaded films if transient error occurs
      });
    return () => {
      cancelled = true;
    };
  }, [isAdminRoute, effectiveActiveSessionId]);

  // Silently sign in public visitors anonymously when an active session has voting open
  useEffect(() => {
    if (
      !isAdminRoute &&
      !authLoading &&
      !user &&
      activeSession?.isActive &&
      activeSession?.votingOpen
    ) {
      void ensureAnonymousUser().catch(() => {
        // Handled cleanly inside VotePage if needed
      });
    }
  }, [isAdminRoute, authLoading, user, activeSession?.isActive, activeSession?.votingOpen]);

  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        pathname === ADMIN_DASHBOARD_PATH || isProjectorRoute ? (
          authLoading ? (
            <div className="min-h-screen bg-neutral-50 flex items-center justify-center text-sm text-neutral-500">
              Verifying administrator authorization...
            </div>
          ) : user && isAdmin ? (
            isProjectorRoute ? (
              <AdminProjectorPage
                sessionId={projectorSessionId}
                onBack={() => navigate(ADMIN_DASHBOARD_PATH)}
              />
            ) : (
              <AdminDashboard
                user={user}
                onNavigatePublic={() => navigate('/')}
                onOpenProjector={(sessionId) =>
                  navigate(`${ADMIN_PROJECTOR_PREFIX}${sessionId}`)
                }
              />
            )
          ) : (
            <AdminLoginPage
              user={user}
              isAdmin={isAdmin}
              authLoading={authLoading}
              onSuccess={() => navigate(ADMIN_DASHBOARD_PATH)}
              onNavigatePublic={() => navigate('/')}
            />
          )
        ) : (
          <AdminLoginPage
            user={user}
            isAdmin={isAdmin}
            authLoading={authLoading}
            onSuccess={() => navigate(ADMIN_DASHBOARD_PATH)}
            onNavigatePublic={() => navigate('/')}
          />
        )
      ) : (
        <div className="min-h-screen flex flex-col bg-white text-neutral-900">
          <PublicNavbar
            currentPath={pathname}
            hasPublishedWinners={publishedWinners.length > 0}
            onNavigate={navigate}
          />

          <main className="flex-1">
            {pathname === '/films' ? (
              <FilmsPage
                activeSession={activeSession}
                activeFilms={activeFilms}
                loading={publicLoading}
                onNavigate={navigate}
              />
            ) : pathname === '/vote' || pathname === '/rate' ? (
              <VotePage
                settings={settings}
                activeSession={activeSession}
                activeFilms={activeFilms}
                loading={publicLoading}
                onNavigate={navigate}
              />
            ) : pathname === '/winners' ? (
              <WinnersPage
                publishedWinners={publishedWinners}
                onNavigate={navigate}
              />
            ) : (
              <HomePage
                settings={settings}
                sessions={sessions}
                activeSession={activeSession}
                activeFilms={activeFilms}
                publishedWinners={publishedWinners}
                loading={publicLoading}
                onNavigate={navigate}
              />
            )}
          </main>

          <PublicFooter settings={settings} onNavigate={navigate} />
        </div>
      )}
    </ErrorBoundary>
  );
}
