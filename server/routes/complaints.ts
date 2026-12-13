import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { createNotification, recordAudit, requireAuth, requireRole, type AuthRequest } from '../auth.ts';
import { ATTACHMENTS_DIR, db } from '../db.ts';

export const complaintsRouter = Router();

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ATTACHMENTS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const validExt = ['.pdf', '.docx', '.png', '.jpg', '.jpeg'].includes(ext);
    if (ALLOWED_MIME.has(file.mimetype) && validExt) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, DOCX, PNG, and JPG files under 10MB are permitted.'));
    }
  },
});

const createComplaintSchema = z.object({
  title: z.string().min(5).max(200),
  category: z.string().min(2).max(100),
  description: z.string().min(15).max(5000),
  department: z.string().min(2).max(100),
  incidentDate: z.string().min(4).max(30),
  incidentLocation: z.string().min(2).max(200),
  additionalInfo: z.string().max(2000).optional(),
  privacyMode: z.enum(['anonymous', 'confidential', 'restricted']),
  restrictedTarget: z.enum(['none', 'hr_only', 'counsellor_only', 'hr_and_counsellor']).optional(),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional(),
});

function sanitizeComplaintForViewer(
  row: Record<string, unknown>,
  viewerRole: string,
  viewerUserId: number
): Record<string, unknown> {
  const privacy = String(row['privacy_mode']);
  const reporterId = Number(row['reporter_user_id'] || 0);
  const disclosed = Number(row['disclosure_authorized'] || 0) === 1;

  let reporterDisplay = 'Confidential Employee';
  let reporterEmail: string | null = null;

  if (reporterId === viewerUserId) {
    reporterDisplay = `${String(row['reporter_name'] || 'You')} (Self)`;
    reporterEmail = String(row['reporter_email'] || '');
  } else if (privacy === 'anonymous' && !disclosed) {
    // Critical privacy isolation: never leak identity on anonymous reports
    reporterDisplay = String(row['anonymous_alias'] || 'Anonymous Reporter');
    reporterEmail = null;
  } else if (viewerRole === 'investigator' && !disclosed) {
    // Investigators receive only case-essential info unless formal disclosure is authorized
    reporterDisplay = 'Protected Identity (Need-to-Know)';
    reporterEmail = null;
  } else if (viewerRole === 'hr' || viewerRole === 'counsellor') {
    reporterDisplay = String(row['reporter_name'] || 'Authorised Staff');
    reporterEmail = String(row['reporter_email'] || '');
  }

  return {
    id: row['id'],
    referenceId: row['reference_id'],
    title: row['title'],
    category: row['category'],
    description: row['description'],
    department: row['department'],
    incidentDate: row['incident_date'],
    incidentLocation: row['incident_location'],
    additionalInfo: row['additional_info'] || '',
    privacyMode: row['privacy_mode'],
    restrictedTarget: row['restricted_target'],
    status: row['status'],
    priority: row['priority'],
    correctiveAction: row['corrective_action'] || '',
    createdAt: row['created_at'],
    updatedAt: row['updated_at'],
    latestUpdate: row['latest_update'] || '',
    reporterDisplay,
    reporterEmail,
    disclosureAuthorized: disclosed,
    assignedInvestigatorName: row['investigator_name'] || null,
    assignmentDeadline: row['assignment_deadline'] || null,
    assignmentStatus: row['assignment_status'] || null,
  };
}

