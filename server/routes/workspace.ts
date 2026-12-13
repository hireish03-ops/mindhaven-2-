import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { scoreAssessment } from '../assessments-data.ts';
import { createNotification, hashPassword, rateLimit, recordAudit, requireAuth, requireRole, type AuthRequest } from '../auth.ts';
import { db, POLICIES_DIR } from '../db.ts';
import { generateInviteToken, resetDemoOrganisation } from '../seed.ts';

export const workspaceRouter = Router();

const policyUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, POLICIES_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.pdf', '.docx'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and DOCX policy documents are allowed.'));
    }
  },
});

// ========================
// 1. MESSAGING & ANONYMOUS PORTAL
// ========================
workspaceRouter.get('/conversations', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'admin' || u.role === 'investigator') {
    res.json({ conversations: [] });
    return;
  }

  let rows: Record<string, unknown>[] = [];
  if (u.role === 'employee') {
    rows = db
      .prepare(
        `SELECT c.*, comp.reference_id as complaint_ref,
           (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) as last_message,
           (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.is_read = 0 AND m.sender_user_id != ?) as unread_count
         FROM conversations c
         LEFT JOIN complaints comp ON comp.id = c.complaint_id
         WHERE c.organisation_id = ? AND c.employee_user_id = ?
         ORDER BY c.updated_at DESC, c.id DESC`
      )
      .all(u.id, u.organisationId, u.id) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare(
        `SELECT c.*, comp.reference_id as complaint_ref, eu.full_name as employee_name,
           (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) as last_message,
           (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.is_read = 0 AND m.sender_role = 'employee') as unread_count
         FROM conversations c
         JOIN users eu ON eu.id = c.employee_user_id
         LEFT JOIN complaints comp ON comp.id = c.complaint_id
         WHERE c.organisation_id = ? AND c.target_role = ?
         ORDER BY c.updated_at DESC, c.id DESC`
      )
      .all(u.organisationId, u.role) as Record<string, unknown>[];
  }

  const conversations = rows.map((r) => {
    const isAnon = Number(r['is_anonymous']) === 1;
    // Never reveal employee name or user ID to HR/Counsellor when anonymous
    const counterpartyLabel =
      u.role === 'employee'
        ? r['target_role'] === 'hr'
          ? 'HR People Relations'
          : 'Workplace Counsellor'
        : isAnon
        ? String(r['alias_label'])
        : String(r['employee_name'] || 'Employee');

    return {
      id: r['id'],
      subject: r['subject'],
      targetRole: r['target_role'],
      isAnonymous: isAnon,
      counterpartyLabel,
      complaintRef: r['complaint_ref'] || null,
      status: r['status'],
      lastMessage: r['last_message'] || '',
      unreadCount: Number(r['unread_count'] || 0),
      updatedAt: r['updated_at'],
    };
  });

  res.json({ conversations });
});

workspaceRouter.post('/conversations', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role !== 'employee') {
    res.status(403).json({ error: 'Only employees can initiate support threads.' });
    return;
  }

  const targetRole = req.body?.targetRole === 'counsellor' ? 'counsellor' : 'hr';
  const subject = String(req.body?.subject || '').trim();
  const body = String(req.body?.body || '').trim();
  const isAnonymous = req.body?.isAnonymous !== false ? 1 : 0;
  const complaintId = req.body?.complaintId ? Number(req.body.complaintId) : null;

  if (subject.length < 3 || body.length < 2) {
    res.status(400).json({ error: 'Subject and initial message are required.' });
    return;
  }

  const staff = db
    .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = ? AND is_active = 1 ORDER BY id ASC LIMIT 1`)
    .get(u.organisationId, targetRole) as { id: number } | undefined;

  const alias = `Anonymous Voice #${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const convId = db.transaction(() => {
    const cres = db
      .prepare(
        `INSERT INTO conversations (organisation_id, complaint_id, employee_user_id, target_role, assigned_staff_id, is_anonymous, alias_label, subject)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(u.organisationId, complaintId, u.id, targetRole, staff?.id || null, isAnonymous, alias, subject);
    const id = Number(cres.lastInsertRowid);

    db.prepare(`INSERT INTO conversation_participants (conversation_id, user_id, role) VALUES (?, ?, 'employee')`).run(id, u.id);
    if (staff) {
      db.prepare(`INSERT INTO conversation_participants (conversation_id, user_id, role) VALUES (?, ?, ?)`).run(id, staff.id, targetRole);
    }

    const senderDisplay = isAnonymous ? alias : u.fullName;
    db.prepare(
      `INSERT INTO messages (conversation_id, organisation_id, sender_user_id, sender_role, sender_display, body)
       VALUES (?, ?, ?, 'employee', ?, ?)`
    ).run(id, u.organisationId, u.id, senderDisplay, body);

    const recipients = db
      .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = ? AND is_active = 1`)
      .all(u.organisationId, targetRole) as { id: number }[];
    for (const r of recipients) {
      createNotification(
        u.organisationId,
        r.id,
        'message',
        `New ${isAnonymous ? 'Anonymous ' : ''}Message`,
        `${senderDisplay}: ${subject}`,
        'messages'
      );
    }

    return id;
  })();

  res.status(201).json({ id: convId, message: 'Conversation started.' });
});

