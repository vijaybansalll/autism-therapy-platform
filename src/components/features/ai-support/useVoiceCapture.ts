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

const SPEECH_FINAL_SILENCE_MS = 850;
const SPEECH_INTERIM_SILENCE_MS = 1250;
const VAD_SILENCE_MS = 1350;
const VAD_RMS_THRESHOLD = 0.032;

export function useVoiceCapture(options: {
  onTranscriptReady: (transcript: string) => Promise<void>;
  onNotice: (message: string | null) => void;
}) {
  const onTranscriptReadyRef = React.useRef(options.onTranscriptReady);
  const onNoticeRef = React.useRef(options.onNotice);
  onTranscriptReadyRef.current = options.onTranscriptReady;
  onNoticeRef.current = options.onNotice;

  const [liveSessionActive, setLiveSessionActive] = React.useState(false);
  const [voiceStatus, setVoiceStatus] = React.useState<VoiceStatus>("idle");
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const [activeStream, setActiveStream] = React.useState<MediaStream | null>(null);

  const liveSessionActiveRef = React.useRef(false);
  const voiceStatusRef = React.useRef<VoiceStatus>("idle");
  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const recognitionInstanceIdRef = React.useRef(0);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<BlobPart[]>([]);
  const latestTranscriptRef = React.useRef("");
  const silenceTimerRef = React.useRef<number | null>(null);
  const isCommittingTurnRef = React.useRef(false);
  const vadCleanupRef = React.useRef<(() => void) | null>(null);

  const updateVoiceStatus = React.useCallback((next: VoiceStatus) => {
    voiceStatusRef.current = next;
    setVoiceStatus(next);
  }, []);

  const clearSilenceTimer = React.useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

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

  const stopListeningTurnOnly = React.useCallback(() => {
    clearSilenceTimer();
    recognitionInstanceIdRef.current += 1;

    vadCleanupRef.current?.();
    vadCleanupRef.current = null;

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
    mediaRecorderRef.current = null;
  }, [clearSilenceTimer]);

  const cleanupAudioHardware = React.useCallback(() => {
    stopListeningTurnOnly();
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setActiveStream(null);
    latestTranscriptRef.current = "";
    audioChunksRef.current = [];
  }, [stopListeningTurnOnly]);

  React.useEffect(() => {
    return () => {
      liveSessionActiveRef.current = false;
      cleanupAudioHardware();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupAudioHardware]);

  const beginListeningTurnRef = React.useRef<() => Promise<void>>(
    async () => undefined
  );

  const commitListeningTurn = React.useCallback(async () => {
    if (isCommittingTurnRef.current) return;
    isCommittingTurnRef.current = true;
    clearSilenceTimer();

    const spokenFromSpeechApi = latestTranscriptRef.current.trim();
    const recorder = mediaRecorderRef.current;

    recognitionInstanceIdRef.current += 1;
    vadCleanupRef.current?.();
    vadCleanupRef.current = null;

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
        }, 700);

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
    mediaRecorderRef.current = null;
    latestTranscriptRef.current = "";
    setInterimTranscript("");

    if (!liveSessionActiveRef.current) {
      cleanupAudioHardware();
      updateVoiceStatus("idle");
      isCommittingTurnRef.current = false;
      return;
    }

    if (spokenFromSpeechApi) {
      updateVoiceStatus("thinking");
      try {
        await onTranscriptReadyRef.current(spokenFromSpeechApi);
      } finally {
        isCommittingTurnRef.current = false;
      }
      return;
    }

    if (audioBlob && audioBlob.size > 400) {
      updateVoiceStatus("thinking");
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

        if (data.transcribed && data.transcript?.trim()) {
          await onTranscriptReadyRef.current(data.transcript.trim());
          isCommittingTurnRef.current = false;
          return;
        }

        if (data.reason === "no-api-key") {
          onNoticeRef.current(
            "Speech recognition unavailable in this browser. Type your message or switch to Chrome/Edge."
          );
          liveSessionActiveRef.current = false;
          setLiveSessionActive(false);
          cleanupAudioHardware();
          updateVoiceStatus("idle");
          isCommittingTurnRef.current = false;
          return;
        }
      } catch {
        // Silently resume listening if live session is active
      }
    }

    isCommittingTurnRef.current = false;
    if (liveSessionActiveRef.current) {
      await beginListeningTurnRef.current();
    } else {
      cleanupAudioHardware();
      updateVoiceStatus("idle");
    }
  }, [cleanupAudioHardware, clearSilenceTimer, updateVoiceStatus]);

  const startVadSilenceMonitor = React.useCallback(
    (stream: MediaStream) => {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      let ctx: AudioContext | null = null;
      let rafId = 0;
      let hasSpoken = false;

      try {
        ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        const samples = new Float32Array(analyser.fftSize);

        const tick = () => {
          if (!liveSessionActiveRef.current || voiceStatusRef.current !== "listening") {
            return;
          }
          analyser.getFloatTimeDomainData(samples);
          let sumSq = 0;
          for (let i = 0; i < samples.length; i++) {
            sumSq += samples[i] * samples[i];
          }
          const rms = Math.sqrt(sumSq / samples.length);

          if (rms > VAD_RMS_THRESHOLD) {
            hasSpoken = true;
            clearSilenceTimer();
            silenceTimerRef.current = window.setTimeout(() => {
              if (
                liveSessionActiveRef.current &&
                voiceStatusRef.current === "listening" &&
                hasSpoken
              ) {
                void commitListeningTurn();
              }
            }, VAD_SILENCE_MS);
          }

          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      } catch {
        // ignore AudioContext fallback errors
      }

      vadCleanupRef.current = () => {
        window.cancelAnimationFrame(rafId);
        ctx?.close().catch(() => undefined);
      };
    },
    [clearSilenceTimer, commitListeningTurn]
  );

  const startSpeechRecognition = React.useCallback(
    (stream: MediaStream): boolean => {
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

      if (!SpeechRec) return false;

      try {
        const instanceId = ++recognitionInstanceIdRef.current;
        const recognition = new SpeechRec();
        recognition.lang = "en-US";
        recognition.interimResults = true;
        recognition.continuous = true;

        recognition.onresult = (event) => {
          if (instanceId !== recognitionInstanceIdRef.current) return;
          if (!liveSessionActiveRef.current || voiceStatusRef.current !== "listening") {
            return;
          }

          const parts: string[] = [];
          let latestFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            const t = res[0]?.transcript?.trim();
            if (t) parts.push(t);
            latestFinal = res.isFinal;
          }
          const combined = parts.join(" ").trim();
          latestTranscriptRef.current = combined;
          setInterimTranscript(combined);

          if (combined) {
            clearSilenceTimer();
            silenceTimerRef.current = window.setTimeout(
              () => {
                if (
                  instanceId === recognitionInstanceIdRef.current &&
                  liveSessionActiveRef.current &&
                  voiceStatusRef.current === "listening"
                ) {
                  void commitListeningTurn();
                }
              },
              latestFinal ? SPEECH_FINAL_SILENCE_MS : SPEECH_INTERIM_SILENCE_MS
            );
          }
        };

        recognition.onerror = () => {
          if (instanceId !== recognitionInstanceIdRef.current) return;
          // Keep MediaRecorder + VAD fallback active if SpeechRecognition errors
          if (!vadCleanupRef.current && liveSessionActiveRef.current) {
            startVadSilenceMonitor(stream);
          }
        };

        recognition.onend = () => {
          if (instanceId !== recognitionInstanceIdRef.current) return;
          if (
            !liveSessionActiveRef.current ||
            voiceStatusRef.current !== "listening" ||
            isCommittingTurnRef.current
          ) {
            return;
          }

          if (latestTranscriptRef.current.trim()) {
            void commitListeningTurn();
          } else {
            // Browser ended silent recognition window; seamlessly keep live session listening
            try {
              recognition.start();
            } catch {
              // ignore restart race
            }
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        return true;
      } catch {
        return false;
      }
    },
    [clearSilenceTimer, commitListeningTurn, startVadSilenceMonitor]
  );

  const beginListeningTurn = React.useCallback(async () => {
    if (!liveSessionActiveRef.current) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      onNoticeRef.current("Microphone API unavailable in this browser.");
      liveSessionActiveRef.current = false;
      setLiveSessionActive(false);
      updateVoiceStatus("idle");
      return;
    }

    stopListeningTurnOnly();
    latestTranscriptRef.current = "";
    setInterimTranscript("");
    audioChunksRef.current = [];
    isCommittingTurnRef.current = false;

    try {
      const hasLiveTrack =
        mediaStreamRef.current
          ?.getAudioTracks()
          .some((t) => t.readyState === "live") ?? false;

      const stream = hasLiveTrack
        ? mediaStreamRef.current!
        : await navigator.mediaDevices.getUserMedia({ audio: true });

      if (!liveSessionActiveRef.current) {
        if (!hasLiveTrack) {
          stream.getTracks().forEach((t) => t.stop());
        }
        return;
      }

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

      updateVoiceStatus("listening");

      const speechStarted = startSpeechRecognition(stream);
      if (!speechStarted) {
        startVadSilenceMonitor(stream);
      }
    } catch (err) {
      liveSessionActiveRef.current = false;
      setLiveSessionActive(false);
      cleanupAudioHardware();
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        onNoticeRef.current("Microphone permission denied in browser.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        onNoticeRef.current("No microphone device found.");
      } else {
        onNoticeRef.current("Could not access microphone.");
      }
      updateVoiceStatus("idle");
    }
  }, [
    cleanupAudioHardware,
    startSpeechRecognition,
    startVadSilenceMonitor,
    stopListeningTurnOnly,
    updateVoiceStatus,
  ]);

  beginListeningTurnRef.current = beginListeningTurn;

  const speakText = React.useCallback(
    (text: string) => {
      // Pause active mic recognition while bot speaks so TTS doesn't trigger self-replies
      stopListeningTurnOnly();

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (liveSessionActiveRef.current) {
          void beginListeningTurnRef.current();
        } else {
          updateVoiceStatus("idle");
        }
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;

      const finishSpeakingTurn = () => {
        if (liveSessionActiveRef.current) {
          void beginListeningTurnRef.current();
        } else {
          updateVoiceStatus("idle");
        }
      };

      utterance.onstart = () => updateVoiceStatus("speaking");
      utterance.onend = finishSpeakingTurn;
      utterance.onerror = finishSpeakingTurn;

      updateVoiceStatus("speaking");
      window.speechSynthesis.speak(utterance);
    },
    [stopListeningTurnOnly, updateVoiceStatus]
  );

  const stopSpeaking = React.useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (liveSessionActiveRef.current) {
      void beginListeningTurnRef.current();
    } else {
      updateVoiceStatus("idle");
    }
  }, [updateVoiceStatus]);

  const stopVoiceSession = React.useCallback(() => {
    liveSessionActiveRef.current = false;
    setLiveSessionActive(false);
    isCommittingTurnRef.current = false;
    cleanupAudioHardware();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setInterimTranscript("");
    updateVoiceStatus("idle");
  }, [cleanupAudioHardware, updateVoiceStatus]);

  const toggleSpeak = React.useCallback(async () => {
    // If bot is speaking during an active live session, tapping interrupts and resumes listening
    if (voiceStatusRef.current === "speaking") {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (liveSessionActiveRef.current) {
        await beginListeningTurnRef.current();
      } else {
        updateVoiceStatus("idle");
      }
      return;
    }

    // Toggle the continuous hands-free live session on or off
    if (liveSessionActiveRef.current) {
      stopVoiceSession();
      return;
    }

    onNoticeRef.current(null);
    liveSessionActiveRef.current = true;
    setLiveSessionActive(true);
    await beginListeningTurnRef.current();
  }, [stopVoiceSession, updateVoiceStatus]);

  return {
    liveSessionActive,
    voiceStatus,
    setVoiceStatus: updateVoiceStatus,
    interimTranscript,
    recordingSeconds,
    activeStream,
    speakText,
    stopSpeaking,
    stopVoiceSession,
    toggleSpeak,
  };
}