complaintsRouter.get('/', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'admin') {
    res.status(403).json({ error: 'Organisation administrators do not have access to confidential employee complaints.' });
    return;
  }

  const category = String(req.query['category'] || '').trim();
  const status = String(req.query['status'] || '').trim();
  const department = String(req.query['department'] || '').trim();
  const search = String(req.query['search'] || '').trim().toLowerCase();

  const baseSelect = `
    SELECT c.*,
      v.reporter_user_id, v.anonymous_alias, v.disclosure_authorized,
      ru.full_name as reporter_name, ru.email as reporter_email,
      ca.deadline as assignment_deadline, ca.status as assignment_status,
      iu.full_name as investigator_name,
      (SELECT message FROM complaint_updates cu WHERE cu.complaint_id = c.id AND cu.is_public_to_employee = 1 ORDER BY cu.id DESC LIMIT 1) as latest_update
    FROM complaints c
    JOIN complaint_identity_vault v ON v.complaint_id = c.id
    JOIN users ru ON ru.id = v.reporter_user_id
    LEFT JOIN complaint_assignments ca ON ca.complaint_id = c.id
    LEFT JOIN users iu ON iu.id = ca.investigator_id
    WHERE c.organisation_id = ?
  `;

  let rows: Record<string, unknown>[] = [];
  if (u.role === 'employee') {
    rows = db
      .prepare(`${baseSelect} AND v.reporter_user_id = ? ORDER BY c.id DESC`)
      .all(u.organisationId, u.id) as Record<string, unknown>[];
  } else if (u.role === 'hr') {
    rows = db
      .prepare(
        `${baseSelect} AND NOT (c.privacy_mode = 'restricted' AND c.restricted_target = 'counsellor_only') ORDER BY c.id DESC`
      )
      .all(u.organisationId) as Record<string, unknown>[];
  } else if (u.role === 'counsellor') {
    rows = db
      .prepare(
        `${baseSelect} AND (c.privacy_mode = 'restricted' AND c.restricted_target IN ('counsellor_only', 'hr_and_counsellor')) ORDER BY c.id DESC`
      )
      .all(u.organisationId) as Record<string, unknown>[];
  } else if (u.role === 'investigator') {
    rows = db
      .prepare(`${baseSelect} AND ca.investigator_id = ? ORDER BY c.id DESC`)
      .all(u.organisationId, u.id) as Record<string, unknown>[];
  }

  const filtered = rows
    .filter((r) => {
      if (category && r['category'] !== category) return false;
      if (status && r['status'] !== status) return false;
      if (department && r['department'] !== department) return false;
      if (search) {
        const ref = String(r['reference_id'] || '').toLowerCase();
        const title = String(r['title'] || '').toLowerCase();
        if (!ref.includes(search) && !title.includes(search)) return false;
      }
      return true;
    })
    .map((r) => sanitizeComplaintForViewer(r, u.role, u.id));

  res.json({ complaints: filtered });
});

