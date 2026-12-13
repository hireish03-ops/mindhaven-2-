export interface AssessmentSeed {
  slug: string;
  title: string;
  description: string;
  disclaimer: string;
  questions: { prompt: string; reverseScored: boolean }[];
}

export const STANDARD_LIKERT_OPTIONS = [
  { label: 'Never', value: 1 },
  { label: 'Rarely', value: 2 },
  { label: 'Sometimes', value: 3 },
  { label: 'Often', value: 4 },
  { label: 'Always', value: 5 },
];

export const SCREENING_DISCLAIMER =
  'Important Notice: This assessment is a preliminary workplace well-being screening tool designed for personal reflection and support planning. It is not a medical or clinical diagnosis of depression, anxiety, or any health condition.';

export const ASSESSMENTS_DATA: AssessmentSeed[] = [
  {
    slug: 'workplace-stress',
    title: 'Workplace Stress Assessment',
    description:
      'Evaluates daily workload pressure, role clarity, deadline strain, and perceived support in your work environment.',
    disclaimer: SCREENING_DISCLAIMER,
    questions: [
      { prompt: 'I feel overwhelmed by the volume of tasks assigned to me during a typical week.', reverseScored: false },
      { prompt: 'Deadlines in my role feel unrealistic relative to the resources available.', reverseScored: false },
      { prompt: 'I find it difficult to mentally switch off from work responsibilities after hours.', reverseScored: false },
      { prompt: 'I experience physical tension (headaches, tight shoulders, or fatigue) related to my workday.', reverseScored: false },
      { prompt: 'Unexpected priority changes frequently disrupt my planned work.', reverseScored: false },
      { prompt: 'I receive clear guidance on what is expected of me in my role.', reverseScored: true },
      { prompt: 'I feel pressured to work through lunch breaks or extend my hours to keep up.', reverseScored: false },
      { prompt: 'My manager listens constructively when I raise concerns about capacity.', reverseScored: true },
      { prompt: 'I worry about workplace issues even during weekends or scheduled time off.', reverseScored: false },
      { prompt: 'I have sufficient autonomy to decide how I organise my daily tasks.', reverseScored: true },
      { prompt: 'Communication within my team creates unnecessary friction or confusion.', reverseScored: false },
      { prompt: 'I feel rushed when trying to maintain quality standards in my deliverables.', reverseScored: false },
      { prompt: 'I feel emotionally drained by interpersonal dynamics at work.', reverseScored: false },
      { prompt: 'I know where to seek confidential help if work pressure becomes unmanageable.', reverseScored: true },
      { prompt: 'Frequent meetings leave me with too little uninterrupted focus time.', reverseScored: false },
      { prompt: 'I feel confident handling high-pressure situations in my current role.', reverseScored: true },
      { prompt: 'My sleep quality is disrupted by thoughts about upcoming work obligations.', reverseScored: false },
      { prompt: 'I receive fair recognition when managing demanding projects.', reverseScored: true },
      { prompt: 'I hesitate to take sick leave or time off even when I genuinely need rest.', reverseScored: false },
      { prompt: 'Overall, my daily work stress feels manageable and sustainable.', reverseScored: true },
    ],
  },
  {
    slug: 'employee-burnout',
    title: 'Employee Burnout Assessment',
    description:
      'Screens for emotional exhaustion, workplace detachment, and recovery capacity over recent weeks.',
    disclaimer: SCREENING_DISCLAIMER,
    questions: [
      { prompt: 'I wake up feeling already exhausted at the thought of another workday.', reverseScored: false },
      { prompt: 'By the end of the workday, I feel completely depleted of mental energy.', reverseScored: false },
      { prompt: 'I feel increasingly detached or cynical about the value of my work.', reverseScored: false },
      { prompt: 'Tasks that used to feel straightforward now require disproportionate effort.', reverseScored: false },
      { prompt: 'I feel genuine enthusiasm for projects I am working on.', reverseScored: true },
      { prompt: 'I feel emotionally numb when responding to colleagues or stakeholders.', reverseScored: false },
      { prompt: 'Even after a weekend, I do not feel adequately rested or recharged.', reverseScored: false },
      { prompt: 'I feel proud of the outcomes I achieve in my role.', reverseScored: true },
      { prompt: 'Small workplace inconveniences trigger unusually strong frustration.', reverseScored: false },
      { prompt: 'I feel trapped in a cycle of constant urgency without recovery periods.', reverseScored: false },
      { prompt: 'I maintain healthy boundaries between my personal life and work.', reverseScored: true },
      { prompt: 'I find myself procrastinating on important tasks because I lack energy to start.', reverseScored: false },
      { prompt: 'My concentration and memory feel noticeably sharper than last month.', reverseScored: true },
      { prompt: 'I question whether my efforts at work make any meaningful difference.', reverseScored: false },
      { prompt: 'I feel supported by peers when workloads peak across the team.', reverseScored: true },
      { prompt: 'I experience prolonged fatigue that does not improve with a single night of sleep.', reverseScored: false },
      { prompt: 'I look forward to collaborating with colleagues on upcoming goals.', reverseScored: true },
      { prompt: 'I feel worn out by constant digital notifications and responsiveness expectations.', reverseScored: false },
      { prompt: 'I have time and energy for personal hobbies or family outside working hours.', reverseScored: true },
      { prompt: 'I feel close to reaching my personal limit with current workplace demands.', reverseScored: false },
    ],
  },
  {
    slug: 'workplace-satisfaction',
    title: 'Workplace Satisfaction Assessment',
    description:
      'Measures psychological safety, fairness, leadership trust, growth opportunities, and workplace belonging.',
    disclaimer: SCREENING_DISCLAIMER,
    questions: [
      { prompt: 'I feel safe speaking openly about concerns without fear of retaliation.', reverseScored: true },
      { prompt: 'Decisions affecting my team are communicated with fairness and transparency.', reverseScored: true },
      { prompt: 'I feel respected by leadership regardless of my role or seniority.', reverseScored: true },
      { prompt: 'I feel excluded or overlooked during important team discussions.', reverseScored: false },
      { prompt: 'My compensation and benefits feel fair relative to my responsibilities.', reverseScored: true },
      { prompt: 'Workplace policies are applied consistently across different teams.', reverseScored: true },
      { prompt: 'I have witnessed or experienced unprofessional behaviour that went unaddressed.', reverseScored: false },
      { prompt: 'I have meaningful opportunities to learn and grow professionally here.', reverseScored: true },
      { prompt: 'My contributions are acknowledged constructively by my immediate supervisor.', reverseScored: true },
      { prompt: 'Favoritism or office politics influences recognition on my team.', reverseScored: false },
      { prompt: 'I trust that HR handles employee concerns confidentially and fairly.', reverseScored: true },
      { prompt: 'My physical and digital work environment supports productive, focused work.', reverseScored: true },
      { prompt: 'I feel pressured to tolerate disrespectful communication to avoid conflict.', reverseScored: false },
      { prompt: 'I feel a genuine sense of belonging within my department.', reverseScored: true },
      { prompt: 'Feedback I share in retrospectives or reviews leads to visible improvements.', reverseScored: true },
      { prompt: 'I often consider leaving this organisation due to workplace culture concerns.', reverseScored: false },
      { prompt: 'Flexibility around personal or family needs is respected by my manager.', reverseScored: true },
      { prompt: 'Standards of conduct are upheld equally for senior leaders and staff.', reverseScored: true },
      { prompt: 'I feel uncertain about my future career path within the organisation.', reverseScored: false },
      { prompt: 'I would recommend this workplace to a trusted peer.', reverseScored: true },
    ],
  },
  {
    slug: 'psychological-wellbeing',
    title: 'Psychological Well-being Screening',
    description:
      'Reflective screening covering emotional balance, workplace confidence, social connection, and coping resilience.',
    disclaimer: SCREENING_DISCLAIMER,
    questions: [
      { prompt: 'Over the past two weeks, I have felt calm and steady during most workdays.', reverseScored: true },
      { prompt: 'I have felt persistently uneasy or on edge while working.', reverseScored: false },
      { prompt: 'I feel comfortable reaching out to a trusted colleague or counsellor when stressed.', reverseScored: true },
      { prompt: 'I feel isolated or unsupported in my day-to-day work.', reverseScored: false },
      { prompt: 'I am able to focus clearly on one task at a time without feeling scattered.', reverseScored: true },
      { prompt: 'I feel discouraged when thinking about my upcoming workweek.', reverseScored: false },
      { prompt: 'I feel valued as a human being, not only for my output.', reverseScored: true },
      { prompt: 'Work-related worries make it difficult for me to relax during personal time.', reverseScored: false },
      { prompt: 'I recover calmly after receiving constructive criticism or facing setbacks.', reverseScored: true },
      { prompt: 'I feel tense or apprehensive before meetings with certain colleagues or managers.', reverseScored: false },
      { prompt: 'I maintain regular routines for rest, meals, and movement during workweeks.', reverseScored: true },
      { prompt: 'I feel overwhelmed by minor decisions I normally make easily.', reverseScored: false },
      { prompt: 'I feel hopeful and purposeful about my daily activities.', reverseScored: true },
      { prompt: 'I avoid social interaction with teammates because I feel emotionally drained.', reverseScored: false },
      { prompt: 'I feel respected when I set boundaries around my availability.', reverseScored: true },
      { prompt: 'I experience moments of sudden overwhelm during ordinary work hours.', reverseScored: false },
      { prompt: 'I feel confident in my ability to cope with unexpected challenges at work.', reverseScored: true },
      { prompt: 'I feel as though I am constantly masking stress in front of colleagues.', reverseScored: false },
      { prompt: 'I have at least one supportive relationship inside or outside work that helps me decompress.', reverseScored: true },
      { prompt: 'Speaking with a confidential workplace counsellor would be helpful for me right now.', reverseScored: false },
    ],
  },
];

