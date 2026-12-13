import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  FileWarning,
  HeartPulse,
  LayoutDashboard,
  MessageSquareLock,
  Search,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch, downloadProtectedFile } from '../../lib/api.ts';
import type {
  AuthUser,
  ComplaintAttachment,
  ComplaintItem,
  ComplaintUpdate,
  InvestigationNote,
  InvestigationReport,
} from '../../types.ts';
import { EmptyState, KpiCard, StatusLabel } from '../ui/Primitives.tsx';
import { MeetingsPanel } from '../shared/MeetingsPanel.tsx';
import { MessagingPortal } from '../shared/MessagingPortal.tsx';
import { WorkspaceShell, type NavTab } from '../shared/WorkspaceShell.tsx';

interface HrAnalyticsResponse {
  kpis: {
    totalEmployees: number;
    totalComplaints: number;
    pendingComplaints: number;
    underInvestigation: number;
    resolvedComplaints: number;
    avgResolutionDays: number;
    counsellingRequests: number;
  };
  categoryDistribution: { name: string; value: number }[];
  departmentDistribution: { name: string; complaints: number }[];
  monthlyTrends: { month: string; submitted: number; resolved: number }[];
  investigators: { id: number; full_name: string; email: string }[];
  employees: { id: number; full_name: string; department: string }[];
}