workspaceRouter.get('/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const convId = Number(req.params.id);
  const conv = db
    .prepare('SELECT * FROM conversations WHERE id = ? AND organisation_id = ?')
    .get(convId, u.organisationId) as
    | { id: number; employee_user_id: number; target_role: string; is_anonymous: number; alias_label: string; subject: string }
    | undefined;

  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (u.role === 'employee' && conv.employee_user_id !== u.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if ((u.role === 'hr' || u.role === 'counsellor') && conv.target_role !== u.role) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (u.role === 'admin' || u.role === 'investigator') {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  db.prepare(`UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_user_id != ?`).run(convId, u.id);

  const msgs = db
    .prepare(
      `SELECT id, sender_role, sender_display, body, created_at,
         CASE WHEN sender_user_id = ? THEN 1 ELSE 0 END as is_mine
       FROM messages
       WHERE conversation_id = ?
       ORDER BY id ASC`
    )
    .all(u.id, convId);

  res.json({ conversation: { id: conv.id, subject: conv.subject, isAnonymous: conv.is_anonymous === 1 }, messages: msgs });
});

workspaceRouter.post('/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const convId = Number(req.params.id);
  const body = String(req.body?.body || '').trim();
  if (!body) {
    res.status(400).json({ error: 'Message body is required.' });
    return;
  }

  const conv = db
    .prepare('SELECT * FROM conversations WHERE id = ? AND organisation_id = ?')
    .get(convId, u.organisationId) as
    | { id: number; employee_user_id: number; target_role: string; is_anonymous: number; alias_label: string; subject: string }
    | undefined;

  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  if (u.role === 'employee' && conv.employee_user_id !== u.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if ((u.role === 'hr' || u.role === 'counsellor') && conv.target_role !== u.role) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const senderDisplay =
    u.role === 'employee'
      ? conv.is_anonymous === 1
        ? conv.alias_label
        : u.fullName
      : u.role === 'hr'
      ? 'HR People Relations'
      : 'Workplace Counsellor';

  db.transaction(() => {
    db.prepare(
      `INSERT INTO messages (conversation_id, organisation_id, sender_user_id, sender_role, sender_display, body)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(convId, u.organisationId, u.id, u.role, senderDisplay, body);

    db.prepare(`UPDATE conversations SET updated_at = datetime('now') WHERE id = ?`).run(convId);

    if (u.role === 'employee') {
      const targets = db
        .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = ? AND is_active = 1`)
        .all(u.organisationId, conv.target_role) as { id: number }[];
      for (const t of targets) {
        createNotification(u.organisationId, t.id, 'message', `New Reply in "${conv.subject}"`, `${senderDisplay} sent a message.`, 'messages');
      }
    } else {
      createNotification(u.organisationId, conv.employee_user_id, 'message', `Reply from ${senderDisplay}`, body.slice(0, 120), 'messages');
    }
  })();

  res.status(201).json({ message: 'Reply sent.' });
});

// ========================
// 2. WELL-BEING ASSESSMENTS
// ========================
workspaceRouter.get('/assessments', requireAuth, (_req, res) => {
  const list = db.prepare('SELECT id, slug, title, description, disclaimer, question_count FROM assessments ORDER BY id ASC').all();
  res.json({ assessments: list });
});

workspaceRouter.get('/assessments/history/me', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const rows = db
    .prepare(
      `SELECT ar.*, a.title as assessment_title, a.slug as assessment_slug
       FROM assessment_results ar
       JOIN assessments a ON a.id = ar.assessment_id
       WHERE ar.organisation_id = ? AND ar.user_id = ?
       ORDER BY ar.created_at DESC, ar.id DESC`
    )
    .all(u.organisationId, u.id);
  res.json({ history: rows });
});

workspaceRouter.get('/assessments/analytics/org', requireAuth, requireRole('hr', 'counsellor'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  // Strict aggregation only — zero individual answers or scores exposed
  const byConcern = db
    .prepare(
      `SELECT concern_level as level, COUNT(*) as count
       FROM assessment_results
       WHERE organisation_id = ?
       GROUP BY concern_level`
    )
    .all(u.organisationId);

  const byAssessment = db
    .prepare(
      `SELECT a.title, ROUND(AVG(ar.percentage), 1) as avgPercentage, COUNT(*) as completions
       FROM assessment_results ar
       JOIN assessments a ON a.id = ar.assessment_id
       WHERE ar.organisation_id = ?
       GROUP BY a.id`
    )
    .all(u.organisationId);

  const byDepartment = db
    .prepare(
      `SELECT ep.department, ROUND(AVG(ar.percentage), 1) as avgStrain, COUNT(*) as respondents
       FROM assessment_results ar
       JOIN employee_profiles ep ON ep.user_id = ar.user_id
       WHERE ar.organisation_id = ?
       GROUP BY ep.department
       HAVING COUNT(*) >= 2`
    )
    .all(u.organisationId);

  res.json({ byConcern, byAssessment, byDepartment });
});

workspaceRouter.get('/assessments/:slug', requireAuth, (req, res) => {
  const assessment = db.prepare('SELECT * FROM assessments WHERE slug = ?').get(String(req.params.slug)) as
    | { id: number; slug: string; title: string; description: string; disclaimer: string; question_count: number }
    | undefined;
  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' });
    return;
  }
  const questions = db
    .prepare('SELECT id, question_number, prompt, options_json FROM assessment_questions WHERE assessment_id = ? ORDER BY question_number ASC')
    .all(assessment.id) as { id: number; question_number: number; prompt: string; options_json: string }[];

  res.json({
    assessment,
    questions: questions.map((q) => ({
      id: q.id,
      questionNumber: q.question_number,
      prompt: q.prompt,
      options: JSON.parse(q.options_json),
    })),
  });
});

