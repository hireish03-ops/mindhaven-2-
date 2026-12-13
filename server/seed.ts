import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ASSESSMENTS_DATA, STANDARD_LIKERT_OPTIONS } from './assessments-data.ts';
import { hashPassword } from './auth.ts';
import { db, generateSimplePdfBuffer, POLICIES_DIR } from './db.ts';

const DEPARTMENTS = [
  'Engineering',
  'Product & Design',
  'Operations',
  'Finance & Legal',
  'People & Culture',
  'Customer Success',
  'Sales & Partnerships',
];

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Priya', 'Vikram', 'Meera', 'Siddharth', 'Kavya',
  'Arjun', 'Neha', 'Dev', 'Ishita', 'Karan', 'Shruti', 'Nikhil', 'Pooja',
  'Rahul', 'Divya', 'Aditya', 'Sneha', 'Manish', 'Ritu', 'Varun', 'Tanvi',
];

const LAST_NAMES = [
  'Sharma', 'Nair', 'Patel', 'Reddy', 'Mehta', 'Kapoor', 'Iyer', 'Verma',
  'Kulkarni', 'Joshi', 'Banerjee', 'Desai', 'Gupta', 'Rao', 'Malhotra', 'Chopra',
];

export function ensureAssessmentsSeeded(): void {
  const existingCount = (db.prepare('SELECT COUNT(*) as c FROM assessments').get() as { c: number }).c;
  if (existingCount >= 4) return;

  const insertAssessment = db.prepare(
    `INSERT INTO assessments (slug, title, description, disclaimer, question_count) VALUES (?, ?, ?, ?, ?)`
  );
  const insertQuestion = db.prepare(
    `INSERT INTO assessment_questions (assessment_id, question_number, prompt, reverse_scored, options_json) VALUES (?, ?, ?, ?, ?)`
  );

  const tx = db.transaction(() => {
    for (const a of ASSESSMENTS_DATA) {
      const existing = db.prepare('SELECT id FROM assessments WHERE slug = ?').get(a.slug) as { id: number } | undefined;
      if (existing) continue;
      const res = insertAssessment.run(a.slug, a.title, a.description, a.disclaimer, a.questions.length);
      const assessmentId = Number(res.lastInsertRowid);
      a.questions.forEach((q, idx) => {
        insertQuestion.run(
          assessmentId,
          idx + 1,
          q.prompt,
          q.reverseScored ? 1 : 0,
          JSON.stringify(STANDARD_LIKERT_OPTIONS)
        );
      });
    }
  });
  tx();
}