export function HrDashboard({
  user,
  onLogout,
  onNotify,
}: {
  user: AuthUser;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [analytics, setAnalytics] = useState<HrAnalyticsResponse | null>(null);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [wellbeingOrg, setWellbeingOrg] = useState<{
    byConcern: { level: string; count: number }[];
    byAssessment: { title: string; avgPercentage: number; completions: number }[];
    byDepartment: { department: string; avgStrain: number; respondents: number }[];
  } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  // Case management modal
  const [selectedCase, setSelectedCase] = useState<{
    complaint: ComplaintItem;
    updates: ComplaintUpdate[];
    attachments: ComplaintAttachment[];
    notes: InvestigationNote[];
    reports: InvestigationReport[];
  } | null>(null);

  const [assignForm, setAssignForm] = useState({
    investigatorId: '',
    priority: 'High',
    deadline: '2026-12-30',
    instructions: '',
  });

  const [statusUpdateForm, setStatusUpdateForm] = useState({
    status: 'Under Review',
    message: '',
    correctiveAction: '',
  });

  const [disclosureReason, setDisclosureReason] = useState('');

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
    { id: 'complaints', label: 'Complaint Management', icon: FileWarning },
    { id: 'messages', label: 'Anonymous Inbox', icon: MessageSquareLock },
    { id: 'meetings', label: 'Meeting Requests', icon: Calendar },
    { id: 'wellbeing', label: 'Well-being Trends', icon: HeartPulse },
  ];

  async function loadAll() {
    try {
      const [aRes, cRes, wRes] = await Promise.all([
        apiFetch<HrAnalyticsResponse>('/api/analytics/hr'),
        apiFetch<{ complaints: ComplaintItem[] }>('/api/complaints'),
        apiFetch<typeof wellbeingOrg>('/api/assessments/analytics/org'),
      ]);
      setAnalytics(aRes);
      setComplaints(cRes.complaints);
      setWellbeingOrg(wRes);
      if (!assignForm.investigatorId && aRes.investigators.length > 0) {
        setAssignForm((f) => ({ ...f, investigatorId: String(aRes.investigators[0].id) }));
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load HR workspace.');
    }
  }

  useEffect(() => {
    loadAll();
  }, [activeTab]);

  async function openCase(id: number) {
    try {
      const data = await apiFetch<NonNullable<typeof selectedCase>>(`/api/complaints/${id}`);
      setSelectedCase(data);
      setStatusUpdateForm({
        status: data.complaint.status,
        message: '',
        correctiveAction: data.complaint.correctiveAction || '',
      });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load case details.');
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/complaints/${selectedCase.complaint.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          investigatorId: Number(assignForm.investigatorId),
          priority: assignForm.priority,
          deadline: assignForm.deadline,
          instructions: assignForm.instructions,
        }),
      });
      onNotify('success', res.message);
      setAssignForm({ ...assignForm, instructions: '' });
      await openCase(selectedCase.complaint.id);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Assignment failed.');
    }
  }

  async function handleStatusUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    try {
      await apiFetch(`/api/complaints/${selectedCase.complaint.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(statusUpdateForm),
      });
      onNotify('success', `Complaint updated to ${statusUpdateForm.status}.`);
      await openCase(selectedCase.complaint.id);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleDiscloseIdentity(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    try {
      await apiFetch(`/api/complaints/${selectedCase.complaint.id}/disclose`, {
        method: 'POST',
        body: JSON.stringify({ reason: disclosureReason }),
      });
      onNotify('info', 'Authorized identity disclosure logged in audit trail.');
      setDisclosureReason('');
      await openCase(selectedCase.complaint.id);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Disclosure failed.');
    }
  }

  const uniqueCategories = Array.from(new Set(complaints.map((c) => c.category)));
  const uniqueDepts = Array.from(new Set(complaints.map((c) => c.department)));

  const filtered = complaints.filter((c) => {
    if (catFilter && c.category !== catFilter) return false;
    if (statusFilter && c.status !== statusFilter) return false;
    if (deptFilter && c.department !== deptFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!c.referenceId.toLowerCase().includes(q) && !c.title.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <WorkspaceShell
      user={user}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={(tabId) => {
        setSelectedCase(null);
        setActiveTab(tabId);
      }}
      subViewKey={selectedCase ? `case:${selectedCase.complaint.id}` : null}
      subViewLabel={selectedCase ? `Case ${selectedCase.complaint.referenceId}` : null}
      onExitSubView={() => setSelectedCase(null)}
      onRestoreSubView={(key) => {
        if (key.startsWith('case:')) {
          const id = Number(key.slice(5));
          if (!Number.isNaN(id)) openCase(id);
        }
      }}
      onLogout={onLogout}
      onNotify={onNotify}
    >
      {!selectedCase && activeTab === 'overview' && analytics && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#334B67]">HR Grievance &amp; Compliance Overview</h1>
            <p className="text-sm text-[#52606D] mt-0.5">
              Live database-backed workforce metrics for {user.organisationName}. Anonymous reporter identities remain protected.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <KpiCard label="Total Employees" value={analytics.kpis.totalEmployees} />
            <KpiCard label="Total Complaints" value={analytics.kpis.totalComplaints} />
            <KpiCard label="Pending" value={analytics.kpis.pendingComplaints} />
            <KpiCard label="Investigating" value={analytics.kpis.underInvestigation} />
            <KpiCard label="Resolved" value={analytics.kpis.resolvedComplaints} />
            <KpiCard label="Avg Resolution" value={`${analytics.kpis.avgResolutionDays}d`} />
            <KpiCard label="Counselling Req." value={analytics.kpis.counsellingRequests} />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Monthly Complaint Trends */}
            <div className="lg:col-span-6 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#334B67] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#78A99B]" />
                <span>Monthly Complaint Trends</span>
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52606D' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52606D' }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="submitted" name="Submitted" stroke="#334B67" fill="#334B67" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#78A99B" fill="#78A99B" fillOpacity={0.25} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Department-wise Complaints */}
            <div className="lg:col-span-6 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#334B67]">Department-Wise Complaint Distribution</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.departmentDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52606D' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52606D' }} />
                    <Tooltip />
                    <Bar dataKey="complaints" name="Complaints" fill="#334B67" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="lg:col-span-12 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#334B67]">Complaint Category Distribution</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.categoryDistribution} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#52606D' }} />
                    <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 11, fill: '#343B43' }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Cases" fill="#78A99B" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            {/* Recent Authorised Complaints Quick Access */}
            <div className="lg:col-span-12 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[#334B67]">Recent Authorised Complaints</h2>
                <button onClick={() => setActiveTab('complaints')} className="text-xs font-medium text-[#334B67] hover:underline">
                  View Full Queue
                </button>
              </div>
              {complaints.length === 0 ? (
                <p className="text-sm text-[#52606D]">No authorised complaints recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8E5]">
                  {complaints.slice(0, 5).map((c) => (
                    <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-mono-num text-[#78A99B]">
                          {c.referenceId} · {c.category} · {c.department}
                        </div>
                        <div className="text-sm font-medium text-[#343B43] truncate">{c.title}</div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <StatusLabel status={c.status} />
                        <button
                          onClick={() => openCase(c.id)}
                          className="px-3 py-1.5 bg-[#334B67] text-white text-xs font-medium rounded-lg hover:bg-[#293D54] whitespace-nowrap"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COMPLAINT MANAGEMENT */}
      {!selectedCase && activeTab === 'complaints' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#334B67]">Authorised Complaint Queue</h1>
              <p className="text-xs text-[#52606D]">Filter by reference ID, department, category, or status. Privacy-restricted Counsellor-only cases are excluded automatically.</p>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Ref ID (MH-2026-...)"
                className="w-full pl-9 pr-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
            </div>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs">
              <option value="">All Categories</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs">
              <option value="">All Departments</option>
              {uniqueDepts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs">
              <option value="">All Statuses</option>
              {[
                'Submitted',
                'Under Review',
                'Assigned to Investigator',
                'Investigation in Progress',
                'Additional Information Required',
                'Action Recommended',
                'Resolved',
                'Closed',
              ].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="No matching grievances" description="Adjust your search or filters to view authorised grievances." />
          ) : (
            <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8E5] bg-[#F6F8F7] text-xs font-semibold text-[#52606D]">
                      <th className="py-3 px-4">Ref ID</th>
                      <th className="py-3 px-4">Title &amp; Category</th>
                      <th className="py-3 px-4">Reporter</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Investigator</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    {filtered.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F6F8F7]/60">
                        <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#334B67] whitespace-nowrap">{c.referenceId}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#343B43]">{c.title}</div>
                          <div className="text-xs text-[#52606D]">{c.category} · {c.priority}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#52606D]">
                          <div>{c.reporterDisplay}</div>
                          <div className="text-[11px] capitalize text-[#78A99B]">{c.privacyMode}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#52606D]">{c.department}</td>
                        <td className="py-3 px-4 text-xs text-[#52606D]">{c.assignedInvestigatorName || 'Unassigned'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusLabel status={c.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openCase(c.id)}
                            className="px-3 py-1.5 bg-[#334B67] text-white text-xs font-medium rounded-lg hover:bg-[#293D54] whitespace-nowrap"
                          >
                            Review &amp; Act
                          </button>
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

      {!selectedCase && activeTab === 'messages' && <MessagingPortal user={user} onNotify={onNotify} />}

      {!selectedCase && activeTab === 'meetings' && (
        <MeetingsPanel user={user} employeesForStaff={analytics?.employees || []} onNotify={onNotify} />
      )}

      {/* AGGREGATED & ANONYMISED WELLBEING ANALYTICS */}
      {!selectedCase && activeTab === 'wellbeing' && wellbeingOrg && (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-bold text-[#334B67]">Anonymised Organisational Well-Being Trends</h1>
            <p className="text-xs text-[#52606D] mt-1">
              Strict privacy boundary: HR views only aggregated metrics across departments and screening categories—never individual answers or personal scores.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#334B67]">Aggregate Concern Level Distribution</h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={wellbeingOrg.byConcern}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                    <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#52606D' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52606D' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Screenings" fill="#78A99B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#334B67]">Department Average Strain Index (%)</h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={wellbeingOrg.byDepartment}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                    <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#52606D' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52606D' }} />
                    <Tooltip />
                    <Bar dataKey="avgStrain" name="Avg Strain %" fill="#334B67" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CASE MANAGEMENT DETAIL SUBPAGE */}
      {selectedCase && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8E5]">
            <div>
              <div className="text-xs font-mono-num font-semibold text-[#78A99B]">
                COMPLAINT DETAILS · {selectedCase.complaint.referenceId}
              </div>
              <h1 className="text-xl font-bold text-[#334B67] mt-0.5">{selectedCase.complaint.title}</h1>
            </div>
            <StatusLabel status={selectedCase.complaint.status} />
          </div>
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="text-xs text-[#52606D]">
                Reporter: <strong>{selectedCase.complaint.reporterDisplay}</strong>
                {selectedCase.complaint.reporterEmail ? ` (${selectedCase.complaint.reporterEmail})` : ''} · Category: {selectedCase.complaint.category} · Dept: {selectedCase.complaint.department}
              </div>
              <p className="text-sm bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg p-4">{selectedCase.complaint.description}</p>
            </div>

            {selectedCase.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedCase.attachments.map((att) => (
                  <button
                    key={att.id}
                    onClick={() => downloadProtectedFile(`/api/complaints/attachments/${att.id}/download`, att.file_name)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] rounded-lg text-xs text-[#334B67]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{att.file_name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Submitted Investigation Reports */}
            {selectedCase.reports.length > 0 && (
              <div className="border border-[#78A99B] bg-[#F6F8F7] rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-[#285447]">Submitted Investigation Report</div>
                {selectedCase.reports.map((rep) => (
                  <div key={rep.id} className="text-xs space-y-1.5 text-[#343B43]">
                    <div><strong>Investigator:</strong> {rep.investigator_name} · <span className="font-mono-num">{rep.submitted_at}</span></div>
                    <div><strong>Summary:</strong> {rep.summary}</div>
                    <div><strong>Findings:</strong> {rep.findings}</div>
                    <div><strong>Evidence Reviewed:</strong> {rep.evidence_reviewed}</div>
                    <div><strong>Recommended Actions:</strong> {rep.recommended_actions}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Assign to Investigator */}
            <form onSubmit={handleAssign} className="border border-[#E2E8E5] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#334B67]">Assign / Reassign Investigator</div>
              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  required
                  value={assignForm.investigatorId}
                  onChange={(e) => setAssignForm({ ...assignForm, investigatorId: e.target.value })}
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                >
                  {(analytics?.investigators || []).map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.full_name}
                    </option>
                  ))}
                </select>
                <select
                  value={assignForm.priority}
                  onChange={(e) => setAssignForm({ ...assignForm, priority: e.target.value })}
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                >
                  <option value="Low">Low Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="High">High Priority</option>
                  <option value="Urgent">Urgent Priority</option>
                </select>
                <input
                  type="date"
                  required
                  value={assignForm.deadline}
                  onChange={(e) => setAssignForm({ ...assignForm, deadline: e.target.value })}
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs font-mono-num"
                />
              </div>
              <textarea
                required
                minLength={5}
                rows={2}
                value={assignForm.instructions}
                onChange={(e) => setAssignForm({ ...assignForm, instructions: e.target.value })}
                placeholder="Investigation instructions and scope..."
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
              <button type="submit" className="px-4 py-2 bg-[#334B67] text-white text-xs font-semibold rounded-lg">
                Assign Case to Investigator
              </button>
            </form>

            {/* Update Status & Resolution */}
            <form onSubmit={handleStatusUpdate} className="border border-[#E2E8E5] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#334B67]">Update Status / Record Corrective Resolution</div>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={statusUpdateForm.status}
                  onChange={(e) => setStatusUpdateForm({ ...statusUpdateForm, status: e.target.value })}
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                >
                  {[
                    'Submitted',
                    'Under Review',
                    'Assigned to Investigator',
                    'Investigation in Progress',
                    'Additional Information Required',
                    'Action Recommended',
                    'Resolved',
                    'Closed',
                  ].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <input
                  value={statusUpdateForm.message}
                  onChange={(e) => setStatusUpdateForm({ ...statusUpdateForm, message: e.target.value })}
                  placeholder="Update note visible to employee"
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={statusUpdateForm.correctiveAction}
                onChange={(e) => setStatusUpdateForm({ ...statusUpdateForm, correctiveAction: e.target.value })}
                placeholder="Documented corrective actions taken (for resolution/closure)"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
              <button type="submit" className="px-4 py-2 bg-[#78A99B] text-white text-xs font-semibold rounded-lg">
                Save Status &amp; Notify Employee
              </button>
            </form>

            {/* Formal Identity Disclosure Process (only if anonymous/not yet disclosed) */}
            {!selectedCase.complaint.disclosureAuthorized && (
              <form onSubmit={handleDiscloseIdentity} className="border border-[#D9AD64] bg-[#FFFBF2] rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-[#9A5B13]">Formal Identity Disclosure Protocol</div>
                <p className="text-[11px] text-[#52606D]">
                  Required only under documented legal or imminent safety exceptions. Permanently logged in organisation audit logs.
                </p>
                <div className="flex gap-2">
                  <input
                    required
                    minLength={15}
                    value={disclosureReason}
                    onChange={(e) => setDisclosureReason(e.target.value)}
                    placeholder="Documented legal or safety justification (min 15 chars)"
                    className="flex-1 px-3 py-1.5 border border-[#CBD5E1] bg-white rounded-lg text-xs"
                  />
                  <button type="submit" className="px-3 py-1.5 bg-[#9A5B13] text-white text-xs font-semibold rounded-lg whitespace-nowrap">
                    Authorise Disclosure
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
