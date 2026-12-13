import React, { useEffect, useState } from 'react';
import {
  Calendar,
  ClipboardCheck,
  HeartHandshake,
  LayoutDashboard,
  MessageSquareLock,
  ShieldAlert,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '../../lib/api.ts';
import type { AuthUser, ComplaintItem, CounsellingRequestItem, CounsellingSessionItem, MeetingRequestItem } from '../../types.ts';
import { EmptyState, KpiCard, Modal, StatusLabel } from '../ui/Primitives.tsx';
import { MeetingsPanel } from '../shared/MeetingsPanel.tsx';
import { MessagingPortal } from '../shared/MessagingPortal.tsx';
import { WorkspaceShell, type NavTab } from '../shared/WorkspaceShell.tsx';

export function CounsellorDashboard({
  user,
  onLogout,
  onNotify,
}: {
  user: AuthUser;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [requests, setRequests] = useState<CounsellingRequestItem[]>([]);
  const [sessions, setSessions] = useState<CounsellingSessionItem[]>([]);
  const [meetings, setMeetings] = useState<MeetingRequestItem[]>([]);
  const [grievances, setGrievances] = useState<ComplaintItem[]>([]);
  const [wellbeingOrg, setWellbeingOrg] = useState<{
    byConcern: { level: string; count: number }[];
    byAssessment: { title: string; avgPercentage: number; completions: number }[];
  } | null>(null);

  // Reschedule / Decline modal
  const [reqModal, setReqModal] = useState<{ req: CounsellingRequestItem; mode: 'Rescheduled' | 'Declined' } | null>(null);
  const [proposedDate, setProposedDate] = useState('');
  const [counsellorNotes, setCounsellorNotes] = useState('');

  // Confidential session notes modal
  const [sessionModal, setSessionModal] = useState<CounsellingSessionItem | null>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionStatus, setSessionStatus] = useState<'Scheduled' | 'Completed' | 'Cancelled'>('Completed');

  // Escalate / Forward to investigator modal
  const [forwardModal, setForwardModal] = useState<CounsellingSessionItem | null>(null);
  const [forwardForm, setForwardForm] = useState({
    title: '',
    category: 'Workplace Harassment',
    department: 'Engineering',
    summary: '',
    employeeConsented: false,
    authorizationBasis: '',
  });

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'requests', label: 'Counselling Requests', icon: HeartHandshake },
    { id: 'sessions', label: 'Confidential Sessions', icon: ClipboardCheck },
    { id: 'messages', label: 'Employee Messages', icon: MessageSquareLock },
    { id: 'meetings', label: 'Meetings', icon: Calendar },
    { id: 'grievances', label: 'Grievance Support', icon: ShieldAlert },
  ];

  async function loadAll() {
    try {
      const [rRes, sRes, mRes, gRes, wRes] = await Promise.all([
        apiFetch<{ requests: CounsellingRequestItem[] }>('/api/counselling/requests'),
        apiFetch<{ sessions: CounsellingSessionItem[] }>('/api/counselling/sessions'),
        apiFetch<{ meetings: MeetingRequestItem[] }>('/api/meetings'),
        apiFetch<{ complaints: ComplaintItem[] }>('/api/complaints'),
        apiFetch<typeof wellbeingOrg>('/api/assessments/analytics/org'),
      ]);
      setRequests(rRes.requests);
      setSessions(sRes.sessions);
      setMeetings(mRes.meetings);
      setGrievances(gRes.complaints);
      setWellbeingOrg(wRes);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load counsellor workspace.');
    }
  }

  useEffect(() => {
    loadAll();
  }, [activeTab]);

  async function acceptRequest(id: number) {
    try {
      await apiFetch(`/api/counselling/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Accepted' }),
      });
      onNotify('success', 'Counselling request accepted and session scheduled.');
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not accept request.');
    }
  }

  async function submitReqAction(e: React.FormEvent) {
    e.preventDefault();
    if (!reqModal) return;
    try {
      await apiFetch(`/api/counselling/requests/${reqModal.req.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: reqModal.mode,
          proposedDate: reqModal.mode === 'Rescheduled' ? proposedDate : undefined,
          counsellorNotes,
        }),
      });
      onNotify('success', `Request updated to ${reqModal.mode}.`);
      setReqModal(null);
      setProposedDate('');
      setCounsellorNotes('');
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function saveSessionUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionModal) return;
    try {
      await apiFetch(`/api/counselling/sessions/${sessionModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: sessionStatus,
          confidentialNotes: sessionNotes,
        }),
      });
      onNotify('success', 'Confidential session record saved.');
      setSessionModal(null);
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save session notes.');
    }
  }

  async function submitForward(e: React.FormEvent) {
    e.preventDefault();
    if (!forwardModal) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/counselling/sessions/${forwardModal.id}/forward`, {
        method: 'POST',
        body: JSON.stringify(forwardForm),
      });
      onNotify('success', res.message);
      setForwardModal(null);
      setForwardForm({
        title: '',
        category: 'Workplace Harassment',
        department: 'Engineering',
        summary: '',
        employeeConsented: false,
        authorizationBasis: '',
      });
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not forward concern.');
    }
  }

  const pendingCount = requests.filter((r) => r.status === 'Pending').length;
  const acceptedCount = requests.filter((r) => r.status === 'Accepted').length;
  const completedCount = sessions.filter((s) => s.status === 'Completed').length;
  const upcomingMeetings = meetings.filter((m) => ['Pending', 'Accepted', 'Proposed Alternative'].includes(m.status)).length;

  return (
    <WorkspaceShell user={user} tabs={tabs} activeTab={activeTab} onSelectTab={setActiveTab} onLogout={onLogout} onNotify={onNotify}>
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#334B67]">Workplace Counsellor Dashboard</h1>
            <p className="text-sm text-[#52606D] mt-0.5">
              Private employee assistance space. Confidential session notes are never accessible to HR or Organisation Admins.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <KpiCard label="Total Requests" value={requests.length} />
            <KpiCard label="Pending Review" value={pendingCount} />
            <KpiCard label="Accepted" value={acceptedCount} />
            <KpiCard label="Completed Sessions" value={completedCount} />
            <KpiCard label="Upcoming Meetings" value={upcomingMeetings} />
          </div>

          {wellbeingOrg && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#334B67]">Organisational Well-Being Screening Distribution</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={wellbeingOrg.byConcern}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                      <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#52606D' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52606D' }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Assessments" fill="#78A99B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#334B67]">Average Strain Across Screening Tools</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={wellbeingOrg.byAssessment}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                      <XAxis dataKey="title" tick={{ fontSize: 10, fill: '#52606D' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52606D' }} />
                      <Tooltip />
                      <Bar dataKey="avgPercentage" name="Avg Score %" fill="#334B67" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* COUNSELLING REQUESTS */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-bold text-[#334B67]">Incoming Counselling Requests</h1>
            <p className="text-xs text-[#52606D]">Screening results appear only where the employee explicitly granted consent.</p>
          </div>

          {requests.length === 0 ? (
            <EmptyState title="No counselling requests" description="Employee counselling requests will appear here." />
          ) : (
            <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8E5] bg-[#F6F8F7] text-xs font-semibold text-[#52606D]">
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Reason &amp; Consented Screening</th>
                      <th className="py-3 px-4">Preferred Schedule</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    {requests.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3.5 px-4 text-xs font-semibold text-[#334B67]">
                          {r.employeeDisplay || 'Employee'}
                          <div className="font-normal text-[#64748B]">{r.isAnonymous ? 'Anonymous' : 'Identified'}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-sm text-[#343B43]">{r.reason}</div>
                          {r.shareAssessmentConsent && r.concernLevel && (
                            <div className="text-xs text-[#78A99B] mt-1">
                              Consented Screening: {r.assessmentTitle} · {r.concernLevel} ({r.assessmentPercentage}%)
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono-num">
                          <div>{r.proposedDate || r.preferredDate}</div>
                          <div className="text-[#64748B]">{r.preferredMethod}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={r.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {r.status === 'Pending' || r.status === 'Rescheduled' ? (
                              <>
                                <button
                                  onClick={() => acceptRequest(r.id)}
                                  className="px-2.5 py-1 bg-[#334B67] text-white text-xs font-medium rounded-md"
                                >
                                  Accept
                                </button>
                                <button
                                  onClick={() => {
                                    setReqModal({ req: r, mode: 'Rescheduled' });
                                    setProposedDate(r.preferredDate);
                                  }}
                                  className="px-2.5 py-1 border border-[#CBD5E1] text-[#334B67] text-xs font-medium rounded-md"
                                >
                                  Propose Time
                                </button>
                                <button
                                  onClick={() => setReqModal({ req: r, mode: 'Declined' })}
                                  className="px-2.5 py-1 border border-[#CBD5E1] text-[#8E3530] text-xs font-medium rounded-md"
                                >
                                  Decline
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-[#94A3B8]">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CONFIDENTIAL SESSIONS */}
      {activeTab === 'sessions' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-bold text-[#334B67]">Confidential Counselling Sessions</h1>
            <p className="text-xs text-[#52606D]">
              Session notes stay strictly within Counselling. Escalating a concern to Investigators never transfers private counselling notes.
            </p>
          </div>
          {sessions.length === 0 ? (
            <EmptyState title="No sessions scheduled" description="Accept a counselling request to schedule a session." />
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {sessions.map((s) => (
                <div key={s.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#334B67]">{s.employee_name || 'Employee'}</span>
                    <StatusLabel status={s.status} />
                  </div>
                  <div className="text-xs font-mono-num text-[#52606D]">
                    {s.scheduled_at} · {s.method}
                  </div>
                  <div className="text-xs bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg p-3 text-[#343B43]">
                    {s.confidential_notes || 'No confidential notes recorded yet.'}
                  </div>
                  {s.forwarded_to_investigator === 1 && (
                    <div className="text-xs text-[#78A99B] font-medium">
                      Escalated to Investigator ({s.forwarding_reason})
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => {
                        setSessionModal(s);
                        setSessionNotes(s.confidential_notes || '');
                        setSessionStatus(s.status);
                      }}
                      className="px-3 py-1.5 bg-[#334B67] text-white text-xs font-medium rounded-lg"
                    >
                      Update Notes / Status
                    </button>
                    <button
                      onClick={() => setForwardModal(s)}
                      className="px-3 py-1.5 border border-[#CBD5E1] text-[#334B67] text-xs font-medium rounded-lg"
                    >
                      Forward Authorised Concern
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'messages' && <MessagingPortal user={user} onNotify={onNotify} />}

      {activeTab === 'meetings' && <MeetingsPanel user={user} onNotify={onNotify} />}

      {activeTab === 'grievances' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-bold text-[#334B67]">Restricted Grievances Shared With Counsellor</h1>
            <p className="text-xs text-[#52606D]">Only grievances where employees explicitly chose Counsellor visibility appear here.</p>
          </div>
          {grievances.length === 0 ? (
            <EmptyState title="No restricted grievances shared" description="Grievances marked Counsellor-only or HR & Counsellor appear here." />
          ) : (
            <div className="grid gap-4">
              {grievances.map((g) => (
                <div key={g.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-mono-num font-semibold text-[#78A99B]">
                      {g.referenceId} · {g.category} · {g.department}
                    </div>
                    <StatusLabel status={g.status} />
                  </div>
                  <h3 className="text-base font-semibold text-[#334B67]">{g.title}</h3>
                  <p className="text-sm text-[#52606D]">{g.description}</p>
                  <div className="text-xs text-[#64748B]">Reporter: {g.reporterDisplay}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(reqModal)}
        title={reqModal?.mode === 'Rescheduled' ? 'Propose Alternative Session Time' : 'Decline Counselling Request'}
        onClose={() => setReqModal(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitReqAction} className="space-y-4">
          {reqModal?.mode === 'Rescheduled' && (
            <div>
              <label className="block text-xs font-medium mb-1">Proposed Date &amp; Time *</label>
              <input
                required
                value={proposedDate}
                onChange={(e) => setProposedDate(e.target.value)}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Message to Employee</label>
            <textarea
              rows={3}
              required={reqModal?.mode === 'Declined'}
              value={counsellorNotes}
              onChange={(e) => setCounsellorNotes(e.target.value)}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReqModal(null)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
              Confirm
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(sessionModal)} title="Confidential Session Record" onClose={() => setSessionModal(null)} maxWidth="max-w-lg">
        <form onSubmit={saveSessionUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Session Status</label>
            <select
              value={sessionStatus}
              onChange={(e) => setSessionStatus(e.target.value as 'Scheduled' | 'Completed' | 'Cancelled')}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            >
              <option value="Scheduled">Scheduled</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Confidential Session Notes (Counsellor-Only)</label>
            <textarea
              rows={5}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSessionModal(null)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
              Save Confidential Record
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(forwardModal)} title="Authorised Escalation to Investigator" onClose={() => setForwardModal(null)} maxWidth="max-w-lg">
        <form onSubmit={submitForward} className="space-y-4">
          <div className="p-3 bg-[#FFFBF2] border border-[#D9AD64] rounded-lg text-xs text-[#9A5B13]">
            Counsellors may forward concerns only with explicit employee authorisation or a documented legal/safety exception. Confidential counselling notes are never transferred.
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Case Title *</label>
            <input required minLength={5} value={forwardForm.title} onChange={(e) => setForwardForm({ ...forwardForm, title: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={forwardForm.category} onChange={(e) => setForwardForm({ ...forwardForm, category: e.target.value })} className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm">
              <option value="Workplace Harassment">Workplace Harassment</option>
              <option value="Sexual Harassment">Sexual Harassment</option>
              <option value="Bullying">Bullying</option>
              <option value="Workplace Safety">Workplace Safety</option>
              <option value="Management Misconduct">Management Misconduct</option>
            </select>
            <input required value={forwardForm.department} onChange={(e) => setForwardForm({ ...forwardForm, department: e.target.value })} placeholder="Department" className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Factual Referral Summary (No Private Session Notes) *</label>
            <textarea required minLength={15} rows={3} value={forwardForm.summary} onChange={(e) => setForwardForm({ ...forwardForm, summary: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={forwardForm.employeeConsented} onChange={(e) => setForwardForm({ ...forwardForm, employeeConsented: e.target.checked })} />
            <span>Employee explicitly authorised this grievance escalation</span>
          </label>
          <div>
            <label className="block text-xs font-medium mb-1">Authorization / Exception Basis *</label>
            <input required={!forwardForm.employeeConsented} value={forwardForm.authorizationBasis} onChange={(e) => setForwardForm({ ...forwardForm, authorizationBasis: e.target.value })} placeholder="Consent confirmation or documented safety/legal exception" className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setForwardModal(null)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">Forward to Investigator</button>
          </div>
        </form>
      </Modal>
    </WorkspaceShell>
  );
}
