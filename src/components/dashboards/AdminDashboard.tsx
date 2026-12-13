import React, { useEffect, useState } from 'react';
import {
  Building2,
  ClipboardList,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiFetch, downloadProtectedFile, getAuthToken } from '../../lib/api.ts';
import type { AuthUser, CompanyDocumentItem } from '../../types.ts';
import { KpiCard, Modal, StatusLabel } from '../ui/Primitives.tsx';
import { WorkspaceShell, type NavTab } from '../shared/WorkspaceShell.tsx';

interface AdminUserRow {
  id: number;
  email: string;
  role: string;
  full_name: string;
  is_active: number;
  employee_code: string;
  department: string;
  designation: string;
  created_at: string;
}

interface InvitationRow {
  id: number;
  token: string;
  email: string;
  role: string;
  department: string;
  expires_at: string;
  status: string;
}

interface AuditRow {
  id: number;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  details: string;
  created_at: string;
}

export function AdminDashboard({
  user,
  onLogout,
  onNotify,
}: {
  user: AuthUser;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [org, setOrg] = useState<Record<string, unknown> | null>(null);
  const [roleCounts, setRoleCounts] = useState<{ role: string; total: number; active: number }[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [documents, setDocuments] = useState<CompanyDocumentItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  const [roleFilter, setRoleFilter] = useState('');
  const [userSearch, setUserSearch] = useState('');

  // Org settings form
  const [orgForm, setOrgForm] = useState({
    name: '',
    industry: '',
    contactNumber: '',
    address: '',
    registrationDeadline: '',
    maxEmployees: '',
    maxHr: '',
    maxCounsellors: '',
    maxInvestigators: '',
  });

  // Invite form
  const [invForm, setInvForm] = useState({
    email: '',
    role: 'employee',
    department: 'Engineering',
    expiresAt: '2027-06-30',
  });

  // Direct user create modal
  const [userModal, setUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    role: 'employee',
    department: 'Engineering',
    password: '',
  });

  // Document upload form
  const [docForm, setDocForm] = useState({ title: '', category: 'Workplace Conduct', description: '' });
  const [docFile, setDocFile] = useState<File | null>(null);

  // Demo reset confirm modal
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Company Profile & Limits', icon: LayoutDashboard },
    { id: 'users', label: 'User Accounts', icon: Users },
    { id: 'invitations', label: 'Onboarding Invitations', icon: KeyRound },
    { id: 'documents', label: 'Policy Documents', icon: FileText },
    { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
  ];

  async function loadAll() {
    try {
      const [ov, usr, inv, doc, aud] = await Promise.all([
        apiFetch<{ organisation: Record<string, unknown>; roleCounts: typeof roleCounts }>('/api/admin/overview'),
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiFetch<{ invitations: InvitationRow[] }>('/api/admin/invitations'),
        apiFetch<{ documents: CompanyDocumentItem[] }>('/api/documents'),
        apiFetch<{ logs: AuditRow[] }>('/api/admin/audit-logs'),
      ]);
      setOrg(ov.organisation);
      setRoleCounts(ov.roleCounts);
      setUsers(usr.users);
      setInvitations(inv.invitations);
      setDocuments(doc.documents);
      setAuditLogs(aud.logs);

      setOrgForm({
        name: String(ov.organisation['name'] || ''),
        industry: String(ov.organisation['industry'] || ''),
        contactNumber: String(ov.organisation['contact_number'] || ''),
        address: String(ov.organisation['address'] || ''),
        registrationDeadline: String(ov.organisation['registration_deadline'] || ''),
        maxEmployees: String(ov.organisation['max_employees'] || 150),
        maxHr: String(ov.organisation['max_hr'] || 5),
        maxCounsellors: String(ov.organisation['max_counsellors'] || 3),
        maxInvestigators: String(ov.organisation['max_investigators'] || 5),
      });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load admin workspace.');
    }
  }

  useEffect(() => {
    loadAll();
  }, [activeTab]);

  async function saveOrgSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/organisation', {
        method: 'PATCH',
        body: JSON.stringify(orgForm),
      });
      onNotify('success', 'Organisation settings and seat limits saved.');
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    }
  }

  async function toggleUserStatus(u: AdminUserRow) {
    try {
      await apiFetch(`/api/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: u.is_active !== 1 }),
      });
      onNotify('success', `Account ${u.is_active === 1 ? 'deactivated' : 'activated'}.`);
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function createDirectUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/users/direct', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      onNotify('success', 'Account provisioned.');
      setUserModal(false);
      setNewUser({ fullName: '', email: '', role: 'employee', department: 'Engineering', password: '' });
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to create user.');
    }
  }

  async function createInvitation(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ token: string; message: string }>('/api/admin/invitations', {
        method: 'POST',
        body: JSON.stringify(invForm),
      });
      onNotify('success', res.message);
      setInvForm({ ...invForm, email: '' });
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not issue invitation.');
    }
  }

  async function revokeInvite(id: number) {
    try {
      await apiFetch(`/api/admin/invitations/${id}`, { method: 'DELETE' });
      onNotify('info', 'Invitation revoked.');
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to revoke.');
    }
  }

  async function uploadDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!docFile) {
      onNotify('error', 'Select a PDF or DOCX file.');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('title', docForm.title);
      fd.append('category', docForm.category);
      fd.append('description', docForm.description);
      fd.append('file', docFile);

      const token = getAuthToken();
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      onNotify('success', 'Policy document published to Employee Rights.');
      setDocForm({ title: '', category: 'Workplace Conduct', description: '' });
      setDocFile(null);
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed.');
    }
  }

  async function deleteDocument(id: number) {
    try {
      await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
      onNotify('info', 'Policy document removed.');
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  async function handleDemoReset() {
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/demo-reset', { method: 'POST' });
      onNotify('success', res.message);
      setResetConfirmOpen(false);
      loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reset failed.');
    }
  }

  const getCount = (role: string) => roleCounts.find((r) => r.role === role)?.total || 0;
  const filteredUsers = users.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (userSearch) {
      const q = userSearch.toLowerCase();
      if (!`${u.full_name} ${u.email} ${u.department}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <WorkspaceShell user={user} tabs={tabs} activeTab={activeTab} onSelectTab={setActiveTab} onLogout={onLogout} onNotify={onNotify}>
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#334B67]">Organisation Administrator Console</h1>
              <p className="text-sm text-[#52606D] mt-0.5">
                Governance boundary: Administrators manage accounts, limits, policies, and audit trails—and never access confidential complaints or counselling notes.
              </p>
            </div>
            {user.isDemoOrg && (
              <button
                onClick={() => setResetConfirmOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 border border-[#D9AD64] bg-[#FFFBF2] text-[#9A5B13] text-xs font-semibold rounded-lg hover:bg-[#FEF3C7]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Demo Dataset</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KpiCard label="Employees" value={`${getCount('employee')} / ${orgForm.maxEmployees}`} />
            <KpiCard label="HR Personnel" value={`${getCount('hr')} / ${orgForm.maxHr}`} />
            <KpiCard label="Counsellors" value={`${getCount('counsellor')} / ${orgForm.maxCounsellors}`} />
            <KpiCard label="Investigators" value={`${getCount('investigator')} / ${orgForm.maxInvestigators}`} />
          </div>

          <form onSubmit={saveOrgSettings} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-[#334B67]">
              <Building2 className="w-4 h-4 text-[#78A99B]" />
              <span>Company Profile &amp; Onboarding Limits ({String(org?.['org_code'] || '')})</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Organisation Name</label>
                <input value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Industry</label>
                <input value={orgForm.industry} onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Contact Number</label>
                <input value={orgForm.contactNumber} onChange={(e) => setOrgForm({ ...orgForm, contactNumber: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Registration Deadline</label>
                <input type="date" value={orgForm.registrationDeadline} onChange={(e) => setOrgForm({ ...orgForm, registrationDeadline: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Address</label>
                <input value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max Employees</label>
                <input type="number" min={1} value={orgForm.maxEmployees} onChange={(e) => setOrgForm({ ...orgForm, maxEmployees: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max HR</label>
                <input type="number" min={1} value={orgForm.maxHr} onChange={(e) => setOrgForm({ ...orgForm, maxHr: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max Counsellors</label>
                <input type="number" min={1} value={orgForm.maxCounsellors} onChange={(e) => setOrgForm({ ...orgForm, maxCounsellors: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Max Investigators</label>
                <input type="number" min={1} value={orgForm.maxInvestigators} onChange={(e) => setOrgForm({ ...orgForm, maxInvestigators: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
              </div>
            </div>
            <button type="submit" className="px-5 py-2.5 bg-[#334B67] text-white text-sm font-medium rounded-lg">
              Save Organisation Settings
            </button>
          </form>
        </div>
      )}

      {/* USER ACCOUNT MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#334B67]">User Accounts ({filteredUsers.length})</h1>
              <p className="text-xs text-[#52606D]">Activate, deactivate, or directly provision role accounts within authorised seat limits.</p>
            </div>
            <button
              onClick={() => setUserModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Account</span>
            </button>
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-wrap gap-3">
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search name, email, or department..."
              className="flex-1 min-w-[200px] px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs"
            />
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded-lg text-xs">
              <option value="">All Roles</option>
              <option value="employee">Employee</option>
              <option value="hr">HR</option>
              <option value="counsellor">Counsellor</option>
              <option value="investigator">Investigator</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-[#F6F8F7] border-b border-[#E2E8E5] text-xs font-semibold text-[#52606D]">
                  <tr>
                    <th className="py-3 px-4">Name &amp; Code</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8E5]">
                  {filteredUsers.slice(0, 60).map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#343B43]">{u.full_name}</div>
                        <div className="text-[11px] font-mono-num text-[#64748B]">{u.employee_code}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#52606D]">{u.email}</td>
                      <td className="py-2.5 px-4 text-xs uppercase font-mono-num text-[#334B67]">{u.role}</td>
                      <td className="py-2.5 px-4 text-xs text-[#52606D]">{u.department}</td>
                      <td className="py-2.5 px-4"><StatusLabel status={u.is_active === 1 ? 'Active' : 'Deactivated'} /></td>
                      <td className="py-2.5 px-4 text-right">
                        {u.id !== user.id && (
                          <button
                            onClick={() => toggleUserStatus(u)}
                            className="px-2.5 py-1 text-xs border border-[#CBD5E1] rounded-md hover:bg-[#F6F8F7]"
                          >
                            {u.is_active === 1 ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ONBOARDING INVITATIONS */}
      {activeTab === 'invitations' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#334B67]">Generate Onboarding Invitation</h2>
            <form onSubmit={createInvitation} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Invitee Email *</label>
                <input type="email" required value={invForm.email} onChange={(e) => setInvForm({ ...invForm, email: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Assigned Role</label>
                <select value={invForm.role} onChange={(e) => setInvForm({ ...invForm, role: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm">
                  <option value="employee">Employee</option>
                  <option value="hr">HR Personnel</option>
                  <option value="counsellor">Counsellor</option>
                  <option value="investigator">Investigator</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Department</label>
                <input required value={invForm.department} onChange={(e) => setInvForm({ ...invForm, department: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Expiry Date</label>
                <input type="date" required value={invForm.expiresAt} onChange={(e) => setInvForm({ ...invForm, expiresAt: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
              </div>
              <button type="submit" className="w-full py-2.5 bg-[#334B67] text-white text-sm font-semibold rounded-lg">
                Issue Invitation Token
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8E5] text-sm font-semibold text-[#334B67]">Issued Invitations</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[#F6F8F7] border-b border-[#E2E8E5] text-xs font-semibold text-[#52606D]">
                  <tr>
                    <th className="py-3 px-4">Token</th>
                    <th className="py-3 px-4">Email &amp; Dept</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8E5]">
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#334B67]">{inv.token}</td>
                      <td className="py-3 px-4 text-xs">
                        <div>{inv.email}</div>
                        <div className="text-[#64748B]">{inv.department}</div>
                      </td>
                      <td className="py-3 px-4 text-xs uppercase font-mono-num">{inv.role}</td>
                      <td className="py-3 px-4 text-xs font-mono-num">{inv.expires_at}</td>
                      <td className="py-3 px-4"><StatusLabel status={inv.status} /></td>
                      <td className="py-3 px-4 text-right">
                        {inv.status === 'pending' && (
                          <button onClick={() => revokeInvite(inv.id)} className="text-xs text-[#8E3530] hover:underline">
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* POLICY DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#334B67]">Upload Policy Document</h2>
            <form onSubmit={uploadDocument} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Policy Title *</label>
                <input required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <input required value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Summary</label>
                <textarea rows={3} value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Document File (PDF or DOCX) *</label>
                <input type="file" accept=".pdf,.docx" required onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="text-xs" />
              </div>
              <button type="submit" className="w-full py-2.5 bg-[#334B67] text-white text-sm font-semibold rounded-lg">
                Publish Document
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 space-y-3">
            {documents.map((d) => (
              <div key={d.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#78A99B]">{d.category}</div>
                  <div className="text-sm font-bold text-[#334B67]">{d.title}</div>
                  <div className="text-xs text-[#52606D] mt-0.5">{d.description}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => downloadProtectedFile(`/api/documents/${d.id}/download`, d.file_name)}
                    className="p-2 border border-[#CBD5E1] rounded-lg text-[#334B67]"
                    title="Download"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteDocument(d.id)}
                    className="p-2 border border-[#CBD5E1] rounded-lg text-[#8E3530]"
                    title="Remove"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#334B67]">Organisational Security &amp; Governance Audit Log</h2>
            <span className="text-xs font-mono-num text-[#64748B]">Latest {auditLogs.length} events</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F6F8F7] border-b border-[#E2E8E5] text-[#52606D]">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor Role</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Resource</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono-num text-[#64748B] whitespace-nowrap">{log.created_at}</td>
                    <td className="py-2.5 px-4 uppercase font-mono-num text-[#334B67]">{log.actor_role}</td>
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-[#343B43]">{log.action}</td>
                    <td className="py-2.5 px-4 font-mono-num text-[#52606D]">
                      {log.resource_type}#{log.resource_id}
                    </td>
                    <td className="py-2.5 px-4 text-[#343B43]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={userModal} title="Create Direct Account" onClose={() => setUserModal(false)} maxWidth="max-w-md">
        <form onSubmit={createDirectUser} className="space-y-3">
          <input required placeholder="Full Name" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          <input type="email" required placeholder="Work Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm">
            <option value="employee">Employee</option>
            <option value="hr">HR Personnel</option>
            <option value="counsellor">Counsellor</option>
            <option value="investigator">Investigator</option>
          </select>
          <input required placeholder="Department" value={newUser.department} onChange={(e) => setNewUser({ ...newUser, department: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          <input type="password" required minLength={8} placeholder="Temporary Password (min 8 chars)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">Provision User</button>
          </div>
        </form>
      </Modal>

      <Modal open={resetConfirmOpen} title="Reset Demonstration Dataset" onClose={() => setResetConfirmOpen(false)} maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-[#52606D]">
            This restores <strong>MINDHAVEN Technologies Pvt. Ltd.</strong> back to its original 120 employees, 15 interconnected complaints, 6 counselling requests, and demo baseline. Other registered organisations are completely unaffected.
          </p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setResetConfirmOpen(false)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">Cancel</button>
            <button onClick={handleDemoReset} className="px-4 py-2 text-sm bg-[#9A5B13] text-white font-semibold rounded-lg">Confirm Reset</button>
          </div>
        </div>
      </Modal>
    </WorkspaceShell>
  );
}
