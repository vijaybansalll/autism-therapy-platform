'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';

export function PublicLandingWidgets() {
  const [tab, setTab] = useState<'assistant' | 'contact'>('assistant');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [stateTerritory, setStateTerritory] = useState('VIC');
  const [topic, setTopic] = useState('Plans & NDIS');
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
    <Card className="mx-auto max-w-3xl">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-3">
        <div>
          <CardTitle>Platform Help & Support</CardTitle>
          <CardDescription>Ask general questions or reach our Australian team.</CardDescription>
        </div>
        <TabsList>
          <TabsTrigger active={tab === 'assistant'} onClick={() => setTab('assistant')}>
            Platform Q&A
          </TabsTrigger>
          <TabsTrigger active={tab === 'contact'} onClick={() => setTab('contact')}>
            Contact
          </TabsTrigger>
        </TabsList>
      </CardHeader>
      <CardContent>
        {tab === 'assistant' ? (
          <div className="space-y-3">
            <form onSubmit={askPublicAssistant} className="flex gap-2">
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about AUD plans, NDIS invoices, or consent…"
              />
              <Button type="submit" disabled={asking} size="default">
                <Send className="h-3.5 w-3.5" />
                Ask
              </Button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {['What plans exist?', 'How does consent work?', 'How are videos approved?'].map((q) => (
                <Button key={q} variant="secondary" size="sm" type="button" onClick={() => setQuestion(q)}>
                  {q}
                </Button>
              ))}
            </div>
            {answer && <Alert variant="info">{answer}</Alert>}
          </div>
        ) : (
          <form onSubmit={submitContact} className="space-y-3">
            {contactNotice && <Alert variant="info">{contactNotice}</Alert>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                required
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <Input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={stateTerritory} onChange={(e) => setStateTerritory(e.target.value)}>
                {['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
              <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option>Plans & NDIS</option>
                <option>Privacy & Consent</option>
                <option>Clinic Onboarding</option>
              </Select>
            </div>
            <Textarea
              required
              rows={2}
              placeholder="Message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <Button type="submit" size="sm">
              Send Enquiry
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
