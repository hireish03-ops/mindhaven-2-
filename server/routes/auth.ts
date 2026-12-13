import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  createSessionToken,
  hashPassword,
  rateLimit,
  recordAudit,
  requireAuth,
  verifyPassword,
  type AuthRequest,
} from '../auth.ts';
import { db, generateSimplePdfBuffer, POLICIES_DIR } from '../db.ts';
import { generateInviteToken } from '../seed.ts';
import fs from 'fs';
import path from 'path';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

authRouter.post('/login', rateLimit(25, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const user = db
    .prepare(
      `SELECT u.*, o.name as org_name, o.org_code, o.is_demo, o.industry
       FROM users u
       JOIN organisations o ON o.id = u.organisation_id
       WHERE lower(u.email) = ?`
    )
    .get(email) as
    | {
        id: number;
        organisation_id: number;
        email: string;
        password_hash: string;
        role: 'employee' | 'hr' | 'counsellor' | 'investigator' | 'admin';
        full_name: string;
        is_active: number;
        must_change_password: number;
        org_name: string;
        org_code: string;
        is_demo: number;
        industry: string;
      }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({ error: 'Your account has been deactivated by your organisation administrator.' });
    return;
  }

  const profile = db
    .prepare('SELECT employee_code, department, designation, location FROM employee_profiles WHERE user_id = ?')
    .get(user.id) as { employee_code: string; department: string; designation: string; location: string } | undefined;

  const token = createSessionToken(user);
  recordAudit(user.organisation_id, user.id, user.role, 'USER_LOGIN', 'user', user.id, `${user.role} signed in.`);

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      organisationId: user.organisation_id,
      organisationName: user.org_name,
      orgCode: user.org_code,
      isDemoOrg: user.is_demo === 1,
      department: profile?.department || 'General',
      designation: profile?.designation || user.role,
      employeeCode: profile?.employee_code || '',
      location: profile?.location || '',
    },
  });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  const u = req.authUser!;
  const org = db
    .prepare('SELECT id, org_code, name, industry, country, is_demo FROM organisations WHERE id = ?')
    .get(u.organisationId) as { id: number; org_code: string; name: string; industry: string; country: string; is_demo: number };
  const profile = db
    .prepare('SELECT employee_code, department, designation, location FROM employee_profiles WHERE user_id = ?')
    .get(u.id) as { employee_code: string; department: string; designation: string; location: string } | undefined;

  res.json({
    user: {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      organisationId: u.organisationId,
      organisationName: org.name,
      orgCode: org.org_code,
      isDemoOrg: org.is_demo === 1,
      department: profile?.department || 'General',
      designation: profile?.designation || u.role,
      employeeCode: profile?.employee_code || '',
      location: profile?.location || '',
    },
  });
});

const registerOrgSchema = z.object({
  companyName: z.string().min(2).max(160),
  industry: z.string().min(2).max(100),
  registrationNumber: z.string().min(2).max(80),
  officialEmail: z.string().email().max(200),
  contactNumber: z.string().min(5).max(40),
  address: z.string().min(5).max(300),
  country: z.string().min(2).max(80),
  maxEmployees: z.coerce.number().int().min(1).max(50000),
  maxHr: z.coerce.number().int().min(1).max(500),
  maxCounsellors: z.coerce.number().int().min(1).max(200),
  maxInvestigators: z.coerce.number().int().min(1).max(200),
  registrationDeadline: z.string().min(4).max(40).optional(),
  adminName: z.string().min(2).max(120),
  adminPassword: z.string().min(8).max(120),
});

