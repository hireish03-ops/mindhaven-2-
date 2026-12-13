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
          <h2 className="text-xl font-bold text-[#334B67]">Meeting Management</h2>
          <p className="text-xs text-[#52606D] mt-0.5">
            Schedule confidential consultations, propose alternative slots, or confirm upcoming appointments.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] whitespace-nowrap"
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
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E5] bg-[#F6F8F7] text-xs font-semibold text-[#52606D]">
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">With</th>
                  <th className="py-3 px-4">Date &amp; Method</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {meetings.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F6F8F7]/60">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#334B67]">{m.title}</div>
                      <div className="text-xs text-[#52606D] mt-0.5">{m.purpose}</div>
                      {m.response_note && <div className="text-xs text-[#78A99B] mt-1">Note: {m.response_note}</div>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#52606D]">
                      {user.role === 'employee' ? m.target_name || m.target_role.toUpperCase() : m.requester_name || 'Employee'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono-num">
                      <div className="flex items-center gap-1.5 text-[#343B43]">
                        <Calendar className="w-3.5 h-3.5 text-[#78A99B]" />
                        <span>{m.proposed_date || m.preferred_date}</span>
                      </div>
                      <div className="text-[#64748B] mt-0.5">{m.method}</div>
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
                              className="px-2.5 py-1 text-xs font-medium bg-[#334B67] text-white rounded-md hover:bg-[#293D54]"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => {
                                setActionMeeting(m);
                                setActionType('Proposed Alternative');
                                setProposedDate(m.preferred_date);
                              }}
                              className="px-2.5 py-1 text-xs font-medium border border-[#CBD5E1] text-[#334B67] rounded-md hover:bg-[#F6F8F7]"
                            >
                              Propose Time
                            </button>
                            <button
                              onClick={() => {
                                setActionMeeting(m);
                                setActionType('Declined');
                              }}
                              className="px-2.5 py-1 text-xs font-medium border border-[#CBD5E1] text-[#8E3530] rounded-md hover:bg-[#FEF2F2]"
                            >
                              Decline
                            </button>
                          </>
                        ) : m.status === 'Accepted' && user.role !== 'employee' ? (
                          <button
                            onClick={() => handleQuickStatus(m.id, 'Completed')}
                            className="px-2.5 py-1 text-xs font-medium border border-[#CBD5E1] text-[#285447] rounded-md"
                          >
                            Mark Completed
                          </button>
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

      <Modal open={createOpen} title="Request or Schedule Meeting" onClose={() => setCreateOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          {user.role === 'employee' ? (
            <div>
              <label className="block text-xs font-medium mb-1">Request Meeting With</label>
              <select
                value={form.targetRole}
                onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
              >
                <option value="hr">HR People Relations</option>
                <option value="counsellor">Workplace Counsellor</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium mb-1">Select Employee</label>
              <select
                required
                value={form.targetUserId}
                onChange={(e) => setForm({ ...form, targetUserId: e.target.value })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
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
            <label className="block text-xs font-medium mb-1">Meeting Subject *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Case Check-in or Support Consultation"
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Purpose *</label>
            <textarea
              required
              rows={3}
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Preferred Date &amp; Time *</label>
              <input
                required
                value={form.preferredDate}
                onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                placeholder="YYYY-MM-DD HH:MM"
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Method</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as 'Video Call' | 'In-Person' | 'Phone' })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
              >
                <option value="Video Call">Video Call</option>
                <option value="In-Person">In-Person</option>
                <option value="Phone">Phone</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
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
            <label className="block text-xs font-medium mb-1">
              {actionType === 'Declined' ? 'Explanation (Required) *' : 'Note (Optional)'}
            </label>
            <textarea
              required={actionType === 'Declined'}
              minLength={actionType === 'Declined' ? 5 : 0}
              rows={3}
              value={responseNote}
              onChange={(e) => setResponseNote(e.target.value)}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActionMeeting(null)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
              Send Response
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
