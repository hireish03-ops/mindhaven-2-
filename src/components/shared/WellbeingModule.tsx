import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, HeartHandshake, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { AssessmentMeta, AssessmentQuestion, AssessmentResultItem } from '../../types.ts';
import { Modal, StatusLabel } from '../ui/Primitives.tsx';

export function WellbeingModule({
  onNotify,
  onCounsellingRequested,
  resetSignal = 0,
  onSubViewChange,
}: {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onCounsellingRequested?: () => void;
  resetSignal?: number;
  onSubViewChange?: (key: string | null, label: string | null) => void;
}) {
  const [assessments, setAssessments] = useState<AssessmentMeta[]>([]);
  const [history, setHistory] = useState<AssessmentResultItem[]>([]);

  // Active assessment runner
  const [activeAssessment, setActiveAssessment] = useState<AssessmentMeta | null>(null);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);

  // Result view
  const [latestResult, setLatestResult] = useState<{
    id: number;
    assessmentTitle: string;
    disclaimer: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    concernLevel: 'Low Concern' | 'Moderate Concern' | 'High Concern';
    interpretation: string;
  } | null>(null);

  // Counselling referral modal
  const [referralOpen, setReferralOpen] = useState(false);
  const [referralForm, setReferralForm] = useState({
    reason: 'Elevated workplace strain identified during well-being screening.',
    preferredDate: '2026-12-20 11:00',
    preferredMethod: 'Video Call' as 'Video Call' | 'In-Person' | 'Phone' | 'Anonymous Text',
    shareAssessmentConsent: true,
    isAnonymous: false,
  });

  async function loadAll() {
    try {
      const [aData, hData] = await Promise.all([
        apiFetch<{ assessments: AssessmentMeta[] }>('/api/assessments'),
        apiFetch<{ history: AssessmentResultItem[] }>('/api/assessments/history/me'),
      ]);
      setAssessments(aData.assessments);
      setHistory(hData.history);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load well-being assessments.');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (resetSignal > 0) {
      setActiveAssessment(null);
      setLatestResult(null);
      setReferralOpen(false);
    }
  }, [resetSignal]);

  useEffect(() => {
    if (!onSubViewChange) return;
    if (activeAssessment) {
      onSubViewChange(`assessment:${activeAssessment.slug}`, activeAssessment.title);
    } else if (latestResult) {
      onSubViewChange(`result:${latestResult.id}`, `${latestResult.assessmentTitle} Result`);
    } else {
      onSubViewChange(null, null);
    }
  }, [activeAssessment, latestResult]);

  async function startAssessment(slug: string) {
    try {
      const data = await apiFetch<{ assessment: AssessmentMeta; questions: AssessmentQuestion[] }>(`/api/assessments/${slug}`);
      setActiveAssessment(data.assessment);
      setQuestions(data.questions);
      setCurrentIdx(0);
      setAnswers({});
      setLatestResult(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not load assessment questions.');
    }
  }

  async function submitAssessment() {
    if (!activeAssessment) return;
    if (Object.keys(answers).length < questions.length) {
      onNotify('error', `Please answer all ${questions.length} questions (${Object.keys(answers).length}/${questions.length} answered).`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ result: typeof latestResult }>(`/api/assessments/${activeAssessment.slug}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setLatestResult(res.result);
      setActiveAssessment(null);
      await loadAll();
      onNotify('success', 'Assessment scored and saved privately to your personal history.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleConsent(resultId: number, share: boolean) {
    try {
      const res = await apiFetch<{ message: string }>(`/api/assessments/results/${resultId}/consent`, {
        method: 'POST',
        body: JSON.stringify({ share }),
      });
      onNotify('info', res.message);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update consent.');
    }
  }

  async function submitReferral(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/counselling/requests', {
        method: 'POST',
        body: JSON.stringify({
          ...referralForm,
          assessmentResultId: latestResult?.id,
        }),
      });
      onNotify('success', 'Confidential counselling session requested. Your counsellor has been notified.');
      setReferralOpen(false);
      if (onCounsellingRequested) onCounsellingRequested();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit request.');
    }
  }

  // Runner View
  if (activeAssessment && questions.length > 0) {
    const q = questions[currentIdx];
    const answeredCount = Object.keys(answers).length;
    const pct = Math.round((answeredCount / questions.length) * 100);

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => setActiveAssessment(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3730A3] hover:text-[#312E81] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Assessment</span>
          </button>
          <span className="text-xs font-mono-num text-[#565472]">
            Question {currentIdx + 1} of {questions.length} · {answeredCount} answered
          </span>
        </div>

        <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-[#25243A]">{activeAssessment.title}</h2>
            <div className="w-full h-2.5 bg-[#EDEBF7] rounded-full mt-3 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#3730A3] to-[#0D9488] transition-all duration-200 rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {/* Question Navigator Pills */}
          <div className="flex flex-wrap gap-1.5">
            {questions.map((item, i) => {
              const isAnswered = answers[item.id] !== undefined;
              const isCurrent = i === currentIdx;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentIdx(i)}
                  className={`w-8 h-8 rounded-lg text-xs font-mono-num font-semibold border transition-colors ${
                    isCurrent
                      ? 'bg-[#3730A3] text-white border-[#3730A3] shadow-sm'
                      : isAnswered
                      ? 'bg-[#CCFBF1] text-[#0F766E] border-[#0D9488]/40'
                      : 'bg-white text-[#565472] border-[#D3CFE6] hover:border-[#3730A3]/40'
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          <div className="py-2 space-y-4">
            <h3 className="text-lg font-semibold text-[#25243A]">
              {q.questionNumber}. {q.prompt}
            </h3>
            <div className="grid gap-2.5">
              {q.options.map((opt) => {
                const selected = answers[q.id] === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setAnswers({ ...answers, [q.id]: opt.value });
                      if (currentIdx < questions.length - 1) {
                        setTimeout(() => setCurrentIdx(currentIdx + 1), 120);
                      }
                    }}
                    className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-all flex items-center justify-between ${
                      selected
                        ? 'bg-[#3730A3] text-white border-[#3730A3] shadow-sm'
                        : 'bg-white text-[#25243A] border-[#D3CFE6] hover:bg-[#F8F7FC] hover:border-[#3730A3]/40'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className={`text-xs font-mono-num ${selected ? 'text-white/85' : 'text-[#787596]'}`}>
                      {opt.value} / 5
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#E5E3F1]">
            <button
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx(currentIdx - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-[#D3CFE6] text-[#3730A3] font-medium rounded-lg hover:bg-[#F8F7FC] disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            {currentIdx < questions.length - 1 ? (
              <button
                onClick={() => setCurrentIdx(currentIdx + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-[#3730A3] text-white font-semibold rounded-lg hover:bg-[#312E81]"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                disabled={submitting}
                onClick={submitAssessment}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm bg-[#0D9488] text-white font-semibold rounded-lg hover:bg-[#0F766E] shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Scoring...' : 'Submit Assessment'}</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#565472] text-center">{activeAssessment.disclaimer}</p>
      </div>
    );
  }

  const cardAccentStyles = [
    { bar: 'bg-[#3730A3]', badge: 'text-[#3730A3] bg-[#EEF2FF]', btn: 'bg-[#3730A3] hover:bg-[#312E81]' },
    { bar: 'bg-[#0D9488]', badge: 'text-[#0F766E] bg-[#F0FDFA]', btn: 'bg-[#0D9488] hover:bg-[#0F766E]' },
    { bar: 'bg-[#F97360]', badge: 'text-[#C2412D] bg-[#FFF4F2]', btn: 'bg-[#3730A3] hover:bg-[#312E81]' },
    { bar: 'bg-[#16A34A]', badge: 'text-[#15803D] bg-[#ECFDF3]', btn: 'bg-[#0D9488] hover:bg-[#0F766E]' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#25243A]">Employee Well-Being Assessments</h2>
        <p className="text-xs text-[#565472] mt-1">
          Four structured 20-question workplace well-being screenings. Individual answers are never automatically shared with HR.
        </p>
      </div>

      <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3 text-xs text-[#25243A]">
        <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#92400E]">Preliminary Screening Notice:</strong> These assessments evaluate workplace stress, burnout, satisfaction, and general well-being for personal support planning. They are <strong>not medical diagnoses</strong> of depression, anxiety, or any clinical condition.
        </span>
      </div>

      {/* Latest Result Banner */}
      {latestResult && (
        <div className="bg-white border border-[#C7D2FE] rounded-2xl shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[#0F766E] font-semibold">Latest Screening Result</div>
              <h3 className="text-lg font-bold text-[#25243A]">{latestResult.assessmentTitle}</h3>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-2xl font-bold font-mono-num text-[#3730A3]">{latestResult.percentage}%</div>
                <div className="text-[11px] font-mono-num text-[#565472]">
                  Score {latestResult.totalScore}/{latestResult.maxScore}
                </div>
              </div>
              <StatusLabel status={latestResult.concernLevel} />
            </div>
          </div>

          <p className="text-sm text-[#25243A] leading-relaxed">{latestResult.interpretation}</p>

          {latestResult.concernLevel === 'High Concern' && (
            <div className="p-4 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#BE123C]">Supportive Counselling Recommended</div>
                <p className="text-xs text-[#565472]">
                  Your screening indicates elevated workplace strain. You may request a confidential session with a Workplace Counsellor; results are shared only with your explicit consent.
                </p>
              </div>
              <button
                onClick={() => setReferralOpen(true)}
                className="px-4 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors"
              >
                Request Counselling Session
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4 Assessments Grid */}
      <div className="grid md:grid-cols-2 gap-5">
        {assessments.map((a, idx) => {
          const theme = cardAccentStyles[idx % cardAccentStyles.length];
          return (
            <div key={a.id} className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm overflow-hidden flex flex-col justify-between">
              <div className={`h-1.5 ${theme.bar}`} />
              <div className="p-6 flex flex-col justify-between gap-5 flex-1">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className={`px-2 py-0.5 rounded-md font-semibold ${theme.badge}`}>{a.question_count} Questions</span>
                    <span className="text-[#787596]">~4 mins</span>
                  </div>
                  <h3 className="text-base font-bold text-[#25243A]">{a.title}</h3>
                  <p className="text-sm text-[#565472] leading-relaxed">{a.description}</p>
                </div>
                <button
                  onClick={() => startAssessment(a.slug)}
                  className={`w-full py-2.5 text-white text-sm font-semibold rounded-lg transition-colors ${theme.btn}`}
                >
                  Start Assessment
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Historical Assessment Records */}
      <div className="bg-white border border-[#E5E3F1] rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E3F1] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#25243A]">Your Historical Screening Records</h3>
          <span className="text-xs font-mono-num text-[#565472]">{history.length} completed</span>
        </div>
        {history.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#565472]">Complete an assessment above to build your personal well-being timeline.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E3F1] bg-[#F8F7FC] text-xs font-semibold text-[#565472]">
                  <th className="py-3 px-4">Assessment</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Result</th>
                  <th className="py-3 px-4 text-right">Counsellor Sharing Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3F1]">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-[#F8F7FC]/70">
                    <td className="py-3 px-4 font-semibold text-[#25243A]">{h.assessment_title}</td>
                    <td className="py-3 px-4 text-xs font-mono-num text-[#565472]">{h.created_at.slice(0, 10)}</td>
                    <td className="py-3 px-4 text-xs font-mono-num tabular-nums text-[#25243A]">
                      {h.percentage}% ({h.total_score}/{h.max_score})
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={h.concern_level} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => toggleConsent(h.id, h.shared_with_counsellor === 0)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md border transition-colors ${
                          h.shared_with_counsellor === 1
                            ? 'border-[#0D9488] text-[#0F766E] bg-[#F0FDFA]'
                            : 'border-[#D3CFE6] text-[#565472] hover:text-[#3730A3] hover:bg-[#EEF2FF]'
                        }`}
                      >
                        {h.shared_with_counsellor === 1 ? 'Shared with Counsellor (Revoke)' : 'Private (Share with Consent)'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={referralOpen} title="Request Confidential Counselling Session" onClose={() => setReferralOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={submitReferral} className="space-y-4">
          <div className="p-3 bg-[#F0FDFA] border border-[#99F6E4] rounded-lg text-xs text-[#25243A] flex items-start gap-2">
            <HeartHandshake className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
            <span>Counselling requests go strictly to qualified Workplace Counsellors and are never shared with HR or managers.</span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#25243A] mb-1">Support Focus / Reason *</label>
            <textarea
              required
              rows={3}
              value={referralForm.reason}
              onChange={(e) => setReferralForm({ ...referralForm, reason: e.target.value })}
              className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Preferred Date &amp; Time *</label>
              <input
                required
                value={referralForm.preferredDate}
                onChange={(e) => setReferralForm({ ...referralForm, preferredDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#3730A3]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#25243A] mb-1">Preferred Method</label>
              <select
                value={referralForm.preferredMethod}
                onChange={(e) => setReferralForm({ ...referralForm, preferredMethod: e.target.value as 'Video Call' | 'In-Person' | 'Phone' | 'Anonymous Text' })}
                className="w-full px-3 py-2 border border-[#D3CFE6] rounded-lg text-sm focus:outline-none focus:border-[#3730A3]"
              >
                <option value="Video Call">Video Call</option>
                <option value="In-Person">In-Person</option>
                <option value="Phone">Phone</option>
                <option value="Anonymous Text">Anonymous Text</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#25243A]">
            <input
              type="checkbox"
              checked={referralForm.shareAssessmentConsent}
              onChange={(e) => setReferralForm({ ...referralForm, shareAssessmentConsent: e.target.checked })}
            />
            <span>I explicitly consent to share this screening score with my Workplace Counsellor</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-[#25243A]">
            <input
              type="checkbox"
              checked={referralForm.isAnonymous}
              onChange={(e) => setReferralForm({ ...referralForm, isAnonymous: e.target.checked })}
            />
            <span>Keep my identity anonymous to the counsellor initially</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReferralOpen(false)} className="px-4 py-2 text-sm border border-[#D3CFE6] rounded-lg text-[#565472] hover:bg-[#F8F7FC]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#3730A3] hover:bg-[#312E81] text-white font-semibold rounded-lg">
              Submit Counselling Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