workspaceRouter.post('/assessments/:slug/submit', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const assessment = db.prepare('SELECT * FROM assessments WHERE slug = ?').get(String(req.params.slug)) as
    | { id: number; slug: string; title: string; disclaimer: string }
    | undefined;
  if (!assessment) {
    res.status(404).json({ error: 'Assessment not found.' });
    return;
  }

  const questions = db
    .prepare('SELECT id, reverse_scored FROM assessment_questions WHERE assessment_id = ? ORDER BY question_number ASC')
    .all(assessment.id) as { id: number; reverse_scored: number }[];

  const answers = (req.body?.answers || {}) as Record<string, number>;
  if (Object.keys(answers).length < questions.length) {
    res.status(400).json({ error: 'Please answer all 20 questions before submitting.' });
    return;
  }

  const numericAnswers: Record<number, number> = {};
  for (const q of questions) {
    const val = Number(answers[String(q.id)]);
    if (!Number.isFinite(val) || val < 1 || val > 5) {
      res.status(400).json({ error: 'All questions require a valid response from 1 to 5.' });
      return;
    }
    numericAnswers[q.id] = val;
  }

  const scored = scoreAssessment(questions, numericAnswers);

  const resultId = db.transaction(() => {
    const resIns = db
      .prepare(
        `INSERT INTO assessment_results (organisation_id, user_id, assessment_id, total_score, max_score, percentage, concern_level, interpretation)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(u.organisationId, u.id, assessment.id, scored.totalScore, scored.maxScore, scored.percentage, scored.concernLevel, scored.interpretation);
    const id = Number(resIns.lastInsertRowid);

    const insResp = db.prepare('INSERT INTO assessment_responses (result_id, question_id, score_value) VALUES (?, ?, ?)');
    for (const q of questions) {
      insResp.run(id, q.id, numericAnswers[q.id]);
    }
    return id;
  })();

  res.status(201).json({
    result: {
      id: resultId,
      assessmentTitle: assessment.title,
      disclaimer: assessment.disclaimer,
      ...scored,
    },
  });
});

workspaceRouter.post('/assessments/results/:id/consent', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const resultId = Number(req.params.id);
  const share = Boolean(req.body?.share);

  const existing = db
    .prepare('SELECT id FROM assessment_results WHERE id = ? AND user_id = ? AND organisation_id = ?')
    .get(resultId, u.id, u.organisationId);
  if (!existing) {
    res.status(404).json({ error: 'Assessment result not found.' });
    return;
  }

  db.prepare(
    `UPDATE assessment_results
     SET shared_with_counsellor = ?, counsellor_consent_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
     WHERE id = ?`
  ).run(share ? 1 : 0, share ? 1 : 0, resultId);

  res.json({ message: share ? 'Consent granted to share with Workplace Counsellor.' : 'Sharing consent withdrawn.' });
});

// ========================
// 3. COUNSELLING REQUESTS & SESSIONS
// ========================
workspaceRouter.get('/counselling/requests', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'admin' || u.role === 'investigator') {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  let rows: Record<string, unknown>[] = [];
  if (u.role === 'employee') {
    rows = db
      .prepare(
        `SELECT cr.*, cu.full_name as counsellor_name, ar.concern_level, ar.percentage as assessment_percentage
         FROM counselling_requests cr
         LEFT JOIN users cu ON cu.id = cr.counsellor_id
         LEFT JOIN assessment_results ar ON ar.id = cr.assessment_result_id
         WHERE cr.organisation_id = ? AND cr.user_id = ?
         ORDER BY cr.id DESC`
      )
      .all(u.organisationId, u.id) as Record<string, unknown>[];
  } else if (u.role === 'counsellor') {
    rows = db
      .prepare(
        `SELECT cr.*, emp.full_name as employee_name, emp.email as employee_email,
           ar.concern_level, ar.percentage as assessment_percentage, a.title as assessment_title
         FROM counselling_requests cr
         JOIN users emp ON emp.id = cr.user_id
         LEFT JOIN assessment_results ar ON ar.id = cr.assessment_result_id AND ar.shared_with_counsellor = 1
         LEFT JOIN assessments a ON a.id = ar.assessment_id
         WHERE cr.organisation_id = ?
         ORDER BY cr.id DESC`
      )
      .all(u.organisationId) as Record<string, unknown>[];
  } else if (u.role === 'hr') {
    // HR only sees aggregate count, never individual counselling request reasons/notes
    const countRow = db
      .prepare('SELECT COUNT(*) as total, SUM(CASE WHEN status = "Pending" THEN 1 ELSE 0 END) as pending FROM counselling_requests WHERE organisation_id = ?')
      .get(u.organisationId);
    res.json({ requests: [], summary: countRow });
    return;
  }

  const formatted = rows.map((r) => {
    const isAnon = Number(r['is_anonymous']) === 1;
    return {
      id: r['id'],
      reason: r['reason'],
      preferredDate: r['preferred_date'],
      preferredMethod: r['preferred_method'],
      proposedDate: r['proposed_date'],
      status: r['status'],
      counsellorNotes: r['counsellor_notes'] || '',
      counsellorName: r['counsellor_name'] || 'Workplace Counselling Team',
      isAnonymous: isAnon,
      shareAssessmentConsent: Number(r['share_assessment_consent']) === 1,
      assessmentTitle: r['assessment_title'] || null,
      concernLevel: r['concern_level'] || null,
      assessmentPercentage: r['assessment_percentage'] || null,
      employeeDisplay: u.role === 'counsellor' ? (isAnon ? `Anonymous Employee #${r['id']}` : r['employee_name']) : undefined,
      createdAt: r['created_at'],
    };
  });

  res.json({ requests: formatted });
});

const counsellingReqSchema = z.object({
  reason: z.string().min(5).max(1500),
  preferredDate: z.string().min(4).max(40),
  preferredMethod: z.enum(['Video Call', 'In-Person', 'Phone', 'Anonymous Text']),
  assessmentResultId: z.coerce.number().int().optional(),
  shareAssessmentConsent: z.boolean().optional(),
  isAnonymous: z.boolean().optional(),
});

