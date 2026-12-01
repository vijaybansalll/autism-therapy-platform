"use client";

import * as React from "react";

export type VoiceStatus = "idle" | "listening" | "thinking" | "speaking";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export function useVoiceCapture(options: {
  onTranscriptReady: (transcript: string) => Promise<void>;
  onNotice: (message: string | null) => void;
}) {
  const { onTranscriptReady, onNotice } = options;

  const [voiceStatus, setVoiceStatus] = React.useState<VoiceStatus>("idle");
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [activeStream, setActiveStream] = React.useState<MediaStream | null>(null);

  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<BlobPart[]>([]);
  const latestTranscriptRef = React.useRef<string>("");
  const isStoppingRef = React.useRef(false);

  React.useEffect(() => {
    if (voiceStatus !== "listening") {
      setRecordingSeconds(0);
      return;
    }
    const interval = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [voiceStatus]);

  const cleanupAudioHardware = React.useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setActiveStream(null);
  }, []);

  React.useEffect(() => {
    return () => {
      cleanupAudioHardware();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupAudioHardware]);

  const speakText = React.useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setVoiceStatus("idle");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.onstart = () => setVoiceStatus("speaking");
    utterance.onend = () => setVoiceStatus("idle");
    utterance.onerror = () => setVoiceStatus("idle");
    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = React.useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceStatus("idle");
  }, []);

  const finishVoiceCapture = React.useCallback(async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    const spokenFromSpeechApi = latestTranscriptRef.current.trim();
    const recorder = mediaRecorderRef.current;

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    let audioBlob: Blob | null = null;
    if (recorder && recorder.state !== "inactive") {
      audioBlob = await new Promise<Blob | null>((resolve) => {
        const timer = window.setTimeout(() => {
          resolve(
            audioChunksRef.current.length > 0
              ? new Blob(audioChunksRef.current, { type: "audio/webm" })
              : null
          );
        }, 800);

        recorder.onstop = () => {
          window.clearTimeout(timer);
          resolve(
            audioChunksRef.current.length > 0
              ? new Blob(audioChunksRef.current, { type: "audio/webm" })
              : null
          );
        };
        try {
          recorder.stop();
        } catch {
          window.clearTimeout(timer);
          resolve(null);
        }
      });
    }

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setActiveStream(null);
    mediaRecorderRef.current = null;
    setInterimTranscript("");

    if (spokenFromSpeechApi) {
      await onTranscriptReady(spokenFromSpeechApi);
      isStoppingRef.current = false;
      return;
    }

    if (audioBlob && audioBlob.size > 400) {
      setVoiceStatus("thinking");
      try {
        const formData = new FormData();
        formData.append(
          "audio",
          new File([audioBlob], `voice-${Date.now()}.webm`, {
            type: audioBlob.type || "audio/webm",
          })
        );
        const res = await fetch("/api/ai/transcribe", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as {
          transcript?: string;
          transcribed?: boolean;
          reason?: string;
        };

        if (data.transcribed && data.transcript) {
          await onTranscriptReady(data.transcript);
          isStoppingRef.current = false;
          return;
        }

        setVoiceStatus("idle");
        onNotice(
          data.reason === "no-api-key"
            ? "Speech-to-text unavailable offline. Type your question below."
            : "No speech detected. Try speaking closer to the mic."
        );
      } catch {
        setVoiceStatus("idle");
        onNotice("Could not transcribe audio clip.");
      }
    } else {
      setVoiceStatus("idle");
      onNotice("No audio captured. Tap Speak and talk into your microphone.");
    }

    isStoppingRef.current = false;
  }, [onNotice, onTranscriptReady]);

  const toggleSpeak = React.useCallback(async () => {
    if (voiceStatus === "listening") {
      await finishVoiceCapture();
      return;
    }

    if (voiceStatus === "speaking") {
      stopSpeaking();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      onNotice("Microphone API unavailable in this browser.");
      return;
    }

    onNotice(null);
    latestTranscriptRef.current = "";
    setInterimTranscript("");
    audioChunksRef.current = [];
    isStoppingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setActiveStream(stream);

      if (typeof MediaRecorder !== "undefined") {
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : "";
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        mediaRecorderRef.current = recorder;
        recorder.start(200);
      }

      const SpeechRec =
        (
          window as unknown as {
            SpeechRecognition?: new () => BrowserSpeechRecognition;
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }
        ).webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = "en-US";
          recognition.interimResults = true;
          recognition.continuous = true;

          recognition.onresult = (event) => {
            const parts: string[] = [];
            for (let i = 0; i < event.results.length; i++) {
              const t = event.results[i][0]?.transcript?.trim();
              if (t) parts.push(t);
            }
            const combined = parts.join(" ").trim();
            latestTranscriptRef.current = combined;
            setInterimTranscript(combined);
          };

          recognition.onerror = () => {
            // Keep MediaRecorder running if SpeechRecognition fails
          };
          recognition.onend = () => {
            // User controls stop
          };

          recognitionRef.current = recognition;
          recognition.start();
        } catch {
          // Ignore SpeechRecognition start errors
        }
      }

      setVoiceStatus("listening");
    } catch (err) {
      cleanupAudioHardware();
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        onNotice("Microphone permission denied in browser.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        onNotice("No microphone device found.");
      } else {
        onNotice("Could not access microphone.");
      }
      setVoiceStatus("idle");
    }
  }, [
    cleanupAudioHardware,
    finishVoiceCapture,
    onNotice,
    stopSpeaking,
    voiceStatus,
  ]);

  const stopVoiceSession = React.useCallback(() => {
    isStoppingRef.current = false;
    cleanupAudioHardware();
    stopSpeaking();
    setInterimTranscript("");
    setVoiceStatus("idle");
  }, [cleanupAudioHardware, stopSpeaking]);

  return {
    voiceStatus,
    setVoiceStatus,
    interimTranscript,
    recordingSeconds,
    activeStream,
    speakText,
    stopSpeaking,
    stopVoiceSession,
    toggleSpeak,
  };
}
