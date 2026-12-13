import React, { useEffect, useState } from 'react';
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

function MindhavenApp() {
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    testFirestoreConnection();
  }, []);

  function notify(type: 'success' | 'error' | 'info', message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setPublicPage('demo');
    notify('info', 'Signed out securely.');
  }

  function handleNavigate(page: PublicPage) {
    setPublicPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      {!user ? (
        <PublicSite
          page={publicPage}
          onNavigate={handleNavigate}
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
