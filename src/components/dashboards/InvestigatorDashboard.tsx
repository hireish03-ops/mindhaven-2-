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
            <h1 className="text-2xl font-bold text-[#25243A] tracking-tight">Investigator Workspace</h1>
            <p className="text-sm text-[#565472] mt-0.5">
              Need-to-know access: You only view cases explicitly assigned to you. Reporter identities remain vaulted unless formally disclosed.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <KpiCard label="Assigned Cases" value={cases.length} tone="indigo" />
            <KpiCard label="Pending Start" value={pending} tone="amber" />
            <KpiCard label="Ongoing" value={ongoing} tone="teal" />
            <KpiCard label="Completed" value={completed} tone="emerald" />
            <KpiCard label="Active Deadlines" value={upcomingDeadlines.length} tone="coral" />
          </div>

          <div className="bg-white border border-[#E5E3F1] rounded-xl p-6 space-y-4 shadow-[0_1px_2px_rgba(37,36,58,0.03)]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#25243A]">Upcoming Investigation Deadlines</h2>
              <button onClick={() => setActiveTab('investigations')} className="text-xs font-semibold text-[#3730A3] hover:text-[#312E81] hover:underline cursor-pointer">
                Open Investigation Queue
              </button>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="text-sm text-[#565472]">No active investigation deadlines.</p>
            ) : (
              <div className="divide-y divide-[#E5E3F1]">
                {upcomingDeadlines.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-mono-num font-semibold text-[#0F766E]">
                        {c.referenceId} · Due {c.assignmentDeadline}
                      </div>
                      <div className="text-sm font-medium text-[#25243A]">{c.title}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <StatusLabel status={c.status} />
                      <button
                        onClick={() => openCase(c.id)}
                        className="px-3 py-1.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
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
            <h1 className="text-xl font-bold text-[#25243A]">Assigned Investigation Queue</h1>
            <p className="text-xs text-[#565472]">Review evidence, add confidential notes, request additional info, and submit findings to HR.</p>
          </div>
          {cases.length === 0 ? (
            <EmptyState title="No assigned investigations" description="Cases assigned to you by HR will appear here." />
          ) : (
            <div className="bg-white border border-[#E5E3F1] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(37,36,58,0.03)]">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E3F1] bg-[#F8F7FC] text-xs font-semibold text-[#565472]">
                      <th className="py-3 px-4">Ref ID</th>
                      <th className="py-3 px-4">Case &amp; Department</th>
                      <th className="py-3 px-4">Reporter Identity</th>
                      <th className="py-3 px-4">Deadline</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Workspace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E3F1]">
                    {cases.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F8F7FC] transition-colors">
                        <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#3730A3]">{c.referenceId}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#25243A]">{c.title}</div>
                          <div className="text-xs text-[#565472]">{c.category} · {c.department}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#565472]">{c.reporterDisplay}</td>
                        <td className="py-3 px-4 text-xs font-mono-num text-[#565472]">{c.assignmentDeadline || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap"><StatusLabel status={c.status} /></td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openCase(c.id)}
                            className="px-3 py-1.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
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
        <div className="bg-white border border-[#E5E3F1] rounded-xl p-6 space-y-6 shadow-[0_1px_2px_rgba(37,36,58,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E3F1]">
            <div>
              <div className="text-xs font-mono-num font-semibold text-[#0F766E]">
                INVESTIGATION FILE · {selectedCase.complaint.referenceId}
              </div>
              <h1 className="text-xl font-bold text-[#25243A] mt-0.5">{selectedCase.complaint.title}</h1>
            </div>
            <StatusLabel status={selectedCase.complaint.status} />
          </div>
          <div className="space-y-6">
            <div className="space-y-2.5">
              <div className="text-xs text-[#565472]">
                {selectedCase.complaint.category} · {selectedCase.complaint.department} · Identity:{' '}
                <strong className="text-[#25243A]">{selectedCase.complaint.reporterDisplay}</strong>
              </div>
              {selectedCase.complaint.assignmentInstructions && (
                <div className="p-3.5 bg-[#EEF2FF] border border-[#C7D2FE] rounded-lg text-xs text-[#312E81]">
                  <strong>HR Instructions:</strong> {selectedCase.complaint.assignmentInstructions}
                </div>
              )}
              <p className="text-sm text-[#25243A] bg-[#F8F7FC] border border-[#E5E3F1] rounded-lg p-4 leading-relaxed">
                {selectedCase.complaint.description}
              </p>
            </div>

            {selectedCase.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedCase.attachments.map((att) => (
                  <button
                    key={att.id}
                    onClick={() => downloadProtectedFile(`/api/complaints/attachments/${att.id}/download`, att.file_name)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D3CFE6] bg-white hover:bg-[#EEF2FF] hover:border-[#3730A3] rounded-lg text-xs font-medium text-[#3730A3] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{att.file_name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Update Investigation Progress */}
            <form onSubmit={handleUpdateProgress} className="border border-[#E5E3F1] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#25243A]">Update Investigation Progress</div>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={progressUpdate.assignmentStatus}
                  onChange={(e) => setProgressUpdate({ ...progressUpdate, assignmentStatus: e.target.value })}
                  className="px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
                >
                  <option value="In Progress">Investigation in Progress</option>
                  <option value="Evidence Requested">Request Additional Information</option>
                </select>
                <input
                  value={progressUpdate.publicUpdate}
                  onChange={(e) => setProgressUpdate({ ...progressUpdate, publicUpdate: e.target.value })}
                  placeholder="Status message visible to employee & HR"
                  className="px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
                />
              </div>
              <button type="submit" className="px-4 py-2 bg-[#3730A3] hover:bg-[#312E81] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer">
                Save Progress Update
              </button>
            </form>

            {/* Confidential Investigation Notes */}
            <div className="border border-[#E5E3F1] rounded-xl p-4 space-y-3">
              <div className="text-sm font-semibold text-[#25243A]">Confidential Investigation Notes (Hidden from Employee)</div>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {selectedCase.notes.length === 0 ? (
                  <p className="text-xs text-[#787596]">No investigation notes recorded yet.</p>
                ) : (
                  selectedCase.notes.map((n) => (
                    <div key={n.id} className="p-2.5 bg-[#F8F7FC] border border-[#E5E3F1] rounded-lg text-xs">
                      <div className="font-semibold text-[#3730A3]">
                        {n.author_name} · <span className="font-mono-num font-normal text-[#787596]">{n.created_at}</span>
                      </div>
                      <p className="mt-1 text-[#25243A]">{n.note}</p>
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
                  className="flex-1 px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
                />
                <button type="submit" className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer">
                  Add Note
                </button>
              </form>
            </div>

            {/* Submit Formal Investigation Report */}
            <form onSubmit={handleSubmitReport} className="border border-[#C7D2FE] bg-[#F8F7FC]/60 rounded-xl p-5 space-y-3">
              <div className="text-sm font-semibold text-[#3730A3] flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-[#0D9488]" />
                <span>Submit Formal Investigation Report to HR</span>
              </div>
              <input
                required
                minLength={10}
                value={reportForm.summary}
                onChange={(e) => setReportForm({ ...reportForm, summary: e.target.value })}
                placeholder="Executive summary of investigation *"
                className="w-full px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
              />
              <textarea
                required
                minLength={15}
                rows={3}
                value={reportForm.findings}
                onChange={(e) => setReportForm({ ...reportForm, findings: e.target.value })}
                placeholder="Detailed factual findings *"
                className="w-full px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
              />
              <input
                required
                minLength={5}
                value={reportForm.evidenceReviewed}
                onChange={(e) => setReportForm({ ...reportForm, evidenceReviewed: e.target.value })}
                placeholder="Evidence & interviews reviewed *"
                className="w-full px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
              />
              <textarea
                required
                minLength={10}
                rows={2}
                value={reportForm.recommendedActions}
                onChange={(e) => setReportForm({ ...reportForm, recommendedActions: e.target.value })}
                placeholder="Recommended corrective actions *"
                className="w-full px-3 py-2 border border-[#D3CFE6] bg-white text-[#25243A] rounded-lg text-xs focus:outline-none focus:border-[#3730A3]"
              />
              <button type="submit" className="px-4 py-2.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer">
                Submit Report &amp; Recommend Action
              </button>
            </form>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
