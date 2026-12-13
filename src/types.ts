export type UserRole = 'employee' | 'hr' | 'counsellor' | 'investigator' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  organisationId: number;
  organisationName: string;
  orgCode: string;
  isDemoOrg: boolean;
  department?: string;
  designation?: string;
  employeeCode?: string;
  location?: string;
}

export interface ComplaintItem {
  id: number;
  referenceId: string;
  title: string;
  category: string;
  description: string;
  department: string;
  incidentDate: string;
  incidentLocation: string;
  additionalInfo?: string;
  privacyMode: 'anonymous' | 'confidential' | 'restricted';
  restrictedTarget: 'none' | 'hr_only' | 'counsellor_only' | 'hr_and_counsellor';
  status:
    | 'Submitted'
    | 'Under Review'
    | 'Assigned to Investigator'
    | 'Investigation in Progress'
    | 'Additional Information Required'
    | 'Action Recommended'
    | 'Resolved'
    | 'Closed';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  correctiveAction?: string;
  createdAt: string;
  updatedAt: string;
  latestUpdate?: string;
  reporterDisplay: string;
  reporterEmail: string | null;
  disclosureAuthorized: boolean;
  assignedInvestigatorName?: string | null;
  assignmentDeadline?: string | null;
  assignmentStatus?: string | null;
  assignmentInstructions?: string | null;
}

export interface ComplaintUpdate {
  id: number;
  status: string;
  message: string;
  actor_role: string;
  is_public_to_employee: number;
  created_at: string;
}

export interface ComplaintAttachment {
  id: number;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by_role: string;
  created_at: string;
}

export interface InvestigationNote {
  id: number;
  note: string;
  is_confidential: number;
  created_at: string;
  author_name: string;
  author_role: string;
}

export interface InvestigationReport {
  id: number;
  complaint_id: number;
  summary: string;
  findings: string;
  evidence_reviewed: string;
  recommended_actions: string;
  submitted_at: string;
  investigator_name: string;
}

export interface ConversationItem {
  id: number;
  subject: string;
  targetRole: 'hr' | 'counsellor';
  isAnonymous: boolean;
  counterpartyLabel: string;
  complaintRef?: string | null;
  status: string;
  lastMessage: string;
  unreadCount: number;
  updatedAt: string;
}

export interface MessageItem {
  id: number;
  sender_role: string;
  sender_display: string;
  body: string;
  created_at: string;
  is_mine: number;
}

export interface AssessmentMeta {
  id: number;
  slug: string;
  title: string;
  description: string;
  disclaimer: string;
  question_count: number;
}

export interface AssessmentQuestion {
  id: number;
  questionNumber: number;
  prompt: string;
  options: { label: string; value: number }[];
}

export interface AssessmentResultItem {
  id: number;
  assessment_id: number;
  assessment_title: string;
  assessment_slug: string;
  total_score: number;
  max_score: number;
  percentage: number;
  concern_level: 'Low Concern' | 'Moderate Concern' | 'High Concern';
  interpretation: string;
  shared_with_counsellor: number;
  created_at: string;
}

export interface CounsellingRequestItem {
  id: number;
  reason: string;
  preferredDate: string;
  preferredMethod: 'Video Call' | 'In-Person' | 'Phone' | 'Anonymous Text';
  proposedDate?: string | null;
  status: 'Pending' | 'Accepted' | 'Rescheduled' | 'Declined' | 'Completed';
  counsellorNotes?: string;
  counsellorName: string;
  isAnonymous: boolean;
  shareAssessmentConsent: boolean;
  assessmentTitle?: string | null;
  concernLevel?: string | null;
  assessmentPercentage?: number | null;
  employeeDisplay?: string;
  createdAt: string;
}

export interface CounsellingSessionItem {
  id: number;
  request_id?: number | null;
  scheduled_at: string;
  method: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  confidential_notes?: string;
  forwarded_to_investigator?: number;
  forwarding_reason?: string;
  counsellor_name?: string;
  employee_name?: string;
}

export interface MeetingRequestItem {
  id: number;
  requester_id: number;
  target_user_id?: number | null;
  target_role: string;
  complaint_ref?: string | null;
  requester_name?: string;
  target_name?: string;
  title: string;
  purpose: string;
  preferred_date: string;
  proposed_date?: string | null;
  method: 'Video Call' | 'In-Person' | 'Phone';
  status: 'Pending' | 'Accepted' | 'Proposed Alternative' | 'Declined' | 'Completed';
  response_note?: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  link_tab: string;
  is_read: number;
  created_at: string;
}

export interface CompanyDocumentItem {
  id: number;
  title: string;
  category: string;
  description: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export type PublicPage =
  | 'home'
  | 'about'
  | 'mission'
  | 'features'
  | 'how-it-works'
  | 'organisations'
  | 'wellbeing'
  | 'register'
  | 'onboard'
  | 'login'
  | 'demo'
  | 'contact'
  | 'privacy';