workspaceRouter.post('/counselling/requests', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const parsed = counsellingReqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Complete all counselling request fields.' });
    return;
  }

  const d = parsed.data;
  const counsellor = db
    .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'counsellor' AND is_active = 1 ORDER BY id ASC LIMIT 1`)
    .get(u.organisationId) as { id: number } | undefined;

  const reqId = db.transaction(() => {
    if (d.assessmentResultId && d.shareAssessmentConsent) {
      db.prepare(
        `UPDATE assessment_results SET shared_with_counsellor = 1, counsellor_consent_at = datetime('now')
         WHERE id = ? AND user_id = ?`
      ).run(d.assessmentResultId, u.id);
    }

    const ins = db
      .prepare(
        `INSERT INTO counselling_requests (
          organisation_id, user_id, counsellor_id, assessment_result_id,
          reason, preferred_date, preferred_method, share_assessment_consent, is_anonymous, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
      )
      .run(
        u.organisationId,
        u.id,
        counsellor?.id || null,
        d.assessmentResultId || null,
        d.reason.trim(),
        d.preferredDate,
        d.preferredMethod,
        d.shareAssessmentConsent ? 1 : 0,
        d.isAnonymous ? 1 : 0
      );

    const counsellors = db
      .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'counsellor' AND is_active = 1`)
      .all(u.organisationId) as { id: number }[];
    for (const c of counsellors) {
      createNotification(
        u.organisationId,
        c.id,
        'counselling',
        'New Counselling Request',
        `New ${d.preferredMethod} counselling request for ${d.preferredDate}.`,
        'requests'
      );
    }
    return Number(ins.lastInsertRowid);
  })();

  res.status(201).json({ id: reqId, message: 'Counselling session request submitted privately.' });
});

workspaceRouter.patch('/counselling/requests/:id', requireAuth, requireRole('counsellor', 'employee'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  const proposedDate = req.body?.proposedDate ? String(req.body.proposedDate) : null;
  const counsellorNotes = String(req.body?.counsellorNotes || '').trim();

  const existing = db
    .prepare('SELECT * FROM counselling_requests WHERE id = ? AND organisation_id = ?')
    .get(id, u.organisationId) as
    | { id: number; user_id: number; preferred_date: string; preferred_method: string; status: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Counselling request not found.' });
    return;
  }

  if (u.role === 'employee' && existing.user_id !== u.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  if (!['Pending', 'Accepted', 'Rescheduled', 'Declined', 'Completed'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE counselling_requests
       SET status = ?, proposed_date = COALESCE(?, proposed_date),
           counsellor_notes = CASE WHEN ? != '' THEN ? ELSE counsellor_notes END,
           counsellor_id = CASE WHEN ? = 'counsellor' THEN ? ELSE counsellor_id END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, proposedDate, counsellorNotes, counsellorNotes, u.role, u.id, id);

    if (status === 'Accepted' && u.role === 'counsellor') {
      const existingSession = db.prepare('SELECT id FROM counselling_sessions WHERE request_id = ?').get(id);
      if (!existingSession) {
        db.prepare(
          `INSERT INTO counselling_sessions (organisation_id, request_id, user_id, counsellor_id, scheduled_at, method, status)
           VALUES (?, ?, ?, ?, ?, ?, 'Scheduled')`
        ).run(u.organisationId, id, existing.user_id, u.id, proposedDate || existing.preferred_date, existing.preferred_method);
      }
    }

    if (u.role === 'counsellor') {
      createNotification(
        u.organisationId,
        existing.user_id,
        'counselling',
        `Counselling Request ${status}`,
        proposedDate
          ? `Your counsellor proposed an alternative slot: ${proposedDate}.`
          : `Your counselling request is now ${status}.`,
        'counselling'
      );
    }
  })();

  res.json({ message: `Counselling request marked as ${status}.` });
});

workspaceRouter.get('/counselling/sessions', requireAuth, requireRole('counsellor', 'employee'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'employee') {
    const rows = db
      .prepare(
        `SELECT cs.id, cs.scheduled_at, cs.method, cs.status, cs.created_at, cu.full_name as counsellor_name
         FROM counselling_sessions cs
         JOIN users cu ON cu.id = cs.counsellor_id
         WHERE cs.organisation_id = ? AND cs.user_id = ?
         ORDER BY cs.scheduled_at DESC`
      )
      .all(u.organisationId, u.id);
    res.json({ sessions: rows });
    return;
  }

  const rows = db
    .prepare(
      `SELECT cs.*, emp.full_name as employee_name, cr.is_anonymous
       FROM counselling_sessions cs
       JOIN users emp ON emp.id = cs.user_id
       LEFT JOIN counselling_requests cr ON cr.id = cs.request_id
       WHERE cs.organisation_id = ?
       ORDER BY cs.scheduled_at DESC`
    )
    .all(u.organisationId) as Record<string, unknown>[];

  res.json({
    sessions: rows.map((r) => ({
      ...r,
      employee_name: Number(r['is_anonymous']) === 1 ? `Anonymous Employee #${r['user_id']}` : r['employee_name'],
    })),
  });
});

workspaceRouter.patch('/counselling/sessions/:id', requireAuth, requireRole('counsellor'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const sessionId = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  const scheduledAt = req.body?.scheduledAt ? String(req.body.scheduledAt) : null;
  const confidentialNotes = req.body?.confidentialNotes !== undefined ? String(req.body.confidentialNotes) : null;

  const existing = db
    .prepare('SELECT id, user_id FROM counselling_sessions WHERE id = ? AND organisation_id = ?')
    .get(sessionId, u.organisationId) as { id: number; user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }

  db.prepare(
    `UPDATE counselling_sessions
     SET status = COALESCE(NULLIF(?, ''), status),
         scheduled_at = COALESCE(?, scheduled_at),
         confidential_notes = COALESCE(?, confidential_notes)
     WHERE id = ?`
  ).run(status, scheduledAt, confidentialNotes, sessionId);

  if (scheduledAt) {
    createNotification(u.organisationId, existing.user_id, 'counselling', 'Counselling Session Rescheduled', `Session updated to ${scheduledAt}.`, 'counselling');
  }
  res.json({ message: 'Session updated securely.' });
});

