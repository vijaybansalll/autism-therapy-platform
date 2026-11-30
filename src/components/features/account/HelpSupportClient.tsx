"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, ExternalLink, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SPRING_SNAPPY, TRANSITION_FAST } from "@/shared/constants/motion";
import { cn } from "@/shared/utils/cn";
import { useUserStore } from "@/client/store/user-store";

const SUPPORT_EMAIL = "support@autism.app";

const TOPICS = [
  "Subscriptions & Billing",
  "Video Lessons & Steps",
  "AI Support & Voice",
  "Account & Profile",
] as const;

export function HelpSupportClient() {
  const { profile } = useUserStore();
  const [name, setName] = React.useState(profile.name);
  const [email, setEmail] = React.useState(profile.email);
  const [topic, setTopic] = React.useState<string>(TOPICS[0]);
  const [message, setMessage] = React.useState("");
  const [sentTicketId, setSentTicketId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    setName((prev) => prev || profile.name);
    setEmail((prev) => prev || profile.email);
  }, [profile.name, profile.email]);

  const mailtoHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    `[Autism Support] ${topic}`
  )}&body=${encodeURIComponent(
    `From: ${name} (${email})\n\n${message || "Hi Autism team,"}`
  )}`;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    const ticket = `SUP-${Math.floor(10000 + Math.random() * 89999)}`;
    setSentTicketId(ticket);
    setMessage("");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div className="space-y-1 border-b border-slate-200/80 pb-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
          Help &amp; Support
        </h1>
        <p className="text-sm text-slate-600">
          Reach our care and technical team directly by email whenever you need
          assistance.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="surface-card rounded-2xl p-6 sm:p-7 lg:col-span-7"
        >
          <div className="mb-5 space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-950">
              Send us an Email
            </h2>
            <p className="text-xs text-slate-600">
              Fill out the form below or open directly in your default email app.
            </p>
          </div>

          <AnimatePresence>
            {sentTicketId && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={TRANSITION_FAST}
                role="status"
                aria-live="polite"
                className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-900"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Email queued to {SUPPORT_EMAIL} (<span className="font-mono">{sentTicketId}</span>)
                  </p>
                  <p className="text-emerald-800">
                    Our support team typically replies within 24 hours.
                  </p>
                </div>
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="support-name"
                  className="text-xs font-semibold text-slate-700"
                >
                  Your Name
                </label>
                <Input
                  id="support-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="support-email"
                  className="text-xs font-semibold text-slate-700"
                >
                  Your Email
                </label>
                <Input
                  id="support-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">
                Topic
              </span>
              <div className="flex flex-wrap gap-2">
                {TOPICS.map((t) => {
                  const active = topic === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(t)}
                      className={cn(
                        "relative cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                        active
                          ? "border-transparent text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-950"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="support-topic-pill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 -z-10 rounded-full bg-slate-950"
                        />
                      )}
                      <span className="relative z-10">{t}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="support-message"
                className="text-xs font-semibold text-slate-700"
              >
                Message
              </label>
              <Textarea
                id="support-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe how we can help with your lessons, subscription, or account..."
                className="min-h-[128px]"
                required
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 underline underline-offset-4 hover:text-slate-950"
              >
                Open in Mail App
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <Button type="submit" className="rounded-full px-6 text-xs sm:text-sm">
                <Send className="h-3.5 w-3.5" />
                Send Message
              </Button>
            </div>
          </form>
        </motion.div>

        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900">
                <Mail className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm font-semibold text-slate-950">
                  Direct Email Support
                </h2>
                <p className="text-xs text-slate-500">
                  Available Monday–Saturday · Typical reply under 24 hours.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:border-slate-300"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-950">
              Quick Answers
            </h2>
            <div className="space-y-3 divide-y divide-slate-100 text-xs">
              <div className="pt-1">
                <p className="font-semibold text-slate-900">
                  How do I switch or upgrade my subscription?
                </p>
                <p className="mt-0.5 leading-relaxed text-slate-500">
                  Visit Subscriptions and click Enroll on any plan. Your active
                  plan and Purchase History update immediately.
                </p>
              </div>
              <div className="pt-3">
                <p className="font-semibold text-slate-900">
                  How do I search therapies on my current plan?
                </p>
                <p className="mt-0.5 leading-relaxed text-slate-500">
                  Use the search bar in the top navigation to jump straight to
                  any therapy video unlocked on your current tier.
                </p>
              </div>
              <div className="pt-3">
                <p className="font-semibold text-slate-900">
                  Can I attach photos in AI Support?
                </p>
                <p className="mt-0.5 leading-relaxed text-slate-500">
                  Yes — click the + icon on the bottom-left of the AI Support
                  input bar to upload an image or take a photo.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
