'use client';

import { useState } from 'react';
import { Sparkles, Send, Mail } from 'lucide-react';

export function PublicLandingWidgets() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(
    'Ask me about our Australian subscription plans, NDIS invoicing, consent controls, or how therapists review videos.'
  );
  const [asking, setAsking] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [stateTerritory, setStateTerritory] = useState('VIC');
  const [topic, setTopic] = useState('Plans & NDIS Invoicing');
  const [message, setMessage] = useState('');
  const [contactNotice, setContactNotice] = useState<string | null>(null);

  async function askPublicAssistant(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    try {
      const res = await fetch('/api/public-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error);
    } finally {
      setAsking(false);
    }
  }

  async function submitContact(e: React.FormEvent) {
    e.preventDefault();
    setContactNotice(null);
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, stateTerritory, topic, message }),
    });
    const data = await res.json();
    if (res.ok) {
      setContactNotice(data.message);
      setFullName('');
      setEmail('');
      setMessage('');
    } else {
      setContactNotice(data.error || 'Could not send enquiry.');
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* General Platform Assistant */}
        <div className="rounded-2xl border border-teal-900/15 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-teal-700" />
            <h2 className="text-lg font-bold text-teal-950">General Platform Assistant</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Step 1 (Discover): Ask general questions about plans, privacy, consent, or how the service works. Clinical advice requires registration.
          </p>

          <form onSubmit={askPublicAssistant} className="mt-4 flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. How do NDIS invoices and consent withdrawals work?"
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={asking}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Send className="h-3.5 w-3.5" /> Ask
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              'What plans are available in AUD?',
              'How do camera and voice consents work?',
              'How are videos clinically approved?',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuestion(q)}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-slate-200"
              >
                {q}
              </button>
            ))}
          </div>

          {answer && (
            <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs leading-relaxed text-teal-950">
              {answer}
            </div>
          )}
        </div>

        {/* Contact & Australian Support */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-teal-700" />
            <h2 className="text-lg font-bold text-teal-950">Contact Our Australian Team</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Questions about NDIS plan-managed billing, clinic onboarding, or privacy governance? Send us an enquiry.
          </p>

          {contactNotice && (
            <div className="mt-3 rounded-xl border border-teal-300 bg-teal-50 p-3 text-xs font-medium text-teal-900">
              {contactNotice}
            </div>
          )}

          <form onSubmit={submitContact} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Your Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={stateTerritory}
                onChange={(e) => setStateTerritory(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                <option>Plans & NDIS Invoicing</option>
                <option>Clinical Governance & Privacy</option>
                <option>Therapist / Clinic Partnership</option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              placeholder="How can we help?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Send Enquiry
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
