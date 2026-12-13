import React, { useEffect, useState } from 'react';
import { Download, FileCheck2, LayoutDashboard, SearchCheck } from 'lucide-react';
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
import { WorkspaceShell, type NavTab } from '../shared/WorkspaceShell.tsx';

export function InvestigatorDashboard({
  user,
  onLogout,
  onNotify,
}: {
  user: AuthUser;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [cases, setCases] = useState<ComplaintItem[]>([]);

  const [selectedCase, setSelectedCase] = useState<{
    complaint: ComplaintItem;
    updates: ComplaintUpdate[];
    attachments: ComplaintAttachment[];
    notes: InvestigationNote[];
    reports: InvestigationReport[];
  } | null>(null);

  const [noteInput, setNoteInput] = useState('');
  const [progressUpdate, setProgressUpdate] = useState({ assignmentStatus: 'In Progress', publicUpdate: '' });
  const [reportForm, setReportForm] = useState({
    summary: '',
    findings: '',
    evidenceReviewed: '',
    recommendedActions: '',
  });

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'investigations', label: 'Assigned Investigations', icon: SearchCheck },
  ];

  async function loadCases() {
    try {
      const data = await apiFetch<{ complaints: ComplaintItem[] }>('/api/complaints');
      setCases(data.complaints);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load assigned cases.');
    }
  }

  useEffect(() => {
    loadCases();
  }, [activeTab]);

  async function openCase(id: number) {
    try {
      const data = await apiFetch<NonNullable<typeof selectedCase>>(`/api/complaints/${id}`);
      setSelectedCase(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not open case.');
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase || !noteInput.trim()) return;
    try {
      await apiFetch(`/api/complaints/${selectedCase.complaint.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput }),
      });
      setNoteInput('');
      onNotify('success', 'Confidential investigation note recorded.');
      await openCase(selectedCase.complaint.id);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save note.');
    }
  }

  async function handleUpdateProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    try {
      await apiFetch(`/api/complaints/${selectedCase.complaint.id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify(progressUpdate),
      });
      onNotify('success', 'Investigation progress updated and HR/Employee notified.');
      setProgressUpdate({ ...progressUpdate, publicUpdate: '' });
      await openCase(selectedCase.complaint.id);
      await loadCases();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update progress.');
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/complaints/${selectedCase.complaint.id}/report`, {
        method: 'POST',
        body: JSON.stringify(reportForm),
      });
      onNotify('success', res.message);
      setReportForm({ summary: '', findings: '', evidenceReviewed: '', recommendedActions: '' });
      await openCase(selectedCase.complaint.id);
      await loadCases();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not submit report.');
    }
  }

  const pending = cases.filter((c) => c.assignmentStatus === 'Assigned').length;
  const ongoing = cases.filter((c) => ['In Progress', 'Evidence Requested'].includes(c.assignmentStatus || '')).length;
  const completed = cases.filter((c) => ['Report Submitted', 'Completed'].includes(c.assignmentStatus || '') || ['Resolved', 'Closed'].includes(c.status)).length;
  const upcomingDeadlines = cases.filter((c) => c.assignmentDeadline && !['Resolved', 'Closed'].includes(c.status));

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
      subViewLabel={selectedCase ? `Investigation ${selectedCase.complaint.referenceId}` : null}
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
      {!selectedCase && activeTab === 'overview' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#334B67]">Investigator Workspace</h1>
            <p className="text-sm text-[#52606D] mt-0.5">
              Need-to-know access: You only view cases explicitly assigned to you. Reporter identities remain vaulted unless formally disclosed.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <KpiCard label="Assigned Cases" value={cases.length} />
            <KpiCard label="Pending Start" value={pending} />
            <KpiCard label="Ongoing" value={ongoing} />
            <KpiCard label="Completed" value={completed} />
            <KpiCard label="Active Deadlines" value={upcomingDeadlines.length} />
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#334B67]">Upcoming Investigation Deadlines</h2>
              <button onClick={() => setActiveTab('investigations')} className="text-xs font-medium text-[#334B67] hover:underline">
                Open Investigation Queue
              </button>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="text-sm text-[#52606D]">No active investigation deadlines.</p>
            ) : (
              <div className="divide-y divide-[#E2E8E5]">
                {upcomingDeadlines.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-mono-num text-[#78A99B]">
                        {c.referenceId} · Due {c.assignmentDeadline}
                      </div>
                      <div className="text-sm font-medium text-[#343B43]">{c.title}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <StatusLabel status={c.status} />
                      <button onClick={() => openCase(c.id)} className="px-3 py-1.5 bg-[#334B67] text-white text-xs font-medium rounded-lg">
                        Investigate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!selectedCase && activeTab === 'investigations' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-bold text-[#334B67]">Assigned Investigation Queue</h1>
            <p className="text-xs text-[#52606D]">Review evidence, add confidential notes, request additional info, and submit findings to HR.</p>
          </div>
          {cases.length === 0 ? (
            <EmptyState title="No assigned investigations" description="Cases assigned to you by HR will appear here." />
          ) : (
            <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8E5] bg-[#F6F8F7] text-xs font-semibold text-[#52606D]">
                      <th className="py-3 px-4">Ref ID</th>
                      <th className="py-3 px-4">Case &amp; Department</th>
                      <th className="py-3 px-4">Reporter Identity</th>
                      <th className="py-3 px-4">Deadline</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Workspace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    {cases.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F6F8F7]/60">
                        <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#334B67]">{c.referenceId}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#343B43]">{c.title}</div>
                          <div className="text-xs text-[#52606D]">{c.category} · {c.department}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#52606D]">{c.reporterDisplay}</td>
                        <td className="py-3 px-4 text-xs font-mono-num">{c.assignmentDeadline || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap"><StatusLabel status={c.status} /></td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openCase(c.id)}
                            className="px-3 py-1.5 bg-[#334B67] text-white text-xs font-medium rounded-lg"
                          >
                            Open Case File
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

      {/* CASE INVESTIGATION DETAIL SUBPAGE */}
      {selectedCase && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8E5]">
            <div>
              <div className="text-xs font-mono-num font-semibold text-[#78A99B]">
                INVESTIGATION FILE · {selectedCase.complaint.referenceId}
              </div>
              <h1 className="text-xl font-bold text-[#334B67] mt-0.5">{selectedCase.complaint.title}</h1>
            </div>
            <StatusLabel status={selectedCase.complaint.status} />
          </div>
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="text-xs text-[#52606D]">
                {selectedCase.complaint.category} · {selectedCase.complaint.department} · Identity: <strong>{selectedCase.complaint.reporterDisplay}</strong>
              </div>
              {selectedCase.complaint.assignmentInstructions && (
                <div className="p-3 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg text-xs text-[#334B67]">
                  <strong>HR Instructions:</strong> {selectedCase.complaint.assignmentInstructions}
                </div>
              )}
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

            {/* Update Investigation Progress */}
            <form onSubmit={handleUpdateProgress} className="border border-[#E2E8E5] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#334B67]">Update Investigation Progress</div>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={progressUpdate.assignmentStatus}
                  onChange={(e) => setProgressUpdate({ ...progressUpdate, assignmentStatus: e.target.value })}
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                >
                  <option value="In Progress">Investigation in Progress</option>
                  <option value="Evidence Requested">Request Additional Information</option>
                </select>
                <input
                  value={progressUpdate.publicUpdate}
                  onChange={(e) => setProgressUpdate({ ...progressUpdate, publicUpdate: e.target.value })}
                  placeholder="Status message visible to employee & HR"
                  className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                />
              </div>
              <button type="submit" className="px-4 py-2 bg-[#334B67] text-white text-xs font-semibold rounded-lg">
                Save Progress Update
              </button>
            </form>

            {/* Confidential Investigation Notes */}
            <div className="border border-[#E2E8E5] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#334B67]">Confidential Investigation Notes (Hidden from Employee)</div>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {selectedCase.notes.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No investigation notes recorded yet.</p>
                ) : (
                  selectedCase.notes.map((n) => (
                    <div key={n.id} className="p-2.5 bg-[#F6F8F7] rounded-lg text-xs">
                      <div className="font-semibold text-[#334B67]">
                        {n.author_name} · <span className="font-mono-num font-normal text-[#64748B]">{n.created_at}</span>
                      </div>
                      <p className="mt-1 text-[#343B43]">{n.note}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  required
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add confidential evidence or interview note..."
                  className="flex-1 px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
                />
                <button type="submit" className="px-4 py-2 bg-[#78A99B] text-white text-xs font-semibold rounded-lg">
                  Add Note
                </button>
              </form>
            </div>

            {/* Submit Formal Investigation Report */}
            <form onSubmit={handleSubmitReport} className="border border-[#334B67] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#334B67] flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-[#78A99B]" />
                <span>Submit Formal Investigation Report to HR</span>
              </div>
              <input
                required
                minLength={10}
                value={reportForm.summary}
                onChange={(e) => setReportForm({ ...reportForm, summary: e.target.value })}
                placeholder="Executive summary of investigation *"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
              <textarea
                required
                minLength={15}
                rows={3}
                value={reportForm.findings}
                onChange={(e) => setReportForm({ ...reportForm, findings: e.target.value })}
                placeholder="Detailed factual findings *"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
              <input
                required
                minLength={5}
                value={reportForm.evidenceReviewed}
                onChange={(e) => setReportForm({ ...reportForm, evidenceReviewed: e.target.value })}
                placeholder="Evidence & interviews reviewed *"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
              <textarea
                required
                minLength={10}
                rows={2}
                value={reportForm.recommendedActions}
                onChange={(e) => setReportForm({ ...reportForm, recommendedActions: e.target.value })}
                placeholder="Recommended corrective actions *"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
              />
              <button type="submit" className="px-4 py-2.5 bg-[#334B67] text-white text-xs font-semibold rounded-lg">
                Submit Report &amp; Recommend Action
              </button>
            </form>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
