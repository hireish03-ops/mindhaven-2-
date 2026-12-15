import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  HeartHandshake,
  History,
  LayoutDashboard,
  MessageSquareLock,
  Shield,
} from 'lucide-react';
import { apiFetch, downloadProtectedFile, getAuthToken } from '../../lib/api.ts';
import type {
  AuthUser,
  CompanyDocumentItem,
  ComplaintAttachment,
  ComplaintItem,
  ComplaintUpdate,
  CounsellingRequestItem,
  CounsellingSessionItem,
  MeetingRequestItem,
} from '../../types.ts';
import { EmptyState, KpiCard, StatusLabel } from '../ui/Primitives.tsx';
import { MeetingsPanel } from '../shared/MeetingsPanel.tsx';
import { MessagingPortal } from '../shared/MessagingPortal.tsx';
import { WellbeingModule } from '../shared/WellbeingModule.tsx';
import { WorkspaceShell, type NavTab } from '../shared/WorkspaceShell.tsx';

const CATEGORIES = [
  'Workplace Harassment',
  'Sexual Harassment',
  'Bullying',
  'Discrimination',
  'Salary Issues',
  'Unfair Treatment',
  'Work Pressure',
  'Management Misconduct',
  'Workplace Safety',
  'Leave and Benefits Issues',
  'Other Concerns',
];

const TIMELINE_STAGES = [
  'Submitted',
  'Under Review',
  'Assigned to Investigator',
  'Investigation in Progress',
  'Additional Information Required',
  'Action Recommended',
  'Resolved',
  'Closed',
];

