import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  HeartHandshake,
  Home,
  Lock,
  MessageSquareLock,
  Scale,
  SearchCheck,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { AuthUser, PublicPage } from '../types.ts';

interface PublicPagesProps {
  page: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onBack: () => void;
  onHome: () => void;
  canGoBack: boolean;
  onAuthSuccess: (user: AuthUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const PUBLIC_PAGE_LABELS: Record<PublicPage, string> = {
  home: 'Home',
  about: 'About Us',
  mission: 'Our Mission',
  features: 'Features',
  'how-it-works': 'How It Works',
  organisations: 'For Organisations',
  wellbeing: 'Employee Well-being',
  register: 'Organisation Registration',
  onboard: 'Invitation Onboarding',
  login: 'Employee Login',
  demo: 'Explore Live Demo',
  contact: 'Contact Us',
  privacy: 'Privacy & Data Policy',
};

const DEMO_ACCOUNTS = [
  {
    roleLabel: 'Employee',
    email: 'employee@mindhaven.demo',
    roleKey: 'employee',
    summary: 'Raise anonymous or confidential grievances, complete well-being screenings, track case timelines, and message HR or counsellors.',
  },
  {
    roleLabel: 'HR Manager',
    email: 'hr@mindhaven.demo',
    roleKey: 'hr',
    summary: 'Review authorised complaints, assign investigators, manage meetings, reply to anonymous threads, and inspect database-backed analytics.',
  },
  {
    roleLabel: 'Counsellor',
    email: 'counsellor@mindhaven.demo',
    roleKey: 'counsellor',
    summary: 'Manage counselling requests, maintain confidential session records, support employees anonymously, and escalate authorised safety cases.',
  },
  {
    roleLabel: 'Investigator',
    email: 'investigator@mindhaven.demo',
    roleKey: 'investigator',
    summary: 'Access assigned investigations on a need-to-know basis, record confidential notes, request evidence, and submit formal findings.',
  },
  {
    roleLabel: 'Organisation Administrator',
    email: 'admin@mindhaven.demo',
    roleKey: 'admin',
    summary: 'Manage company profile, seat limits, onboarding invitations, policy PDFs, audit logs, and reset demonstration data safely.',
  },
];

function ResilientPhoto({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`bg-gradient-to-br from-[#334B67] to-[#78A99B] text-white flex flex-col items-center justify-center p-6 ${className}`}>
        <ShieldCheck className="w-10 h-10 mb-2 opacity-90" />
        <span className="text-sm font-medium text-center">{fallbackTitle}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function PublicSite({ page, onNavigate, onBack, onHome, canGoBack, onAuthSuccess, onNotify }: PublicPagesProps) {
  // Login & Recovery state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recEmail, setRecEmail] = useState('');
  const [recToken, setRecToken] = useState('');
  const [recNewPass, setRecNewPass] = useState('');
  const [recIssuedPreview, setRecIssuedPreview] = useState('');

  // Company Registration state
  const [orgForm, setOrgForm] = useState({
    companyName: '',
    industry: 'Technology & Services',
    registrationNumber: '',
    officialEmail: '',
    contactNumber: '',
    address: '',
    country: 'India',
    maxEmployees: '100',
    maxHr: '4',
    maxCounsellors: '2',
    maxInvestigators: '3',
    registrationDeadline: '2027-06-30',
    adminName: '',
    adminPassword: '',
  });
  const [orgLoading, setOrgLoading] = useState(false);

  // Onboarding via invitation token
  const [inviteToken, setInviteToken] = useState('');
  const [inviteInfo, setInviteInfo] = useState<{
    token: string;
    email: string;
    role: string;
    department: string;
    expiresAt: string;
    organisationName: string;
    orgCode: string;
  } | null>(null);
  const [onboardName, setOnboardName] = useState('');
  const [onboardDesignation, setOnboardDesignation] = useState('');
  const [onboardLocation, setOnboardLocation] = useState('');
  const [onboardPassword, setOnboardPassword] = useState('');
  const [onboardLoading, setOnboardLoading] = useState(false);

  // Contact form
  const [contactForm, setContactForm] = useState({ name: '', email: '', company: '', message: '' });
  const [contactSent, setContactSent] = useState(false);

  async function handleLoginSubmit(e: React.FormEvent, emailOverride?: string, passOverride?: string) {
    e.preventDefault();
    setLoginLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: emailOverride ?? loginEmail,
          password: passOverride ?? loginPassword,
        }),
      });
      setAuthToken(data.token);
      onNotify('success', `Signed in as ${data.user.fullName} (${data.user.role.toUpperCase()})`);
      onAuthSuccess(data.user);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleOrgRegister(e: React.FormEvent) {
    e.preventDefault();
    setOrgLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register-org', {
        method: 'POST',
        body: JSON.stringify(orgForm),
      });
      setAuthToken(data.token);
      onNotify('success', `Workspace created for ${data.user.organisationName}.`);
      onAuthSuccess(data.user);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setOrgLoading(false);
    }
  }

  async function handleValidateInvite(e: React.FormEvent) {
    e.preventDefault();
    setOnboardLoading(true);
    try {
      const data = await apiFetch<{ invitation: typeof inviteInfo }>(`/api/auth/validate-invite/${encodeURIComponent(inviteToken.trim())}`);
      setInviteInfo(data.invitation);
      onNotify('info', `Verified invitation for ${data.invitation?.organisationName}.`);
    } catch (err) {
      setInviteInfo(null);
      onNotify('error', err instanceof Error ? err.message : 'Invalid invitation token.');
    } finally {
      setOnboardLoading(false);
    }
  }

  async function handleCompleteOnboarding(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteInfo) return;
    setOnboardLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/onboard', {
        method: 'POST',
        body: JSON.stringify({
          token: inviteInfo.token,
          fullName: onboardName,
          designation: onboardDesignation,
          location: onboardLocation,
          password: onboardPassword,
        }),
      });
      setAuthToken(data.token);
      onNotify('success', `Welcome to ${data.user.organisationName}.`);
      onAuthSuccess(data.user);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Onboarding failed.');
    } finally {
      setOnboardLoading(false);
    }
  }

  async function handleRequestRecovery(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string; recoveryTokenPreview?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: recEmail }),
      });
      setRecIssuedPreview(res.recoveryTokenPreview || '');
      onNotify('info', res.message);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Recovery request failed.');
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: recEmail, token: recToken, newPassword: recNewPass }),
      });
      onNotify('success', res.message);
      setShowRecovery(false);
      setLoginEmail(recEmail);
      setLoginPassword('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reset failed.');
    }
  }

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactSent(true);
      onNotify('success', res.message);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not send inquiry.');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#343B43]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E2E8E5]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => onNavigate('home')}
            className="text-xl font-bold tracking-tight text-[#334B67] whitespace-nowrap shrink-0 font-display"
          >
            MINDHAVEN
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#52606D]">
            <button onClick={() => onNavigate('features')} className="hover:text-[#334B67] transition-colors whitespace-nowrap shrink-0">
              Features
            </button>
            <button onClick={() => onNavigate('how-it-works')} className="hover:text-[#334B67] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </button>
            <button onClick={() => onNavigate('organisations')} className="hover:text-[#334B67] transition-colors whitespace-nowrap shrink-0">
              For Organisations
            </button>
            <button onClick={() => onNavigate('wellbeing')} className="hover:text-[#334B67] transition-colors whitespace-nowrap shrink-0">
              Well-being
            </button>
            <button onClick={() => onNavigate('demo')} className="hover:text-[#334B67] transition-colors whitespace-nowrap shrink-0">
              Explore Live Demo
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              onClick={() => onNavigate('login')}
              className="px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] transition-colors whitespace-nowrap shrink-0"
            >
              Employee Login
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Consistent Upper-Left Back & Home Navigation Strip Across Every Public Page */}
        <div className="bg-[#F6F8F7] border-b border-[#E2E8E5]/80">
          <div className="max-w-7xl mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                title={canGoBack ? 'Go back to the previous page' : 'Return to MINDHAVEN Home'}
                aria-label="Go back"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#334B67] text-xs font-semibold hover:bg-[#E2E8E5]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#334B67] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={onHome}
                title="Go to MINDHAVEN Home"
                aria-label="Go to Home"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#334B67] transition-colors whitespace-nowrap ${
                  page === 'home'
                    ? 'border-[#78A99B] bg-[#78A99B]/15 text-[#334B67]'
                    : 'border-[#CBD5E1] bg-white text-[#334B67] hover:bg-[#E2E8E5]/50'
                }`}
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Home</span>
              </button>
            </div>
            <div className="text-xs text-[#52606D] font-medium">
              <span>MINDHAVEN</span>
              <span className="mx-1.5 text-[#CBD5E1]">/</span>
              <span className="text-[#334B67]">{PUBLIC_PAGE_LABELS[page]}</span>
            </div>
          </div>
        </div>

        {/* HOME PAGE */}
        {page === 'home' && (
          <>
            {/* Hero Section */}
            <section className="max-w-7xl mx-auto px-6 pt-8 pb-16 lg:py-16">
              <div className="grid lg:grid-cols-12 gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-sm font-semibold text-[#78A99B]">
                    Multi-Tenant Workplace Grievance &amp; Well-Being Platform
                  </p>
                  <h1
                    className="font-bold text-[#334B67] leading-[1.12] tracking-tight"
                    style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                  >
                    A Voice Without Fear. A Workplace That Cares.
                  </h1>
                  <p className="text-base sm:text-lg text-[#52606D] leading-relaxed max-w-xl">
                    Empowering employees to speak up, helping organisations listen, and creating healthier workplaces through transparent grievance management and employee well-being.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      onClick={() => onNavigate('demo')}
                      className="px-5 py-3 bg-[#334B67] text-white text-sm font-semibold rounded-lg hover:bg-[#293D54] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <span>Explore Live Demo</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onNavigate('register')}
                      className="px-5 py-3 bg-white border border-[#CBD5E1] text-[#334B67] text-sm font-semibold rounded-lg hover:bg-[#F6F8F7] transition-colors whitespace-nowrap shrink-0"
                    >
                      Register Your Organisation
                    </button>
                    <button
                      onClick={() => onNavigate('login')}
                      className="px-4 py-3 text-[#334B67] text-sm font-semibold hover:underline whitespace-nowrap shrink-0"
                    >
                      Employee Login
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-[#E2E8E5] bg-white">
                    <ResilientPhoto
                      src="/src/assets/images/hero_workplace_1797158634991.jpg"
                      alt="Professionals collaborating respectfully in a sunlit corporate workplace"
                      fallbackTitle="Respectful & Transparent Workplaces"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* 4-column Key Metrics Strip below Hero */}
              <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <div className="text-2xl font-bold text-[#334B67] font-mono-num tabular-nums">5 Roles</div>
                  <div className="text-xs text-[#52606D] mt-1">Employee, HR, Counsellor, Investigator &amp; Org Admin</div>
                </div>
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <div className="text-2xl font-bold text-[#334B67] font-mono-num tabular-nums">3 Privacy Tiers</div>
                  <div className="text-xs text-[#52606D] mt-1">Anonymous vault, confidential, or restricted visibility</div>
                </div>
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <div className="text-2xl font-bold text-[#334B67] font-mono-num tabular-nums">80 Screenings</div>
                  <div className="text-xs text-[#52606D] mt-1">4 validated 20-question workplace well-being tools</div>
                </div>
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <div className="text-2xl font-bold text-[#334B67] font-mono-num tabular-nums">100% Isolated</div>
                  <div className="text-xs text-[#52606D] mt-1">Strict tenant-scoped workspaces per organisation</div>
                </div>
              </div>
            </section>

            {/* Core Capabilities */}
            <section className="bg-white border-y border-[#E2E8E5] py-16">
              <div className="max-w-7xl mx-auto px-6 space-y-10">
                <div className="max-w-2xl space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#334B67]">Structured Protection Across Every Stage</h2>
                  <p className="text-sm sm:text-base text-[#52606D]">
                    Built for HR compliance teams, workplace counsellors, internal investigators, and employees who deserve transparent accountability.
                  </p>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                  <div className="border border-[#E2E8E5] rounded-xl p-6 space-y-3 bg-[#F6F8F7]/50">
                    <Shield className="w-6 h-6 text-[#334B67]" />
                    <h3 className="text-lg font-semibold text-[#334B67]">01. Identity-Isolated Reporting</h3>
                    <p className="text-sm text-[#52606D] leading-relaxed">
                      Anonymous grievances store reporter identity inside a separate vault table so HR, investigators, and analytics never see personal identifiers.
                    </p>
                  </div>
                  <div className="border border-[#E2E8E5] rounded-xl p-6 space-y-3 bg-[#F6F8F7]/50">
                    <SearchCheck className="w-6 h-6 text-[#78A99B]" />
                    <h3 className="text-lg font-semibold text-[#334B67]">02. Impartial Investigations</h3>
                    <p className="text-sm text-[#52606D] leading-relaxed">
                      HR assigns qualified cases to internal investigators with deadlines, priority, confidential notes, evidence requests, and formal reports.
                    </p>
                  </div>
                  <div className="border border-[#E2E8E5] rounded-xl p-6 space-y-3 bg-[#F6F8F7]/50">
                    <HeartHandshake className="w-6 h-6 text-[#334B67]" />
                    <h3 className="text-lg font-semibold text-[#334B67]">03. Well-Being &amp; Counselling</h3>
                    <p className="text-sm text-[#52606D] leading-relaxed">
                      Four 20-question screening assessments connect high-strain employees directly to confidential counselling without sharing answers with HR.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* How It Works + Privacy Section */}
            <section className="max-w-7xl mx-auto px-6 py-16">
              <div className="grid lg:grid-cols-12 gap-12 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#334B67]">How MINDHAVEN Protects Every Voice</h2>
                  <div className="space-y-4">
                    {[
                      {
                        step: '01. Choose Privacy Tier',
                        text: 'Submit anonymously, confidentially, or restrict visibility strictly to HR, Counsellor, or both.',
                      },
                      {
                        step: '02. Two-Way Anonymous Dialogue',
                        text: 'Respond to HR or Counsellors through masked aliases with real-time case status timelines.',
                      },
                      {
                        step: '03. Need-to-Know Investigation',
                        text: 'Investigators review only assigned cases and submit structured recommendations without unwarranted identity access.',
                      },
                      {
                        step: '04. Transparent Resolution',
                        text: 'HR records corrective actions and closes cases while preserving audit trails and organisational analytics.',
                      },
                    ].map((item) => (
                      <div key={item.step} className="bg-white border border-[#E2E8E5] rounded-xl p-4">
                        <div className="text-sm font-semibold text-[#334B67]">{item.step}</div>
                        <p className="text-sm text-[#52606D] mt-1">{item.text}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-6">
                  <div className="rounded-2xl overflow-hidden border border-[#E2E8E5] bg-white aspect-[4/3]">
                    <ResilientPhoto
                      src="/src/assets/images/feature_privacy_1797158633993.jpg"
                      alt="Architectural frosted glass privacy representation"
                      fallbackTitle="Vaulted Privacy Architecture"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <h3 className="text-base font-semibold text-[#334B67]">Honest Privacy &amp; Security Governance</h3>
                    <p className="text-sm text-[#52606D]">
                      MINDHAVEN enforces strict tenant isolation, role-based API authorization, and documented identity disclosure rules. Identity disclosure never occurs via ordinary dashboard actions, and we clearly document when legal or safety exceptions apply.
                    </p>
                    <button onClick={() => onNavigate('privacy')} className="text-sm font-medium text-[#334B67] hover:underline inline-flex items-center gap-1 pt-1">
                      <span>Read our Privacy &amp; Data Handling Policy</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ABOUT US / MISSION / FEATURES / HOW IT WORKS / FOR ORGANISATIONS / WELLBEING */}
        {['about', 'mission', 'features', 'how-it-works', 'organisations', 'wellbeing', 'privacy'].includes(page) && (
          <section className="max-w-6xl mx-auto px-6 py-14 space-y-12">
            {page === 'about' && (
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-4">
                  <h1 className="text-3xl font-bold text-[#334B67]">About MINDHAVEN</h1>
                  <p className="text-base text-[#52606D] leading-relaxed">
                    MINDHAVEN was designed to close the trust gap between employees experiencing workplace harm or burnout and the organisations responsible for resolving it fairly.
                  </p>
                  <p className="text-sm text-[#52606D] leading-relaxed">
                    Instead of disconnected email inboxes or static PDF forms, MINDHAVEN provides isolated multi-tenant workspaces uniting grievance triage, impartial investigation workflows, encrypted policy libraries, and voluntary well-being care.
                  </p>
                  <div className="flex gap-3 pt-2">
                    <button onClick={() => onNavigate('demo')} className="px-4 py-2.5 bg-[#334B67] text-white text-sm font-medium rounded-lg">
                      Explore Live Demo
                    </button>
                    <button onClick={() => onNavigate('mission')} className="px-4 py-2.5 bg-white border border-[#CBD5E1] text-[#334B67] text-sm font-medium rounded-lg">
                      Our Mission
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#E2E8E5] aspect-[4/3]">
                  <ResilientPhoto
                    src="/src/assets/images/about_wellbeing_1797158634885.jpg"
                    alt="Calm private workplace counselling room"
                    fallbackTitle="Private Support Spaces"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}

            {page === 'mission' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-3">
                  <h1 className="text-3xl font-bold text-[#334B67]">Our Mission: Dignity, Accountability &amp; Early Care</h1>
                  <p className="text-base text-[#52606D] leading-relaxed">
                    Every employee deserves a safe channel to raise workplace concerns without fear of retaliation—and every leadership team needs structured, fair workflows to act decisively.
                  </p>
                </div>
                <div className="rounded-2xl overflow-hidden border border-[#E2E8E5] aspect-[16/9] max-h-[420px]">
                  <ResilientPhoto
                    src="/src/assets/images/mission_team_1797158634608.jpg"
                    alt="Diverse corporate colleagues walking together in sunlit atrium"
                    fallbackTitle="Inclusive Workplace Culture"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="grid md:grid-cols-3 gap-6">
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <h3 className="font-semibold text-[#334B67]">Fear-Free Reporting</h3>
                    <p className="text-sm text-[#52606D]">Separate identity vaulting lets staff seek help and communicate anonymously across the entire case lifecycle.</p>
                  </div>
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <h3 className="font-semibold text-[#334B67]">Due Process &amp; Evidence</h3>
                    <p className="text-sm text-[#52606D]">Clear assignment, confidential investigator workspaces, and documented recommendations ensure consistent outcomes.</p>
                  </div>
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <h3 className="font-semibold text-[#334B67]">Proactive Well-being</h3>
                    <p className="text-sm text-[#52606D]">Preliminary screenings detect stress and burnout early while keeping individual answers private from HR.</p>
                  </div>
                </div>
              </div>
            )}

            {page === 'features' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h1 className="text-3xl font-bold text-[#334B67]">Platform Features</h1>
                  <p className="text-base text-[#52606D]">Purpose-built capabilities across reporting, investigation, counselling, and governance.</p>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[
                    { icon: Lock, title: '3-Tier Privacy Controls', desc: 'Anonymous, Confidential, or Restricted Visibility (HR only, Counsellor only, or both) enforced at the API layer.' },
                    { icon: MessageSquareLock, title: 'Anonymous Two-Way Portal', desc: 'Employees converse with HR or Counsellors using masked aliases without leaking account identity.' },
                    { icon: Scale, title: 'Structured Investigations', desc: 'HR assigns cases with deadlines and instructions; investigators log confidential notes and submit reports.' },
                    { icon: HeartHandshake, title: '4 × 20 Well-Being Screenings', desc: 'Stress, Burnout, Satisfaction, and Psychological Well-being screenings with instant concern scoring.' },
                    { icon: FileText, title: 'Employee Rights & Policy Library', desc: 'Organisation admins publish PDF/DOCX conduct charters accessible inside every employee dashboard.' },
                    { icon: Building2, title: 'Multi-Tenant Seat Governance', desc: 'Independent company registration, tokenised role onboarding, registration deadlines, and audit logs.' },
                  ].map((f) => (
                    <div key={f.title} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
                      <f.icon className="w-6 h-6 text-[#334B67]" />
                      <h3 className="font-semibold text-[#334B67]">{f.title}</h3>
                      <p className="text-sm text-[#52606D] leading-relaxed">{f.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'how-it-works' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h1 className="text-3xl font-bold text-[#334B67]">How MINDHAVEN Works End-to-End</h1>
                  <p className="text-base text-[#52606D]">From organisation setup to fair grievance resolution and well-being care.</p>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  {[
                    { n: '01', t: 'Organisation Provisions Workspace', d: 'Admins register their company, set authorised role limits, upload policy PDFs, and generate time-bound invitation tokens.' },
                    { n: '02', t: 'Employees Onboard & Raise Concerns', d: 'Staff create their own passwords via invite tokens, submit complaints with privacy preferences, and receive a reference ID like MH-2026-0016.' },
                    { n: '03', t: 'HR Triages & Assigns Investigators', d: 'HR reviews authorised cases, communicates anonymously if needed, and routes complex cases to impartial investigators.' },
                    { n: '04', t: 'Findings, Resolution & Counselling', d: 'Investigators submit formal findings, HR records corrective actions, and employees receive real-time status updates and counselling support.' },
                  ].map((s) => (
                    <div key={s.n} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                      <span className="text-xs font-mono-num font-semibold text-[#78A99B]">STEP {s.n}</span>
                      <h3 className="text-lg font-semibold text-[#334B67]">{s.t}</h3>
                      <p className="text-sm text-[#52606D] leading-relaxed">{s.d}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'organisations' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-3">
                  <h1 className="text-3xl font-bold text-[#334B67]">For Organisations</h1>
                  <p className="text-base text-[#52606D]">
                    Give your HR, ethics, and employee assistance teams isolated multi-tenant infrastructure ready in minutes.
                  </p>
                  <div className="flex gap-3 pt-2">
                    <button onClick={() => onNavigate('register')} className="px-5 py-2.5 bg-[#334B67] text-white text-sm font-medium rounded-lg">
                      Register Your Organisation
                    </button>
                    <button onClick={() => onNavigate('onboard')} className="px-5 py-2.5 bg-white border border-[#CBD5E1] text-[#334B67] text-sm font-medium rounded-lg">
                      Activate Invitation Token
                    </button>
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-6">
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <Users className="w-5 h-5 text-[#334B67]" />
                    <h3 className="font-semibold text-[#334B67]">Seat &amp; Deadline Enforcement</h3>
                    <p className="text-sm text-[#52606D]">Control exact allowances for employees, HR, counsellors, and investigators with automatic registration cutoff dates.</p>
                  </div>
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <UserCheck className="w-5 h-5 text-[#334B67]" />
                    <h3 className="font-semibold text-[#334B67]">Zero Admin Backdoors</h3>
                    <p className="text-sm text-[#52606D]">Organisation administrators manage accounts and policy PDFs without automatic access to confidential complaints or counselling notes.</p>
                  </div>
                  <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-2">
                    <ShieldCheck className="w-5 h-5 text-[#334B67]" />
                    <h3 className="font-semibold text-[#334B67]">Actionable Trend Analytics</h3>
                    <p className="text-sm text-[#52606D]">Track resolution velocity, department hotspots, and anonymised well-being trends backed by real database queries.</p>
                  </div>
                </div>
              </div>
            )}

            {page === 'wellbeing' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-2">
                  <h1 className="text-3xl font-bold text-[#334B67]">Employee Well-Being &amp; Screening Care</h1>
                  <p className="text-base text-[#52606D]">
                    Prevent burnout before it escalates. MINDHAVEN offers four structured 20-question workplace screenings paired with direct counsellor booking.
                  </p>
                </div>
                <div className="bg-white border border-[#D9AD64] rounded-xl p-5 text-sm text-[#343B43]">
                  <strong>Important Screening Boundary:</strong> MINDHAVEN well-being assessments are preliminary workplace screening tools for reflection and support planning. They are not medical or clinical diagnoses of depression, anxiety, or any health condition. Individual scores are never shared with HR, and sharing with a counsellor requires explicit employee consent.
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  {[
                    'Workplace Stress Assessment (20 Questions)',
                    'Employee Burnout Assessment (20 Questions)',
                    'Workplace Satisfaction Assessment (20 Questions)',
                    'Psychological Well-being Screening (20 Questions)',
                  ].map((name) => (
                    <div key={name} className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-[#78A99B] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-semibold text-[#334B67]">{name}</h3>
                        <p className="text-sm text-[#52606D] mt-1">Consistent 5-point scoring categorised into Low, Moderate, or High Concern with clear next steps.</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'privacy' && (
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-8 space-y-5 max-w-4xl">
                <h1 className="text-2xl font-bold text-[#334B67]">MINDHAVEN Privacy &amp; Data Handling Policy</h1>
                <p className="text-sm text-[#52606D] leading-relaxed">
                  <strong>1. Isolated Identity Vault:</strong> When an employee selects Anonymous Reporting, MINDHAVEN stores their user identifier in an isolated vault separate from the grievance record. HR, Investigators, Counsellors, and Organisation Analytics receive only a masked alias (for example, Anonymous Reporter #MH-04) and cannot view reporter names or emails through dashboards, logs, or API queries.
                </p>
                <p className="text-sm text-[#52606D] leading-relaxed">
                  <strong>2. Documented Exceptions:</strong> We do not falsely promise absolute anonymity or legal privilege in every circumstance. Where urgent safety risk or statutory legal mandate requires identity disclosure, HR must complete a formal, reason-documented authorization recorded permanently in the organisation audit log.
                </p>
                <p className="text-sm text-[#52606D] leading-relaxed">
                  <strong>3. Well-being &amp; Counselling Separation:</strong> Individual assessment responses and confidential counselling session notes are strictly segregated from HR and Organisation Administrators. Sharing an assessment score with a counsellor requires explicit employee opt-in consent.
                </p>
              </div>
            )}
          </section>
        )}

        {/* EXPLORE LIVE DEMO PAGE */}
        {page === 'demo' && (
          <section className="max-w-7xl mx-auto px-6 py-12 space-y-8">
            <div className="bg-white border border-[#334B67] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono-num font-semibold text-[#78A99B]">DEMO MODE · MINDHAVEN TECHNOLOGIES PVT. LTD.</div>
                <h1 className="text-2xl font-bold text-[#334B67]">Interactive Multi-Role Live Demonstration</h1>
                <p className="text-sm text-[#52606D]">
                  Select any role below to sign into an actual authenticated account backed by 120 employees, 15 interconnected complaints, anonymous messaging, assessments, and real database persistence.
                </p>
              </div>
              <div className="text-xs font-mono-num bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg px-4 py-2.5 shrink-0">
                Demo Password: <strong className="text-[#334B67]">Mind@123</strong>
              </div>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {DEMO_ACCOUNTS.map((acc) => (
                <div key={acc.email} className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#78A99B]">{acc.roleLabel} Account</div>
                    <h2 className="text-lg font-bold text-[#334B67]">{acc.roleLabel} Login</h2>
                    <div className="text-xs font-mono-num bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg px-3 py-2 text-[#343B43]">
                      <div>Email: {acc.email}</div>
                      <div>Password: Mind@123</div>
                    </div>
                    <p className="text-sm text-[#52606D] leading-relaxed pt-1">{acc.summary}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={loginLoading}
                      onClick={(e) => handleLoginSubmit(e, acc.email, 'Mind@123')}
                      className="flex-1 px-4 py-2.5 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] transition-colors whitespace-nowrap"
                    >
                      Enter {acc.roleLabel} Dashboard
                    </button>
                    <button
                      onClick={() => {
                        setLoginEmail(acc.email);
                        setLoginPassword('Mind@123');
                        onNavigate('login');
                      }}
                      className="px-3 py-2.5 bg-white border border-[#CBD5E1] text-[#334B67] text-xs font-medium rounded-lg hover:bg-[#F6F8F7] whitespace-nowrap"
                    >
                      Fill Login Form
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* LOGIN PAGE */}
        {page === 'login' && (
          <section className="max-w-md mx-auto px-6 py-16">
            <div className="bg-white border border-[#E2E8E5] rounded-2xl p-8 space-y-6">
              <div className="space-y-1">
                <h1 className="text-2xl font-bold text-[#334B67]">{showRecovery ? 'Password Recovery' : 'Sign In to MINDHAVEN'}</h1>
                <p className="text-sm text-[#52606D]">
                  {showRecovery ? 'Request a recovery token and set a new password.' : 'Authenticated workspace portal for all organisational roles.'}
                </p>
              </div>

              {!showRecovery ? (
                <form onSubmit={(e) => handleLoginSubmit(e)} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#343B43] mb-1">Work Email</label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3.5 py-2.5 border border-[#CBD5E1] rounded-lg text-sm focus:outline-none focus:border-[#334B67]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343B43] mb-1">Password</label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 border border-[#CBD5E1] rounded-lg text-sm focus:outline-none focus:border-[#334B67]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loginLoading}
                    className="w-full py-2.5 bg-[#334B67] text-white text-sm font-semibold rounded-lg hover:bg-[#293D54] disabled:opacity-60"
                  >
                    {loginLoading ? 'Signing in...' : 'Sign In'}
                  </button>
                  <div className="flex items-center justify-between text-xs pt-2">
                    <button type="button" onClick={() => setShowRecovery(true)} className="text-[#334B67] hover:underline">
                      Forgot password?
                    </button>
                    <button type="button" onClick={() => onNavigate('onboard')} className="text-[#334B67] hover:underline">
                      Have an invite token?
                    </button>
                  </div>
                  <div className="pt-3 border-t border-[#E2E8E5] text-center">
                    <button type="button" onClick={() => onNavigate('demo')} className="text-xs font-semibold text-[#78A99B] hover:underline">
                      Try Pre-Seeded Live Demo Accounts →
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <form onSubmit={handleRequestRecovery} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Registered Email</label>
                      <input
                        type="email"
                        required
                        value={recEmail}
                        onChange={(e) => setRecEmail(e.target.value)}
                        className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
                      />
                    </div>
                    <button type="submit" className="w-full py-2 bg-[#78A99B] text-white text-xs font-semibold rounded-lg">
                      Request Recovery Token
                    </button>
                  </form>
                  {recIssuedPreview && (
                    <div className="p-3 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg text-xs font-mono-num">
                      Issued Token: <strong>{recIssuedPreview}</strong>
                    </div>
                  )}
                  <form onSubmit={handleResetPassword} className="space-y-3 pt-2 border-t border-[#E2E8E5]">
                    <div>
                      <label className="block text-xs font-medium mb-1">Recovery Token</label>
                      <input
                        type="text"
                        required
                        value={recToken}
                        onChange={(e) => setRecToken(e.target.value)}
                        placeholder="RST-XXXXXXXX"
                        className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">New Password (min 8 chars)</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={recNewPass}
                        onChange={(e) => setRecNewPass(e.target.value)}
                        className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
                      />
                    </div>
                    <button type="submit" className="w-full py-2.5 bg-[#334B67] text-white text-sm font-semibold rounded-lg">
                      Reset Password
                    </button>
                  </form>
                  <button type="button" onClick={() => setShowRecovery(false)} className="text-xs text-[#52606D] hover:underline">
                    Back to Sign In
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ORGANISATION REGISTRATION PAGE */}
        {page === 'register' && (
          <section className="max-w-3xl mx-auto px-6 py-12">
            <div className="bg-white border border-[#E2E8E5] rounded-2xl p-8 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#334B67]">Register Your Organisation</h1>
                <p className="text-sm text-[#52606D] mt-1">
                  Provision an isolated multi-tenant MINDHAVEN workspace, administrator account, and role seat limits.
                </p>
              </div>
              <form onSubmit={handleOrgRegister} className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Company Name *</label>
                  <input required value={orgForm.companyName} onChange={(e) => setOrgForm({ ...orgForm, companyName: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Industry *</label>
                  <input required value={orgForm.industry} onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Company Registration Number *</label>
                  <input required value={orgForm.registrationNumber} onChange={(e) => setOrgForm({ ...orgForm, registrationNumber: e.target.value })} placeholder="CIN / EIN / Reg ID" className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Official Email (Admin Login) *</label>
                  <input type="email" required value={orgForm.officialEmail} onChange={(e) => setOrgForm({ ...orgForm, officialEmail: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Contact Number *</label>
                  <input required value={orgForm.contactNumber} onChange={(e) => setOrgForm({ ...orgForm, contactNumber: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Country *</label>
                  <input required value={orgForm.country} onChange={(e) => setOrgForm({ ...orgForm, country: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Registered Office Address *</label>
                  <input required value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Number of Employees *</label>
                  <input type="number" min={1} required value={orgForm.maxEmployees} onChange={(e) => setOrgForm({ ...orgForm, maxEmployees: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Number of HR Personnel *</label>
                  <input type="number" min={1} required value={orgForm.maxHr} onChange={(e) => setOrgForm({ ...orgForm, maxHr: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Number of Counsellors *</label>
                  <input type="number" min={1} required value={orgForm.maxCounsellors} onChange={(e) => setOrgForm({ ...orgForm, maxCounsellors: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Number of Investigators *</label>
                  <input type="number" min={1} required value={orgForm.maxInvestigators} onChange={(e) => setOrgForm({ ...orgForm, maxInvestigators: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Onboarding Registration Deadline</label>
                  <input type="date" value={orgForm.registrationDeadline} onChange={(e) => setOrgForm({ ...orgForm, registrationDeadline: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Administrator Full Name *</label>
                  <input required value={orgForm.adminName} onChange={(e) => setOrgForm({ ...orgForm, adminName: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Administrator Password (min 8 characters) *</label>
                  <input type="password" minLength={8} required value={orgForm.adminPassword} onChange={(e) => setOrgForm({ ...orgForm, adminPassword: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                </div>
                <div className="sm:col-span-2 pt-2">
                  <button type="submit" disabled={orgLoading} className="w-full py-3 bg-[#334B67] text-white text-sm font-semibold rounded-lg hover:bg-[#293D54]">
                    {orgLoading ? 'Provisioning Workspace...' : 'Create Organisation Workspace'}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* USER ONBOARDING PAGE (INVITATION TOKEN) */}
        {page === 'onboard' && (
          <section className="max-w-lg mx-auto px-6 py-12">
            <div className="bg-white border border-[#E2E8E5] rounded-2xl p-8 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#334B67]">Activate Organisation Invitation</h1>
                <p className="text-sm text-[#52606D] mt-1">
                  Enter the invitation token issued by your Organisation Administrator to activate your Employee, HR, Counsellor, or Investigator account.
                </p>
              </div>
              <form onSubmit={handleValidateInvite} className="flex gap-2">
                <input
                  required
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="e.g. INV-MH-DEMO-8841"
                  className="flex-1 px-3.5 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num"
                />
                <button type="submit" disabled={onboardLoading} className="px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg whitespace-nowrap">
                  Verify Token
                </button>
              </form>

              {inviteInfo && (
                <form onSubmit={handleCompleteOnboarding} className="space-y-4 pt-4 border-t border-[#E2E8E5]">
                  <div className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg p-3 text-xs space-y-1">
                    <div><strong>Organisation:</strong> {inviteInfo.organisationName} ({inviteInfo.orgCode})</div>
                    <div><strong>Assigned Role:</strong> {inviteInfo.role.toUpperCase()} · <strong>Department:</strong> {inviteInfo.department}</div>
                    <div><strong>Email:</strong> {inviteInfo.email}</div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name *</label>
                    <input required value={onboardName} onChange={(e) => setOnboardName(e.target.value)} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Designation</label>
                      <input value={onboardDesignation} onChange={(e) => setOnboardDesignation(e.target.value)} placeholder="e.g. Analyst" className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Location</label>
                      <input value={onboardLocation} onChange={(e) => setOnboardLocation(e.target.value)} placeholder="e.g. Bengaluru" className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Create Password (min 8 characters) *</label>
                    <input type="password" minLength={8} required value={onboardPassword} onChange={(e) => setOnboardPassword(e.target.value)} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                  </div>
                  <button type="submit" disabled={onboardLoading} className="w-full py-2.5 bg-[#334B67] text-white text-sm font-semibold rounded-lg">
                    Complete Onboarding &amp; Sign In
                  </button>
                </form>
              )}
            </div>
          </section>
        )}

        {/* CONTACT US PAGE */}
        {page === 'contact' && (
          <section className="max-w-xl mx-auto px-6 py-12">
            <div className="bg-white border border-[#E2E8E5] rounded-2xl p-8 space-y-5">
              <div>
                <h1 className="text-2xl font-bold text-[#334B67]">Contact MINDHAVEN</h1>
                <p className="text-sm text-[#52606D] mt-1">Questions about enterprise onboarding, security compliance, or custom deployments.</p>
              </div>
              {contactSent ? (
                <div className="p-5 bg-[#F6F8F7] border border-[#78A99B] rounded-xl text-sm text-[#285447]">
                  Thank you. Your inquiry has been logged for our enterprise onboarding team.
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name *</label>
                    <input required value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Work Email *</label>
                    <input type="email" required value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Organisation</label>
                    <input value={contactForm.company} onChange={(e) => setContactForm({ ...contactForm, company: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Message *</label>
                    <textarea rows={4} required minLength={10} value={contactForm.message} onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm" />
                  </div>
                  <button type="submit" className="w-full py-2.5 bg-[#334B67] text-white text-sm font-semibold rounded-lg">
                    Send Inquiry
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Quiet, Complete Corporate Footer */}
      <footer className="bg-white border-t border-[#E2E8E5] mt-12">
        <div className="max-w-7xl mx-auto px-6 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-2">
            <div className="font-bold text-[#334B67] font-display">MINDHAVEN</div>
            <p className="text-xs text-[#52606D] leading-relaxed">
              A Voice Without Fear. A Workplace That Cares. Multi-tenant grievance management and employee well-being platform.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-[#334B67] text-xs">Platform</div>
            <div className="flex flex-col gap-1.5 text-xs text-[#52606D] items-start">
              <button onClick={() => onNavigate('about')} className="hover:text-[#334B67]">About Us</button>
              <button onClick={() => onNavigate('mission')} className="hover:text-[#334B67]">Our Mission</button>
              <button onClick={() => onNavigate('features')} className="hover:text-[#334B67]">Features</button>
              <button onClick={() => onNavigate('how-it-works')} className="hover:text-[#334B67]">How It Works</button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-[#334B67] text-xs">Access</div>
            <div className="flex flex-col gap-1.5 text-xs text-[#52606D] items-start">
              <button onClick={() => onNavigate('register')} className="hover:text-[#334B67]">Company Registration</button>
              <button onClick={() => onNavigate('onboard')} className="hover:text-[#334B67]">Invitation Onboarding</button>
              <button onClick={() => onNavigate('login')} className="hover:text-[#334B67]">Login</button>
              <button onClick={() => onNavigate('demo')} className="hover:text-[#334B67]">Explore Live Demo</button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-[#334B67] text-xs">Governance</div>
            <div className="flex flex-col gap-1.5 text-xs text-[#52606D] items-start">
              <button onClick={() => onNavigate('organisations')} className="hover:text-[#334B67]">For Organisations</button>
              <button onClick={() => onNavigate('wellbeing')} className="hover:text-[#334B67]">Employee Well-being</button>
              <button onClick={() => onNavigate('privacy')} className="hover:text-[#334B67]">Privacy &amp; Data Policy</button>
              <button onClick={() => onNavigate('contact')} className="hover:text-[#334B67]">Contact Us</button>
            </div>
          </div>
        </div>
        <div className="border-t border-[#E2E8E5] py-4 px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>© 2026 MINDHAVEN Workplace Systems. All rights reserved.</span>
          <span>Preliminary well-being screenings are non-diagnostic support tools.</span>
        </div>
      </footer>
    </div>
  );
}