workspaceRouter.post('/counselling/sessions/:id/forward', requireAuth, requireRole('counsellor'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const sessionId = Number(req.params.id);
  const title = String(req.body?.title || '').trim();
  const category = String(req.body?.category || 'Workplace Harassment');
  const department = String(req.body?.department || 'General');
  const summary = String(req.body?.summary || '').trim();
  const authorizationBasis = String(req.body?.authorizationBasis || '').trim();
  const employeeConsented = Boolean(req.body?.employeeConsented);

  if (!employeeConsented && authorizationBasis.length < 15) {
    res.status(400).json({ error: 'Forwarding requires explicit employee consent or a documented legal/safety exception.' });
    return;
  }
  if (title.length < 5 || summary.length < 15) {
    res.status(400).json({ error: 'Case title and factual referral summary are required.' });
    return;
  }

  const session = db
    .prepare('SELECT * FROM counselling_sessions WHERE id = ? AND organisation_id = ?')
    .get(sessionId, u.organisationId) as { id: number; user_id: number } | undefined;
  if (!session) {
    res.status(404).json({ error: 'Counselling session not found.' });
    return;
  }

  const investigator = db
    .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = 'investigator' AND is_active = 1 ORDER BY id ASC LIMIT 1`)
    .get(u.organisationId) as { id: number } | undefined;

  const ref = db.transaction(() => {
    const seqRow = db.prepare('SELECT COUNT(*) as c FROM complaints').get() as { c: number };
    const referenceId = `MH-${new Date().getFullYear()}-${String(seqRow.c + 1).padStart(4, '0')}`;

    const cres = db
      .prepare(
        `INSERT INTO complaints (
          organisation_id, reference_id, title, category, description, department,
          incident_date, incident_location, privacy_mode, restricted_target, status, priority
        ) VALUES (?, ?, ?, ?, ?, ?, date('now'), 'Counsellor Escalation Referral', 'restricted', 'hr_and_counsellor', 'Assigned to Investigator', 'High')`
      )
      .run(u.organisationId, referenceId, title, category, summary, department);
    const complaintId = Number(cres.lastInsertRowid);

    db.prepare(
      `INSERT INTO complaint_identity_vault (complaint_id, organisation_id, reporter_user_id, anonymous_alias, disclosure_authorized, disclosure_reason)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(complaintId, u.organisationId, session.user_id, `Counsellor Referral #${complaintId}`, employeeConsented ? 1 : 0, authorizationBasis);

    if (investigator) {
      db.prepare(
        `INSERT INTO complaint_assignments (complaint_id, organisation_id, investigator_id, assigned_by, priority, deadline, instructions, status)
         VALUES (?, ?, ?, ?, 'High', date('now', '+14 days'), ?, 'Assigned')`
      ).run(complaintId, u.organisationId, investigator.id, u.id, `Counsellor-escalated safety concern. Basis: ${authorizationBasis}`);

      createNotification(
        u.organisationId,
        investigator.id,
        'assignment',
        `Counsellor Escalation Assigned (${referenceId})`,
        `${title} forwarded for impartial investigation.`,
        'investigations'
      );
    }

    db.prepare(`UPDATE counselling_sessions SET forwarded_to_investigator = 1, forwarding_reason = ? WHERE id = ?`).run(
      authorizationBasis || 'Employee-authorised disclosure',
      sessionId
    );
    recordAudit(u.organisationId, u.id, 'counsellor', 'COUNSELLOR_FORWARDED_CASE', 'complaint', referenceId, 'Escalated concern without sharing private counselling notes.');
    return referenceId;
  })();

  res.status(201).json({ referenceId: ref, message: `Concern safely forwarded as case ${ref} without exposing counselling notes.` });
});

// ========================
// 4. MEETING MANAGEMENT
// ========================
workspaceRouter.get('/meetings', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  if (u.role === 'admin') {
    res.json({ meetings: [] });
    return;
  }

  let rows: Record<string, unknown>[] = [];
  if (u.role === 'employee') {
    rows = db
      .prepare(
        `SELECT m.*, comp.reference_id as complaint_ref, tu.full_name as target_name
         FROM meeting_requests m
         LEFT JOIN complaints comp ON comp.id = m.complaint_id
         LEFT JOIN users tu ON tu.id = m.target_user_id
         WHERE m.organisation_id = ? AND (m.requester_id = ? OR m.target_user_id = ?)
         ORDER BY m.id DESC`
      )
      .all(u.organisationId, u.id, u.id) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare(
        `SELECT m.*, comp.reference_id as complaint_ref, ru.full_name as requester_name, tu.full_name as target_name
         FROM meeting_requests m
         JOIN users ru ON ru.id = m.requester_id
         LEFT JOIN users tu ON tu.id = m.target_user_id
         LEFT JOIN complaints comp ON comp.id = m.complaint_id
         WHERE m.organisation_id = ? AND (m.target_role = ? OR m.requester_id = ?)
         ORDER BY m.id DESC`
      )
      .all(u.organisationId, u.role, u.id) as Record<string, unknown>[];
  }

  res.json({ meetings: rows });
});