export function EmployeeDashboard({
  user,
  onLogout,
  onNotify,
}: {
  user: AuthUser;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [counsellingReqs, setCounsellingReqs] = useState<CounsellingRequestItem[]>([]);
  const [sessions, setSessions] = useState<CounsellingSessionItem[]>([]);
  const [meetings, setMeetings] = useState<MeetingRequestItem[]>([]);
  const [documents, setDocuments] = useState<CompanyDocumentItem[]>([]);

  // Complaint Form
  const [cForm, setCForm] = useState({
    title: '',
    category: CATEGORIES[0],
    description: '',
    department: user.department || 'Engineering',
    incidentDate: new Date().toISOString().slice(0, 10),
    incidentLocation: '',
    additionalInfo: '',
    privacyMode: 'anonymous' as 'anonymous' | 'confidential' | 'restricted',
    restrictedTarget: 'hr_only' as 'hr_only' | 'counsellor_only' | 'hr_and_counsellor',
  });
  const [files, setFiles] = useState<FileList | null>(null);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  // Complaint Detail Subview
  const [detailData, setDetailData] = useState<{
    complaint: ComplaintItem;
    updates: ComplaintUpdate[];
    attachments: ComplaintAttachment[];
  } | null>(null);
  const [wellbeingSubView, setWellbeingSubView] = useState<{ key: string | null; label: string | null }>({
    key: null,
    label: null,
  });
  const [wellbeingResetSignal, setWellbeingResetSignal] = useState(0);

  // Counselling request form
  const [cReqForm, setCReqForm] = useState({
    reason: '',
    preferredDate: '2026-12-20 11:00',
    preferredMethod: 'Video Call' as 'Video Call' | 'In-Person' | 'Phone' | 'Anonymous Text',
    isAnonymous: true,
  });

  // History filter
  const [statusFilter, setStatusFilter] = useState('');

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'raise', label: 'Raise a Complaint', icon: FilePlus2 },
    { id: 'history', label: 'Complaint History', icon: History },
    { id: 'messages', label: 'Anonymous Messaging', icon: MessageSquareLock },
    { id: 'meetings', label: 'Meetings', icon: Calendar },
    { id: 'wellbeing', label: 'Well-being Screenings', icon: HeartHandshake },
    { id: 'counselling', label: 'Counselling Support', icon: Shield },
    { id: 'rights', label: 'Employee Rights', icon: BookOpen },
  ];

  async function loadData() {
    try {
      const [compRes, cReqRes, sessRes, meetRes, docRes] = await Promise.all([
        apiFetch<{ complaints: ComplaintItem[] }>('/api/complaints'),
        apiFetch<{ requests: CounsellingRequestItem[] }>('/api/counselling/requests'),
        apiFetch<{ sessions: CounsellingSessionItem[] }>('/api/counselling/sessions'),
        apiFetch<{ meetings: MeetingRequestItem[] }>('/api/meetings'),
        apiFetch<{ documents: CompanyDocumentItem[] }>('/api/documents'),
      ]);
      setComplaints(compRes.complaints);
      setCounsellingReqs(cReqRes.requests);
      setSessions(sessRes.sessions);
      setMeetings(meetRes.meetings);
      setDocuments(docRes.documents);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to refresh dashboard data.');
    }
  }

  useEffect(() => {
    loadData();
  }, [activeTab]);

  async function handleRaiseComplaint(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingComplaint(true);
    try {
      const fd = new FormData();
      fd.append('title', cForm.title);
      fd.append('category', cForm.category);
      fd.append('description', cForm.description);
      fd.append('department', cForm.department);
      fd.append('incidentDate', cForm.incidentDate);
      fd.append('incidentLocation', cForm.incidentLocation);
      fd.append('additionalInfo', cForm.additionalInfo);
      fd.append('privacyMode', cForm.privacyMode);
      if (cForm.privacyMode === 'restricted') {
        fd.append('restrictedTarget', cForm.restrictedTarget);
      }
      if (files) {
        Array.from(files).slice(0, 3).forEach((f) => fd.append('documents', f));
      }

      const token = getAuthToken();
      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');

      onNotify('success', `Complaint ${data.referenceId} submitted securely.`);
      setCForm({
        ...cForm,
        title: '',
        description: '',
        incidentLocation: '',
        additionalInfo: '',
      });
      setFiles(null);
      await loadData();
      setActiveTab('history');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not submit complaint.');
    } finally {
      setSubmittingComplaint(false);
    }
  }

  async function openComplaintDetail(id: number) {
    try {
      const data = await apiFetch<{
        complaint: ComplaintItem;
        updates: ComplaintUpdate[];
        attachments: ComplaintAttachment[];
      }>(`/api/complaints/${id}`);
      setDetailData(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load complaint timeline.');
    }
  }

  async function handleCounsellingRequest(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/counselling/requests', {
        method: 'POST',
        body: JSON.stringify(cReqForm),
      });
      onNotify('success', 'Counselling session request submitted.');
      setCReqForm({ ...cReqForm, reason: '' });
      loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not submit counselling request.');
    }
  }

  const pendingCount = complaints.filter((c) => ['Submitted', 'Under Review', 'Additional Information Required'].includes(c.status)).length;
  const investigatingCount = complaints.filter((c) => ['Assigned to Investigator', 'Investigation in Progress', 'Action Recommended'].includes(c.status)).length;
  const resolvedCount = complaints.filter((c) => ['Resolved', 'Closed'].includes(c.status)).length;
  const upcomingMeetings = meetings.filter((m) => ['Pending', 'Accepted', 'Proposed Alternative'].includes(m.status));

  const filteredComplaints = complaints.filter((c) => (!statusFilter ? true : c.status === statusFilter));

  return (
    <WorkspaceShell
      user={user}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={(tabId) => {
        setDetailData(null);
        setWellbeingSubView({ key: null, label: null });
        setActiveTab(tabId);
      }}
      subViewKey={detailData ? `case:${detailData.complaint.id}` : activeTab === 'wellbeing' ? wellbeingSubView.key : null}
      subViewLabel={
        detailData ? `Case ${detailData.complaint.referenceId}` : activeTab === 'wellbeing' ? wellbeingSubView.label : null
      }
      onExitSubView={() => {
        setDetailData(null);
        setWellbeingResetSignal((n) => n + 1);
      }}
      onRestoreSubView={(key) => {
        if (key.startsWith('case:')) {
          const id = Number(key.slice(5));
          if (!Number.isNaN(id)) openComplaintDetail(id);
        }
      }}
      onLogout={onLogout}
      onNotify={onNotify}
    >
      {!detailData && activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#25243A]">Welcome back, {user.fullName}</h1>
              <p className="text-sm text-[#565472] mt-0.5">
                {user.department} · {user.organisationName}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveTab('raise')}
                className="px-4 py-2 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm whitespace-nowrap"
              >
                Raise a Complaint
              </button>
              <button
                onClick={() => setActiveTab('wellbeing')}
                className="px-4 py-2 bg-white border border-[#D3CFE6] text-[#0F766E] text-sm font-semibold rounded-xl hover:bg-[#F0FDFA] hover:border-[#0D9488] whitespace-nowrap transition-colors"
              >
                Well-being Check-In
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <KpiCard label="Total Submitted" value={complaints.length} tone="indigo" />
            <KpiCard label="Pending Review" value={pendingCount} tone="amber" />
            <KpiCard label="Under Investigation" value={investigatingCount} tone="coral" />
            <KpiCard label="Resolved / Closed" value={resolvedCount} tone="emerald" />
            <KpiCard label="Counselling Requests" value={counsellingReqs.length} tone="teal" />
            <KpiCard label="Upcoming Meetings" value={upcomingMeetings.length} tone="indigo" />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#25243A]">Recent Grievance Activity</h2>
                <button onClick={() => setActiveTab('history')} className="text-xs font-semibold text-[#3730A3] hover:underline">
                  View All
                </button>
              </div>
              {complaints.length === 0 ? (
                <p className="text-sm text-[#565472]">You have not submitted any complaints.</p>
              ) : (
                <div className="divide-y divide-[#E5E3F1]">
                  {complaints.slice(0, 4).map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs font-mono-num font-semibold text-[#0F766E]">
                          {c.referenceId} · {c.privacyMode}
                        </div>
                        <div className="text-sm font-semibold text-[#25243A] truncate">{c.title}</div>
                        <div className="text-xs text-[#565472] truncate">{c.latestUpdate || c.category}</div>
                      </div>
                      <div className="shrink-0 flex items-center gap-3">
                        <StatusLabel status={c.status} />
                        <button
                          onClick={() => openComplaintDetail(c.id)}
                          className="text-xs font-semibold text-[#3730A3] hover:underline whitespace-nowrap"
                        >
                          Timeline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-4">
              <h2 className="text-base font-bold text-[#25243A]">Upcoming Appointments &amp; Support</h2>
              {upcomingMeetings.length === 0 && sessions.filter((s) => s.status === 'Scheduled').length === 0 ? (
                <p className="text-sm text-[#565472]">No upcoming meetings scheduled right now.</p>
              ) : (
                <div className="space-y-3">
                  {upcomingMeetings.slice(0, 3).map((m) => (
                    <div key={m.id} className="p-3.5 bg-[#F8F7FC] border border-[#E5E3F1] rounded-xl space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#25243A]">{m.title}</span>
                        <StatusLabel status={m.status} />
                      </div>
                      <div className="text-xs font-mono-num text-[#565472]">
                        {m.proposed_date || m.preferred_date} · {m.method}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button
                onClick={() => setActiveTab('messages')}
                className="w-full py-2.5 border border-[#D3CFE6] rounded-xl text-xs font-semibold text-[#3730A3] hover:bg-[#EEF2FF] transition-colors"
              >
                Open Anonymous Support Inbox
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RAISE A COMPLAINT */}
      {!detailData && activeTab === 'raise' && (
        <div className="max-w-3xl space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#25243A]">Raise a Workplace Grievance</h1>
            <p className="text-sm text-[#565472] mt-1">
              Choose your privacy tier carefully. Anonymous reports store your account separately so your identity is never exposed to HR or investigators.
            </p>
          </div>

          <form onSubmit={handleRaiseComplaint} className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-5">
            {/* 3 Privacy Tiers */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#25243A]">1. Privacy Preference *</label>
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  {
                    key: 'anonymous',
                    title: 'Anonymous Reporting',
                    desc: 'Identity masked from HR, counsellors, and investigators.',
                    activeRing: 'border-[#0D9488] bg-[#F0FDFA] shadow-sm',
                    titleColor: 'text-[#0F766E]',
                  },
                  {
                    key: 'confidential',
                    title: 'Confidential Reporting',
                    desc: 'Identity visible only to authorised HR personnel.',
                    activeRing: 'border-[#3730A3] bg-[#EEF2FF] shadow-sm',
                    titleColor: 'text-[#3730A3]',
                  },
                  {
                    key: 'restricted',
                    title: 'Restricted Visibility',
                    desc: 'Restrict explicitly to HR only, Counsellor only, or both.',
                    activeRing: 'border-[#F97360] bg-[#FFF4F2] shadow-sm',
                    titleColor: 'text-[#C2412D]',
                  },
                ].map((opt) => {
                  const isActive = cForm.privacyMode === opt.key;
                  return (
                    <button
                      type="button"
                      key={opt.key}
                      onClick={() => setCForm({ ...cForm, privacyMode: opt.key as 'anonymous' | 'confidential' | 'restricted' })}
                      className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                        isActive ? opt.activeRing : 'border-[#E5E3F1] bg-white hover:bg-[#F8F7FC]'
                      }`}
                    >
                      <div className={`text-sm font-bold ${isActive ? opt.titleColor : 'text-[#25243A]'}`}>{opt.title}</div>
                      <div className="text-xs text-[#565472] mt-1">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>

              {cForm.privacyMode === 'restricted' && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-[#25243A] mb-1">Restrict Visibility To:</label>
                  <select
                    value={cForm.restrictedTarget}
                    onChange={(e) => setCForm({ ...cForm, restrictedTarget: e.target.value as 'hr_only' | 'counsellor_only' | 'hr_and_counsellor' })}
                    className="w-full sm:w-72 px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                  >
                    <option value="hr_only">HR Only</option>
                    <option value="counsellor_only">Counsellor Only</option>
                    <option value="hr_and_counsellor">HR and Counsellor</option>
                  </select>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Complaint Title *</label>
                <input
                  required
                  minLength={5}
                  value={cForm.title}
                  onChange={(e) => setCForm({ ...cForm, title: e.target.value })}
                  placeholder="Concise summary of the concern"
                  className="w-full px-3.5 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Category *</label>
                <select
                  value={cForm.category}
                  onChange={(e) => setCForm({ ...cForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Department *</label>
                <input
                  required
                  value={cForm.department}
                  onChange={(e) => setCForm({ ...cForm, department: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Incident Date *</label>
                <input
                  type="date"
                  required
                  value={cForm.incidentDate}
                  onChange={(e) => setCForm({ ...cForm, incidentDate: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#3730A3]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Incident Location *</label>
                <input
                  required
                  value={cForm.incidentLocation}
                  onChange={(e) => setCForm({ ...cForm, incidentLocation: e.target.value })}
                  placeholder="Office floor, remote channel, or hub"
                  className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Detailed Description *</label>
                <textarea
                  required
                  minLength={15}
                  rows={5}
                  value={cForm.description}
                  onChange={(e) => setCForm({ ...cForm, description: e.target.value })}
                  placeholder="Describe what occurred, approximate times, and any witnesses or context..."
                  className="w-full px-3.5 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Supporting Documents (Optional · PDF, DOCX, PNG, JPG · Max 3 files)</label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  onChange={(e) => setFiles(e.target.files)}
                  className="block w-full text-xs text-[#565472] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#EEF2FF] file:text-[#3730A3] hover:file:bg-[#E0E7FF]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#25243A] mb-1">Optional Additional Information</label>
                <input
                  value={cForm.additionalInfo}
                  onChange={(e) => setCForm({ ...cForm, additionalInfo: e.target.value })}
                  placeholder="Preferred resolution or safety accommodation request"
                  className="w-full px-3.5 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submittingComplaint}
                className="px-6 py-2.5 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm disabled:opacity-60"
              >
                {submittingComplaint ? 'Submitting...' : 'Submit Grievance Securely'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* COMPLAINT HISTORY */}
      {!detailData && activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#25243A]">Your Complaint History</h1>
              <p className="text-xs text-[#565472] mt-0.5">Track progress timelines across anonymous, confidential, and restricted submissions.</p>
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-[#D3CFE6] rounded-lg text-xs text-[#25243A] focus:outline-none focus:border-[#3730A3]"
            >
              <option value="">All Statuses</option>
              {TIMELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {filteredComplaints.length === 0 ? (
            <EmptyState
              title="No complaints matching filter"
              description="Submit a new concern or clear the status filter to inspect all records."
              actionLabel="Raise a Complaint"
              onAction={() => setActiveTab('raise')}
            />
          ) : (
            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E3F1] bg-[#F8F7FC] text-xs font-semibold text-[#565472]">
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Complaint &amp; Category</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Privacy</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Latest Update</th>
                      <th className="py-3 px-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E3F1]">
                    {filteredComplaints.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F8F7FC]/70">
                        <td className="py-3.5 px-4 font-mono-num text-xs font-semibold text-[#3730A3] whitespace-nowrap">
                          {c.referenceId}
                          <div className="text-[11px] font-normal text-[#787596]">{c.createdAt.slice(0, 10)}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#25243A]">{c.title}</div>
                          <div className="text-xs text-[#565472]">{c.category}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#565472]">{c.department}</td>
                        <td className="py-3.5 px-4 text-xs capitalize text-[#0F766E] font-medium">
                          {c.privacyMode}
                          {c.privacyMode === 'restricted' ? ` (${c.restrictedTarget.replace(/_/g, ' ')})` : ''}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusLabel status={c.status} />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#565472] max-w-xs truncate">{c.latestUpdate || 'Logged'}</td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => openComplaintDetail(c.id)}
                            className="px-3 py-1.5 text-xs font-semibold border border-[#D3CFE6] rounded-lg text-[#3730A3] hover:bg-[#EEF2FF] whitespace-nowrap"
                          >
                            View Timeline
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

      {!detailData && activeTab === 'messages' && <MessagingPortal user={user} onNotify={onNotify} />}

      {!detailData && activeTab === 'meetings' && <MeetingsPanel user={user} onNotify={onNotify} />}

      {!detailData && activeTab === 'wellbeing' && (
        <WellbeingModule
          onNotify={onNotify}
          onCounsellingRequested={loadData}
          resetSignal={wellbeingResetSignal}
          onSubViewChange={(key, label) => setWellbeingSubView({ key, label })}
        />
      )}

      {/* COUNSELLING SUPPORT */}
      {!detailData && activeTab === 'counselling' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#25243A]">Request Confidential Counselling</h2>
            <p className="text-xs text-[#565472]">
              Connect with an accredited Workplace Counsellor. Counselling records are strictly separate from HR files.
            </p>
            <form onSubmit={handleCounsellingRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#25243A] mb-1">What would you like support with? *</label>
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={cReqForm.reason}
                  onChange={(e) => setCReqForm({ ...cReqForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#25243A] mb-1">Preferred Date &amp; Time</label>
                  <input
                    required
                    value={cReqForm.preferredDate}
                    onChange={(e) => setCReqForm({ ...cReqForm, preferredDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#3730A3]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#25243A] mb-1">Method</label>
                  <select
                    value={cReqForm.preferredMethod}
                    onChange={(e) => setCReqForm({ ...cReqForm, preferredMethod: e.target.value as 'Video Call' | 'In-Person' | 'Phone' | 'Anonymous Text' })}
                    className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
                  >
                    <option value="Video Call">Video Call</option>
                    <option value="In-Person">In-Person</option>
                    <option value="Phone">Phone</option>
                    <option value="Anonymous Text">Anonymous Text</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#25243A]">
                <input
                  type="checkbox"
                  checked={cReqForm.isAnonymous}
                  onChange={(e) => setCReqForm({ ...cReqForm, isAnonymous: e.target.checked })}
                />
                <span>Request anonymously initially</span>
              </label>
              <button type="submit" className="w-full py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl shadow-sm">
                Submit Counselling Request
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-3">
              <h3 className="text-base font-bold text-[#25243A]">Your Counselling Requests</h3>
              {counsellingReqs.length === 0 ? (
                <p className="text-sm text-[#565472]">No counselling requests yet.</p>
              ) : (
                <div className="divide-y divide-[#E5E3F1]">
                  {counsellingReqs.map((r) => (
                    <div key={r.id} className="py-3 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#25243A]">{r.reason}</div>
                        <div className="text-xs font-mono-num text-[#565472]">
                          {r.proposedDate || r.preferredDate} · {r.preferredMethod}
                        </div>
                        {r.counsellorNotes && <div className="text-xs text-[#0F766E] font-medium">Counsellor: {r.counsellorNotes}</div>}
                      </div>
                      <StatusLabel status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-3">
              <h3 className="text-base font-bold text-[#25243A]">Scheduled &amp; Past Sessions</h3>
              {sessions.length === 0 ? (
                <p className="text-sm text-[#565472]">No sessions recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E5E3F1]">
                  {sessions.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-[#3730A3]">{s.counsellor_name}</div>
                        <div className="text-xs font-mono-num text-[#565472]">
                          {s.scheduled_at} · {s.method}
                        </div>
                      </div>
                      <StatusLabel status={s.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EMPLOYEE RIGHTS & POLICIES */}
      {!detailData && activeTab === 'rights' && (
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-bold text-[#25243A]">Employee Rights &amp; Organisational Policies</h1>
            <p className="text-xs text-[#565472] mt-1">
              Official workplace conduct charters, anti-retaliation guarantees, and grievance procedures published by {user.organisationName}.
            </p>
          </div>

          {documents.length === 0 ? (
            <EmptyState title="No policy documents uploaded yet" description="Your organisation administrator has not published policy files yet." />
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {documents.map((d) => (
                <div key={d.id} className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#0F766E]">
                      {d.category} · <span className="font-mono-num">{(d.file_size / 1024).toFixed(1)} KB</span>
                    </div>
                    <h3 className="text-base font-bold text-[#25243A] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#3730A3] shrink-0" />
                      <span>{d.title}</span>
                    </h3>
                    <p className="text-sm text-[#565472]">{d.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => downloadProtectedFile(`/api/documents/${d.id}/download`, d.file_name)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3730A3] text-white text-xs font-semibold rounded-lg hover:bg-[#312E81]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download {d.file_name.endsWith('.docx') ? 'DOCX' : 'PDF'}</span>
                    </button>
                    {d.mime_type === 'application/pdf' && (
                      <button
                        onClick={async () => {
                          const token = getAuthToken();
                          const res = await fetch(`/api/documents/${d.id}/download?inline=1`, {
                            headers: token ? { Authorization: `Bearer ${token}` } : {},
                          });
                          const blob = await res.blob();
                          const u = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = u;
                          link.target = '_blank';
                          link.rel = 'noopener';
                          link.click();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D3CFE6] text-[#3730A3] text-xs font-semibold rounded-lg hover:bg-[#EEF2FF]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View PDF</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* COMPLAINT TIMELINE & DETAIL SUBPAGE */}
      {detailData && (
        <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E3F1]">
            <div>
              <div className="text-xs font-mono-num font-semibold text-[#0F766E]">
                COMPLAINT DETAILS · {detailData.complaint.referenceId}
              </div>
              <h1 className="text-xl font-bold text-[#25243A] mt-0.5">{detailData.complaint.title}</h1>
            </div>
            <StatusLabel status={detailData.complaint.status} />
          </div>
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="text-xs text-[#565472]">
                {detailData.complaint.category} · {detailData.complaint.department} · Incident: {detailData.complaint.incidentDate} · Privacy: <strong className="capitalize text-[#3730A3]">{detailData.complaint.privacyMode}</strong>
              </div>
              <p className="text-sm text-[#25243A] bg-[#F8F7FC] border border-[#E5E3F1] rounded-xl p-4 leading-relaxed">
                {detailData.complaint.description}
              </p>
              {detailData.complaint.correctiveAction && (
                <div className="p-3.5 bg-[#ECFDF3] border border-[#BBF7D0] rounded-xl text-xs text-[#15803D]">
                  <strong>Resolution Action:</strong> {detailData.complaint.correctiveAction}
                </div>
              )}
            </div>

            {/* Visual Stage Progress */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#25243A]">Visual Progress Stages</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIMELINE_STAGES.map((stage) => {
                  const activeIdx = TIMELINE_STAGES.indexOf(detailData.complaint.status);
                  const stageIdx = TIMELINE_STAGES.indexOf(stage);
                  const reached = stageIdx <= activeIdx;
                  return (
                    <div
                      key={stage}
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold ${
                        stage === detailData.complaint.status
                          ? 'bg-[#3730A3] text-white border-[#3730A3] shadow-sm'
                          : reached
                          ? 'bg-[#CCFBF1] text-[#0F766E] border-[#0D9488]/40'
                          : 'bg-white text-[#787596] border-[#E5E3F1]'
                      }`}
                    >
                      {stage}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Public Timeline Updates */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#25243A]">Case Updates</div>
              <div className="space-y-2.5">
                {detailData.updates.map((u) => (
                  <div key={u.id} className="border border-[#E5E3F1] rounded-xl p-3.5 text-xs bg-[#F8F7FC]/60">
                    <div className="flex items-center justify-between text-[#565472]">
                      <strong className="text-[#3730A3]">{u.status}</strong>
                      <span className="font-mono-num">{u.created_at}</span>
                    </div>
                    <p className="text-[#25243A] mt-1">{u.message}</p>
                  </div>
                ))}
              </div>
            </div>

            {detailData.attachments.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#25243A]">Supporting Documents</div>
                <div className="flex flex-wrap gap-2">
                  {detailData.attachments.map((att) => (
                    <button
                      key={att.id}
                      onClick={() => downloadProtectedFile(`/api/complaints/attachments/${att.id}/download`, att.file_name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D3CFE6] rounded-lg text-xs text-[#3730A3] font-medium hover:bg-[#EEF2FF]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{att.file_name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