authRouter.post('/register-org', rateLimit(10, 60_000), (req, res) => {
  const parsed = registerOrgSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
    return;
  }

  const d = parsed.data;
  const email = d.officialEmail.trim().toLowerCase();
  const existingUser = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existingUser) {
    res.status(409).json({ error: 'An account with this official email already exists.' });
    return;
  }

  const orgCode = `MH-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const passwordHash = hashPassword(d.adminPassword);

  const result = db.transaction(() => {
    const orgRes = db
      .prepare(
        `INSERT INTO organisations (
          org_code, name, industry, registration_number, official_email, contact_number,
          address, country, max_employees, max_hr, max_counsellors, max_investigators,
          registration_deadline, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        orgCode,
        d.companyName.trim(),
        d.industry.trim(),
        d.registrationNumber.trim(),
        email,
        d.contactNumber.trim(),
        d.address.trim(),
        d.country.trim(),
        d.maxEmployees,
        d.maxHr,
        d.maxCounsellors,
        d.maxInvestigators,
        d.registrationDeadline || '2027-12-31'
      );
    const orgId = Number(orgRes.lastInsertRowid);

    const userRes = db
      .prepare(
        `INSERT INTO users (organisation_id, email, password_hash, role, full_name, is_active)
         VALUES (?, ?, ?, 'admin', ?, 1)`
      )
      .run(orgId, email, passwordHash, d.adminName.trim());
    const adminId = Number(userRes.lastInsertRowid);

    db.prepare(
      `INSERT INTO employee_profiles (user_id, organisation_id, employee_code, department, designation, location)
       VALUES (?, ?, ?, 'Administration', 'Organisation Administrator', ?)`
    ).run(adminId, orgId, `${orgCode}-ADM-01`, d.country.trim());

    // Starter policy PDF so employee rights tab is immediately functional for new orgs
    const pdfBuf = generateSimplePdfBuffer(
      'Workplace Grievance & Respectful Conduct Policy',
      d.companyName.trim(),
      [
        `${d.companyName.trim()} maintains a zero-tolerance commitment against workplace harassment, discrimination, and retaliation.`,
        'Employees may raise concerns anonymously, confidentially, or with restricted visibility through their MINDHAVEN workspace.',
      ]
    );
    const storedName = `org_${orgId}_starter_policy.pdf`;
    fs.writeFileSync(path.join(POLICIES_DIR, storedName), pdfBuf);
    db.prepare(
      `INSERT INTO company_documents (organisation_id, title, category, description, file_name, stored_name, mime_type, file_size, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?)`
    ).run(
      orgId,
      'Workplace Grievance & Respectful Conduct Policy',
      'Workplace Conduct',
      'Default organisational policy charter created upon workspace provisioning.',
      'Workplace_Grievance_Policy.pdf',
      storedName,
      pdfBuf.length,
      adminId
    );

    recordAudit(orgId, adminId, 'admin', 'ORG_REGISTERED', 'organisation', orgId, `Registered ${d.companyName.trim()} (${orgCode}).`);

    return { orgId, orgCode, adminId };
  })();

  const token = createSessionToken({ id: result.adminId, organisation_id: result.orgId, role: 'admin' });
  res.status(201).json({
    token,
    organisation: {
      id: result.orgId,
      orgCode: result.orgCode,
      name: d.companyName.trim(),
    },
    user: {
      id: result.adminId,
      email,
      fullName: d.adminName.trim(),
      role: 'admin',
      organisationId: result.orgId,
      organisationName: d.companyName.trim(),
      orgCode: result.orgCode,
      isDemoOrg: false,
      department: 'Administration',
      designation: 'Organisation Administrator',
    },
  });
});