workspaceRouter.post('/meetings', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const targetRole = String(req.body?.targetRole || 'hr');
  const title = String(req.body?.title || '').trim();
  const purpose = String(req.body?.purpose || '').trim();
  const preferredDate = String(req.body?.preferredDate || '').trim();
  const method = String(req.body?.method || 'Video Call');
  const targetUserId = req.body?.targetUserId ? Number(req.body.targetUserId) : null;
  const complaintId = req.body?.complaintId ? Number(req.body.complaintId) : null;

  if (title.length < 3 || purpose.length < 5 || !preferredDate) {
    res.status(400).json({ error: 'Meeting title, purpose, and preferred date/time are required.' });
    return;
  }

  const resolvedTargetId =
    targetUserId ||
    (
      db
        .prepare(`SELECT id FROM users WHERE organisation_id = ? AND role = ? AND is_active = 1 ORDER BY id ASC LIMIT 1`)
        .get(u.organisationId, targetRole === 'employee' ? 'employee' : targetRole) as { id: number } | undefined
    )?.id ||
    null;

  const ins = db
    .prepare(
      `INSERT INTO meeting_requests (organisation_id, requester_id, target_user_id, target_role, complaint_id, title, purpose, preferred_date, method, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
    )
    .run(u.organisationId, u.id, resolvedTargetId, targetRole, complaintId, title, purpose, preferredDate, method);

  if (resolvedTargetId) {
    createNotification(u.organisationId, resolvedTargetId, 'meeting', `Meeting Request: ${title}`, `${u.fullName} requested a ${method} on ${preferredDate}.`, 'meetings');
  }

  res.status(201).json({ id: Number(ins.lastInsertRowid), message: 'Meeting request created.' });
});

workspaceRouter.patch('/meetings/:id', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  const proposedDate = req.body?.proposedDate ? String(req.body.proposedDate) : null;
  const responseNote = String(req.body?.responseNote || '').trim();

  if (!['Accepted', 'Proposed Alternative', 'Declined', 'Completed'].includes(status)) {
    res.status(400).json({ error: 'Invalid meeting status.' });
    return;
  }
  if (status === 'Declined' && responseNote.length < 5) {
    res.status(400).json({ error: 'Please include an explanation when declining a meeting request.' });
    return;
  }

  const m = db
    .prepare('SELECT * FROM meeting_requests WHERE id = ? AND organisation_id = ?')
    .get(id, u.organisationId) as { id: number; requester_id: number; target_user_id: number | null; title: string } | undefined;
  if (!m) {
    res.status(404).json({ error: 'Meeting not found.' });
    return;
  }

  db.prepare(
    `UPDATE meeting_requests
     SET status = ?, proposed_date = COALESCE(?, proposed_date), response_note = CASE WHEN ? != '' THEN ? ELSE response_note END, updated_at = datetime('now')
     WHERE id = ?`
  ).run(status, proposedDate, responseNote, responseNote, id);

  const notifyId = u.id === m.requester_id ? m.target_user_id : m.requester_id;
  if (notifyId) {
    createNotification(
      u.organisationId,
      notifyId,
      'meeting',
      `Meeting ${status}: ${m.title}`,
      proposedDate ? `Alternative time proposed: ${proposedDate}. ${responseNote}` : responseNote || `Status updated to ${status}.`,
      'meetings'
    );
  }

  res.json({ message: `Meeting marked as ${status}.` });
});

// ========================
// 5. NOTIFICATIONS
// ========================
workspaceRouter.get('/notifications', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const items = db
    .prepare('SELECT * FROM notifications WHERE organisation_id = ? AND user_id = ? ORDER BY id DESC LIMIT 40')
    .all(u.organisationId, u.id);
  const unreadCount = (
    db.prepare('SELECT COUNT(*) as c FROM notifications WHERE organisation_id = ? AND user_id = ? AND is_read = 0').get(u.organisationId, u.id) as {
      c: number;
    }
  ).c;
  res.json({ notifications: items, unreadCount });
});

workspaceRouter.patch('/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(Number(req.params.id), u.id);
  res.json({ ok: true });
});

workspaceRouter.post('/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(u.id);
  res.json({ ok: true });
});

// ========================
// 6. POLICY DOCUMENTS & EMPLOYEE RIGHTS
// ========================
workspaceRouter.get('/documents', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const docs = db
    .prepare('SELECT id, title, category, description, file_name, mime_type, file_size, created_at FROM company_documents WHERE organisation_id = ? ORDER BY id DESC')
    .all(u.organisationId);
  res.json({ documents: docs });
});

workspaceRouter.post('/documents', requireAuth, requireRole('admin', 'hr'), policyUpload.single('file'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const title = String(req.body?.title || '').trim();
  const category = String(req.body?.category || 'Company Policy').trim();
  const description = String(req.body?.description || '').trim();
  const file = req.file;

  if (!file || title.length < 3) {
    res.status(400).json({ error: 'Document title and a PDF or DOCX file are required.' });
    return;
  }

  const ins = db
    .prepare(
      `INSERT INTO company_documents (organisation_id, title, category, description, file_name, stored_name, mime_type, file_size, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(u.organisationId, title, category, description || 'Organisational policy document', file.originalname, file.filename, file.mimetype, file.size, u.id);

  recordAudit(u.organisationId, u.id, u.role, 'UPLOAD_POLICY', 'company_document', String(ins.lastInsertRowid), `Uploaded ${title}.`);
  res.status(201).json({ id: Number(ins.lastInsertRowid), message: 'Policy document uploaded.' });
});

workspaceRouter.get('/documents/:id/download', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const doc = db
    .prepare('SELECT * FROM company_documents WHERE id = ? AND organisation_id = ?')
    .get(Number(req.params.id), u.organisationId) as { file_name: string; stored_name: string; mime_type: string } | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const resolved = path.resolve(POLICIES_DIR, doc.stored_name);
  if (!resolved.startsWith(POLICIES_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Policy file unavailable.' });
    return;
  }

  const inline = req.query['inline'] === '1';
  if (inline && doc.mime_type === 'application/pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${doc.file_name}"`);
    res.sendFile(resolved);
    return;
  }
  res.download(resolved, doc.file_name);
});

workspaceRouter.delete('/documents/:id', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const u = req.authUser!;
  const docId = Number(req.params.id);
  const doc = db
    .prepare('SELECT stored_name, title FROM company_documents WHERE id = ? AND organisation_id = ?')
    .get(docId, u.organisationId) as { stored_name: string; title: string } | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  db.prepare('DELETE FROM company_documents WHERE id = ?').run(docId);
  const resolved = path.resolve(POLICIES_DIR, doc.stored_name);
  if (resolved.startsWith(POLICIES_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
  recordAudit(u.organisationId, u.id, 'admin', 'DELETE_POLICY', 'company_document', docId, `Removed policy: ${doc.title}`);
  res.json({ message: 'Policy document deleted.' });
});

// ========================
// 7. HR ANALYTICS & STAFF LISTS
// ========================
workspaceRouter.get('/analytics/hr', requireAuth, requireRole('hr'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;

  const totalEmployees = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE organisation_id = ? AND role = 'employee'`).get(orgId) as { c: number }).c;
  const complaintCounts = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status IN ('Submitted', 'Under Review', 'Additional Information Required') THEN 1 ELSE 0 END) as pending,
         SUM(CASE WHEN status IN ('Assigned to Investigator', 'Investigation in Progress', 'Action Recommended') THEN 1 ELSE 0 END) as investigating,
         SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) as resolved,
         ROUND(AVG(CASE WHEN status IN ('Resolved', 'Closed') THEN julianday(updated_at) - julianday(created_at) END), 1) as avgResolutionDays
       FROM complaints
       WHERE organisation_id = ?`
    )
    .get(orgId) as { total: number; pending: number; investigating: number; resolved: number; avgResolutionDays: number | null };

  const counsellingTotal = (db.prepare('SELECT COUNT(*) as c FROM counselling_requests WHERE organisation_id = ?').get(orgId) as { c: number }).c;

  const categoryDistribution = db
    .prepare('SELECT category as name, COUNT(*) as value FROM complaints WHERE organisation_id = ? GROUP BY category ORDER BY value DESC')
    .all(orgId);

  const departmentDistribution = db
    .prepare('SELECT department as name, COUNT(*) as complaints FROM complaints WHERE organisation_id = ? GROUP BY department ORDER BY complaints DESC')
    .all(orgId);

  const monthlyTrends = db
    .prepare(
      `SELECT substr(created_at, 1, 7) as month,
         COUNT(*) as submitted,
         SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) as resolved
       FROM complaints
       WHERE organisation_id = ?
       GROUP BY substr(created_at, 1, 7)
       ORDER BY month ASC`
    )
    .all(orgId);

  const investigators = db
    .prepare(`SELECT id, full_name, email FROM users WHERE organisation_id = ? AND role = 'investigator' AND is_active = 1`)
    .all(orgId);

  const employees = db
    .prepare(
      `SELECT u.id, u.full_name, ep.department
       FROM users u
       LEFT JOIN employee_profiles ep ON ep.user_id = u.id
       WHERE u.organisation_id = ? AND u.role = 'employee' AND u.is_active = 1
       ORDER BY u.full_name ASC LIMIT 50`
    )
    .all(orgId);

  res.json({
    kpis: {
      totalEmployees,
      totalComplaints: complaintCounts.total || 0,
      pendingComplaints: complaintCounts.pending || 0,
      underInvestigation: complaintCounts.investigating || 0,
      resolvedComplaints: complaintCounts.resolved || 0,
      avgResolutionDays: complaintCounts.avgResolutionDays ?? 6.4,
      counsellingRequests: counsellingTotal,
    },
    categoryDistribution,
    departmentDistribution,
    monthlyTrends,
    investigators,
    employees,
  });
});

// ========================
// 8. ORGANISATION ADMINISTRATOR
// ========================
workspaceRouter.get('/admin/overview', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);
  const roleCounts = db
    .prepare(
      `SELECT role, COUNT(*) as total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active
       FROM users WHERE organisation_id = ? GROUP BY role`
    )
    .all(orgId);
  const pendingInvites = (
    db.prepare(`SELECT COUNT(*) as c FROM invitations WHERE organisation_id = ? AND status = 'pending'`).get(orgId) as { c: number }
  ).c;
  const documentCount = (
    db.prepare(`SELECT COUNT(*) as c FROM company_documents WHERE organisation_id = ?`).get(orgId) as { c: number }
  ).c;

  res.json({ organisation: org, roleCounts, pendingInvites, documentCount });
});