export function scoreAssessment(
  questions: { id: number; reverse_scored: number }[],
  answers: Record<number, number>
): { totalScore: number; maxScore: number; percentage: number; concernLevel: 'Low Concern' | 'Moderate Concern' | 'High Concern'; interpretation: string } {
  let totalScore = 0;
  const maxScore = questions.length * 5;
  for (const q of questions) {
    const raw = Number(answers[q.id] ?? 3);
    const clamped = Math.min(5, Math.max(1, Math.round(raw)));
    const effective = q.reverse_scored === 1 ? 6 - clamped : clamped;
    totalScore += effective;
  }
  const percentage = Math.round(((totalScore - questions.length) / (maxScore - questions.length)) * 100);

  let concernLevel: 'Low Concern' | 'Moderate Concern' | 'High Concern';
  let interpretation: string;

  if (percentage < 38) {
    concernLevel = 'Low Concern';
    interpretation =
      'Your responses suggest steady workplace coping and balanced pressure levels at this time. Continue maintaining healthy boundaries and regular check-ins.';
  } else if (percentage < 66) {
    concernLevel = 'Moderate Concern';
    interpretation =
      'Your responses reflect noticeable workplace strain or emerging fatigue. Consider reviewing workload priorities with your team or booking an exploratory well-being check-in.';
  } else {
    concernLevel = 'High Concern';
    interpretation =
      'Your responses indicate elevated workplace strain that warrants prompt, supportive attention. This is a preliminary well-being screening—not a medical diagnosis—and we encourage requesting a confidential counselling session.';
  }

  return { totalScore, maxScore, percentage, concernLevel, interpretation };
}