function writePolicyPdf(fileName: string, title: string, orgName: string, paragraphs: string[]): { storedName: string; size: number } {
  const storedName = `demo_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const fullPath = path.join(POLICIES_DIR, storedName);
  const buf = generateSimplePdfBuffer(title, orgName, paragraphs);
  fs.writeFileSync(fullPath, buf);
  return { storedName, size: buf.length };
}

export function seedDemoOrganisation(): void {
  ensureAssessmentsSeeded();

  const existingDemo = db.prepare('SELECT id FROM organisations WHERE is_demo = 1').get() as { id: number } | undefined;
  if (existingDemo) return;

  const demoPasswordHash = hashPassword('Mind@123');

  const tx = db.transaction(() => {
    const orgRes = db
      .prepare(
        `INSERT INTO organisations (
          org_code, name, industry, registration_number, official_email, contact_number,
          address, country, max_employees, max_hr, max_counsellors, max_investigators,
          registration_deadline, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        'MH-DEMO-2026',
        'MINDHAVEN Technologies Pvt. Ltd.',
        'Enterprise Software & Workplace Solutions',
        'CIN-U72900KA2021PTC148920',
        'compliance@mindhaven.demo',
        '+91 80 4120 9800',
        '14th Floor, Prestige Harmony Tower, Outer Ring Road, Bengaluru 560103',
        'India',
        200,
        5,
        4,
        5,
        '2027-06-30'
      );
    const orgId = Number(orgRes.lastInsertRowid);

    const insertUser = db.prepare(
      `INSERT INTO users (organisation_id, email, password_hash, role, full_name, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    );
    const insertProfile = db.prepare(
      `INSERT INTO employee_profiles (user_id, organisation_id, employee_code, department, designation, location) VALUES (?, ?, ?, ?, ?, ?)`
    );

    // 1. Primary 5 demo accounts
    const adminId = Number(insertUser.run(orgId, 'admin@mindhaven.demo', demoPasswordHash, 'admin', 'Raghavendra Kulkarni').lastInsertRowid);
    insertProfile.run(adminId, orgId, 'MH-ADM-001', 'People & Culture', 'Organisation Administrator', 'Bengaluru HQ');

    const hrPrimaryId = Number(insertUser.run(orgId, 'hr@mindhaven.demo', demoPasswordHash, 'hr', 'Priya Deshmukh').lastInsertRowid);
    insertProfile.run(hrPrimaryId, orgId, 'MH-HR-001', 'People & Culture', 'Lead Employee Relations Partner', 'Bengaluru HQ');

    const hr2Id = Number(insertUser.run(orgId, 'hr.ananya@mindhaven.demo', demoPasswordHash, 'hr', 'Ananya Iyer').lastInsertRowid);
    insertProfile.run(hr2Id, orgId, 'MH-HR-002', 'People & Culture', 'HR Compliance Specialist', 'Mumbai Hub');

    const hr3Id = Number(insertUser.run(orgId, 'hr.vikram@mindhaven.demo', demoPasswordHash, 'hr', 'Vikram Sethi').lastInsertRowid);
    insertProfile.run(hr3Id, orgId, 'MH-HR-003', 'People & Culture', 'People Operations Partner', 'Bengaluru HQ');

    const counsellorPrimaryId = Number(insertUser.run(orgId, 'counsellor@mindhaven.demo', demoPasswordHash, 'counsellor', 'Dr. Meera Krishnan').lastInsertRowid);
    insertProfile.run(counsellorPrimaryId, orgId, 'MH-CNS-001', 'Employee Well-Being', 'Lead Workplace Counsellor', 'Bengaluru HQ');

    const counsellor2Id = Number(insertUser.run(orgId, 'counsellor.rohan@mindhaven.demo', demoPasswordHash, 'counsellor', 'Rohan Banerjee').lastInsertRowid);
    insertProfile.run(counsellor2Id, orgId, 'MH-CNS-002', 'Employee Well-Being', 'Employee Assistance Specialist', 'Remote');

    const invPrimaryId = Number(insertUser.run(orgId, 'investigator@mindhaven.demo', demoPasswordHash, 'investigator', 'Siddharth Verma').lastInsertRowid);
    insertProfile.run(invPrimaryId, orgId, 'MH-INV-001', 'Ethics & Compliance', 'Senior Internal Investigator', 'Bengaluru HQ');

    const inv2Id = Number(insertUser.run(orgId, 'inv.kavya@mindhaven.demo', demoPasswordHash, 'investigator', 'Kavya Reddy').lastInsertRowid);
    insertProfile.run(inv2Id, orgId, 'MH-INV-002', 'Ethics & Compliance', 'Workplace Conduct Investigator', 'Hyderabad');

    const inv3Id = Number(insertUser.run(orgId, 'inv.arjun@mindhaven.demo', demoPasswordHash, 'investigator', 'Arjun Mehta').lastInsertRowid);
    insertProfile.run(inv3Id, orgId, 'MH-INV-003', 'Ethics & Compliance', 'Compliance & Risk Investigator', 'Bengaluru HQ');

    // 120 Employees (1 primary employee@mindhaven.demo + 119 additional employees)
    const empPrimaryId = Number(insertUser.run(orgId, 'employee@mindhaven.demo', demoPasswordHash, 'employee', 'Neha Kapoor').lastInsertRowid);
    insertProfile.run(empPrimaryId, orgId, 'MH-EMP-001', 'Engineering', 'Senior Platform Engineer', 'Bengaluru HQ');

    const employeeIds: number[] = [empPrimaryId];
    const designations = [
      'Software Engineer', 'Product Analyst', 'Operations Coordinator', 'Financial Associate',
      'UX Researcher', 'Customer Success Lead', 'Account Executive', 'QA Specialist',
    ];
    for (let i = 2; i <= 120; i++) {
      const fn = FIRST_NAMES[(i * 7) % FIRST_NAMES.length];
      const ln = LAST_NAMES[(i * 5) % LAST_NAMES.length];
      const dept = DEPARTMENTS[i % DEPARTMENTS.length];
      const desig = designations[i % designations.length];
      const email = `emp${String(i).padStart(3, '0')}@mindhaven.demo`;
      const uid = Number(insertUser.run(orgId, email, demoPasswordHash, 'employee', `${fn} ${ln}`).lastInsertRowid);
      insertProfile.run(
        uid,
        orgId,
        `MH-EMP-${String(i).padStart(3, '0')}`,
        dept,
        desig,
        i % 3 === 0 ? 'Mumbai Hub' : i % 5 === 0 ? 'Hyderabad' : 'Bengaluru HQ'
      );
      employeeIds.push(uid);
    }

    // Invitations sample
    db.prepare(
      `INSERT INTO invitations (organisation_id, token, email, role, department, expires_at, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(orgId, 'INV-MH-DEMO-8841', 'new.engineer@mindhaven.demo', 'employee', 'Engineering', '2027-03-01', 'pending', adminId);
    db.prepare(
      `INSERT INTO invitations (organisation_id, token, email, role, department, expires_at, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(orgId, 'INV-MH-DEMO-9012', 'ethics.partner@mindhaven.demo', 'investigator', 'Ethics & Compliance', '2027-03-01', 'pending', adminId);

    // 15 Complaints: 8 resolved/closed, 4 ongoing investigations, 3 pending
    const complaintsSpec: Array<{
      ref: string;
      reporterId: number;
      title: string;
      category: string;
      dept: string;
      incidentDate: string;
      location: string;
      description: string;
      privacy: 'anonymous' | 'confidential' | 'restricted';
      restrictedTarget: 'none' | 'hr_only' | 'counsellor_only' | 'hr_and_counsellor';
      status: string;
      priority: string;
      createdAt: string;
      corrective: string;
      investigatorId?: number;
      hasReport?: boolean;
    }> = [
      // 3 Pending
      {
        ref: 'MH-2026-0013',
        reporterId: empPrimaryId,
        title: 'Repeated after-hours escalation demands without compensatory rest',
        category: 'Work Pressure',
        dept: 'Engineering',
        incidentDate: '2026-12-04',
        location: 'Bengaluru HQ - Wing B',
        description: 'Over the past five weeks, sprint deployment expectations have required weekend availability without compensatory rest days or prior rotation notice.',
        privacy: 'anonymous',
        restrictedTarget: 'none',
        status: 'Submitted',
        priority: 'Medium',
        createdAt: '2026-12-09 10:15:00',
        corrective: '',
      },
      {
        ref: 'MH-2026-0014',
        reporterId: employeeIds[4],
        title: 'Inconsistent bonus criteria applied during Q4 performance calibration',
        category: 'Salary Issues',
        dept: 'Sales & Partnerships',
        incidentDate: '2026-11-28',
        location: 'Mumbai Hub',
        description: 'Commission attainment tiers were adjusted retroactively for two regional pods without written policy notice from compensation operations.',
        privacy: 'confidential',
        restrictedTarget: 'none',
        status: 'Under Review',
        priority: 'High',
        createdAt: '2026-12-07 14:20:00',
        corrective: '',
      },
      {
        ref: 'MH-2026-0015',
        reporterId: employeeIds[9],
        title: 'Exclusion from client architecture reviews following parental leave return',
        category: 'Unfair Treatment',
        dept: 'Product & Design',
        incidentDate: '2026-11-22',
        location: 'Hybrid / Video Meetings',
        description: 'Since returning from statutory parental leave, recurring design authority reviews have been rescheduled outside agreed core hours.',
        privacy: 'restricted',
        restrictedTarget: 'hr_only',
        status: 'Additional Information Required',
        priority: 'High',
        createdAt: '2026-12-05 09:40:00',
        corrective: '',
      },
      // 4 Ongoing Investigations
      {
        ref: 'MH-2026-0009',
        reporterId: empPrimaryId,
        title: 'Demeaning remarks during weekly engineering stand-ups',
        category: 'Workplace Harassment',
        dept: 'Engineering',
        incidentDate: '2026-11-12',
        location: 'Bengaluru HQ - Floor 14',
        description: 'A team lead repeatedly interrupted junior engineers and made belittling comments regarding personal background during group stand-ups.',
        privacy: 'confidential',
        restrictedTarget: 'none',
        status: 'Investigation in Progress',
        priority: 'High',
        createdAt: '2026-11-16 11:05:00',
        corrective: '',
        investigatorId: invPrimaryId,
      },
      {
        ref: 'MH-2026-0010',
        reporterId: employeeIds[14],
        title: 'Persistent intimidating messages after declining off-site social dinner',
        category: 'Bullying',
        dept: 'Operations',
        incidentDate: '2026-11-18',
        location: 'Bengaluru HQ / Direct Messaging',
        description: 'Following a polite refusal to attend an informal late dinner, a senior peer sent pointed remarks questioning team commitment.',
        privacy: 'anonymous',
        restrictedTarget: 'none',
        status: 'Assigned to Investigator',
        priority: 'Urgent',
        createdAt: '2026-11-21 16:45:00',
        corrective: '',
        investigatorId: invPrimaryId,
      },
      {
        ref: 'MH-2026-0011',
        reporterId: employeeIds[22],
        title: 'Unwelcomed personal comments in regional client conference room',
        category: 'Sexual Harassment',
        dept: 'Customer Success',
        incidentDate: '2026-11-10',
        location: 'Mumbai Hub - Room 4C',
        description: 'During preparation for an external briefing, an account director made repeated unsolicited remarks about appearance.',
        privacy: 'restricted',
        restrictedTarget: 'hr_and_counsellor',
        status: 'Investigation in Progress',
        priority: 'Urgent',
        createdAt: '2026-11-14 08:50:00',
        corrective: '',
        investigatorId: invPrimaryId,
      },
      {
        ref: 'MH-2026-0012',
        reporterId: employeeIds[30],
        title: 'Bypassing mandatory ergonomic and electrical inspection protocols',
        category: 'Workplace Safety',
        dept: 'Operations',
        incidentDate: '2026-11-25',
        location: 'Server Lab B2',
        description: 'Temporary power distribution cables were left uncovered across a main walkway for four days despite maintenance tickets.',
        privacy: 'anonymous',
        restrictedTarget: 'none',
        status: 'Action Recommended',
        priority: 'High',
        createdAt: '2026-11-27 13:10:00',
        corrective: 'Recommended immediate facility hazard remediation and vendor compliance audit.',
        investigatorId: invPrimaryId,
        hasReport: true,
      },
      // 8 Resolved / Closed across previous months
      {
        ref: 'MH-2026-0001',
        reporterId: empPrimaryId,
        title: 'Delayed reimbursement for approved medical leave travel expenses',
        category: 'Leave and Benefits Issues',
        dept: 'Engineering',
        incidentDate: '2026-06-14',
        location: 'Finance Portal',
        description: 'Medical benefit claims approved in May remained unpaid past two payroll cycles without status updates.',
        privacy: 'confidential',
        restrictedTarget: 'none',
        status: 'Resolved',
        priority: 'Medium',
        createdAt: '2026-06-18 10:00:00',
        corrective: 'Payroll disbursement completed with automated SLA tracking introduced.',
        investigatorId: inv2Id,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0002',
        reporterId: employeeIds[6],
        title: 'Bias observed in shift allocation for weekend support coverage',
        category: 'Discrimination',
        dept: 'Customer Success',
        incidentDate: '2026-07-08',
        location: 'Hyderabad Center',
        description: 'Weekend coverage schedules disproportionately assigned specific team members without transparent rotation logs.',
        privacy: 'anonymous',
        restrictedTarget: 'none',
        status: 'Resolved',
        priority: 'High',
        createdAt: '2026-07-12 09:20:00',
        corrective: 'Implemented automated round-robin roster with monthly HR audit.',
        investigatorId: invPrimaryId,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0003',
        reporterId: employeeIds[11],
        title: 'Verbal intimidation during quarterly budget reconciliation',
        category: 'Management Misconduct',
        dept: 'Finance & Legal',
        incidentDate: '2026-07-24',
        location: 'Bengaluru HQ - Boardroom 2',
        description: 'Departmental manager raised voice and threatened role reassignment in front of peers over forecast variances.',
        privacy: 'confidential',
        restrictedTarget: 'none',
        status: 'Closed',
        priority: 'High',
        createdAt: '2026-07-28 15:30:00',
        corrective: 'Formal written warning issued; leadership coaching mandated for 6 months.',
        investigatorId: invPrimaryId,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0004',
        reporterId: employeeIds[19],
        title: 'Unfair denial of accrued annual leave during non-peak sprint',
        category: 'Leave and Benefits Issues',
        dept: 'Product & Design',
        incidentDate: '2026-08-11',
        location: 'Bengaluru HQ',
        description: 'Planned family leave submitted 45 days in advance was declined without documented coverage rationale.',
        privacy: 'restricted',
        restrictedTarget: 'hr_only',
        status: 'Resolved',
        priority: 'Medium',
        createdAt: '2026-08-14 11:45:00',
        corrective: 'Leave approved and manager policy refresher conducted.',
        investigatorId: inv3Id,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0005',
        reporterId: employeeIds[25],
        title: 'Inadequate ventilation and acoustic insulation in open support bay',
        category: 'Workplace Safety',
        dept: 'Customer Success',
        incidentDate: '2026-09-02',
        location: 'Mumbai Hub - Floor 6',
        description: 'HVAC airflow malfunctioned for two weeks causing elevated CO2 readings and headaches across the floor.',
        privacy: 'anonymous',
        restrictedTarget: 'none',
        status: 'Closed',
        priority: 'Medium',
        createdAt: '2026-09-04 12:15:00',
        corrective: 'HVAC unit replaced and quarterly indoor air quality checks scheduled.',
        investigatorId: inv2Id,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0006',
        reporterId: employeeIds[33],
        title: 'Hostile peer exclusion on shared deployment channels',
        category: 'Bullying',
        dept: 'Engineering',
        incidentDate: '2026-09-19',
        location: 'Internal Chat Channels',
        description: 'Coordinated mocking reactions and deliberate withholding of release notes slowed onboarding of a new hire.',
        privacy: 'anonymous',
        restrictedTarget: 'none',
        status: 'Resolved',
        priority: 'High',
        createdAt: '2026-09-22 14:10:00',
        corrective: 'Mediation completed, channel moderation guidelines enacted, and peer conduct warning issued.',
        investigatorId: invPrimaryId,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0007',
        reporterId: employeeIds[41],
        title: 'Discrepancy in overtime allowance for statutory holiday support',
        category: 'Salary Issues',
        dept: 'Operations',
        incidentDate: '2026-10-03',
        location: 'Hyderabad Center',
        description: 'Holiday shift multipliers were omitted from October payroll settlement for night-shift analysts.',
        privacy: 'confidential',
        restrictedTarget: 'none',
        status: 'Resolved',
        priority: 'Medium',
        createdAt: '2026-10-08 09:05:00',
        corrective: 'Retroactive payroll adjustment issued to all 14 affected analysts.',
        investigatorId: inv3Id,
        hasReport: true,
      },
      {
        ref: 'MH-2026-0008',
        reporterId: employeeIds[52],
        title: 'Retaliatory scope reduction following internal audit feedback',
        category: 'Management Misconduct',
        dept: 'Finance & Legal',
        incidentDate: '2026-10-20',
        location: 'Bengaluru HQ',
        description: 'After flagging vendor invoicing irregularities, key project responsibilities were reassigned without explanation.',
        privacy: 'restricted',
        restrictedTarget: 'hr_and_counsellor',
        status: 'Closed',
        priority: 'Urgent',
        createdAt: '2026-10-23 16:00:00',
        corrective: 'Whistleblower non-retaliation protections enforced; reporting line transferred with full role restoration.',
        investigatorId: invPrimaryId,
        hasReport: true,
      },
    ];

    const insertComplaint = db.prepare(
      `INSERT INTO complaints (
        organisation_id, reference_id, title, category, description, department,
        incident_date, incident_location, privacy_mode, restricted_target,
        status, priority, corrective_action, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertVault = db.prepare(
      `INSERT INTO complaint_identity_vault (complaint_id, organisation_id, reporter_user_id, anonymous_alias) VALUES (?, ?, ?, ?)`
    );
    const insertUpdate = db.prepare(
      `INSERT INTO complaint_updates (complaint_id, organisation_id, status, message, actor_role, is_public_to_employee, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`
    );

    const complaintIds: Record<string, number> = {};

    complaintsSpec.forEach((c, idx) => {
      const updatedAt = ['Resolved', 'Closed'].includes(c.status)
        ? new Date(new Date(c.createdAt.replace(' ', 'T') + 'Z').getTime() + (4 + (idx % 6)) * 86400000)
            .toISOString()
            .replace('T', ' ')
            .slice(0, 19)
        : c.createdAt;
      const res = insertComplaint.run(
        orgId, c.ref, c.title, c.category, c.description, c.dept,
        c.incidentDate, c.location, c.privacy, c.restrictedTarget,
        c.status, c.priority, c.corrective, c.createdAt, updatedAt
      );
      const cid = Number(res.lastInsertRowid);
      complaintIds[c.ref] = cid;

      insertVault.run(cid, orgId, c.reporterId, `Protected Reporter #${String(idx + 1).padStart(2, '0')}`);

      insertUpdate.run(cid, orgId, 'Submitted', 'Complaint securely logged with privacy safeguards applied.', 'employee', c.createdAt);
      if (c.status !== 'Submitted') {
        insertUpdate.run(cid, orgId, 'Under Review', 'Initial triage and privacy verification completed by People Relations.', 'hr', c.createdAt);
      }
      if (c.investigatorId) {
        const assignStatus =
          c.status === 'Assigned to Investigator' ? 'Assigned' :
          c.status === 'Investigation in Progress' ? 'In Progress' :
          c.hasReport ? 'Completed' : 'In Progress';
        db.prepare(
          `INSERT INTO complaint_assignments (complaint_id, organisation_id, investigator_id, assigned_by, priority, deadline, instructions, status, assigned_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          cid, orgId, c.investigatorId, hrPrimaryId, c.priority, '2026-12-28',
          'Conduct impartial witness interviews, preserve confidentiality preferences, and submit structured findings.',
          assignStatus, c.createdAt
        );
        insertUpdate.run(cid, orgId, 'Assigned to Investigator', 'Case assigned to an independent internal investigator.', 'hr', c.createdAt);

        if (c.status === 'Investigation in Progress' || c.hasReport) {
          db.prepare(
            `INSERT INTO investigation_notes (complaint_id, organisation_id, author_id, note, is_confidential, created_at)
             VALUES (?, ?, ?, ?, 1, ?)`
          ).run(
            cid, orgId, c.investigatorId,
            'Reviewed documentary timeline and conducted preliminary confidential interviews. Corroborating records verified.',
            c.createdAt
          );
        }

        if (c.hasReport) {
          db.prepare(
            `INSERT INTO investigation_reports (complaint_id, organisation_id, investigator_id, summary, findings, evidence_reviewed, recommended_actions, submitted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            cid, orgId, c.investigatorId,
            `Completed impartial review of ${c.ref} regarding ${c.category}.`,
            'Evidence substantiates procedural gaps and policy non-compliance outlined in the grievance record.',
            'Written communications, attendance/roster logs, and structured witness statements.',
            c.corrective || 'Enforce corrective policy actions and verify remediation within 30 days.',
            c.createdAt
          );
          insertUpdate.run(cid, orgId, c.status, c.corrective || 'Investigation report submitted and corrective measures recorded.', 'hr', c.createdAt);
        }
      }
    });

    // 10 Conversations & Anonymous/Confidential Messages
    const convSpecs = [
      { empId: empPrimaryId, role: 'hr', staffId: hrPrimaryId, anon: 1, alias: 'Anonymous Voice #MH-13', cid: complaintIds['MH-2026-0013'], subj: 'Follow-up on MH-2026-0013 weekend rotation expectations', bodyEmp: 'Thank you for logging this. Could HR clarify whether sprint rotation policies cover weekend alerts?', bodyStaff: 'Yes, under section 4.2 of our Engineering Operations Charter, weekend escalation requires 7 days notice and compensatory time off. We are reviewing this with department leadership without disclosing your identity.' },
      { empId: empPrimaryId, role: 'counsellor', staffId: counsellorPrimaryId, anon: 1, alias: 'Anonymous Employee #W-08', cid: null, subj: 'Managing sustained workload anxiety privately', bodyEmp: 'Hello Doctor, I have been feeling stretched thin over the past month and wanted to talk anonymously before booking a live session.', bodyStaff: 'You are in a safe space here. Taking the step to reach out is meaningful. Whenever you feel ready, we can schedule a 30-minute video or text-only check-in completely separate from HR records.' },
      { empId: employeeIds[4], role: 'hr', staffId: hrPrimaryId, anon: 0, alias: 'N/A', cid: complaintIds['MH-2026-0014'], subj: 'Q4 compensation calibration documentation', bodyEmp: 'I have uploaded the October commission sheet reference for HR review.', bodyStaff: 'Received and logged securely. Our compensation compliance lead is cross-checking the Q4 tier formula now.' },
      { empId: employeeIds[14], role: 'hr', staffId: hr2Id, anon: 1, alias: 'Anonymous Reporter #10', cid: complaintIds['MH-2026-0010'], subj: 'Additional context on MH-2026-0010', bodyEmp: 'I prefer not to share screenshots with usernames yet, but the messages occurred between Nov 18 and Nov 20.', bodyStaff: 'Understood. You may redact sender identifiers if needed, or share timestamps with the assigned investigator via our protected channel.' },
      { empId: employeeIds[22], role: 'counsellor', staffId: counsellorPrimaryId, anon: 0, alias: 'N/A', cid: complaintIds['MH-2026-0011'], subj: 'Support check-in ahead of investigation interview', bodyEmp: 'Feeling nervous about recounting the incident during this week’s review.', bodyStaff: 'That reaction is completely understandable. I have reserved a supportive grounding session for you tomorrow morning prior to your interview.' },
      { empId: employeeIds[9], role: 'hr', staffId: hrPrimaryId, anon: 0, alias: 'N/A', cid: complaintIds['MH-2026-0015'], subj: 'Clarification on core working hours accommodation', bodyEmp: 'I am available Tuesday and Thursday between 10am and 4pm for the review call.', bodyStaff: 'Thank you. We have updated your case record and proposed a Tuesday slot.' },
      { empId: employeeIds[30], role: 'hr', staffId: hr3Id, anon: 1, alias: 'Anonymous Safety Reporter #12', cid: complaintIds['MH-2026-0012'], subj: 'Server Lab B2 hazard update', bodyEmp: 'Have the uncovered cables in Lab B2 been cordoned off yet?', bodyStaff: 'Yes, facilities placed protective cable ramps and safety signage this morning while the full electrical audit proceeds.' },
      { empId: employeeIds[6], role: 'counsellor', staffId: counsellor2Id, anon: 1, alias: 'Anonymous Voice #C-04', cid: null, subj: 'Shift fatigue recovery strategies', bodyEmp: 'Rotating night shifts have disrupted my sleep cycle.', bodyStaff: 'Let us walk through structured circadian recovery practices and discuss anonymized scheduling feedback options.' },
      { empId: employeeIds[11], role: 'hr', staffId: hrPrimaryId, anon: 0, alias: 'N/A', cid: complaintIds['MH-2026-0003'], subj: 'Post-resolution check-in', bodyEmp: 'Appreciate how thoroughly this matter was resolved.', bodyStaff: 'Thank you for letting us know. Please reach out anytime if further support is needed.' },
      { empId: employeeIds[33], role: 'counsellor', staffId: counsellorPrimaryId, anon: 1, alias: 'Anonymous Peer #E-19', cid: null, subj: 'Navigating difficult team dynamics', bodyEmp: 'Looking for practical ways to set firm communication boundaries with a peer.', bodyStaff: 'I would be glad to explore structured boundary phrases with you in a confidential session.' },
    ];

    convSpecs.forEach((cv, idx) => {
      const cres = db
        .prepare(
          `INSERT INTO conversations (organisation_id, complaint_id, employee_user_id, target_role, assigned_staff_id, is_anonymous, alias_label, subject, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open')`
        )
        .run(orgId, cv.cid, cv.empId, cv.role, cv.staffId, cv.anon, cv.alias, cv.subj);
      const convId = Number(cres.lastInsertRowid);
      const empDisplay = cv.anon ? cv.alias : (db.prepare('SELECT full_name FROM users WHERE id = ?').get(cv.empId) as { full_name: string }).full_name;
      const staffDisplay = cv.role === 'hr' ? 'HR People Relations' : 'Workplace Counsellor';
      db.prepare(`INSERT INTO conversation_participants (conversation_id, user_id, role) VALUES (?, ?, 'employee')`).run(convId, cv.empId);
      db.prepare(`INSERT INTO conversation_participants (conversation_id, user_id, role) VALUES (?, ?, ?)`).run(convId, cv.staffId, cv.role);
      db.prepare(
        `INSERT INTO messages (conversation_id, organisation_id, sender_user_id, sender_role, sender_display, body, is_read, created_at)
         VALUES (?, ?, ?, 'employee', ?, ?, 1, datetime('now', ?))`
      ).run(convId, orgId, cv.empId, empDisplay, cv.bodyEmp, `-${(idx + 2) * 3} hours`);
      db.prepare(
        `INSERT INTO messages (conversation_id, organisation_id, sender_user_id, sender_role, sender_display, body, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now', ?))`
      ).run(convId, orgId, cv.staffId, cv.role, staffDisplay, cv.bodyStaff, `-${(idx + 1) * 2} hours`);
    });

    // 6 Counselling Requests + 5 Previous Sessions
    const crSpecs = [
      { uid: empPrimaryId, cid: counsellorPrimaryId, reason: 'Sustained project deadline pressure and sleep disruption', date: '2026-12-16 11:00', method: 'Video Call', status: 'Pending', consent: 1, anon: 0 },
      { uid: employeeIds[22], cid: counsellorPrimaryId, reason: 'Emotional support prior to formal investigation review', date: '2026-12-15 15:00', method: 'Video Call', status: 'Accepted', consent: 1, anon: 0 },
      { uid: employeeIds[14], cid: counsellorPrimaryId, reason: 'Stress management around interpersonal workplace conflict', date: '2026-12-17 10:30', method: 'Anonymous Text', status: 'Pending', consent: 0, anon: 1 },
      { uid: employeeIds[4], cid: counsellor2Id, reason: 'Career burnout prevention and boundary planning', date: '2026-12-18 14:00', method: 'Phone', status: 'Rescheduled', consent: 1, anon: 0 },
      { uid: employeeIds[8], cid: counsellorPrimaryId, reason: 'Return-to-work transition coaching', date: '2026-11-28 11:00', method: 'In-Person', status: 'Completed', consent: 1, anon: 0 },
      { uid: employeeIds[18], cid: counsellor2Id, reason: 'Role transition stress and workload pacing', date: '2026-11-20 16:00', method: 'Video Call', status: 'Completed', consent: 0, anon: 0 },
    ];
    crSpecs.forEach((cr) => {
      db.prepare(
        `INSERT INTO counselling_requests (organisation_id, user_id, counsellor_id, reason, preferred_date, preferred_method, share_assessment_consent, is_anonymous, status, proposed_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orgId, cr.uid, cr.cid, cr.reason, cr.date, cr.method, cr.consent, cr.anon, cr.status,
        cr.status === 'Rescheduled' ? '2026-12-19 15:30' : null
      );
    });

    const pastSessions = [
      { uid: empPrimaryId, cid: counsellorPrimaryId, at: '2026-11-12 11:00', method: 'Video Call', status: 'Completed', notes: 'Discussed sprint boundary setting and evening wind-down routines. Follow-up scheduled.' },
      { uid: employeeIds[8], cid: counsellorPrimaryId, at: '2026-11-28 11:00', method: 'In-Person', status: 'Completed', notes: 'Focused on phased return-to-work schedule and stakeholder communication.' },
      { uid: employeeIds[18], cid: counsellor2Id, at: '2026-11-20 16:00', method: 'Video Call', status: 'Completed', notes: 'Reviewed cognitive load prioritization and peer delegation strategies.' },
      { uid: employeeIds[33], cid: counsellorPrimaryId, at: '2026-10-30 14:30', method: 'Video Call', status: 'Completed', notes: 'Explored assertive boundary communication in cross-functional teams.' },
      { uid: employeeIds[41], cid: counsellor2Id, at: '2026-10-15 10:00', method: 'Phone', status: 'Completed', notes: 'Supported shift fatigue stabilization and sleep hygiene planning.' },
    ];
    pastSessions.forEach((s) => {
      db.prepare(
        `INSERT INTO counselling_sessions (organisation_id, user_id, counsellor_id, scheduled_at, method, status, confidential_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(orgId, s.uid, s.cid, s.at, s.method, s.status, s.notes);
    });

    // 5 Meeting Requests
    const meetings = [
      { req: empPrimaryId, target: hrPrimaryId, role: 'hr', cid: complaintIds['MH-2026-0009'], title: 'Case Update Check-in (MH-2026-0009)', purpose: 'Review timeline expectations and workplace support options.', date: '2026-12-16 14:00', method: 'Video Call', status: 'Accepted' },
      { req: employeeIds[9], target: hrPrimaryId, role: 'hr', cid: complaintIds['MH-2026-0015'], title: 'Core Hours Accommodation Discussion', purpose: 'Clarify meeting schedules following parental leave return.', date: '2026-12-17 11:30', method: 'Video Call', status: 'Proposed Alternative' },
      { req: employeeIds[4], target: hrPrimaryId, role: 'hr', cid: complaintIds['MH-2026-0014'], title: 'Q4 Bonus Policy Review', purpose: 'Walk through regional sales attainment criteria.', date: '2026-12-18 16:00', method: 'In-Person', status: 'Pending' },
      { req: empPrimaryId, target: counsellorPrimaryId, role: 'counsellor', cid: null, title: 'Confidential Well-being Follow-Up', purpose: 'Bi-weekly stress resilience check-in.', date: '2026-12-19 10:30', method: 'Video Call', status: 'Pending' },
      { req: employeeIds[11], target: hrPrimaryId, role: 'hr', cid: complaintIds['MH-2026-0003'], title: 'Post-Resolution Closure Meeting', purpose: 'Confirm workplace climate improvements.', date: '2026-11-05 15:00', method: 'Phone', status: 'Completed' },
    ];
    meetings.forEach((m) => {
      db.prepare(
        `INSERT INTO meeting_requests (organisation_id, requester_id, target_user_id, target_role, complaint_id, title, purpose, preferred_date, proposed_date, method, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orgId, m.req, m.target, m.role, m.cid, m.title, m.purpose, m.date,
        m.status === 'Proposed Alternative' ? '2026-12-18 10:30' : null,
        m.method, m.status
      );
    });

    // Assessment histories across org & for primary demo employee
    const assessmentRows = db.prepare('SELECT id, slug FROM assessments').all() as { id: number; slug: string }[];
    const assessmentBySlug = Object.fromEntries(assessmentRows.map((r) => [r.slug, r.id]));

    const insertResult = db.prepare(
      `INSERT INTO assessment_results (organisation_id, user_id, assessment_id, total_score, max_score, percentage, concern_level, interpretation, shared_with_counsellor, created_at)
       VALUES (?, ?, ?, ?, 100, ?, ?, ?, ?, ?)`
    );

    // 3 historical assessments for employee@mindhaven.demo
    insertResult.run(
      orgId, empPrimaryId, assessmentBySlug['workplace-stress'], 62, 53, 'Moderate Concern',
      'Moderate workplace strain identified around sprint deadlines.', 1, '2026-10-14 09:30:00'
    );
    insertResult.run(
      orgId, empPrimaryId, assessmentBySlug['employee-burnout'], 74, 68, 'High Concern',
      'Elevated burnout strain detected; confidential counselling check-in recommended.', 1, '2026-11-18 14:15:00'
    );
    insertResult.run(
      orgId, empPrimaryId, assessmentBySlug['workplace-satisfaction'], 46, 33, 'Low Concern',
      'Healthy trust in team peer support and clear safety channels.', 0, '2026-12-02 16:40:00'
    );

    // Org-wide anonymized assessment distribution across 40 employees
    const slugs = Object.keys(assessmentBySlug);
    for (let i = 1; i <= 40; i++) {
      const uid = employeeIds[i];
      const slug = slugs[i % slugs.length];
      const pct = 22 + ((i * 17) % 68);
      const level = pct < 38 ? 'Low Concern' : pct < 66 ? 'Moderate Concern' : 'High Concern';
      const total = Math.round(20 + (pct / 100) * 80);
      const monthOffset = (i % 6) + 1;
      insertResult.run(
        orgId, uid, assessmentBySlug[slug], total, pct, level,
        'Preliminary workplace well-being screening recorded.',
        i % 4 === 0 ? 1 : 0,
        `2026-${String(12 - (monthOffset % 6)).padStart(2, '0')}-10 11:00:00`
      );
    }

    // Notifications for all 5 primary demo roles
    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, empPrimaryId, 'complaint', 'Investigation Update on MH-2026-0009', 'Your assigned investigator recorded preliminary review progress.', 'history'
    );
    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, empPrimaryId, 'meeting', 'HR Meeting Confirmed', 'Your check-in meeting for MH-2026-0009 is scheduled for 2026-12-16 at 14:00.', 'meetings'
    );
    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, empPrimaryId, 'message', 'New Reply from Workplace Counsellor', 'Dr. Meera Krishnan replied to your anonymous well-being thread.', 'messages'
    );

    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, hrPrimaryId, 'complaint', 'New Grievance Submitted (MH-2026-0013)', 'An anonymous Work Pressure concern was logged in Engineering.', 'complaints'
    );
    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, hrPrimaryId, 'report', 'Investigation Report Ready (MH-2026-0012)', 'Investigator submitted findings and recommended actions for MH-2026-0012.', 'complaints'
    );

    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, counsellorPrimaryId, 'counselling', 'New Counselling Request', 'An employee requested a Video Call session regarding workload pressure.', 'requests'
    );
    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, counsellorPrimaryId, 'message', 'Anonymous Support Message', 'Anonymous Employee #W-08 sent a message in Well-Being Support.', 'messages'
    );

    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, invPrimaryId, 'assignment', 'Assigned Case MH-2026-0010 (Urgent)', 'HR assigned an anonymous Bullying complaint in Operations.', 'investigations'
    );
    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, invPrimaryId, 'assignment', 'Deadline Approaching: MH-2026-0009', 'Investigation findings due by 2026-12-28.', 'investigations'
    );

    db.prepare(`INSERT INTO notifications (organisation_id, user_id, type, title, message, link_tab) VALUES (?, ?, ?, ?, ?, ?)`).run(
      orgId, adminId, 'admin', 'Pending Onboarding Invitations', '2 invitation tokens are awaiting employee activation.', 'invitations'
    );

    // 4 Real Policy PDFs for Employee Rights & Admin Docs
    const docs = [
      {
        title: 'Workplace Anti-Harassment & Respectful Conduct Policy',
        category: 'Workplace Conduct',
        description: 'Zero-tolerance standards against harassment, bullying, and discrimination, including reporting protections.',
        fileName: 'Workplace_Anti_Harassment_Policy.pdf',
        paragraphs: [
          'MINDHAVEN Technologies Pvt. Ltd. is committed to providing a safe, respectful, and inclusive workplace free from harassment, bullying, and unlawful discrimination.',
          'Employees may raise concerns confidentially or anonymously through the MINDHAVEN portal without fear of retaliation. Retaliation against any reporter or witness is strictly prohibited.',
          'All formal investigations are conducted impartially by trained investigators following due process and documented evidence review.'
        ],
      },
      {
        title: 'Whistleblower & Retaliation Protection Charter',
        category: 'Governance & Ethics',
        description: 'Safeguards for good-faith reporting of misconduct, safety risks, and financial or management irregularities.',
        fileName: 'Whistleblower_Protection_Charter.pdf',
        paragraphs: [
          'Good-faith reporters of workplace misconduct or safety hazards are protected from dismissal, demotion, reassignment, or intimidation.',
          'Anonymous submissions separate reporter identity from case files inside an isolated identity vault. Identity disclosure requires formal documented authorization.',
        ],
      },
      {
        title: 'Employee Well-Being & Confidential Counselling Rights',
        category: 'Well-Being',
        description: 'Outlines voluntary screening tools, counselling session privacy, and non-sharing guarantees with HR.',
        fileName: 'Employee_Wellbeing_Counselling_Rights.pdf',
        paragraphs: [
          'Workplace well-being screenings are voluntary preliminary support tools and are never medical diagnoses.',
          'Individual assessment responses and confidential counselling notes are never shared with HR or managers without explicit employee consent.',
        ],
      },
      {
        title: 'Fair Investigation & Grievance Resolution Procedure',
        category: 'Grievance SOP',
        description: 'Step-by-step timelines from grievance triage and evidence review to corrective action and closure.',
        fileName: 'Fair_Investigation_Grievance_Procedure.pdf',
        paragraphs: [
          'Stage 1: Submission and Triage within 48 business hours. Stage 2: Impartial Investigator Assignment for complex cases.',
          'Stage 3: Confidential Evidence Gathering and Findings Report. Stage 4: Corrective Action Review and Employee Resolution Notification.',
        ],
      },
    ];

    for (const d of docs) {
      const pdf = writePolicyPdf(d.fileName, d.title, 'MINDHAVEN Technologies Pvt. Ltd.', d.paragraphs);
      db.prepare(
        `INSERT INTO company_documents (organisation_id, title, category, description, file_name, stored_name, mime_type, file_size, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?)`
      ).run(orgId, d.title, d.category, d.description, d.fileName, pdf.storedName, pdf.size, adminId);
    }

    // Initial Audit Logs
    const audits = [
      [adminId, 'admin', 'ORG_PROVISIONED', 'organisation', String(orgId), 'Demonstration workspace initialized for MINDHAVEN Technologies Pvt. Ltd.'],
      [hrPrimaryId, 'hr', 'ASSIGN_INVESTIGATOR', 'complaint', 'MH-2026-0009', 'Assigned case MH-2026-0009 to Senior Internal Investigator.'],
      [invPrimaryId, 'investigator', 'SUBMIT_REPORT', 'complaint', 'MH-2026-0012', 'Submitted formal investigation report and recommended corrective measures.'],
      [adminId, 'admin', 'UPLOAD_POLICY', 'company_document', '1', 'Published Workplace Anti-Harassment & Respectful Conduct Policy.'],
    ];
    for (const [uid, role, action, rtype, rid, details] of audits) {
      db.prepare(
        `INSERT INTO audit_logs (organisation_id, actor_user_id, actor_role, action, resource_type, resource_id, details)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(orgId, uid, role, action, rtype, rid, details);
    }
  });

  tx();
}

export function resetDemoOrganisation(): void {
  const demoOrg = db.prepare('SELECT id FROM organisations WHERE is_demo = 1').get() as { id: number } | undefined;
  if (demoOrg) {
    // Only deletes demo org; real registered organisations remain completely untouched
    db.prepare('DELETE FROM organisations WHERE id = ? AND is_demo = 1').run(demoOrg.id);
  }
  seedDemoOrganisation();
}

export function generateInviteToken(): string {
  return `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}