complaintsRouter.post('/', requireAuth, upload.array('documents', 3), (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'admin') {
    res.status(403).json({ error: 'Use an employee account to submit a workplace grievance.' });
    return;
  }

  const parsed = createComplaintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all required complaint fields.' });
    return;
  }

  const d = parsed.data;
  const restrictedTarget = d.privacyMode === 'restricted' ? d.restrictedTarget || 'hr_only' : 'none';
  const priority = d.priority || (['Sexual Harassment', 'Workplace Harassment', 'Workplace Safety'].includes(d.category) ? 'High' : 'Medium');

  const created = db.transaction(() => {
    const seqRow = db.prepare('SELECT COUNT(*) as c FROM complaints').get() as { c: number };
    const nextNum = seqRow.c + 1;
    const referenceId = `MH-${new Date().getFullYear()}-${String(nextNum).padStart(4, '0')}`;

    const cRes = db
      .prepare(
        `INSERT INTO complaints (
          organisation_id, reference_id, title, category, description, department,
          incident_date, incident_location, additional_info, privacy_mode, restricted_target,
          status, priority
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)`
      )
      .run(
        u.organisationId,
        referenceId,
        d.title.trim(),
        d.category,
        d.description.trim(),
        d.department.trim(),
        d.incidentDate,
        d.incidentLocation.trim(),
        (d.additionalInfo || '').trim(),
        d.privacyMode,
        restrictedTarget,
        priority
      );
    const complaintId = Number(cRes.lastInsertRowid);

    const alias = `Anonymous Reporter #MH-${String(complaintId).padStart(2, '0')}`;
    db.prepare(
      `INSERT INTO complaint_identity_vault (complaint_id, organisation_id, reporter_user_id, anonymous_alias)
       VALUES (?, ?, ?, ?)`
    ).run(complaintId, u.organisationId, u.id, alias);

    db.prepare(
      `INSERT INTO complaint_updates (complaint_id, organisation_id, status, message, actor_role, is_public_to_employee)
       VALUES (?, ?, 'Submitted', ?, ?, 1)`
    ).run(
      complaintId,
      u.organisationId,
      `Grievance logged with ${d.privacyMode} privacy controls.`,
      u.role
    );

    const files = (req.files as Express.Multer.File[]) || [];
    for (const f of files) {
      db.prepare(
        `INSERT INTO complaint_attachments (complaint_id, organisation_id, file_name, stored_name, mime_type, file_size, uploaded_by_role)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(complaintId, u.organisationId, f.originalname, f.filename, f.mimetype, f.size, u.role);
    }

    // Notify authorised recipients only (without leaking anonymous identity!)
    if (d.privacyMode === 'restricted' && restrictedTarget === 'counsellor_only') {
      const counsellors = db
        .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'counsellor' AND is_active = 1`)
        .all(u.organisationId) as { id: number }[];
      for (const c of counsellors) {
        createNotification(
          u.organisationId,
          c.id,
          'complaint',
          `Restricted Concern Logged (${referenceId})`,
          `A ${d.category} concern restricted to Counsellor view was submitted in ${d.department}.`,
          'grievances'
        );
      }
    } else {
      const hrUsers = db
        .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'hr' AND is_active = 1`)
        .all(u.organisationId) as { id: number }[];
      for (const h of hrUsers) {
        createNotification(
          u.organisationId,
          h.id,
          'complaint',
          `New Grievance Submitted (${referenceId})`,
          `A ${d.privacyMode} ${d.category} report was filed in ${d.department}.`,
          'complaints'
        );
      }
    }

    createNotification(
      u.organisationId,
      u.id,
      'complaint',
      `Complaint Received (${referenceId})`,
      `Your complaint "${d.title.trim()}" has been recorded with ${d.privacyMode} protection.`,
      'history'
    );

    // Do NOT log reporter user ID in audit logs when anonymous
    recordAudit(
      u.organisationId,
      d.privacyMode === 'anonymous' ? null : u.id,
      d.privacyMode === 'anonymous' ? 'anonymous_reporter' : u.role,
      'COMPLAINT_SUBMITTED',
      'complaint',
      referenceId,
      `Submitted ${d.privacyMode} complaint (${d.category}) in ${d.department}.`
    );

    return { complaintId, referenceId };
  })();

  res.status(201).json({
    id: created.complaintId,
    referenceId: created.referenceId,
    message: `Complaint ${created.referenceId} submitted securely.`,
  });
});

complaintsRouter.get('/:id', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'admin') {
    res.status(403).json({ error: 'Organisation administrators cannot view confidential complaint details.' });
    return;
  }

  const complaintId = Number(req.params.id);
  const row = db
    .prepare(
      `SELECT c.*,
        v.reporter_user_id, v.anonymous_alias, v.disclosure_authorized, v.disclosure_reason, v.disclosed_at,
        ru.full_name as reporter_name, ru.email as reporter_email,
        ca.investigator_id, ca.deadline as assignment_deadline, ca.status as assignment_status,
        ca.instructions as assignment_instructions, ca.priority as assignment_priority,
        iu.full_name as investigator_name
       FROM complaints c
       JOIN complaint_identity_vault v ON v.complaint_id = c.id
       JOIN users ru ON ru.id = v.reporter_user_id
       LEFT JOIN complaint_assignments ca ON ca.complaint_id = c.id
       LEFT JOIN users iu ON iu.id = ca.investigator_id
       WHERE c.id = ? AND c.organisation_id = ?`
    )
    .get(complaintId, u.organisationId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  // Enforce role & visibility authorisation
  if (u.role === 'employee' && Number(row['reporter_user_id']) !== u.id) {
    res.status(403).json({ error: 'You are not authorised to view this complaint.' });
    return;
  }
  if (u.role === 'hr' && row['privacy_mode'] === 'restricted' && row['restricted_target'] === 'counsellor_only') {
    res.status(403).json({ error: 'This complaint is restricted to Counsellor visibility.' });
    return;
  }
  if (u.role === 'counsellor' && !(row['privacy_mode'] === 'restricted' && ['counsellor_only', 'hr_and_counsellor'].includes(String(row['restricted_target'])))) {
    res.status(403).json({ error: 'You are not authorised to view this complaint.' });
    return;
  }
  if (u.role === 'investigator' && Number(row['investigator_id'] || 0) !== u.id) {
    res.status(403).json({ error: 'Investigators may only access complaints assigned to them.' });
    return;
  }

  const updates = db
    .prepare(
      `SELECT id, status, message, actor_role, is_public_to_employee, created_at
       FROM complaint_updates
       WHERE complaint_id = ? ${u.role === 'employee' ? 'AND is_public_to_employee = 1' : ''}
       ORDER BY id ASC`
    )
    .all(complaintId);

  const attachments = db
    .prepare(`SELECT id, file_name, mime_type, file_size, uploaded_by_role, created_at FROM complaint_attachments WHERE complaint_id = ?`)
    .all(complaintId);

  // Confidential investigation notes & full investigation reports are strictly hidden from employees
  const notes =
    u.role === 'hr' || u.role === 'investigator'
      ? db
          .prepare(
            `SELECT n.id, n.note, n.is_confidential, n.created_at, usr.full_name as author_name, usr.role as author_role
             FROM investigation_notes n
             JOIN users usr ON usr.id = n.author_id
             WHERE n.complaint_id = ?
             ORDER BY n.id DESC`
          )
          .all(complaintId)
      : [];

  const reports =
    u.role === 'hr' || u.role === 'investigator'
      ? db
          .prepare(
            `SELECT r.*, usr.full_name as investigator_name
             FROM investigation_reports r
             JOIN users usr ON usr.id = r.investigator_id
             WHERE r.complaint_id = ?
             ORDER BY r.id DESC`
          )
          .all(complaintId)
      : [];

  res.json({
    complaint: {
      ...sanitizeComplaintForViewer(row, u.role, u.id),
      assignmentInstructions: u.role === 'hr' || u.role === 'investigator' ? row['assignment_instructions'] || null : null,
    },
    updates,
    attachments,
    notes,
    reports,
  });
});

complaintsRouter.patch('/:id/status', requireAuth, requireRole('hr'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const complaintId = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  const message = String(req.body?.message || '').trim();
  const correctiveAction = String(req.body?.correctiveAction || '').trim();

  const validStatuses = [
    'Submitted',
    'Under Review',
    'Assigned to Investigator',
    'Investigation in Progress',
    'Additional Information Required',
    'Action Recommended',
    'Resolved',
    'Closed',
  ];

  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid complaint status.' });
    return;
  }

  const complaint = db
    .prepare(
      `SELECT c.id, c.reference_id, c.privacy_mode, c.restricted_target, v.reporter_user_id
       FROM complaints c
       JOIN complaint_identity_vault v ON v.complaint_id = c.id
       WHERE c.id = ? AND c.organisation_id = ?`
    )
    .get(complaintId, u.organisationId) as
    | { id: number; reference_id: string; privacy_mode: string; restricted_target: string; reporter_user_id: number }
    | undefined;

  if (!complaint || (complaint.privacy_mode === 'restricted' && complaint.restricted_target === 'counsellor_only')) {
    res.status(404).json({ error: 'Authorised complaint not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE complaints
       SET status = ?, corrective_action = CASE WHEN ? != '' THEN ? ELSE corrective_action END, updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, correctiveAction, correctiveAction, complaintId);

    const updateText = message || `Complaint status updated to ${status}.`;
    db.prepare(
      `INSERT INTO complaint_updates (complaint_id, organisation_id, status, message, actor_role, is_public_to_employee)
       VALUES (?, ?, ?, ?, 'hr', 1)`
    ).run(complaintId, u.organisationId, status, updateText);

    createNotification(
      u.organisationId,
      complaint.reporter_user_id,
      'complaint',
      `Status Updated: ${complaint.reference_id}`,
      `Your complaint status is now "${status}". ${updateText}`,
      'history'
    );

    recordAudit(u.organisationId, u.id, 'hr', 'COMPLAINT_STATUS_UPDATED', 'complaint', complaint.reference_id, `Status changed to ${status}.`);
  })();

  res.json({ message: 'Complaint status updated.' });
});

complaintsRouter.post('/:id/assign', requireAuth, requireRole('hr'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const complaintId = Number(req.params.id);
  const investigatorId = Number(req.body?.investigatorId);
  const priority = String(req.body?.priority || 'Medium');
  const deadline = String(req.body?.deadline || '');
  const instructions = String(req.body?.instructions || '').trim();

  if (!investigatorId || !deadline || instructions.length < 5) {
    res.status(400).json({ error: 'Investigator, deadline, and investigation instructions are required.' });
    return;
  }

  const inv = db
    .prepare(`SELECT id, full_name FROM users WHERE id = ? AND organisation_id = ? AND role = 'investigator' AND is_active = 1`)
    .get(investigatorId, u.organisationId) as { id: number; full_name: string } | undefined;

  if (!inv) {
    res.status(400).json({ error: 'Selected investigator is invalid for this organisation.' });
    return;
  }

  const complaint = db
    .prepare(
      `SELECT c.id, c.reference_id, c.category, c.department, v.reporter_user_id
       FROM complaints c
       JOIN complaint_identity_vault v ON v.complaint_id = c.id
       WHERE c.id = ? AND c.organisation_id = ?`
    )
    .get(complaintId, u.organisationId) as
    | { id: number; reference_id: string; category: string; department: string; reporter_user_id: number }
    | undefined;

  if (!complaint) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  db.transaction(() => {
    const existing = db.prepare('SELECT id FROM complaint_assignments WHERE complaint_id = ?').get(complaintId) as { id: number } | undefined;
    if (existing) {
      db.prepare(
        `UPDATE complaint_assignments
         SET investigator_id = ?, assigned_by = ?, priority = ?, deadline = ?, instructions = ?, status = 'Assigned', assigned_at = datetime('now')
         WHERE complaint_id = ?`
      ).run(investigatorId, u.id, priority, deadline, instructions, complaintId);
    } else {
      db.prepare(
        `INSERT INTO complaint_assignments (complaint_id, organisation_id, investigator_id, assigned_by, priority, deadline, instructions, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Assigned')`
      ).run(complaintId, u.organisationId, investigatorId, u.id, priority, deadline, instructions);
    }

    db.prepare(`UPDATE complaints SET status = 'Assigned to Investigator', priority = ?, updated_at = datetime('now') WHERE id = ?`).run(
      priority,
      complaintId
    );

    db.prepare(
      `INSERT INTO complaint_updates (complaint_id, organisation_id, status, message, actor_role, is_public_to_employee)
       VALUES (?, ?, 'Assigned to Investigator', 'Case assigned to an internal investigator for impartial review.', 'hr', 1)`
    ).run(complaintId, u.organisationId);

    createNotification(
      u.organisationId,
      investigatorId,
      'assignment',
      `New Investigation Assigned (${complaint.reference_id})`,
      `Assigned ${complaint.category} case in ${complaint.department} (${priority} priority). Deadline: ${deadline}.`,
      'investigations'
    );

    createNotification(
      u.organisationId,
      complaint.reporter_user_id,
      'complaint',
      `Investigator Assigned (${complaint.reference_id})`,
      `Your complaint has been assigned to an impartial investigator.`,
      'history'
    );

    recordAudit(u.organisationId, u.id, 'hr', 'ASSIGN_INVESTIGATOR', 'complaint', complaint.reference_id, `Assigned to investigator #${investigatorId}.`);
  })();

  res.json({ message: `Assigned ${complaint.reference_id} to ${inv.full_name}.` });
});

