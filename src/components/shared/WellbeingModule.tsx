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
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#334B67] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Assessment</span>
          </button>
          <span className="text-xs font-mono-num text-[#52606D]">
            Question {currentIdx + 1} of {questions.length} · {answeredCount} answered
          </span>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-[#334B67]">{activeAssessment.title}</h2>
            <div className="w-full h-2 bg-[#E2E8E5] rounded-full mt-3 overflow-hidden">
              <div className="h-full bg-[#78A99B] transition-all duration-200" style={{ width: `${pct}%` }} />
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
                  className={`w-8 h-8 rounded-md text-xs font-mono-num font-medium border transition-colors ${
                    isCurrent
                      ? 'bg-[#334B67] text-white border-[#334B67]'
                      : isAnswered
                      ? 'bg-[#A8BDA8]/25 text-[#285447] border-[#78A99B]'
                      : 'bg-white text-[#52606D] border-[#CBD5E1]'
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          <div className="py-2 space-y-4">
            <h3 className="text-lg font-semibold text-[#343B43]">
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
                    className={`w-full text-left px-4 py-3 rounded-lg border text-sm font-medium transition-colors flex items-center justify-between ${
                      selected
                        ? 'bg-[#334B67] text-white border-[#334B67]'
                        : 'bg-white text-[#343B43] border-[#CBD5E1] hover:bg-[#F6F8F7]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className={`text-xs font-mono-num ${selected ? 'text-white/80' : 'text-[#94A3B8]'}`}>
                      {opt.value} / 5
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#E2E8E5]">
            <button
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx(currentIdx - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            {currentIdx < questions.length - 1 ? (
              <button
                onClick={() => setCurrentIdx(currentIdx + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                disabled={submitting}
                onClick={submitAssessment}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm bg-[#78A99B] text-white font-semibold rounded-lg hover:bg-[#649688]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Scoring...' : 'Submit Assessment'}</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#64748B] text-center">{activeAssessment.disclaimer}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#334B67]">Employee Well-Being Assessments</h2>
        <p className="text-xs text-[#52606D] mt-1">
          Four structured 20-question workplace well-being screenings. Individual answers are never automatically shared with HR.
        </p>
      </div>

      <div className="bg-white border border-[#D9AD64] rounded-xl p-4 flex items-start gap-3 text-xs text-[#343B43]">
        <ShieldAlert className="w-4 h-4 text-[#9A5B13] shrink-0 mt-0.5" />
        <span>
          <strong>Preliminary Screening Notice:</strong> These assessments evaluate workplace stress, burnout, satisfaction, and general well-being for personal support planning. They are <strong>not medical diagnoses</strong> of depression, anxiety, or any clinical condition.
        </span>
      </div>

      {/* Latest Result Banner */}
      {latestResult && (
        <div className="bg-white border border-[#334B67] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[#78A99B] font-semibold">Latest Screening Result</div>
              <h3 className="text-lg font-bold text-[#334B67]">{latestResult.assessmentTitle}</h3>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-2xl font-bold font-mono-num text-[#334B67]">{latestResult.percentage}%</div>
                <div className="text-[11px] font-mono-num text-[#64748B]">
                  Score {latestResult.totalScore}/{latestResult.maxScore}
                </div>
              </div>
              <StatusLabel status={latestResult.concernLevel} />
            </div>
          </div>

          <p className="text-sm text-[#343B43] leading-relaxed">{latestResult.interpretation}</p>

          {latestResult.concernLevel === 'High Concern' && (
            <div className="p-4 bg-[#FFFBF2] border border-[#D9AD64] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#9A5B13]">Supportive Counselling Recommended</div>
                <p className="text-xs text-[#52606D]">
                  Your screening indicates elevated workplace strain. You may request a confidential session with a Workplace Counsellor; results are shared only with your explicit consent.
                </p>
              </div>
              <button
                onClick={() => setReferralOpen(true)}
                className="px-4 py-2.5 bg-[#334B67] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
              >
                Request Counselling Session
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4 Assessments Grid */}
      <div className="grid md:grid-cols-2 gap-5">
        {assessments.map((a) => (
          <div key={a.id} className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#78A99B] font-mono-num">
                <span>{a.question_count} Questions</span>
                <span>~4 mins</span>
              </div>
              <h3 className="text-base font-bold text-[#334B67]">{a.title}</h3>
              <p className="text-sm text-[#52606D] leading-relaxed">{a.description}</p>
            </div>
            <button
              onClick={() => startAssessment(a.slug)}
              className="w-full py-2.5 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] transition-colors"
            >
              Start Assessment
            </button>
          </div>
        ))}
      </div>

      {/* Historical Assessment Records */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#334B67]">Your Historical Screening Records</h3>
          <span className="text-xs font-mono-num text-[#64748B]">{history.length} completed</span>
        </div>
        {history.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#52606D]">Complete an assessment above to build your personal well-being timeline.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E5] bg-[#F6F8F7] text-xs font-semibold text-[#52606D]">
                  <th className="py-3 px-4">Assessment</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Result</th>
                  <th className="py-3 px-4 text-right">Counsellor Sharing Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4 font-medium text-[#334B67]">{h.assessment_title}</td>
                    <td className="py-3 px-4 text-xs font-mono-num text-[#52606D]">{h.created_at.slice(0, 10)}</td>
                    <td className="py-3 px-4 text-xs font-mono-num tabular-nums">
                      {h.percentage}% ({h.total_score}/{h.max_score})
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={h.concern_level} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => toggleConsent(h.id, h.shared_with_counsellor === 0)}
                        className={`px-3 py-1 text-xs font-medium rounded-md border ${
                          h.shared_with_counsellor === 1
                            ? 'border-[#78A99B] text-[#285447] bg-[#F6F8F7]'
                            : 'border-[#CBD5E1] text-[#52606D] hover:text-[#334B67]'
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
          <div className="p-3 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg text-xs text-[#343B43] flex items-start gap-2">
            <HeartHandshake className="w-4 h-4 text-[#78A99B] shrink-0 mt-0.5" />
            <span>Counselling requests go strictly to qualified Workplace Counsellors and are never shared with HR or managers.</span>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Support Focus / Reason *</label>
            <textarea
              required
              rows={3}
              value={referralForm.reason}
              onChange={(e) => setReferralForm({ ...referralForm, reason: e.target.value })}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Preferred Date &amp; Time *</label>
              <input
                required
                value={referralForm.preferredDate}
                onChange={(e) => setReferralForm({ ...referralForm, preferredDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Preferred Method</label>
              <select
                value={referralForm.preferredMethod}
                onChange={(e) => setReferralForm({ ...referralForm, preferredMethod: e.target.value as 'Video Call' | 'In-Person' | 'Phone' | 'Anonymous Text' })}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm"
              >
                <option value="Video Call">Video Call</option>
                <option value="In-Person">In-Person</option>
                <option value="Phone">Phone</option>
                <option value="Anonymous Text">Anonymous Text</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={referralForm.shareAssessmentConsent}
              onChange={(e) => setReferralForm({ ...referralForm, shareAssessmentConsent: e.target.checked })}
            />
            <span>I explicitly consent to share this screening score with my Workplace Counsellor</span>
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={referralForm.isAnonymous}
              onChange={(e) => setReferralForm({ ...referralForm, isAnonymous: e.target.checked })}
            />
            <span>Keep my identity anonymous to the counsellor initially</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReferralOpen(false)} className="px-4 py-2 text-sm border border-[#CBD5E1] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#334B67] text-white font-medium rounded-lg">
              Submit Counselling Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
