import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, CheckCheck, Home, KeyRound, LogOut, Menu, Settings, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AuthUser, NotificationItem } from '../../types.ts';

export interface NavTab {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavEntry {
  tab: string;
  subView: string | null;
  settings: boolean;
}

interface WorkspaceShellProps {
  user: AuthUser;
  tabs: NavTab[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  subViewKey?: string | null;
  subViewLabel?: string | null;
  onExitSubView?: () => void;
  onRestoreSubView?: (subViewKey: string) => void;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  children: React.ReactNode;
}

const ROLE_DASHBOARD_NAMES: Record<AuthUser['role'], string> = {
  employee: 'Employee Dashboard',
  hr: 'HR Dashboard',
  counsellor: 'Counsellor Dashboard',
  investigator: 'Investigator Dashboard',
  admin: 'Administrator Dashboard',
};

function makeNavKey(e: NavEntry): string {
  return `${e.settings ? '__settings__' : e.tab}::${e.subView || ''}`;
}

function makeDashboardUrl(role: AuthUser['role'], e: NavEntry): string {
  const base = e.settings ? `/dashboard/${role}/settings` : `/dashboard/${role}/${e.tab}`;
  return e.subView && !e.settings ? `${base}?view=${encodeURIComponent(e.subView)}` : base;
}

export function WorkspaceShell({
  user,
  tabs,
  activeTab,
  onSelectTab,
  subViewKey = null,
  subViewLabel = null,
  onExitSubView,
  onRestoreSubView,
  onLogout,
  onNotify,
  children,
}: WorkspaceShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const homeTabId = tabs.some((t) => t.id === 'overview') ? 'overview' : tabs[0]?.id || 'overview';
  const initialEntry: NavEntry = { tab: activeTab || homeTabId, subView: null, settings: false };

  const [navStack, setNavStack] = useState<NavEntry[]>([initialEntry]);
  const authSeqRef = useRef(0);
  const lastNavKeyRef = useRef(makeNavKey(initialEntry));
  const skipHistoryPushRef = useRef(false);

  const tabsRef = useRef(tabs);
  const homeTabIdRef = useRef(homeTabId);
  const activeTabRef = useRef(activeTab);
  const onSelectTabRef = useRef(onSelectTab);
  const onExitSubViewRef = useRef(onExitSubView);
  const onRestoreSubViewRef = useRef(onRestoreSubView);

  tabsRef.current = tabs;
  homeTabIdRef.current = homeTabId;
  activeTabRef.current = activeTab;
  onSelectTabRef.current = onSelectTab;
  onExitSubViewRef.current = onExitSubView;
  onRestoreSubViewRef.current = onRestoreSubView;

  // Anchor initial authenticated browser history entry
  useEffect(() => {
    const safeTab = tabsRef.current.some((t) => t.id === activeTabRef.current)
      ? activeTabRef.current
      : homeTabIdRef.current;
    const anchor: NavEntry = { tab: safeTab, subView: null, settings: false };
    authSeqRef.current = 0;
    lastNavKeyRef.current = makeNavKey(anchor);
    setNavStack([anchor]);
    window.history.replaceState(
      {
        mhScope: 'auth',
        mhRole: user.role,
        mhTab: safeTab,
        mhSubView: null,
        mhSettings: false,
        mhAuthSeq: 0,
      },
      '',
      makeDashboardUrl(user.role, anchor)
    );
  }, [user.id, user.role]);

  // Synchronize tab / subview / settings transitions with browser history
  useEffect(() => {
    if (!tabsRef.current.some((t) => t.id === activeTab)) {
      skipHistoryPushRef.current = true;
      onSelectTabRef.current(homeTabIdRef.current);
      return;
    }

    const currentEntry: NavEntry = {
      tab: activeTab,
      subView: settingsOpen ? null : subViewKey || null,
      settings: settingsOpen,
    };
    const nextKey = makeNavKey(currentEntry);

    if (skipHistoryPushRef.current) {
      skipHistoryPushRef.current = false;
      lastNavKeyRef.current = nextKey;
      return;
    }

    if (lastNavKeyRef.current === nextKey) {
      return;
    }

    lastNavKeyRef.current = nextKey;
    authSeqRef.current += 1;
    window.history.pushState(
      {
        mhScope: 'auth',
        mhRole: user.role,
        mhTab: currentEntry.tab,
        mhSubView: currentEntry.subView,
        mhSettings: currentEntry.settings,
        mhAuthSeq: authSeqRef.current,
      },
      '',
      makeDashboardUrl(user.role, currentEntry)
    );

    setNavStack((prev) => {
      const top = prev[prev.length - 1];
      if (top && makeNavKey(top) === nextKey) return prev;
      return [...prev, currentEntry];
    });
  }, [activeTab, subViewKey, settingsOpen, user.role]);

  // Guard browser Back/Forward so users stay authenticated inside their own role dashboard
  useEffect(() => {
    function handlePopState(e: PopStateEvent) {
      const state = e.state as {
        mhScope?: string;
        mhRole?: string;
        mhTab?: string;
        mhSubView?: string | null;
        mhSettings?: boolean;
        mhAuthSeq?: number;
      } | null;

      const currentTabs = tabsRef.current;
      const fallbackHome = homeTabIdRef.current;

      if (
        state &&
        state.mhScope === 'auth' &&
        state.mhRole === user.role &&
        state.mhTab &&
        currentTabs.some((t) => t.id === state.mhTab)
      ) {
        const restoredEntry: NavEntry = {
          tab: state.mhTab,
          subView: state.mhSettings ? null : state.mhSubView || null,
          settings: Boolean(state.mhSettings),
        };
        const restoredKey = makeNavKey(restoredEntry);
        authSeqRef.current = typeof state.mhAuthSeq === 'number' ? state.mhAuthSeq : 0;
        lastNavKeyRef.current = restoredKey;
        skipHistoryPushRef.current = true;

        setNavStack((prev) => {
          const idx = prev.findIndex((item) => makeNavKey(item) === restoredKey);
          return idx >= 0 ? prev.slice(0, idx + 1) : [...prev, restoredEntry];
        });

        setSettingsOpen(restoredEntry.settings);
        if (restoredEntry.tab !== activeTabRef.current) {
          onSelectTabRef.current(restoredEntry.tab);
        }
        if (restoredEntry.subView) {
          onRestoreSubViewRef.current?.(restoredEntry.subView);
        } else {
          onExitSubViewRef.current?.();
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        // Block navigating back to login/public pages or unauthorised role dashboards; never log out
        const homeEntry: NavEntry = { tab: fallbackHome, subView: null, settings: false };
        authSeqRef.current = 0;
        lastNavKeyRef.current = makeNavKey(homeEntry);
        skipHistoryPushRef.current = true;
        window.history.replaceState(
          {
            mhScope: 'auth',
            mhRole: user.role,
            mhTab: fallbackHome,
            mhSubView: null,
            mhSettings: false,
            mhAuthSeq: 0,
          },
          '',
          makeDashboardUrl(user.role, homeEntry)
        );
        setNavStack([homeEntry]);
        setSettingsOpen(false);
        onExitSubViewRef.current?.();
        onSelectTabRef.current(fallbackHome);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user.role]);

  function handleBack() {
    if (navStack.length > 1 && authSeqRef.current > 0) {
      window.history.back();
      return;
    }

    // Fallback when browser history is unavailable: return to role's main dashboard (never log out)
    if (settingsOpen || subViewKey || activeTab !== homeTabId) {
      const homeEntry: NavEntry = { tab: homeTabId, subView: null, settings: false };
      authSeqRef.current = 0;
      lastNavKeyRef.current = makeNavKey(homeEntry);
      skipHistoryPushRef.current = true;
      setNavStack([homeEntry]);
      setSettingsOpen(false);
      onExitSubView?.();
      if (activeTab !== homeTabId) {
        onSelectTab(homeTabId);
      }
      window.history.replaceState(
        {
          mhScope: 'auth',
          mhRole: user.role,
          mhTab: homeTabId,
          mhSubView: null,
          mhSettings: false,
          mhAuthSeq: 0,
        },
        '',
        makeDashboardUrl(user.role, homeEntry)
      );
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleHome() {
    setSettingsOpen(false);
    onExitSubView?.();
    if (activeTab !== homeTabId) {
      onSelectTab(homeTabId);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectSidebarTab(tabId: string) {
    setSettingsOpen(false);
    onExitSubView?.();
    onSelectTab(tabId);
    setSidebarOpen(false);
  }

  async function loadNotifications() {
    try {
      const data = await apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // silent refresh
    }
  }

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 20000);
    return () => clearInterval(timer);
  }, [activeTab]);

  async function handleMarkRead(n: NotificationItem) {
    try {
      if (n.is_read === 0) {
        await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
        await loadNotifications();
      }
      if (n.link_tab && tabs.some((t) => t.id === n.link_tab)) {
        setSettingsOpen(false);
        onExitSubView?.();
        onSelectTab(n.link_tab);
      }
      setNotifOpen(false);
    } catch {
      // ignore
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await loadNotifications();
    } catch {
      // ignore
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      onNotify('success', res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to change password.');
    }
  }

  const roleLabels: Record<string, string> = {
    employee: 'Employee Portal',
    hr: 'HR Management',
    counsellor: 'Counsellor Workspace',
    investigator: 'Investigator Workspace',
    admin: 'Organisation Admin',
  };

  const prevEntry = navStack.length > 1 ? navStack[navStack.length - 2] : null;
  const prevLabel = prevEntry
    ? prevEntry.settings
      ? 'Account Settings'
      : prevEntry.subView
      ? 'Previous View'
      : tabs.find((t) => t.id === prevEntry.tab)?.label
    : null;
  const backTooltip = prevLabel
    ? `Go back to ${prevLabel}`
    : `Go back to ${ROLE_DASHBOARD_NAMES[user.role]}`;
  const homeTooltip = `Go to ${ROLE_DASHBOARD_NAMES[user.role]}`;
  const isAtHome = !settingsOpen && !subViewKey && activeTab === homeTabId;

  return (
    <div className="min-h-screen flex bg-[#F8F7FC] text-[#25243A]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-[#25243A]/40 backdrop-blur-[1px] z-40 lg:hidden" />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white border-r border-[#E5E3F1] flex flex-col transition-transform duration-200 shadow-sm lg:shadow-none ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#E5E3F1] flex items-center justify-between bg-gradient-to-r from-[#EEF2FF]/60 to-white">
          <div className="min-w-0">
            <div className="text-lg font-extrabold font-display tracking-tight bg-gradient-to-r from-[#3730A3] to-[#0D9488] bg-clip-text text-transparent">
              MINDHAVEN
            </div>
            <div className="text-[11px] font-medium text-[#565472] truncate max-w-[180px]">{user.organisationName}</div>
          </div>
          <button onClick={() => setSidebarOpen(false)} aria-label="Close sidebar" className="lg:hidden p-1.5 rounded-lg text-[#565472] hover:bg-[#F8F7FC]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 py-2 text-[11px] font-semibold tracking-wide text-[#0F766E]">{roleLabels[user.role]}</div>
          {tabs.map((t) => {
            const active = !settingsOpen && t.id === activeTab;
            return (
              <button
                key={t.id}
                onClick={() => handleSelectSidebarTab(t.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  active
                    ? 'bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white shadow-sm shadow-[#3730A3]/20'
                    : 'text-[#25243A] hover:bg-[#EEF2FF]/70 hover:text-[#3730A3]'
                }`}
              >
                <t.icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#565472]'}`} />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E3F1] bg-[#F8F7FC]/60 space-y-2.5">
          <div className="text-xs">
            <div className="font-semibold text-[#25243A] truncate">{user.fullName}</div>
            <div className="text-[#565472] truncate">{user.email}</div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              onClick={() => {
                setSettingsOpen(true);
                setSidebarOpen(false);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold border rounded-xl whitespace-nowrap transition-all ${
                settingsOpen
                  ? 'border-[#3730A3] bg-[#3730A3] text-white shadow-sm'
                  : 'border-[#D3CFE6] bg-white hover:bg-[#EEF2FF] text-[#3730A3]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold border border-[#FECDD3] bg-white text-[#BE123C] rounded-xl hover:bg-[#FFF1F2] whitespace-nowrap transition-all"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/95 backdrop-blur border-b border-[#E5E3F1] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl border border-[#D3CFE6] bg-[#F8F7FC] text-[#3730A3] hover:bg-[#EEF2FF] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Consistent Back & Home Navigation Controls with Readable Labels */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative group">
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label={backTooltip}
                  title={backTooltip}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-[#D3CFE6] bg-[#F8F7FC] text-[#3730A3] text-xs font-semibold hover:bg-[#EEF2FF] hover:border-[#3730A3]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] transition-all whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Back</span>
                </button>
                <span
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-2 px-2.5 py-1 rounded-lg bg-[#25243A] text-white text-[11px] font-medium shadow-lg whitespace-nowrap z-50"
                >
                  {backTooltip}
                </span>
              </div>

              <div className="relative group">
                <button
                  type="button"
                  onClick={handleHome}
                  aria-label={homeTooltip}
                  title={homeTooltip}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] transition-all whitespace-nowrap shrink-0 ${
                    isAtHome
                      ? 'border-[#0D9488]/40 bg-[#F0FDFA] text-[#0F766E]'
                      : 'border-[#D3CFE6] bg-[#F8F7FC] text-[#3730A3] hover:bg-[#EEF2FF] hover:border-[#3730A3]/40'
                  }`}
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <span>Home</span>
                </button>
                <span
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-2 px-2.5 py-1 rounded-lg bg-[#25243A] text-white text-[11px] font-medium shadow-lg whitespace-nowrap z-50"
                >
                  {homeTooltip}
                </span>
              </div>
            </div>

            <div className="h-5 w-px bg-[#E5E3F1] hidden md:block shrink-0" aria-hidden="true" />

            <div className="hidden md:flex items-center text-sm text-[#565472] truncate min-w-0">
              <span className="font-semibold text-[#3730A3] truncate">{roleLabels[user.role]}</span>
              <span className="mx-2 text-[#D3CFE6]">/</span>
              <span className="truncate">
                {settingsOpen ? 'Account & Security Settings' : tabs.find((t) => t.id === activeTab)?.label || 'Overview'}
              </span>
              {!settingsOpen && subViewLabel && (
                <>
                  <span className="mx-2 text-[#D3CFE6]">/</span>
                  <span className="text-[#0F766E] font-semibold truncate">{subViewLabel}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0 relative">
            {user.isDemoOrg && (
              <span className="hidden sm:inline-block px-2.5 py-1 text-xs font-mono-num font-semibold bg-[#F0FDFA] border border-[#0D9488]/30 text-[#0F766E] rounded-lg whitespace-nowrap">
                DEMO MODE
              </span>
            )}

            <button
              onClick={() => {
                setNotifOpen(!notifOpen);
                loadNotifications();
              }}
              aria-label="Notifications"
              className="relative p-2 rounded-xl border border-[#D3CFE6] bg-[#F8F7FC] hover:bg-[#EEF2FF] text-[#3730A3] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#F97360] text-white text-[10px] font-mono-num font-bold rounded-full flex items-center justify-center shadow-sm">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-[#E5E3F1] rounded-2xl shadow-2xl shadow-[#3730A3]/10 z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E5E3F1] bg-[#F8F7FC] flex items-center justify-between">
                  <span className="text-sm font-bold text-[#3730A3]">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E5E3F1]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#565472]">No notifications yet.</div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => handleMarkRead(n)}
                        className={`w-full text-left px-4 py-3 hover:bg-[#F8F7FC] transition-colors ${
                          n.is_read === 0 ? 'bg-[#EEF2FF]/60' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#3730A3]">{n.title}</span>
                          {n.is_read === 0 && <span className="text-[10px] font-semibold text-[#0F766E]">Unread</span>}
                        </div>
                        <p className="text-xs text-[#565472] mt-1 line-clamp-2">{n.message}</p>
                        <div className="text-[11px] font-mono-num text-[#787596] mt-1">{n.created_at}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {settingsOpen ? (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#3730A3]">Account &amp; Security Settings</h1>
                <p className="text-sm text-[#565472] mt-0.5">
                  Review your workspace profile and update your account password.
                </p>
              </div>

              <div className="bg-white border border-[#E5E3F1] rounded-2xl p-6 grid sm:grid-cols-2 gap-4 text-sm shadow-[0_2px_12px_rgba(37,36,58,0.03)]">
                <div>
                  <div className="text-xs text-[#787596]">Full Name</div>
                  <div className="font-semibold text-[#25243A] mt-0.5">{user.fullName}</div>
                </div>
                <div>
                  <div className="text-xs text-[#787596]">Work Email</div>
                  <div className="font-medium text-[#25243A] mt-0.5">{user.email}</div>
                </div>
                <div>
                  <div className="text-xs text-[#787596]">Organisation</div>
                  <div className="font-medium text-[#25243A] mt-0.5">
                    {user.organisationName} ({user.orgCode})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#787596]">Assigned Role</div>
                  <div className="font-semibold text-[#0F766E] uppercase mt-0.5">{user.role}</div>
                </div>
              </div>

              <div className="bg-white border border-[#E5E3F1] rounded-2xl p-6 space-y-4 shadow-[0_2px_12px_rgba(37,36,58,0.03)]">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#3730A3]" />
                  <h2 className="text-base font-semibold text-[#3730A3]">Change Account Password</h2>
                </div>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Current Password</label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">New Password (min 8 characters)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleBack}
                      className="px-4 py-2 text-sm font-medium border border-[#D3CFE6] text-[#3730A3] rounded-xl hover:bg-[#F8F7FC]"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-sm bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm"
                    >
                      Update Password
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
