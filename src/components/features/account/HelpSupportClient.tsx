"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TRANSITION_FAST } from "@/shared/constants/motion";
import { useUserStore } from "@/client/store/user-store";

export function HelpSupportClient() {
  const { profile } = useUserStore();
  const [name, setName] = React.useState(profile.name);
  const [email, setEmail] = React.useState(profile.email);
  const [message, setMessage] = React.useState("");
  const [sentTicketId, setSentTicketId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setName((prev) => prev || profile.name);
    setEmail((prev) => prev || profile.email);
  }, [profile.name, profile.email]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    const ticket = `SUP-${Math.floor(10000 + Math.random() * 89999)}`;
    setSentTicketId(ticket);
    setMessage("");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-12">
      <div className="space-y-1 border-b border-slate-200/80 pb-6 text-center">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
          Help &amp; Support
        </h1>
        <p className="text-sm text-slate-600">
          Have a question about your lessons or account? Send us a message below.
        </p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="surface-card rounded-2xl p-6 sm:p-8"
      >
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
                  Message sent (<span className="font-mono">{sentTicketId}</span>)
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
              placeholder="Write your message here..."
              className="min-h-[140px]"
              required
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" className="rounded-full px-6 text-xs sm:text-sm">
              <Send className="h-3.5 w-3.5" />
              Send
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
