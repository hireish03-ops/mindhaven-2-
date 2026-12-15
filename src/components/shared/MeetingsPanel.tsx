import React, { useEffect, useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AuthUser, MeetingRequestItem } from '../../types.ts';
import { EmptyState, Modal, StatusLabel } from '../ui/Primitives.tsx';

export function MeetingsPanel({
  user,
  employeesForStaff = [],
  onNotify,
}: {
  user: AuthUser;
  employeesForStaff?: { id: number; full_name: string; department: string }[];
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [meetings, setMeetings] = useState<MeetingRequestItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [actionMeeting, setActionMeeting] = useState<MeetingRequestItem | null>(null);
  const [actionType, setActionType] = useState<'Proposed Alternative' | 'Declined'>('Proposed Alternative');
  const [proposedDate, setProposedDate] = useState('');
  const [responseNote, setResponseNote] = useState('');

  const [form, setForm] = useState({
    targetRole: user.role === 'employee' ? 'hr' : 'employee',
    targetUserId: '',
    title: '',
    purpose: '',
    preferredDate: '2026-12-20 11:00',
    method: 'Video Call' as 'Video Call' | 'In-Person' | 'Phone',
  });

  async function loadMeetings() {
    try {
      const data = await apiFetch<{ meetings: MeetingRequestItem[] }>('/api/meetings');
      setMeetings(data.meetings);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load meetings.');
    }
  }

  useEffect(() => {
    loadMeetings();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/meetings', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          targetUserId: form.targetUserId ? Number(form.targetUserId) : undefined,
        }),
      });
      onNotify('success', 'Meeting request submitted.');
      setCreateOpen(false);
      setForm({ ...form, title: '', purpose: '' });
      loadMeetings();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not schedule meeting.');
    }
  }

  async function handleQuickStatus(id: number, status: 'Accepted' | 'Completed') {
    try {
      await apiFetch(`/api/meetings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('success', `Meeting ${status.toLowerCase()}.`);
      loadMeetings();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!actionMeeting) return;
    try {
      await apiFetch(`/api/meetings/${actionMeeting.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: actionType,
          proposedDate: actionType === 'Proposed Alternative' ? proposedDate : undefined,
          responseNote,
        }),
      });
      onNotify('success', 'Meeting response sent.');
      setActionMeeting(null);
      setProposedDate('');
      setResponseNote('');
      loadMeetings();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update meeting.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#3730A3]">Meeting Management</h2>
          <p className="text-xs text-[#565472] mt-0.5">
            Schedule confidential consultations, propose alternative slots, or confirm upcoming appointments.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{user.role === 'employee' ? 'Request Meeting' : 'Schedule Employee Meeting'}</span>
        </button>
      </div>

      {meetings.length === 0 ? (
        <EmptyState
          title="No meeting requests"
          description="You can request an HR check-in or confidential well-being appointment anytime."
          actionLabel="Request Meeting"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="bg-white border border-[#E5E3F1] rounded-2xl overflow-hidden shadow-[0_2px_12px_rgba(37,36,58,0.03)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E3F1] bg-[#F8F7FC] text-xs font-semibold text-[#565472]">
                  <th className="py-3.5 px-4">Subject</th>
                  <th className="py-3.5 px-4">With</th>
                  <th className="py-3.5 px-4">Date &amp; Method</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3F1]">
                {meetings.map((m) => (
                  <tr key={m.id} className="hover:bg-[#EEF2FF]/35 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#3730A3]">{m.title}</div>
                      <div className="text-xs text-[#565472] mt-0.5">{m.purpose}</div>
                      {m.response_note && <div className="text-xs text-[#0F766E] mt-1 font-medium">Note: {m.response_note}</div>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#565472]">
                      {user.role === 'employee' ? m.target_name || m.target_role.toUpperCase() : m.requester_name || 'Employee'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono-num">
                      <div className="flex items-center gap-1.5 text-[#25243A]">
                        <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>{m.proposed_date || m.preferred_date}</span>
                      </div>
                      <div className="text-[#787596] mt-0.5">{m.method}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel status={m.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {m.status === 'Pending' || m.status === 'Proposed Alternative' ? (
                          <>
                            <button
                              onClick={() => handleQuickStatus(m.id, 'Accepted')}
                              className="px-3 py-1.5 text-xs font-semibold bg-[#3730A3] text-white rounded-lg hover:bg-[#312E81]"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => {
                                setActionMeeting(m);
                                setActionType('Proposed Alternative');
                                setProposedDate(m.preferred_date);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold border border-[#D3CFE6] text-[#3730A3] rounded-lg hover:bg-[#EEF2FF]"
                            >
                              Propose Time
                            </button>
                            <button
                              onClick={() => {
                                setActionMeeting(m);
                                setActionType('Declined');
                              }}
                              className="px-3 py-1.5 text-xs font-semibold border border-[#FECDD3] text-[#BE123C] rounded-lg hover:bg-[#FFF1F2]"
                            >
                              Decline
                            </button>
                          </>
                        ) : m.status === 'Accepted' && user.role !== 'employee' ? (
                          <button
                            onClick={() => handleQuickStatus(m.id, 'Completed')}
                            className="px-3 py-1.5 text-xs font-semibold border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] rounded-lg hover:bg-[#DCFCE7]"
                          >
                            Mark Completed
                          </button>
                        ) : (
                          <span className="text-xs text-[#787596]">—</span>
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

      <Modal open={createOpen} title="Request or Schedule Meeting" onClose={() => setCreateOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          {user.role === 'employee' ? (
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Request Meeting With</label>
              <select
                value={form.targetRole}
                onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
              >
                <option value="hr">HR People Relations</option>
                <option value="counsellor">Workplace Counsellor</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Select Employee</label>
              <select
                required
                value={form.targetUserId}
                onChange={(e) => setForm({ ...form, targetUserId: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
              >
                <option value="">Choose employee...</option>
                {employeesForStaff.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.department})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">Meeting Subject *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Case Check-in or Support Consultation"
              className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">Purpose *</label>
            <textarea
              required
              rows={3}
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Preferred Date &amp; Time *</label>
              <input
                required
                value={form.preferredDate}
                onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                placeholder="YYYY-MM-DD HH:MM"
                className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Method</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as 'Video Call' | 'In-Person' | 'Phone' })}
                className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
              >
                <option value="Video Call">Video Call</option>
                <option value="In-Person">In-Person</option>
                <option value="Phone">Phone</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm font-medium border border-[#D3CFE6] text-[#3730A3] rounded-xl hover:bg-[#F8F7FC]">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3]">
              Submit Request
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(actionMeeting)}
        title={actionType === 'Proposed Alternative' ? 'Propose Alternative Meeting Time' : 'Decline Meeting Request'}
        onClose={() => setActionMeeting(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleActionSubmit} className="space-y-4">
          {actionType === 'Proposed Alternative' && (
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Proposed Date &amp; Time *</label>
              <input
                required
                value={proposedDate}
                onChange={(e) => setProposedDate(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm font-mono-num"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">
              {actionType === 'Declined' ? 'Explanation (Required) *' : 'Note (Optional)'}
            </label>
            <textarea
              required={actionType === 'Declined'}
              minLength={actionType === 'Declined' ? 5 : 0}
              rows={3}
              value={responseNote}
              onChange={(e) => setResponseNote(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#D3CFE6] rounded-xl text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActionMeeting(null)} className="px-4 py-2 text-sm font-medium border border-[#D3CFE6] text-[#3730A3] rounded-xl hover:bg-[#F8F7FC]">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3]">
              Send Response
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
