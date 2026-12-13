import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, KeyRound, LogOut, Menu, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AuthUser, NotificationItem } from '../../types.ts';
import { Modal } from '../ui/Primitives.tsx';

export interface NavTab {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface WorkspaceShellProps {
  user: AuthUser;
  tabs: NavTab[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  children: React.ReactNode;
}

export function WorkspaceShell({
  user,
  tabs,
  activeTab,
  onSelectTab,
  onLogout,
  onNotify,
  children,
}: WorkspaceShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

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
      setPasswordModalOpen(false);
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

  return (
    <div className="min-h-screen flex bg-[#F6F8F7] text-[#343B43]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-black/30 z-40 lg:hidden" />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white border-r border-[#E2E8E5] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#E2E8E5] flex items-center justify-between">
          <div>
            <div className="text-lg font-bold text-[#334B67] font-display tracking-tight">MINDHAVEN</div>
            <div className="text-[11px] text-[#52606D] truncate max-w-[180px]">{user.organisationName}</div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1 text-[#52606D]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 py-2 text-[11px] font-semibold text-[#78A99B]">{roleLabels[user.role]}</div>
          {tabs.map((t) => {
            const active = t.id === activeTab;
            return (
              <button
                key={t.id}
                onClick={() => {
                  onSelectTab(t.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#334B67] text-white'
                    : 'text-[#343B43] hover:bg-[#F6F8F7] hover:text-[#334B67]'
                }`}
              >
                <t.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2E8E5] space-y-2">
          <div className="text-xs">
            <div className="font-semibold text-[#334B67] truncate">{user.fullName}</div>
            <div className="text-[#52606D] truncate">{user.email}</div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => setPasswordModalOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F6F8F7] whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Password</span>
            </button>
            <button
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] text-[#8E3530] rounded-lg hover:bg-[#FEF2F2] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#E2E8E5] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-[#E2E8E5] text-[#334B67]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-[#52606D] truncate">
              <span className="font-semibold text-[#334B67]">{roleLabels[user.role]}</span>
              <span className="mx-2 text-[#CBD5E1]">/</span>
              <span>{tabs.find((t) => t.id === activeTab)?.label || 'Overview'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            {user.isDemoOrg && (
              <span className="hidden sm:inline-block px-2.5 py-1 text-xs font-mono-num font-semibold bg-[#F6F8F7] border border-[#78A99B] text-[#285447] rounded-md whitespace-nowrap">
                DEMO MODE
              </span>
            )}

            <button
              onClick={() => {
                setNotifOpen(!notifOpen);
                loadNotifications();
              }}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-[#E2E8E5] hover:bg-[#F6F8F7] text-[#334B67]"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#334B67] text-white text-[10px] font-mono-num font-bold rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-[#E2E8E5] rounded-xl shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E2E8E5] flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#334B67]">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs text-[#334B67] hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8E5]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#52606D]">No notifications yet.</div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => handleMarkRead(n)}
                        className={`w-full text-left px-4 py-3 hover:bg-[#F6F8F7] transition-colors ${
                          n.is_read === 0 ? 'bg-[#F6F8F7]/80' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#334B67]">{n.title}</span>
                          {n.is_read === 0 && <span className="text-[10px] font-semibold text-[#78A99B]">Unread</span>}
                        </div>
                        <p className="text-xs text-[#52606D] mt-1 line-clamp-2">{n.message}</p>
                        <div className="text-[11px] font-mono-num text-[#94A3B8] mt-1">{n.created_at}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>

      <Modal open={passwordModalOpen} title="Change Account Password" onClose={() => setPasswordModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">New Password (min 8 characters)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPasswordModalOpen(false)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
              Update Password
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