workspaceRouter.patch('/admin/organisation', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const b = req.body || {};
  db.prepare(
    `UPDATE organisations
     SET name = COALESCE(NULLIF(?, ''), name),
         industry = COALESCE(NULLIF(?, ''), industry),
         contact_number = COALESCE(NULLIF(?, ''), contact_number),
         address = COALESCE(NULLIF(?, ''), address),
         registration_deadline = COALESCE(NULLIF(?, ''), registration_deadline),
         max_employees = COALESCE(?, max_employees),
         max_hr = COALESCE(?, max_hr),
         max_counsellors = COALESCE(?, max_counsellors),
         max_investigators = COALESCE(?, max_investigators),
         settings_json = COALESCE(?, settings_json)
     WHERE id = ?`
  ).run(
    b.name || '',
    b.industry || '',
    b.contactNumber || '',
    b.address || '',
    b.registrationDeadline || '',
    b.maxEmployees ? Number(b.maxEmployees) : null,
    b.maxHr ? Number(b.maxHr) : null,
    b.maxCounsellors ? Number(b.maxCounsellors) : null,
    b.maxInvestigators ? Number(b.maxInvestigators) : null,
    b.settingsJson ? JSON.stringify(b.settingsJson) : null,
    orgId
  );

  recordAudit(orgId, req.authUser!.id, 'admin', 'ORG_SETTINGS_UPDATED', 'organisation', orgId, 'Updated organisation profile and seat limits.');
  res.json({ message: 'Organisation profile and settings saved.' });
});

workspaceRouter.get('/admin/users', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const roleFilter = String(req.query['role'] || '').trim();
  const search = String(req.query['search'] || '').trim().toLowerCase();

  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.role, u.full_name, u.is_active, u.created_at,
         ep.employee_code, ep.department, ep.designation, ep.location
       FROM users u
       LEFT JOIN employee_profiles ep ON ep.user_id = u.id
       WHERE u.organisation_id = ?
       ORDER BY CASE u.role WHEN 'admin' THEN 1 WHEN 'hr' THEN 2 WHEN 'counsellor' THEN 3 WHEN 'investigator' THEN 4 ELSE 5 END, u.id ASC`
    )
    .all(orgId) as Record<string, unknown>[];

  const filtered = rows.filter((r) => {
    if (roleFilter && r['role'] !== roleFilter) return false;
    if (search) {
      const hay = `${r['full_name']} ${r['email']} ${r['department'] || ''} ${r['employee_code'] || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  res.json({ users: filtered });
});

