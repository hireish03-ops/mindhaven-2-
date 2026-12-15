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
      <div className={`bg-gradient-to-br from-[#3730A3] via-[#4F46E5] to-[#0D9488] text-white flex flex-col items-center justify-center p-6 ${className}`}>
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

  const demoRoleThemes = [
    { top: 'bg-[#3730A3]', text: 'text-[#3730A3]', btn: 'bg-[#3730A3] hover:bg-[#312E81]' },
    { top: 'bg-[#0D9488]', text: 'text-[#0F766E]', btn: 'bg-[#0D9488] hover:bg-[#0F766E]' },
    { top: 'bg-[#F97360]', text: 'text-[#C2412D]', btn: 'bg-[#3730A3] hover:bg-[#312E81]' },
    { top: 'bg-[#6366F1]', text: 'text-[#4338CA]', btn: 'bg-[#3730A3] hover:bg-[#312E81]' },
    { top: 'bg-[#16A34A]', text: 'text-[#15803D]', btn: 'bg-[#0D9488] hover:bg-[#0F766E]' },
  ];

  const inputClass =
    'w-full px-3.5 py-2.5 border border-[#D3CFE6] bg-white rounded-lg text-sm text-[#25243A] placeholder:text-[#787596] focus:outline-none focus:border-[#3730A3] transition-colors';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7FC] text-[#25243A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E5E3F1]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#3730A3] to-[#0D9488] text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span className="text-xl font-bold tracking-tight text-[#3730A3] font-display group-hover:text-[#312E81] transition-colors">
              MINDHAVEN
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#565472]">
            {[
              { id: 'features', label: 'Features' },
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'organisations', label: 'For Organisations' },
              { id: 'wellbeing', label: 'Well-being' },
              { id: 'demo', label: 'Explore Live Demo' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id as PublicPage)}
                className={`transition-colors whitespace-nowrap shrink-0 ${
                  page === item.id ? 'text-[#3730A3] font-semibold' : 'hover:text-[#3730A3]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              onClick={() => onNavigate('login')}
              className="px-4 py-2 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-lg hover:from-[#312E81] hover:to-[#3730A3] shadow-sm shadow-[#3730A3]/20 transition-all whitespace-nowrap shrink-0"
            >
              Employee Login
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Consistent Upper-Left Back & Home Navigation Strip Across Every Public Page */}
        <div className="bg-[#F8F7FC]/90 border-b border-[#E5E3F1]">
          <div className="max-w-7xl mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                title={canGoBack ? 'Go back to the previous page' : 'Return to MINDHAVEN Home'}
                aria-label="Go back"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D3CFE6] bg-white text-[#3730A3] text-xs font-semibold hover:bg-[#EEF2FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={onHome}
                title="Go to MINDHAVEN Home"
                aria-label="Go to Home"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] transition-colors whitespace-nowrap ${
                  page === 'home'
                    ? 'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]'
                    : 'border-[#D3CFE6] bg-white text-[#3730A3] hover:bg-[#EEF2FF]'
                }`}
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Home</span>
              </button>
            </div>
            <div className="text-xs text-[#565472] font-medium">
              <span>MINDHAVEN</span>
              <span className="mx-1.5 text-[#D3CFE6]">/</span>
              <span className="text-[#3730A3] font-semibold">{PUBLIC_PAGE_LABELS[page]}</span>
            </div>
          </div>
        </div>

        {/* HOME PAGE */}
        {page === 'home' && (
          <>
            {/* Hero Section */}
            <section className="mh-hero-gradient border-b border-[#E5E3F1]">
              <div className="max-w-7xl mx-auto px-6 pt-10 pb-16 lg:py-16">
                <div className="grid lg:grid-cols-12 gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                    <p className="text-sm font-semibold text-[#0F766E] tracking-wide">
                      Multi-Tenant Workplace Grievance &amp; Well-Being Platform
                    </p>
                    <h1
                      className="font-bold text-[#25243A] leading-[1.1] tracking-tight"
                      style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                    >
                      A Voice Without Fear.{' '}
                      <span className="text-[#3730A3]">A Workplace That Cares.</span>
                    </h1>
                    <p className="text-base sm:text-lg text-[#565472] leading-relaxed max-w-xl">
                      Empowering employees to speak up, helping organisations listen, and creating healthier workplaces through transparent grievance management and employee well-being.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        onClick={() => onNavigate('demo')}
                        className="px-5 py-3 bg-gradient-to-r from-[#3730A3] to-[#4F46E5] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#4338CA] shadow-md shadow-[#3730A3]/25 transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                      >
                        <span>Explore Live Demo</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onNavigate('register')}
                        className="px-5 py-3 bg-[#0D9488] text-white text-sm font-semibold rounded-xl hover:bg-[#0F766E] shadow-sm shadow-[#0D9488]/20 transition-all whitespace-nowrap shrink-0"
                      >
                        Register Your Organisation
                      </button>
                      <button
                        onClick={() => onNavigate('login')}
                        className="px-4 py-3 bg-white border border-[#D3CFE6] text-[#3730A3] text-sm font-semibold rounded-xl hover:bg-[#EEF2FF] transition-colors whitespace-nowrap shrink-0"
                      >
                        Employee Login
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="relative h-full min-h-[340px] rounded-2xl overflow-hidden border border-[#E5E3F1] bg-white shadow-[0_22px_50px_rgba(55,48,163,0.12)]">
                      <ResilientPhoto
                        src="/src/assets/images/hero_workplace_1797158634991.jpg"
                        alt="Professionals collaborating respectfully in a sunlit corporate workplace"
                        fallbackTitle="Respectful & Transparent Workplaces"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#25243A]/80 via-[#25243A]/30 to-transparent p-6 text-white pointer-events-none">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#5EEAD4]">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Identity-Isolated Governance · Well-Being Care</span>
                        </div>
                        <div className="text-sm font-medium mt-1">
                          Trusted across HR, Counsellors, Investigators &amp; Employees
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4-column Key Metrics Strip below Hero */}
                <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      value: '5 Roles',
                      desc: 'Employee, HR, Counsellor, Investigator & Org Admin',
                      bar: 'bg-[#3730A3]',
                      color: 'text-[#3730A3]',
                    },
                    {
                      value: '3 Privacy Tiers',
                      desc: 'Anonymous vault, confidential, or restricted visibility',
                      bar: 'bg-[#0D9488]',
                      color: 'text-[#0F766E]',
                    },
                    {
                      value: '80 Screenings',
                      desc: '4 validated 20-question workplace well-being tools',
                      bar: 'bg-[#F97360]',
                      color: 'text-[#C2412D]',
                    },
                    {
                      value: '100% Isolated',
                      desc: 'Strict tenant-scoped workspaces per organisation',
                      bar: 'bg-[#16A34A]',
                      color: 'text-[#15803D]',
                    },
                  ].map((stat) => (
                    <div key={stat.value} className="bg-white border border-[#E5E3F1] rounded-2xl overflow-hidden shadow-sm">
                      <div className={`h-1 ${stat.bar}`} />
                      <div className="p-5">
                        <div className={`text-2xl font-bold font-mono-num tabular-nums ${stat.color}`}>{stat.value}</div>
                        <div className="text-xs text-[#565472] mt-1">{stat.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Core Capabilities */}
            <section className="bg-white border-b border-[#E5E3F1] py-16">
              <div className="max-w-7xl mx-auto px-6 space-y-10">
                <div className="max-w-2xl space-y-2">
                  <div className="text-xs font-semibold text-[#C2412D] uppercase tracking-wider">Enterprise Architecture</div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#25243A]">Structured Protection Across Every Stage</h2>
                  <p className="text-sm sm:text-base text-[#565472]">
                    Built for HR compliance teams, workplace counsellors, internal investigators, and employees who deserve transparent accountability.
                  </p>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                  <div className="border border-[#E5E3F1] rounded-2xl p-6 space-y-4 bg-[#F8F7FC]/70 hover:border-[#3730A3]/40 hover:shadow-md transition-all">
                    <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#3730A3] flex items-center justify-center">
                      <Shield className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-[#25243A]">01. Identity-Isolated Reporting</h3>
                    <p className="text-sm text-[#565472] leading-relaxed">
                      Anonymous grievances store reporter identity inside a separate vault table so HR, investigators, and analytics never see personal identifiers.
                    </p>
                  </div>
                  <div className="border border-[#E5E3F1] rounded-2xl p-6 space-y-4 bg-[#F8F7FC]/70 hover:border-[#0D9488]/50 hover:shadow-md transition-all">
                    <div className="w-11 h-11 rounded-xl bg-[#F0FDFA] text-[#0D9488] flex items-center justify-center">
                      <SearchCheck className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-[#25243A]">02. Impartial Investigations</h3>
                    <p className="text-sm text-[#565472] leading-relaxed">
                      HR assigns qualified cases to internal investigators with deadlines, priority, confidential notes, evidence requests, and formal reports.
                    </p>
                  </div>
                  <div className="border border-[#E5E3F1] rounded-2xl p-6 space-y-4 bg-[#F8F7FC]/70 hover:border-[#F97360]/50 hover:shadow-md transition-all">
                    <div className="w-11 h-11 rounded-xl bg-[#FFF4F2] text-[#F97360] flex items-center justify-center">
                      <HeartHandshake className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-[#25243A]">03. Well-Being &amp; Counselling</h3>
                    <p className="text-sm text-[#565472] leading-relaxed">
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
                  <div>
                    <div className="text-xs font-semibold text-[#0F766E] uppercase tracking-wider">End-to-End Workflow</div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#25243A] mt-1">How MINDHAVEN Protects Every Voice</h2>
                  </div>
                  <div className="space-y-3.5">
                    {[
                      {
                        num: '01',
                        step: 'Choose Privacy Tier',
                        text: 'Submit anonymously, confidentially, or restrict visibility strictly to HR, Counsellor, or both.',
                        badge: 'bg-[#3730A3] text-white',
                      },
                      {
                        num: '02',
                        step: 'Two-Way Anonymous Dialogue',
                        text: 'Respond to HR or Counsellors through masked aliases with real-time case status timelines.',
                        badge: 'bg-[#0D9488] text-white',
                      },
                      {
                        num: '03',
                        step: 'Need-to-Know Investigation',
                        text: 'Investigators review only assigned cases and submit structured recommendations without unwarranted identity access.',
                        badge: 'bg-[#F97360] text-white',
                      },
                      {
                        num: '04',
                        step: 'Transparent Resolution',
                        text: 'HR records corrective actions and closes cases while preserving audit trails and organisational analytics.',
                        badge: 'bg-[#16A34A] text-white',
                      },
                    ].map((item) => (
                      <div key={item.num} className="bg-white border border-[#E5E3F1] rounded-xl p-4 flex items-start gap-4 shadow-sm">
                        <span className={`w-8 h-8 rounded-lg text-xs font-mono-num font-bold flex items-center justify-center shrink-0 ${item.badge}`}>
                          {item.num}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-[#25243A]">{item.step}</div>
                          <p className="text-sm text-[#565472] mt-0.5">{item.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-6">
                  <div className="rounded-2xl overflow-hidden border border-[#E5E3F1] bg-white aspect-[4/3] shadow-sm">
                    <ResilientPhoto
                      src="/src/assets/images/feature_privacy_1797158633993.jpg"
                      alt="Architectural frosted glass privacy representation"
                      fallbackTitle="Vaulted Privacy Architecture"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="bg-gradient-to-br from-white to-[#EEF2FF]/60 border border-[#C7D2FE] rounded-2xl p-6 space-y-3 shadow-sm">
                    <div className="flex items-center gap-3">
                      {/* Custom inline editorial SVG emblem */}
                      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
                        <rect width="36" height="36" rx="10" fill="#EEF2FF" />
                        <path d="M18 7L27 11V17.5C27 23.1 23.1 28.2 18 29.5C12.9 28.2 9 23.1 9 17.5V11L18 7Z" fill="#3730A3" fillOpacity="0.14" stroke="#3730A3" strokeWidth="1.75" />
                        <path d="M14.5 18L17 20.5L22 15" stroke="#0D9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <h3 className="text-base font-bold text-[#25243A]">Honest Privacy &amp; Security Governance</h3>
                    </div>
                    <p className="text-sm text-[#565472]">
                      MINDHAVEN enforces strict tenant isolation, role-based API authorization, and documented identity disclosure rules. Identity disclosure never occurs via ordinary dashboard actions, and we clearly document when legal or safety exceptions apply.
                    </p>
                    <button onClick={() => onNavigate('privacy')} className="text-sm font-semibold text-[#3730A3] hover:text-[#312E81] hover:underline inline-flex items-center gap-1 pt-1">
                      <span>Read our Privacy &amp; Data Handling Policy</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ABOUT US / MISSION / FEATURES / HOW IT WORKS / FOR ORGANISATIONS / WELLBEING / PRIVACY */}
        {['about', 'mission', 'features', 'how-it-works', 'organisations', 'wellbeing', 'privacy'].includes(page) && (
          <section className="max-w-6xl mx-auto px-6 py-14 space-y-12">
            {page === 'about' && (
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-4">
                  <div className="text-xs font-semibold text-[#0F766E] uppercase tracking-wider">Our Purpose</div>
                  <h1 className="text-3xl font-bold text-[#25243A]">About MINDHAVEN</h1>
                  <p className="text-base text-[#565472] leading-relaxed">
                    MINDHAVEN was designed to close the trust gap between employees experiencing workplace harm or burnout and the organisations responsible for resolving it fairly.
                  </p>
                  <p className="text-sm text-[#565472] leading-relaxed">
                    Instead of disconnected email inboxes or static PDF forms, MINDHAVEN provides isolated multi-tenant workspaces uniting grievance triage, impartial investigation workflows, encrypted policy libraries, and voluntary well-being care.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button onClick={() => onNavigate('demo')} className="px-5 py-2.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-sm font-semibold rounded-xl shadow-sm">
                      Explore Live Demo
                    </button>
                    <button onClick={() => onNavigate('mission')} className="px-5 py-2.5 bg-white border border-[#D3CFE6] text-[#3730A3] text-sm font-semibold rounded-xl hover:bg-[#EEF2FF]">
                      Our Mission
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#E5E3F1] aspect-[4/3] shadow-md">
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
                  <div className="text-xs font-semibold text-[#C2412D] uppercase tracking-wider">Workplace Charter</div>
                  <h1 className="text-3xl font-bold text-[#25243A]">Our Mission: Dignity, Accountability &amp; Early Care</h1>
                  <p className="text-base text-[#565472] leading-relaxed">
                    Every employee deserves a safe channel to raise workplace concerns without fear of retaliation—and every leadership team needs structured, fair workflows to act decisively.
                  </p>
                </div>
                <div className="rounded-2xl overflow-hidden border border-[#E5E3F1] aspect-[16/9] max-h-[420px] shadow-md">
                  <ResilientPhoto
                    src="/src/assets/images/mission_team_1797158634608.jpg"
                    alt="Diverse corporate colleagues walking together in sunlit atrium"
                    fallbackTitle="Inclusive Workplace Culture"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="grid md:grid-cols-3 gap-6">
                  {[
                    {
                      title: 'Fear-Free Reporting',
                      desc: 'Separate identity vaulting lets staff seek help and communicate anonymously across the entire case lifecycle.',
                      bar: 'bg-[#3730A3]',
                    },
                    {
                      title: 'Due Process & Evidence',
                      desc: 'Clear assignment, confidential investigator workspaces, and documented recommendations ensure consistent outcomes.',
                      bar: 'bg-[#0D9488]',
                    },
                    {
                      title: 'Proactive Well-being',
                      desc: 'Preliminary screenings detect stress and burnout early while keeping individual answers private from HR.',
                      bar: 'bg-[#F97360]',
                    },
                  ].map((card) => (
                    <div key={card.title} className="bg-white border border-[#E5E3F1] rounded-2xl overflow-hidden shadow-sm">
                      <div className={`h-1.5 ${card.bar}`} />
                      <div className="p-6 space-y-2">
                        <h3 className="font-bold text-[#25243A]">{card.title}</h3>
                        <p className="text-sm text-[#565472]">{card.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'features' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-2">
                  <div className="text-xs font-semibold text-[#3730A3] uppercase tracking-wider">Capabilities</div>
                  <h1 className="text-3xl font-bold text-[#25243A]">Platform Features</h1>
                  <p className="text-base text-[#565472]">Purpose-built capabilities across reporting, investigation, counselling, and governance.</p>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[
                    { icon: Lock, title: '3-Tier Privacy Controls', desc: 'Anonymous, Confidential, or Restricted Visibility (HR only, Counsellor only, or both) enforced at the API layer.', box: 'bg-[#EEF2FF] text-[#3730A3]' },
                    { icon: MessageSquareLock, title: 'Anonymous Two-Way Portal', desc: 'Employees converse with HR or Counsellors using masked aliases without leaking account identity.', box: 'bg-[#F0FDFA] text-[#0D9488]' },
                    { icon: Scale, title: 'Structured Investigations', desc: 'HR assigns cases with deadlines and instructions; investigators log confidential notes and submit reports.', box: 'bg-[#FFF4F2] text-[#F97360]' },
                    { icon: HeartHandshake, title: '4 × 20 Well-Being Screenings', desc: 'Stress, Burnout, Satisfaction, and Psychological Well-being screenings with instant concern scoring.', box: 'bg-[#ECFDF3] text-[#16A34A]' },
                    { icon: FileText, title: 'Employee Rights & Policy Library', desc: 'Organisation admins publish PDF/DOCX conduct charters accessible inside every employee dashboard.', box: 'bg-[#FFFBEB] text-[#D97706]' },
                    { icon: Building2, title: 'Multi-Tenant Seat Governance', desc: 'Independent company registration, tokenised role onboarding, registration deadlines, and audit logs.', box: 'bg-[#EEF2FF] text-[#4338CA]' },
                  ].map((f) => (
                    <div key={f.title} className="bg-white border border-[#E5E3F1] rounded-2xl p-6 space-y-3 shadow-sm hover:shadow-md transition-shadow">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${f.box}`}>
                        <f.icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-bold text-[#25243A]">{f.title}</h3>
                      <p className="text-sm text-[#565472] leading-relaxed">{f.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'how-it-works' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-2">
                  <div className="text-xs font-semibold text-[#0F766E] uppercase tracking-wider">Lifecycle</div>
                  <h1 className="text-3xl font-bold text-[#25243A]">How MINDHAVEN Works End-to-End</h1>
                  <p className="text-base text-[#565472]">From organisation setup to fair grievance resolution and well-being care.</p>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  {[
                    { n: '01', t: 'Organisation Provisions Workspace', d: 'Admins register their company, set authorised role limits, upload policy PDFs, and generate time-bound invitation tokens.', accent: 'text-[#3730A3] bg-[#EEF2FF]' },
                    { n: '02', t: 'Employees Onboard & Raise Concerns', d: 'Staff create their own passwords via invite tokens, submit complaints with privacy preferences, and receive a reference ID like MH-2026-0016.', accent: 'text-[#0F766E] bg-[#F0FDFA]' },
                    { n: '03', t: 'HR Triages & Assigns Investigators', d: 'HR reviews authorised cases, communicates anonymously if needed, and routes complex cases to impartial investigators.', accent: 'text-[#C2412D] bg-[#FFF4F2]' },
                    { n: '04', t: 'Findings, Resolution & Counselling', d: 'Investigators submit formal findings, HR records corrective actions, and employees receive real-time status updates and counselling support.', accent: 'text-[#15803D] bg-[#ECFDF3]' },
                  ].map((s) => (
                    <div key={s.n} className="bg-white border border-[#E5E3F1] rounded-2xl p-6 space-y-2.5 shadow-sm">
                      <span className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-mono-num font-bold ${s.accent}`}>STEP {s.n}</span>
                      <h3 className="text-lg font-bold text-[#25243A]">{s.t}</h3>
                      <p className="text-sm text-[#565472] leading-relaxed">{s.d}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'organisations' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-3">
                  <div className="text-xs font-semibold text-[#3730A3] uppercase tracking-wider">Multi-Tenant Enterprise</div>
                  <h1 className="text-3xl font-bold text-[#25243A]">For Organisations</h1>
                  <p className="text-base text-[#565472]">
                    Give your HR, ethics, and employee assistance teams isolated multi-tenant infrastructure ready in minutes.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button onClick={() => onNavigate('register')} className="px-5 py-2.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-sm font-semibold rounded-xl shadow-sm">
                      Register Your Organisation
                    </button>
                    <button onClick={() => onNavigate('onboard')} className="px-5 py-2.5 bg-white border border-[#D3CFE6] text-[#3730A3] text-sm font-semibold rounded-xl hover:bg-[#EEF2FF]">
                      Activate Invitation Token
                    </button>
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-6">
                  {[
                    { icon: Users, title: 'Seat & Deadline Enforcement', desc: 'Control exact allowances for employees, HR, counsellors, and investigators with automatic registration cutoff dates.', box: 'bg-[#EEF2FF] text-[#3730A3]' },
                    { icon: UserCheck, title: 'Zero Admin Backdoors', desc: 'Organisation administrators manage accounts and policy PDFs without automatic access to confidential complaints or counselling notes.', box: 'bg-[#F0FDFA] text-[#0D9488]' },
                    { icon: ShieldCheck, title: 'Actionable Trend Analytics', desc: 'Track resolution velocity, department hotspots, and anonymised well-being trends backed by real database queries.', box: 'bg-[#FFF4F2] text-[#F97360]' },
                  ].map((c) => (
                    <div key={c.title} className="bg-white border border-[#E5E3F1] rounded-2xl p-6 space-y-3 shadow-sm">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.box}`}>
                        <c.icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-bold text-[#25243A]">{c.title}</h3>
                      <p className="text-sm text-[#565472]">{c.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'wellbeing' && (
              <div className="space-y-8">
                <div className="max-w-3xl space-y-2">
                  <div className="text-xs font-semibold text-[#0F766E] uppercase tracking-wider">Early Care</div>
                  <h1 className="text-3xl font-bold text-[#25243A]">Employee Well-Being &amp; Screening Care</h1>
                  <p className="text-base text-[#565472]">
                    Prevent burnout before it escalates. MINDHAVEN offers four structured 20-question workplace screenings paired with direct counsellor booking.
                  </p>
                </div>
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-5 text-sm text-[#25243A]">
                  <strong className="text-[#92400E]">Important Screening Boundary:</strong> MINDHAVEN well-being assessments are preliminary workplace screening tools for reflection and support planning. They are not medical or clinical diagnoses of depression, anxiety, or any health condition. Individual scores are never shared with HR, and sharing with a counsellor requires explicit employee consent.
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  {[
                    { name: 'Workplace Stress Assessment (20 Questions)', iconColor: 'text-[#3730A3]' },
                    { name: 'Employee Burnout Assessment (20 Questions)', iconColor: 'text-[#0D9488]' },
                    { name: 'Workplace Satisfaction Assessment (20 Questions)', iconColor: 'text-[#F97360]' },
                    { name: 'Psychological Well-being Screening (20 Questions)', iconColor: 'text-[#16A34A]' },
                  ].map((item) => (
                    <div key={item.name} className="bg-white border border-[#E5E3F1] rounded-2xl p-6 flex items-start gap-3 shadow-sm">
                      <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${item.iconColor}`} />
                      <div>
                        <h3 className="font-bold text-[#25243A]">{item.name}</h3>
                        <p className="text-sm text-[#565472] mt-1">Consistent 5-point scoring categorised into Low, Moderate, or High Concern with clear next steps.</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {page === 'privacy' && (
              <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-8 space-y-5 max-w-4xl">
                <h1 className="text-2xl font-bold text-[#25243A]">MINDHAVEN Privacy &amp; Data Handling Policy</h1>
                <p className="text-sm text-[#565472] leading-relaxed">
                  <strong className="text-[#3730A3]">1. Isolated Identity Vault:</strong> When an employee selects Anonymous Reporting, MINDHAVEN stores their user identifier in an isolated vault separate from the grievance record. HR, Investigators, Counsellors, and Organisation Analytics receive only a masked alias (for example, Anonymous Reporter #MH-04) and cannot view reporter names or emails through dashboards, logs, or API queries.
                </p>
                <p className="text-sm text-[#565472] leading-relaxed">
                  <strong className="text-[#0F766E]">2. Documented Exceptions:</strong> We do not falsely promise absolute anonymity or legal privilege in every circumstance. Where urgent safety risk or statutory legal mandate requires identity disclosure, HR must complete a formal, reason-documented authorization recorded permanently in the organisation audit log.
                </p>
                <p className="text-sm text-[#565472] leading-relaxed">
                  <strong className="text-[#C2412D]">3. Well-being &amp; Counselling Separation:</strong> Individual assessment responses and confidential counselling session notes are strictly segregated from HR and Organisation Administrators. Sharing an assessment score with a counsellor requires explicit employee opt-in consent.
                </p>
              </div>
            )}
          </section>
        )}

        {/* EXPLORE LIVE DEMO PAGE */}
        {page === 'demo' && (
          <section className="max-w-7xl mx-auto px-6 py-12 space-y-8">
            <div className="bg-gradient-to-r from-[#3730A3] via-[#4338CA] to-[#0D9488] rounded-2xl p-6 sm:p-8 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-mono-num font-semibold text-[#5EEAD4]">DEMO MODE · MINDHAVEN TECHNOLOGIES PVT. LTD.</div>
                <h1 className="text-2xl font-bold">Interactive Multi-Role Live Demonstration</h1>
                <p className="text-sm text-white/90 max-w-2xl">
                  Select any role below to sign into an actual authenticated account backed by 120 employees, 15 interconnected complaints, anonymous messaging, assessments, and real database persistence.
                </p>
              </div>
              <div className="text-xs font-mono-num bg-white/15 backdrop-blur border border-white/25 rounded-xl px-4 py-3 shrink-0">
                Demo Password: <strong className="text-white">Mind@123</strong>
              </div>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {DEMO_ACCOUNTS.map((acc, idx) => {
                const theme = demoRoleThemes[idx % demoRoleThemes.length];
                return (
                  <div key={acc.email} className="bg-white border border-[#E5E3F1] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
                    <div className={`h-1.5 ${theme.top}`} />
                    <div className="p-6 flex flex-col justify-between gap-5 flex-1">
                      <div className="space-y-2.5">
                        <div className={`text-xs font-semibold ${theme.text}`}>{acc.roleLabel} Account</div>
                        <h2 className="text-lg font-bold text-[#25243A]">{acc.roleLabel} Login</h2>
                        <div className="text-xs font-mono-num bg-[#F8F7FC] border border-[#E5E3F1] rounded-xl px-3.5 py-2.5 text-[#25243A]">
                          <div>Email: {acc.email}</div>
                          <div>Password: Mind@123</div>
                        </div>
                        <p className="text-sm text-[#565472] leading-relaxed pt-1">{acc.summary}</p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={loginLoading}
                          onClick={(e) => handleLoginSubmit(e, acc.email, 'Mind@123')}
                          className={`flex-1 px-4 py-2.5 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${theme.btn}`}
                        >
                          Enter {acc.roleLabel} Dashboard
                        </button>
                        <button
                          onClick={() => {
                            setLoginEmail(acc.email);
                            setLoginPassword('Mind@123');
                            onNavigate('login');
                          }}
                          className="px-3.5 py-2.5 bg-white border border-[#D3CFE6] text-[#3730A3] text-xs font-semibold rounded-xl hover:bg-[#EEF2FF] whitespace-nowrap"
                        >
                          Fill Login Form
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* LOGIN PAGE */}
        {page === 'login' && (
          <section className="max-w-md mx-auto px-6 py-16">
            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-md overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-[#3730A3] via-[#0D9488] to-[#F97360]" />
              <div className="p-8 space-y-6">
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold text-[#25243A]">{showRecovery ? 'Password Recovery' : 'Sign In to MINDHAVEN'}</h1>
                  <p className="text-sm text-[#565472]">
                    {showRecovery ? 'Request a recovery token and set a new password.' : 'Authenticated workspace portal for all organisational roles.'}
                  </p>
                </div>

                {!showRecovery ? (
                  <form onSubmit={(e) => handleLoginSubmit(e)} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Work Email</label>
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@company.com"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Password</label>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className={inputClass}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="w-full py-2.5 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm disabled:opacity-60 transition-all"
                    >
                      {loginLoading ? 'Signing in...' : 'Sign In'}
                    </button>
                    <div className="flex items-center justify-between text-xs pt-2">
                      <button type="button" onClick={() => setShowRecovery(true)} className="text-[#3730A3] font-medium hover:underline">
                        Forgot password?
                      </button>
                      <button type="button" onClick={() => onNavigate('onboard')} className="text-[#3730A3] font-medium hover:underline">
                        Have an invite token?
                      </button>
                    </div>
                    <div className="pt-3 border-t border-[#E5E3F1] text-center">
                      <button type="button" onClick={() => onNavigate('demo')} className="text-xs font-semibold text-[#0F766E] hover:underline">
                        Try Pre-Seeded Live Demo Accounts →
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <form onSubmit={handleRequestRecovery} className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#25243A] mb-1">Registered Email</label>
                        <input
                          type="email"
                          required
                          value={recEmail}
                          onChange={(e) => setRecEmail(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <button type="submit" className="w-full py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-xl">
                        Request Recovery Token
                      </button>
                    </form>
                    {recIssuedPreview && (
                      <div className="p-3 bg-[#F8F7FC] border border-[#E5E3F1] rounded-lg text-xs font-mono-num text-[#25243A]">
                        Issued Token: <strong className="text-[#3730A3]">{recIssuedPreview}</strong>
                      </div>
                    )}
                    <form onSubmit={handleResetPassword} className="space-y-3 pt-2 border-t border-[#E5E3F1]">
                      <div>
                        <label className="block text-xs font-semibold text-[#25243A] mb-1">Recovery Token</label>
                        <input
                          type="text"
                          required
                          value={recToken}
                          onChange={(e) => setRecToken(e.target.value)}
                          placeholder="RST-XXXXXXXX"
                          className={`${inputClass} font-mono-num`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#25243A] mb-1">New Password (min 8 chars)</label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={recNewPass}
                          onChange={(e) => setRecNewPass(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <button type="submit" className="w-full py-2.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-sm font-semibold rounded-xl">
                        Reset Password
                      </button>
                    </form>
                    <button type="button" onClick={() => setShowRecovery(false)} className="text-xs text-[#565472] hover:text-[#3730A3] hover:underline">
                      Back to Sign In
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ORGANISATION REGISTRATION PAGE */}
        {page === 'register' && (
          <section className="max-w-3xl mx-auto px-6 py-12">
            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-md overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-[#3730A3] via-[#0D9488] to-[#F97360]" />
              <div className="p-8 space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-[#25243A]">Register Your Organisation</h1>
                  <p className="text-sm text-[#565472] mt-1">
                    Provision an isolated multi-tenant MINDHAVEN workspace, administrator account, and role seat limits.
                  </p>
                </div>
                <form onSubmit={handleOrgRegister} className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Company Name *</label>
                    <input required value={orgForm.companyName} onChange={(e) => setOrgForm({ ...orgForm, companyName: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Industry *</label>
                    <input required value={orgForm.industry} onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Company Registration Number *</label>
                    <input required value={orgForm.registrationNumber} onChange={(e) => setOrgForm({ ...orgForm, registrationNumber: e.target.value })} placeholder="CIN / EIN / Reg ID" className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Official Email (Admin Login) *</label>
                    <input type="email" required value={orgForm.officialEmail} onChange={(e) => setOrgForm({ ...orgForm, officialEmail: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Contact Number *</label>
                    <input required value={orgForm.contactNumber} onChange={(e) => setOrgForm({ ...orgForm, contactNumber: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Country *</label>
                    <input required value={orgForm.country} onChange={(e) => setOrgForm({ ...orgForm, country: e.target.value })} className={inputClass} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Registered Office Address *</label>
                    <input required value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Number of Employees *</label>
                    <input type="number" min={1} required value={orgForm.maxEmployees} onChange={(e) => setOrgForm({ ...orgForm, maxEmployees: e.target.value })} className={`${inputClass} font-mono-num`} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Number of HR Personnel *</label>
                    <input type="number" min={1} required value={orgForm.maxHr} onChange={(e) => setOrgForm({ ...orgForm, maxHr: e.target.value })} className={`${inputClass} font-mono-num`} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Number of Counsellors *</label>
                    <input type="number" min={1} required value={orgForm.maxCounsellors} onChange={(e) => setOrgForm({ ...orgForm, maxCounsellors: e.target.value })} className={`${inputClass} font-mono-num`} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Number of Investigators *</label>
                    <input type="number" min={1} required value={orgForm.maxInvestigators} onChange={(e) => setOrgForm({ ...orgForm, maxInvestigators: e.target.value })} className={`${inputClass} font-mono-num`} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Onboarding Registration Deadline</label>
                    <input type="date" value={orgForm.registrationDeadline} onChange={(e) => setOrgForm({ ...orgForm, registrationDeadline: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Administrator Full Name *</label>
                    <input required value={orgForm.adminName} onChange={(e) => setOrgForm({ ...orgForm, adminName: e.target.value })} className={inputClass} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#25243A] mb-1">Administrator Password (min 8 characters) *</label>
                    <input type="password" minLength={8} required value={orgForm.adminPassword} onChange={(e) => setOrgForm({ ...orgForm, adminPassword: e.target.value })} className={inputClass} />
                  </div>
                  <div className="sm:col-span-2 pt-2">
                    <button type="submit" disabled={orgLoading} className="w-full py-3 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm">
                      {orgLoading ? 'Provisioning Workspace...' : 'Create Organisation Workspace'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </section>
        )}

        {/* USER ONBOARDING PAGE (INVITATION TOKEN) */}
        {page === 'onboard' && (
          <section className="max-w-lg mx-auto px-6 py-12">
            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-md overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-[#0D9488] to-[#3730A3]" />
              <div className="p-8 space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-[#25243A]">Activate Organisation Invitation</h1>
                  <p className="text-sm text-[#565472] mt-1">
                    Enter the invitation token issued by your Organisation Administrator to activate your Employee, HR, Counsellor, or Investigator account.
                  </p>
                </div>
                <form onSubmit={handleValidateInvite} className="flex gap-2">
                  <input
                    required
                    value={inviteToken}
                    onChange={(e) => setInviteToken(e.target.value)}
                    placeholder="e.g. INV-MH-DEMO-8841"
                    className={`${inputClass} flex-1 font-mono-num`}
                  />
                  <button type="submit" disabled={onboardLoading} className="px-4 py-2.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-sm font-semibold rounded-xl whitespace-nowrap">
                    Verify Token
                  </button>
                </form>

                {inviteInfo && (
                  <form onSubmit={handleCompleteOnboarding} className="space-y-4 pt-4 border-t border-[#E5E3F1]">
                    <div className="bg-[#EEF2FF] border border-[#C7D2FE] rounded-xl p-3.5 text-xs space-y-1 text-[#25243A]">
                      <div><strong className="text-[#3730A3]">Organisation:</strong> {inviteInfo.organisationName} ({inviteInfo.orgCode})</div>
                      <div><strong className="text-[#3730A3]">Assigned Role:</strong> {inviteInfo.role.toUpperCase()} · <strong>Department:</strong> {inviteInfo.department}</div>
                      <div><strong className="text-[#3730A3]">Email:</strong> {inviteInfo.email}</div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Full Name *</label>
                      <input required value={onboardName} onChange={(e) => setOnboardName(e.target.value)} className={inputClass} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#25243A] mb-1">Designation</label>
                        <input value={onboardDesignation} onChange={(e) => setOnboardDesignation(e.target.value)} placeholder="e.g. Analyst" className={inputClass} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#25243A] mb-1">Location</label>
                        <input value={onboardLocation} onChange={(e) => setOnboardLocation(e.target.value)} placeholder="e.g. Bengaluru" className={inputClass} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Create Password (min 8 characters) *</label>
                      <input type="password" minLength={8} required value={onboardPassword} onChange={(e) => setOnboardPassword(e.target.value)} className={inputClass} />
                    </div>
                    <button type="submit" disabled={onboardLoading} className="w-full py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl">
                      Complete Onboarding &amp; Sign In
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        )}

        {/* CONTACT US PAGE */}
        {page === 'contact' && (
          <section className="max-w-xl mx-auto px-6 py-12">
            <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-md overflow-hidden">
              <div className="h-1.5 bg-gradient-to-r from-[#3730A3] to-[#F97360]" />
              <div className="p-8 space-y-5">
                <div>
                  <h1 className="text-2xl font-bold text-[#25243A]">Contact MINDHAVEN</h1>
                  <p className="text-sm text-[#565472] mt-1">Questions about enterprise onboarding, security compliance, or custom deployments.</p>
                </div>
                {contactSent ? (
                  <div className="p-5 bg-[#ECFDF3] border border-[#BBF7D0] rounded-xl text-sm text-[#15803D] font-medium">
                    Thank you. Your inquiry has been logged for our enterprise onboarding team.
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Full Name *</label>
                      <input required value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} className={inputClass} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Work Email *</label>
                      <input type="email" required value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} className={inputClass} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Organisation</label>
                      <input value={contactForm.company} onChange={(e) => setContactForm({ ...contactForm, company: e.target.value })} className={inputClass} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#25243A] mb-1">Message *</label>
                      <textarea rows={4} required minLength={10} value={contactForm.message} onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })} className={inputClass} />
                    </div>
                    <button type="submit" className="w-full py-2.5 bg-[#3730A3] hover:bg-[#312E81] text-white text-sm font-semibold rounded-xl">
                      Send Inquiry
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Corporate Footer */}
      <footer className="bg-white border-t border-[#E5E3F1] mt-12">
        <div className="max-w-7xl mx-auto px-6 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-2.5">
            <div className="font-bold text-[#3730A3] font-display text-lg">MINDHAVEN</div>
            <p className="text-xs text-[#565472] leading-relaxed">
              A Voice Without Fear. A Workplace That Cares. Multi-tenant grievance management and employee well-being platform.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-[#25243A] text-xs uppercase tracking-wider">Platform</div>
            <div className="flex flex-col gap-1.5 text-xs text-[#565472] items-start">
              <button onClick={() => onNavigate('about')} className="hover:text-[#3730A3]">About Us</button>
              <button onClick={() => onNavigate('mission')} className="hover:text-[#3730A3]">Our Mission</button>
              <button onClick={() => onNavigate('features')} className="hover:text-[#3730A3]">Features</button>
              <button onClick={() => onNavigate('how-it-works')} className="hover:text-[#3730A3]">How It Works</button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-[#25243A] text-xs uppercase tracking-wider">Access</div>
            <div className="flex flex-col gap-1.5 text-xs text-[#565472] items-start">
              <button onClick={() => onNavigate('register')} className="hover:text-[#3730A3]">Company Registration</button>
              <button onClick={() => onNavigate('onboard')} className="hover:text-[#3730A3]">Invitation Onboarding</button>
              <button onClick={() => onNavigate('login')} className="hover:text-[#3730A3]">Login</button>
              <button onClick={() => onNavigate('demo')} className="hover:text-[#3730A3]">Explore Live Demo</button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-[#25243A] text-xs uppercase tracking-wider">Governance</div>
            <div className="flex flex-col gap-1.5 text-xs text-[#565472] items-start">
              <button onClick={() => onNavigate('organisations')} className="hover:text-[#3730A3]">For Organisations</button>
              <button onClick={() => onNavigate('wellbeing')} className="hover:text-[#3730A3]">Employee Well-being</button>
              <button onClick={() => onNavigate('privacy')} className="hover:text-[#3730A3]">Privacy &amp; Data Policy</button>
              <button onClick={() => onNavigate('contact')} className="hover:text-[#3730A3]">Contact Us</button>
            </div>
          </div>
        </div>
        <div className="border-t border-[#E5E3F1] py-4 px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#787596]">
          <span>© 2026 MINDHAVEN Workplace Systems. All rights reserved.</span>
          <span>Preliminary well-being screenings are non-diagnostic support tools.</span>
        </div>
      </footer>
    </div>
  );
}