complaintsRouter.post('/:id/notes', requireAuth, requireRole('investigator', 'hr'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const complaintId = Number(req.params.id);
  const note = String(req.body?.note || '').trim();
  if (note.length < 3) {
    res.status(400).json({ error: 'Investigation note cannot be empty.' });
    return;
  }

  if (u.role === 'investigator') {
    const assigned = db
      .prepare('SELECT id FROM complaint_assignments WHERE complaint_id = ? AND investigator_id = ?')
      .get(complaintId, u.id);
    if (!assigned) {
      res.status(403).json({ error: 'Only the assigned investigator can add notes to this case.' });
      return;
    }
  }

  db.prepare(
    `INSERT INTO investigation_notes (complaint_id, organisation_id, author_id, note, is_confidential)
     VALUES (?, ?, ?, ?, 1)`
  ).run(complaintId, u.organisationId, u.id, note);

  recordAudit(u.organisationId, u.id, u.role, 'INVESTIGATION_NOTE_ADDED', 'complaint', complaintId, 'Confidential investigation note recorded.');
  res.status(201).json({ message: 'Confidential note saved.' });
});

complaintsRouter.patch('/:id/progress', requireAuth, requireRole('investigator'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const complaintId = Number(req.params.id);
  const progressStatus = String(req.body?.assignmentStatus || '').trim();
  const publicNote = String(req.body?.publicUpdate || '').trim();

  if (!['In Progress', 'Evidence Requested'].includes(progressStatus)) {
    res.status(400).json({ error: 'Invalid investigation progress status.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT c.id, c.reference_id, v.reporter_user_id, ca.id as assign_id
       FROM complaints c
       JOIN complaint_identity_vault v ON v.complaint_id = c.id
       JOIN complaint_assignments ca ON ca.complaint_id = c.id
       WHERE c.id = ? AND c.organisation_id = ? AND ca.investigator_id = ?`
    )
    .get(complaintId, u.organisationId, u.id) as
    | { id: number; reference_id: string; reporter_user_id: number; assign_id: number }
    | undefined;

  if (!row) {
    res.status(403).json({ error: 'Case not assigned to you.' });
    return;
  }

  const newComplaintStatus = progressStatus === 'Evidence Requested' ? 'Additional Information Required' : 'Investigation in Progress';
  const msg = publicNote || (progressStatus === 'Evidence Requested' ? 'Investigator requested additional supporting information.' : 'Investigation is actively underway.');

  db.transaction(() => {
    db.prepare('UPDATE complaint_assignments SET status = ? WHERE id = ?').run(progressStatus, row.assign_id);
    db.prepare(`UPDATE complaints SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(newComplaintStatus, complaintId);
    db.prepare(
      `INSERT INTO complaint_updates (complaint_id, organisation_id, status, message, actor_role, is_public_to_employee)
       VALUES (?, ?, ?, ?, 'investigator', 1)`
    ).run(complaintId, u.organisationId, newComplaintStatus, msg);

    createNotification(
      u.organisationId,
      row.reporter_user_id,
      'complaint',
      `Investigation Update (${row.reference_id})`,
      msg,
      'history'
    );
    const hrs = db.prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'hr' AND is_active = 1`).all(u.organisationId) as { id: number }[];
    for (const h of hrs) {
      createNotification(u.organisationId, h.id, 'investigation', `Investigator Update (${row.reference_id})`, `${u.fullName}: ${msg}`, 'complaints');
    }
    recordAudit(u.organisationId, u.id, 'investigator', 'INVESTIGATION_PROGRESS', 'complaint', row.reference_id, `Updated progress to ${progressStatus}.`);
  })();

  res.json({ message: 'Investigation progress updated.' });
});

const reportSchema = z.object({
  summary: z.string().min(10).max(2000),
  findings: z.string().min(15).max(5000),
  evidenceReviewed: z.string().min(5).max(3000),
  recommendedActions: z.string().min(10).max(3000),
});

complaintsRouter.post('/:id/report', requireAuth, requireRole('investigator'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const complaintId = Number(req.params.id);
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Complete all investigation report sections.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT c.id, c.reference_id, v.reporter_user_id, ca.id as assign_id
       FROM complaints c
       JOIN complaint_identity_vault v ON v.complaint_id = c.id
       JOIN complaint_assignments ca ON ca.complaint_id = c.id
       WHERE c.id = ? AND c.organisation_id = ? AND ca.investigator_id = ?`
    )
    .get(complaintId, u.organisationId, u.id) as
    | { id: number; reference_id: string; reporter_user_id: number; assign_id: number }
    | undefined;

  if (!row) {
    res.status(403).json({ error: 'Only the assigned investigator can submit a report for this case.' });
    return;
  }

  const d = parsed.data;
  db.transaction(() => {
    db.prepare(
      `INSERT INTO investigation_reports (complaint_id, organisation_id, investigator_id, summary, findings, evidence_reviewed, recommended_actions)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(complaintId, u.organisationId, u.id, d.summary.trim(), d.findings.trim(), d.evidenceReviewed.trim(), d.recommendedActions.trim());

    db.prepare(`UPDATE complaint_assignments SET status = 'Report Submitted' WHERE id = ?`).run(row.assign_id);
    db.prepare(`UPDATE complaints SET status = 'Action Recommended', corrective_action = ?, updated_at = datetime('now') WHERE id = ?`).run(
      d.recommendedActions.trim(),
      complaintId
    );
    db.prepare(
      `INSERT INTO complaint_updates (complaint_id, organisation_id, status, message, actor_role, is_public_to_employee)
       VALUES (?, ?, 'Action Recommended', 'Formal investigation report submitted to HR for final resolution review.', 'investigator', 1)`
    ).run(complaintId, u.organisationId);

    const hrs = db.prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'hr' AND is_active = 1`).all(u.organisationId) as { id: number }[];
    for (const h of hrs) {
      createNotification(
        u.organisationId,
        h.id,
        'report',
        `Investigation Report Submitted (${row.reference_id})`,
        `${u.fullName} submitted findings and recommended actions for ${row.reference_id}.`,
        'complaints'
      );
    }
    createNotification(
      u.organisationId,
      row.reporter_user_id,
      'complaint',
      `Investigation Concluded (${row.reference_id})`,
      'The investigator has submitted findings to HR for resolution action.',
      'history'
    );
    recordAudit(u.organisationId, u.id, 'investigator', 'INVESTIGATION_REPORT_SUBMITTED', 'complaint', row.reference_id, 'Submitted formal investigation report.');
  })();

  res.status(201).json({ message: 'Investigation report submitted to HR.' });
});

complaintsRouter.post('/:id/disclose', requireAuth, requireRole('hr'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const complaintId = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 15) {
    res.status(400).json({ error: 'A detailed documented legal/safety justification (min 15 chars) is required for identity disclosure.' });
    return;
  }

  const vault = db
    .prepare('SELECT id FROM complaint_identity_vault WHERE complaint_id = ? AND organisation_id = ?')
    .get(complaintId, u.organisationId) as { id: number } | undefined;

  if (!vault) {
    res.status(404).json({ error: 'Complaint record not found.' });
    return;
  }

  db.prepare(
    `UPDATE complaint_identity_vault
     SET disclosure_authorized = 1, disclosure_reason = ?, disclosed_by = ?, disclosed_at = datetime('now')
     WHERE id = ?`
  ).run(reason, u.id, vault.id);

  recordAudit(u.organisationId, u.id, 'hr', 'FORMAL_IDENTITY_DISCLOSURE', 'complaint', complaintId, `Documented disclosure authorised: ${reason}`);
  res.json({ message: 'Authorized identity disclosure logged.' });
});

complaintsRouter.get('/attachments/:attachmentId/download', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const attId = Number(req.params.attachmentId);
  const att = db
    .prepare(
      `SELECT a.*, v.reporter_user_id, ca.investigator_id
       FROM complaint_attachments a
       JOIN complaint_identity_vault v ON v.complaint_id = a.complaint_id
       LEFT JOIN complaint_assignments ca ON ca.complaint_id = a.complaint_id
       WHERE a.id = ? AND a.organisation_id = ?`
    )
    .get(attId, u.organisationId) as
    | { id: number; file_name: string; stored_name: string; reporter_user_id: number; investigator_id: number | null }
    | undefined;

  if (!att) {
    res.status(404).json({ error: 'Attachment not found.' });
    return;
  }
  if (u.role === 'admin') {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (u.role === 'employee' && att.reporter_user_id !== u.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (u.role === 'investigator' && att.investigator_id !== u.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const resolved = path.resolve(ATTACHMENTS_DIR, att.stored_name);
  if (!resolved.startsWith(ATTACHMENTS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File unavailable.' });
    return;
  }
  res.download(resolved, att.file_name);
});