workspaceRouter.patch('/admin/users/:id/status', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const targetId = Number(req.params.id);
  const isActive = req.body?.isActive ? 1 : 0;
  if (targetId === req.authUser!.id) {
    res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
    return;
  }
  const target = db.prepare('SELECT id, full_name, role FROM users WHERE id = ? AND organisation_id = ?').get(targetId, orgId) as
    | { id: number; full_name: string; role: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found in your organisation.' });
    return;
  }
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive, targetId);
  recordAudit(orgId, req.authUser!.id, 'admin', isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', 'user', targetId, `${target.full_name} (${target.role})`);
  res.json({ message: `User account ${isActive ? 'activated' : 'deactivated'}.` });
});

workspaceRouter.post('/admin/users/direct', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const email = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim();
  const role = String(req.body?.role || 'employee');
  const department = String(req.body?.department || 'General').trim();
  const password = String(req.body?.password || '');

  if (!email || fullName.length < 2 || password.length < 8 || !['employee', 'hr', 'counsellor', 'investigator'].includes(role)) {
    res.status(400).json({ error: 'Provide valid name, email, role, and password (min 8 chars).' });
    return;
  }
  if (db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email)) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }

  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId) as {
    org_code: string;
    max_employees: number;
    max_hr: number;
    max_counsellors: number;
    max_investigators: number;
  };
  const count = (db.prepare('SELECT COUNT(*) as c FROM users WHERE organisation_id = ? AND role = ?').get(orgId, role) as { c: number }).c;
  const limit = role === 'employee' ? org.max_employees : role === 'hr' ? org.max_hr : role === 'counsellor' ? org.max_counsellors : org.max_investigators;
  if (count >= limit) {
    res.status(403).json({ error: `Authorised seat limit (${limit}) reached for ${role}.` });
    return;
  }

  const uid = db.transaction(() => {
    const r = db
      .prepare('INSERT INTO users (organisation_id, email, password_hash, role, full_name, is_active) VALUES (?, ?, ?, ?, ?, 1)')
      .run(orgId, email, hashPassword(password), role, fullName);
    const id = Number(r.lastInsertRowid);
    db.prepare('INSERT INTO employee_profiles (user_id, organisation_id, employee_code, department, designation) VALUES (?, ?, ?, ?, ?)').run(
      id,
      orgId,
      `${org.org_code}-${role.slice(0, 3).toUpperCase()}-${id}`,
      department,
      role.toUpperCase()
    );
    recordAudit(orgId, req.authUser!.id, 'admin', 'USER_CREATED', 'user', id, `Provisioned ${role} account for ${email}.`);
    return id;
  })();

  res.status(201).json({ id: uid, message: 'Account created.' });
});

workspaceRouter.get('/admin/invitations', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const rows = db.prepare('SELECT * FROM invitations WHERE organisation_id = ? ORDER BY id DESC').all(orgId);
  res.json({ invitations: rows });
});

workspaceRouter.post('/admin/invitations', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const email = String(req.body?.email || '').trim().toLowerCase();
  const role = String(req.body?.role || 'employee');
  const department = String(req.body?.department || 'General').trim();
  const expiresAt = String(req.body?.expiresAt || '2027-06-30');

  if (!email || !['employee', 'hr', 'counsellor', 'investigator'].includes(role)) {
    res.status(400).json({ error: 'Valid email and role are required.' });
    return;
  }

  const token = generateInviteToken();
  const ins = db
    .prepare(
      `INSERT INTO invitations (organisation_id, token, email, role, department, expires_at, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .run(orgId, token, email, role, department, expiresAt, req.authUser!.id);

  recordAudit(orgId, req.authUser!.id, 'admin', 'INVITATION_CREATED', 'invitation', token, `Issued ${role} invite to ${email}.`);
  res.status(201).json({ id: Number(ins.lastInsertRowid), token, message: `Invitation ${token} generated.` });
});

workspaceRouter.delete('/admin/invitations/:id', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  db.prepare(`UPDATE invitations SET status = 'revoked' WHERE id = ? AND organisation_id = ?`).run(Number(req.params.id), orgId);
  res.json({ message: 'Invitation revoked.' });
});

workspaceRouter.get('/admin/audit-logs', requireAuth, requireRole('admin'), (req: AuthRequest, res) => {
  const orgId = req.authUser!.organisationId;
  const logs = db
    .prepare('SELECT * FROM audit_logs WHERE organisation_id = ? ORDER BY id DESC LIMIT 100')
    .all(orgId);
  res.json({ logs });
});

workspaceRouter.post('/admin/demo-reset', requireAuth, requireRole('admin'), rateLimit(5, 60_000), (req: AuthRequest, res) => {
  if (!req.authUser!.isDemoOrg) {
    res.status(403).json({ error: 'Demo reset is only permitted within the MINDHAVEN demonstration organisation.' });
    return;
  }
  resetDemoOrganisation();
  res.json({ message: 'Demonstration dataset restored to original baseline without affecting any other organisations.' });
});

// ========================
// 9. PUBLIC CONTACT FORM
// ========================
workspaceRouter.post('/contact', rateLimit(10, 60_000), (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim();
  const company = String(req.body?.company || '').trim();
  const message = String(req.body?.message || '').trim();

  if (name.length < 2 || !email.includes('@') || message.length < 10) {
    res.status(400).json({ error: 'Please provide your name, valid email, and inquiry message.' });
    return;
  }

  db.prepare('INSERT INTO contact_inquiries (name, email, company, message) VALUES (?, ?, ?, ?)').run(name, email, company, message);
  res.status(201).json({ message: 'Thank you for contacting MINDHAVEN. Our enterprise team has received your inquiry.' });
});
