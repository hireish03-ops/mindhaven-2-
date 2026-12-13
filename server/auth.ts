import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export type UserRole = 'employee' | 'hr' | 'counsellor' | 'investigator' | 'admin';

export interface AuthUser {
  id: number;
  organisationId: number;
  email: string;
  role: UserRole;
  fullName: string;
  isDemoOrg: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

const SESSION_SECRET = process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface TokenPayload {
  uid: number;
  orgId: number;
  role: UserRole;
  exp: number;
}

export function createSessionToken(user: { id: number; organisation_id: number; role: UserRole }): string {
  const payload: TokenPayload = {
    uid: user.id,
    orgId: user.organisation_id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.uid || !payload.orgId || !payload.role || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT u.id, u.organisation_id, u.email, u.role, u.full_name, u.is_active, o.is_demo
       FROM users u
       JOIN organisations o ON o.id = u.organisation_id
       WHERE u.id = ? AND u.organisation_id = ?`
    )
    .get(payload.uid, payload.orgId) as
    | {
        id: number;
        organisation_id: number;
        email: string;
        role: UserRole;
        full_name: string;
        is_active: number;
        is_demo: number;
      }
    | undefined;

  if (!row || row.is_active !== 1) {
    res.status(401).json({ error: 'Account is inactive or unavailable.' });
    return;
  }

  req.authUser = {
    id: row.id,
    organisationId: row.organisation_id,
    email: row.email,
    role: row.role,
    fullName: row.full_name,
    isDemoOrg: row.is_demo === 1,
  };
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Access denied for your role.' });
      return;
    }
    next();
  };
}

// Sliding-window in-memory rate limiter for sensitive endpoints
const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

export function recordAudit(
  organisationId: number,
  actorUserId: number | null,
  actorRole: string,
  action: string,
  resourceType: string,
  resourceId: string | number,
  details: string
): void {
  db.prepare(
    `INSERT INTO audit_logs (organisation_id, actor_user_id, actor_role, action, resource_type, resource_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(organisationId, actorUserId, actorRole, action, resourceType, String(resourceId), details);
}

export function createNotification(
  organisationId: number,
  userId: number,
  type: string,
  title: string,
  message: string,
  linkTab = 'overview'
): void {
  db.prepare(
    `INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(organisationId, userId, type, title, message, linkTab);
}
