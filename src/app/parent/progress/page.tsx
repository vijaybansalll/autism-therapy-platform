'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Stethoscope, Bot, CheckCircle2, MessageSquare } from 'lucide-react';
import { PortalNav } from '@/components/PortalNav';

export default function ParentProgressPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ fullName: string; role: 'parent' | 'therapist' | 'admin' } | null>(null);
  const [childName, setChildName] = useState('');
  const [data, setData] = useState<{
    certifiedTherapistEvaluations: {
      practiceFeedback: {
        recording_id: string;
        activity_name: string;
        clinical_feedback: string;
        next_step_recommendation: string;
        therapist_name: string;
        released_at: string;
      }[];
      liveSessionNotes: {
        id: string;
        title: string;
        scheduled_at: string;
        session_notes: string;
        therapist_name: string;
      }[];
      escalationResponses: {
        id: string;
        question: string;
        therapist_response: string;
        therapist_name: string;
      }[];
    };
    automatedSystemObservations: {
      videoProgress: {
        video_id: string;
        title: string;
        category: string;
        completed: number;
      }[];
      practiceRubricLogs: {
        recording_id: string;
        activity_name: string;
        ai_result: string;
        observation_summary: string;
        review_status: string;
      }[];
    };
  } | null>(null);

  useEffect(() => {
    async function load() {
      const meRes = await fetch('/api/auth/me');
      const meData = await meRes.json();
      if (!meData.user) {
        router.push('/auth/login');
        return;
      }
      setUser(meData.user);
      const chRes = await fetch('/api/children');
      const chData = await chRes.json();
      const firstChild = chData.children?.[0];
      if (firstChild) {
        setChildName(firstChild.first_name);
        const pRes = await fetch(`/api/children/${firstChild.id}/progress`);
        const pData = await pRes.json();
        setData(pData);
      }
    }
    load();
  }, [router]);

  if (!user) return <div className="p-8 text-center text-sm text-slate-500">Loading progress…</div>;

  return (
    <div className="min-h-screen bg-[#f6f8f7]">
      <PortalNav userName={user.fullName} role={user.role} activeChildName={childName} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-teal-950">
            Child Progress & Clinical Segregation Report
          </h1>
          <p className="text-sm text-slate-600">
            Step 9: Certified therapist evaluations are strictly separated from automated non-diagnostic system observations.
          </p>
        </div>

        {data && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Section 1: Certified Therapist Evaluations */}
            <section className="rounded-2xl border-2 border-teal-700/30 bg-white p-6">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-5 w-5 text-teal-700" />
                <h2 className="text-lg font-bold text-teal-950">
                  Certified Therapist Evaluations
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Human clinical feedback authored and explicitly released by your AHPRA-registered therapist.
              </p>

              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Released Home-Practice Feedback
                  </h3>
                  {data.certifiedTherapistEvaluations.practiceFeedback.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No released practice feedback yet.</p>
                  ) : (
                    <div className="mt-2 space-y-2.5">
                      {data.certifiedTherapistEvaluations.practiceFeedback.map((fb) => (
                        <div key={fb.recording_id} className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 text-xs">
                          <div className="flex justify-between font-bold text-teal-950">
                            <span>{fb.activity_name}</span>
                            <span className="text-teal-800">{fb.therapist_name}</span>
                          </div>
                          <p className="mt-1.5 text-slate-800">{fb.clinical_feedback}</p>
                          <p className="mt-1 font-medium text-teal-900">
                            Next step: {fb.next_step_recommendation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Telehealth Session Summaries
                  </h3>
                  <div className="mt-2 space-y-2">
                    {data.certifiedTherapistEvaluations.liveSessionNotes.map((n) => (
                      <div key={n.id} className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-3 text-xs">
                        <p className="font-bold text-teal-950">{n.title}</p>
                        <p className="mt-1 text-slate-700">{n.session_notes}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {data.certifiedTherapistEvaluations.escalationResponses.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                      Therapist Responses to Escalated AI Questions
                    </h3>
                    <div className="mt-2 space-y-2">
                      {data.certifiedTherapistEvaluations.escalationResponses.map((e) => (
                        <div key={e.id} className="rounded-xl border border-teal-200 bg-white p-3 text-xs">
                          <p className="font-semibold text-slate-600">Q: {e.question}</p>
                          <p className="mt-1 flex items-start gap-1.5 text-teal-950">
                            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                            <span>{e.therapist_response}</span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Section 2: Automated System Observations */}
            <section className="rounded-2xl border border-slate-300 bg-white p-6">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-slate-700" />
                <h2 className="text-lg font-bold text-slate-900">
                  Automated System Observations (Non-Diagnostic)
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Machine-logged video completions and rubric observations. These are informational activity records and do not constitute clinical assessment.
              </p>

              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Therapy Video Completion Log
                  </h3>
                  <div className="mt-2 space-y-2">
                    {data.automatedSystemObservations.videoProgress.map((vp) => (
                      <div key={vp.video_id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{vp.title}</p>
                          <p className="text-slate-500">{vp.category}</p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            vp.completed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {vp.completed ? 'Completed' : 'In Progress'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Rubric Observation Logs
                  </h3>
                  <div className="mt-2 space-y-2">
                    {data.automatedSystemObservations.practiceRubricLogs.map((log) => (
                      <div key={log.recording_id} className="rounded-xl border border-slate-200 bg-[#f9fbfa] p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">{log.activity_name}</span>
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800">
                            AI: {log.ai_result}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{log.observation_summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