authRouter.get('/validate-invite/:token', (req, res) => {
  const token = String(req.params.token || '').trim().toUpperCase();
  const inv = db
    .prepare(
      `SELECT i.*, o.name as org_name, o.org_code, o.registration_deadline,
              o.max_employees, o.max_hr, o.max_counsellors, o.max_investigators
       FROM invitations i
       JOIN organisations o ON o.id = i.organisation_id
       WHERE upper(i.token) = ?`
    )
    .get(token) as
    | {
        id: number;
        organisation_id: number;
        token: string;
        email: string;
        role: 'employee' | 'hr' | 'counsellor' | 'investigator';
        department: string;
        expires_at: string;
        status: string;
        org_name: string;
        org_code: string;
        registration_deadline: string | null;
        max_employees: number;
        max_hr: number;
        max_counsellors: number;
        max_investigators: number;
      }
    | undefined;

  if (!inv) {
    res.status(404).json({ error: 'Invitation token not found.' });
    return;
  }
  if (inv.status !== 'pending') {
    res.status(400).json({ error: `This invitation has already been ${inv.status}.` });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (inv.expires_at < today || (inv.registration_deadline && inv.registration_deadline < today)) {
    db.prepare(`UPDATE invitations SET status = 'expired' WHERE id = ?`).run(inv.id);
    res.status(400).json({ error: 'This invitation or organisation registration window has expired.' });
    return;
  }

  const currentCount = (
    db
      .prepare('SELECT COUNT(*) as c FROM users WHERE organisation_id = ? AND role = ?')
      .get(inv.organisation_id, inv.role) as { c: number }
  ).c;

  const maxLimit =
    inv.role === 'employee'
      ? inv.max_employees
      : inv.role === 'hr'
      ? inv.max_hr
      : inv.role === 'counsellor'
      ? inv.max_counsellors
      : inv.max_investigators;

  if (currentCount >= maxLimit) {
    res.status(403).json({ error: `The authorised account limit (${maxLimit}) for ${inv.role} accounts has been reached.` });
    return;
  }

  res.json({
    invitation: {
      token: inv.token,
      email: inv.email,
      role: inv.role,
      department: inv.department,
      expiresAt: inv.expires_at,
      organisationName: inv.org_name,
      orgCode: inv.org_code,
    },
  });
});

const onboardSchema = z.object({
  token: z.string().min(4).max(60),
  fullName: z.string().min(2).max(120),
  password: z.string().min(8).max(120),
  designation: z.string().min(2).max(100).optional(),
  location: z.string().min(2).max(100).optional(),
});

authRouter.post('/onboard', rateLimit(15, 60_000), (req, res) => {
  const parsed = onboardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid onboarding data.' });
    return;
  }

  const token = parsed.data.token.trim().toUpperCase();
  const inv = db
    .prepare(
      `SELECT i.*, o.name as org_name, o.org_code, o.registration_deadline, o.is_demo,
              o.max_employees, o.max_hr, o.max_counsellors, o.max_investigators
       FROM invitations i
       JOIN organisations o ON o.id = i.organisation_id
       WHERE upper(i.token) = ?`
    )
    .get(token) as
    | {
        id: number;
        organisation_id: number;
        email: string;
        role: 'employee' | 'hr' | 'counsellor' | 'investigator';
        department: string;
        expires_at: string;
        status: string;
        org_name: string;
        org_code: string;
        registration_deadline: string | null;
        is_demo: number;
        max_employees: number;
        max_hr: number;
        max_counsellors: number;
        max_investigators: number;
      }
    | undefined;

  if (!inv || inv.status !== 'pending') {
    res.status(400).json({ error: 'Invalid or already used invitation token.' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (inv.expires_at < today || (inv.registration_deadline && inv.registration_deadline < today)) {
    res.status(400).json({ error: 'Invitation or organisation registration deadline has passed.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(inv.email.toLowerCase());
  if (existing) {
    res.status(409).json({ error: 'An account already exists for this invited email.' });
    return;
  }

  const currentCount = (
    db.prepare('SELECT COUNT(*) as c FROM users WHERE organisation_id = ? AND role = ?').get(inv.organisation_id, inv.role) as { c: number }
  ).c;
  const limit =
    inv.role === 'employee'
      ? inv.max_employees
      : inv.role === 'hr'
      ? inv.max_hr
      : inv.role === 'counsellor'
      ? inv.max_counsellors
      : inv.max_investigators;

  if (currentCount >= limit) {
    res.status(403).json({ error: `Organisation limit for ${inv.role} accounts (${limit}) has been reached.` });
    return;
  }

  const passwordHash = hashPassword(parsed.data.password);
  const userId = db.transaction(() => {
    const ures = db
      .prepare(
        `INSERT INTO users (organisation_id, email, password_hash, role, full_name, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`
      )
      .run(inv.organisation_id, inv.email.toLowerCase(), passwordHash, inv.role, parsed.data.fullName.trim());
    const uid = Number(ures.lastInsertRowid);
    const code = `${inv.org_code}-${inv.role.slice(0, 3).toUpperCase()}-${String(uid).padStart(3, '0')}`;

    db.prepare(
      `INSERT INTO employee_profiles (user_id, organisation_id, employee_code, department, designation, location)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      uid,
      inv.organisation_id,
      code,
      inv.department,
      parsed.data.designation?.trim() || inv.role.toUpperCase(),
      parsed.data.location?.trim() || 'Headquarters'
    );

    db.prepare(`UPDATE invitations SET status = 'accepted' WHERE id = ?`).run(inv.id);
    recordAudit(inv.organisation_id, uid, inv.role, 'USER_ONBOARDED', 'user', uid, `Onboarded via invitation ${token}.`);
    return uid;
  })();

  const sessionToken = createSessionToken({ id: userId, organisation_id: inv.organisation_id, role: inv.role });
  res.status(201).json({
    token: sessionToken,
    user: {
      id: userId,
      email: inv.email.toLowerCase(),
      fullName: parsed.data.fullName.trim(),
      role: inv.role,
      organisationId: inv.organisation_id,
      organisationName: inv.org_name,
      orgCode: inv.org_code,
      isDemoOrg: inv.is_demo === 1,
      department: inv.department,
    },
  });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(120),
});

authRouter.post('/change-password', requireAuth, (req: AuthRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const u = req.authUser!;
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(u.id) as { password_hash: string };
  if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(
    hashPassword(parsed.data.newPassword),
    u.id
  );
  recordAudit(u.organisationId, u.id, u.role, 'PASSWORD_CHANGED', 'user', u.id, 'User updated password.');
  res.json({ message: 'Password updated successfully.' });
});

authRouter.post('/forgot-password', rateLimit(10, 60_000), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }
  const user = db.prepare('SELECT id, organisation_id, role FROM users WHERE lower(email) = ?').get(email) as
    | { id: number; organisation_id: number; role: string }
    | undefined;

  if (!user) {
    res.json({ message: 'If an account matches that email, a password recovery token has been issued.' });
    return;
  }

  const resetToken = `RST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
  db.prepare(`INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)`).run(
    user.id,
    resetToken,
    expiresAt
  );
  recordAudit(user.organisation_id, user.id, user.role, 'PASSWORD_RESET_REQUESTED', 'user', user.id, 'Recovery token issued.');

  res.json({
    message: 'Recovery token generated. Enter the recovery token below to choose a new password.',
    recoveryTokenPreview: resetToken,
  });
});

authRouter.post('/reset-password', rateLimit(10, 60_000), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const token = String(req.body?.token || '').trim().toUpperCase();
  const newPassword = String(req.body?.newPassword || '');

  if (!email || !token || newPassword.length < 8) {
    res.status(400).json({ error: 'Valid email, recovery token, and password (min 8 chars) are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT prt.id, prt.user_id, prt.expires_at, prt.used, u.organisation_id, u.role
       FROM password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
       WHERE lower(u.email) = ? AND upper(prt.token) = ?
       ORDER BY prt.id DESC LIMIT 1`
    )
    .get(email, token) as
    | { id: number; user_id: number; expires_at: string; used: number; organisation_id: number; role: string }
    | undefined;

  if (!row || row.used === 1 || new Date(row.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Invalid or expired recovery token.' });
    return;
  }

  db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.user_id);
    db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(row.id);
    recordAudit(row.organisation_id, row.user_id, row.role, 'PASSWORD_RESET_COMPLETED', 'user', row.user_id, 'Password reset via recovery token.');
  })();

  res.json({ message: 'Your password has been reset. You can now sign in.' });
});

// Helper export for creating invite token from admin routes
export { generateInviteToken };
