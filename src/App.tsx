import React, { useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicSite } from './components/PublicPages.tsx';
import { ToastBanner } from './components/ui/Primitives.tsx';
import { AdminDashboard } from './components/dashboards/AdminDashboard.tsx';
import { CounsellorDashboard } from './components/dashboards/CounsellorDashboard.tsx';
import { EmployeeDashboard } from './components/dashboards/EmployeeDashboard.tsx';
import { HrDashboard } from './components/dashboards/HrDashboard.tsx';
import { InvestigatorDashboard } from './components/dashboards/InvestigatorDashboard.tsx';
import { setAuthToken } from './lib/api.ts';
import { testFirestoreConnection } from './lib/firebase.ts';
import type { AuthUser, PublicPage } from './types.ts';

const PUBLIC_PAGE_PATHS: Record<PublicPage, string> = {
  home: '/',
  about: '/about',
  mission: '/mission',
  features: '/features',
  'how-it-works': '/how-it-works',
  organisations: '/organisations',
  wellbeing: '/wellbeing',
  register: '/register',
  onboard: '/onboard',
  login: '/login',
  demo: '/demo',
  contact: '/contact',
  privacy: '/privacy',
};

const PATH_TO_PUBLIC_PAGE: Record<string, PublicPage> = Object.entries(PUBLIC_PAGE_PATHS).reduce(
  (acc, [page, path]) => {
    acc[path] = page as PublicPage;
    return acc;
  },
  {} as Record<string, PublicPage>
);

function resolveInitialPublicPage(): PublicPage {
  if (typeof window === 'undefined') return 'home';
  const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
  if (cleanPath.startsWith('/dashboard')) {
    return 'login';
  }
  return PATH_TO_PUBLIC_PAGE[cleanPath] || 'home';
}

function MindhavenApp() {
  const initialPage = resolveInitialPublicPage();
  const [publicPage, setPublicPage] = useState<PublicPage>(initialPage);
  const [publicHistory, setPublicHistory] = useState<PublicPage[]>([initialPage]);
  const publicSeqRef = useRef(0);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Anchor initial public browser history and handle public popstate (only while unauthenticated)
  useEffect(() => {
    if (user) return;

    const currentState = window.history.state as { mhScope?: string; mhPage?: PublicPage; mhSeq?: number } | null;
    if (!currentState || currentState.mhScope !== 'public') {
      const targetPath = PUBLIC_PAGE_PATHS[publicPage] || '/';
      window.history.replaceState(
        { mhScope: 'public', mhPage: publicPage, mhSeq: publicSeqRef.current },
        '',
        targetPath
      );
    }

    function handlePublicPopState(e: PopStateEvent) {
      const state = e.state as { mhScope?: string; mhPage?: PublicPage; mhSeq?: number } | null;
      if (state && state.mhScope === 'public' && state.mhPage && PUBLIC_PAGE_PATHS[state.mhPage]) {
        const nextSeq = typeof state.mhSeq === 'number' ? state.mhSeq : 0;
        publicSeqRef.current = nextSeq;
        setPublicPage(state.mhPage);
        setPublicHistory((prev) => {
          const idx = prev.lastIndexOf(state.mhPage!);
          return idx >= 0 ? prev.slice(0, idx + 1) : [state.mhPage!];
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        // Prevent returning to stale authenticated dashboard URLs when signed out
        publicSeqRef.current = 0;
        window.history.replaceState({ mhScope: 'public', mhPage: 'home', mhSeq: 0 }, '', '/');
        setPublicPage('home');
        setPublicHistory(['home']);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }

    window.addEventListener('popstate', handlePublicPopState);
    return () => window.removeEventListener('popstate', handlePublicPopState);
  }, [user]);

  function notify(type: 'success' | 'error' | 'info', message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    publicSeqRef.current = 0;
    setPublicPage('demo');
    setPublicHistory(['demo']);
    window.history.replaceState({ mhScope: 'public', mhPage: 'demo', mhSeq: 0 }, '', PUBLIC_PAGE_PATHS.demo);
    notify('info', 'Signed out securely.');
  }

  function handleNavigate(page: PublicPage) {
    if (page === publicPage) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    publicSeqRef.current += 1;
    window.history.pushState(
      { mhScope: 'public', mhPage: page, mhSeq: publicSeqRef.current },
      '',
      PUBLIC_PAGE_PATHS[page]
    );
    setPublicPage(page);
    setPublicHistory((prev) => [...prev, page]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handlePublicBack() {
    if (publicHistory.length > 1 && publicSeqRef.current > 0) {
      window.history.back();
      return;
    }
    if (publicPage !== 'home') {
      handleNavigate('home');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handlePublicHome() {
    handleNavigate('home');
  }

  return (
    <>
      {!user ? (
        <PublicSite
          page={publicPage}
          onNavigate={handleNavigate}
          onBack={handlePublicBack}
          onHome={handlePublicHome}
          canGoBack={publicHistory.length > 1}
          onAuthSuccess={(u) => setUser(u)}
          onNotify={notify}
        />
      ) : user.role === 'employee' ? (
        <EmployeeDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      ) : user.role === 'hr' ? (
        <HrDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      ) : user.role === 'counsellor' ? (
        <CounsellorDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      ) : user.role === 'investigator' ? (
        <InvestigatorDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      ) : (
        <AdminDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MindhavenApp />
    </ErrorBoundary>
  );
}
