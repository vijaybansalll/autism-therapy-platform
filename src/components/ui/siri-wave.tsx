"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import type { VoiceStatus } from "@/components/features/ai-support/useVoiceCapture";
import { cn } from "@/shared/utils/cn";

export interface SiriWaveProps {
  size?: number;
  status?: VoiceStatus;
  mediaStream?: MediaStream | null;
  className?: string;
}

const VERTEX_SHADER_SOURCE = `
attribute vec2 aPos;
void main(){
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Transparent, zero-black siriWaveCore GLSL shader (GLSL ES 1.00 safe: no pow() on <= 0)
const WAVE_FRAGMENT_SHADER_SOURCE = `
precision highp float;
uniform vec2 iResolution;
uniform float iTime;
uniform float uSpeaking;
const float PI = 3.14159265359;
const float AMPLITUDE   = 0.34;
const float FREQ        = 1.15;
const float ABER_FREQ   = 1.02;
const float SPEED       = 2.15;
const float WAVE_SCALE  = 0.72;
const float ABERRATION  = 2.75;
const float THICKNESS   = 3.1;
const float INTENSITY   = 2.1;
const float FALLOFF     = 1.65;
const float EDGE_MASK   = 0.42;
const float EDGE_INSET  = 0.0;
const float BAND_FILL   = 26000.0;
const float BAND_THICK  = 0.085;
const float SOFTNESS    = 2.7;
const float LOW_AMP     = 5.8;
const float LOW_INT     = 1.4;
const float MID_ABER    = 0.75;
const float MID_ABAMP   = 0.045;
const float HIGH_ABER   = 0.45;
const float HIGH_ABAMP  = 0.055;
const float MID_SOFT    = 0.4;
const float RESOLVED    = 1.0;
const float UNRES_SCALE = 0.14;

vec3 spectral4(int s){
    float x = float(s);
    return clamp(vec3(abs(x-3.0)-1.0, 2.0-abs(x-2.0), 2.0-abs(x-4.0)), 0.0, 1.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord){
    vec2 R = max(iResolution.xy, vec2(1.0));
    float aspect = R.x / R.y;
    vec2 p = (fragCoord + 0.5) * 2.0 / R - 1.0;
    p.x *= aspect;
    float yScreen = p.y;
    p /= max(WAVE_SCALE, 0.1);

    float t   = iTime;
    float low  = clamp(0.45 + 0.45*sin(t*0.8)*sin(t*0.37+1.0), 0.0, 1.0);
    float mid  = clamp(0.40 + 0.40*sin(t*1.7+2.0)*sin(t*0.53), 0.0, 1.0);
    float high = clamp(0.30 + 0.30*sin(t*2.9+4.0)*sin(t*0.71+2.0), 0.0, 1.0);

    // Silky-smooth multi-harmonic shimmer when user or AI bot is speaking
    float shimmerA = 0.55 * sin(t * 5.2) + 0.45 * sin(t * 8.4 + 1.2);
    float shimmerB = 0.60 * cos(t * 6.4 + 0.6) + 0.40 * sin(t * 10.2);
    float speakFlicker = 1.0 + uSpeaking * (0.11 * shimmerA);
    float glowFlicker  = 1.0 + uSpeaking * (0.13 * shimmerB);

    float res   = clamp(RESOLVED, 0.0, 1.0);
    float drift = mod(t, 20.0*PI) * SPEED;

    float xN  = p.x / max(aspect, 1.0);
    float env = cos(PI*0.5 * min(abs(0.9*xN), 1.0));
    env *= env;

    float A1    = (AMPLITUDE + 0.01*low*LOW_AMP + uSpeaking*0.05) * speakFlicker;
    float A2    = A1 + mid*MID_ABAMP + high*HIGH_ABAMP;
    float AB    = (ABERRATION + mid*MID_ABER + high*HIGH_ABER) * res * (1.0 + uSpeaking * 0.08 * shimmerB);
    float th    = mix(0.1, 0.01*THICKNESS, res);
    float inten = mix(0.1, 0.01*(INTENSITY + low*LOW_INT), res) * glowFlicker;
    float soft  = 0.01*res*max(0.0, SOFTNESS + mid*MID_SOFT);

    float dUnres = max(length(p) - mix(0.14, UNRES_SCALE, res), 0.0);
    float harmonic = 0.14 * sin(p.x * 2.25 - drift * 1.32);
    float yMain = A1 * env * res * (sin(p.x*FREQ + drift) + harmonic);

    float bandFillTh = max(BAND_THICK, 1e-4);
    float bandAmt    = 1e-4 * BAND_FILL * inten;
    vec3 num = vec3(0.0), den = vec3(0.0);
    for(int s = 0; s < 4; s++){
        vec3 hue = mix(vec3(1.0), spectral4(s), res);
        den += hue;
        float ab = mix(-AB, AB, float(s)/3.0);
        float yL = A2 * env * res * (sin(p.x*ABER_FREQ + drift + ab) + harmonic * 0.85);
        float d   = mix(dUnres, abs(p.y - yL), res);
        float lor = mix(1.0/(1.0 + (0.02*d)*(0.02*d)), 1.0, res);
        float line = inten / (sqrt(d*d + soft*soft) + th);
        float lo = min(yMain, yL), hi = max(yMain, yL);
        float dBand = max(0.0, max(p.y - hi, lo - p.y));
        float band  = bandAmt / (dBand + bandFillTh);
        num += hue * lor * (line + band);
    }
    vec3 col = num / max(den, vec3(1e-4));

    float dM    = mix(dUnres, abs(p.y - yMain), res);
    float lorM  = mix(1.0/(1.0 + (0.02*dM)*(0.02*dM)), 1.0, res);
    float boost = (1.0 - res) * (14.0*low + 4.0);
    col += 0.5 * inten * (lorM + boost) / (sqrt(dM*dM + soft*soft) + th);

    col = pow(max(col, vec3(1e-5)), vec3(1.45));
    float emT = clamp((abs(yScreen) - 1.0 + EDGE_INSET) / (-max(EDGE_MASK, 1e-4)), 0.0, 1.0);
    float em  = emT*emT*(3.0 - 2.0*emT);
    float gx  = xN * FALLOFF;
    float gauss = exp(-(gx * gx));
    col *= mix(1.0, em*gauss, res);
    col *= res;

    // Normalize RGB hue so outer halo has pure chromatic tint with zero dark/black fringe
    float peak = max(col.r, max(col.g, col.b));
    float alpha = smoothstep(0.015, 0.92, pow(max(peak, 1e-5), 0.78) * 1.18);
    vec3 pureHue = col / max(peak, 1e-4);
    float whiteCore = smoothstep(0.55, 1.35, min(col.r, min(col.g, col.b)));
    vec3 siriPalette = mix(pureHue, vec3(0.35, 0.42, 0.98), 0.25 + 0.45 * whiteCore);
    vec3 cleanCol = clamp(max(siriPalette, vec3(0.26, 0.34, 0.86)), 0.0, 1.0);

    fragColor = vec4(cleanCol * alpha, alpha);
}
void main(){ mainImage(gl_FragColor, gl_FragCoord.xy); }
`;

const RENDER_SCALE = 0.9;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Transparent, zero-black raw-WebGL Siri Wave shader (`siriWaveCore`)
 * with smooth harmonic shimmer while the user or AI is speaking.
 */
export function SiriWave({
  size,
  status = "idle",
  mediaStream = null,
  className,
}: SiriWaveProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const micLevelRef = React.useRef(0);
  const statusRef = React.useRef<VoiceStatus>(status);
  statusRef.current = status;

  const [webglUnsupported, setWebglUnsupported] = React.useState(false);

  // Sample microphone level when actively listening so shader tempo and shimmer respond smoothly
  React.useEffect(() => {
    if (status !== "listening" || !mediaStream || typeof window === "undefined") {
      micLevelRef.current = 0;
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    let rafId = 0;

    try {
      ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;
      const source = ctx.createMediaStreamSource(mediaStream);
      source.connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        const limit = Math.min(bins.length, 16);
        for (let i = 1; i < limit; i++) {
          sum += bins[i];
        }
        const avg = sum / Math.max(1, (limit - 1) * 255);
        micLevelRef.current = Math.min(1, avg * 2.1);
        rafId = window.requestAnimationFrame(sample);
      };
      rafId = window.requestAnimationFrame(sample);
    } catch {
      micLevelRef.current = 0;
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      micLevelRef.current = 0;
      ctx?.close().catch(() => undefined);
    };
  }, [status, mediaStream]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setWebglUnsupported(true);
      return;
    }

    setWebglUnsupported(false);

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, WAVE_FRAGMENT_SHADER_SOURCE);

    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      setWebglUnsupported(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setWebglUnsupported(true);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setWebglUnsupported(true);
      return;
    }

    gl.useProgram(program);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, "aPos");
    if (aPos !== -1) {
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    }

    const uResolution = gl.getUniformLocation(program, "iResolution");
    const uTime = gl.getUniformLocation(program, "iTime");
    const uSpeaking = gl.getUniformLocation(program, "uSpeaking");

    const syncViewport = (): boolean => {
      const cssW = size ?? (canvas.clientWidth || canvas.parentElement?.clientWidth || 0);
      const cssH = size ?? (canvas.clientHeight || canvas.parentElement?.clientHeight || 0);
      if (cssW <= 0 || cssH <= 0) return false;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = dpr * RENDER_SCALE;
      const targetW = Math.max(2, Math.round(cssW * scale));
      const targetH = Math.max(2, Math.round(cssH * scale));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      return true;
    };

    syncViewport();

    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncViewport) : null;
    if (ro) {
      ro.observe(canvas);
      if (canvas.parentElement) ro.observe(canvas.parentElement);
    }
    window.addEventListener("resize", syncViewport);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    let rafId = 0;
    let lastNow = performance.now();
    let elapsedTime = 1.4;
    let speakingMix = 0;
    let speedMix = 0.72;
    let disposed = false;

    const renderFrame = (now: number) => {
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      const activeStatus = statusRef.current;
      const targetSpeed =
        activeStatus === "speaking"
          ? 1.28
          : activeStatus === "listening"
            ? 1.12 + micLevelRef.current * 0.65
            : activeStatus === "thinking"
              ? 1.02
              : 0.72;

      const targetSpeaking =
        activeStatus === "listening"
          ? Math.min(1.25, 0.85 + micLevelRef.current * 0.5)
          : activeStatus === "speaking"
            ? 1.0
            : activeStatus === "thinking"
              ? 0.2
              : 0.0;

      const smoothStep = 1 - Math.exp(-dt * 5.5);
      speedMix += (targetSpeed - speedMix) * smoothStep;
      speakingMix += (targetSpeaking - speakingMix) * smoothStep;

      if (!prefersReducedMotion) {
        elapsedTime += dt * speedMix;
      }

      if (syncViewport()) {
        gl.clearColor(0.0, 0.0, 0.0, 0.0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (uResolution) {
          gl.uniform2f(uResolution, canvas.width, canvas.height);
        }
        if (uTime) {
          gl.uniform1f(uTime, elapsedTime);
        }
        if (uSpeaking) {
          gl.uniform1f(uSpeaking, prefersReducedMotion ? 0.0 : speakingMix);
        }

        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(lastNow);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", syncViewport);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      if (buffer) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [size, prefersReducedMotion]);

  return (
    <div
      style={size ? { width: size, height: size } : undefined}
      className={cn(
        "relative flex w-full items-center justify-center overflow-hidden bg-transparent",
        className
      )}
    >
      {webglUnsupported ? (
        <div
          aria-label={`Voice visualization (${status})`}
          className="flex h-full w-full items-center justify-center bg-transparent"
        >
          <span
            className={cn(
              "h-2.5 w-32 rounded-full bg-gradient-to-r from-sky-400 via-indigo-500 to-rose-400 opacity-85 blur-[1px] transition-transform duration-300",
              (status === "listening" || status === "speaking") &&
                "animate-pulse scale-105"
            )}
          />
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={`Live Siri wave visualization (${status})`}
          className="block h-full w-full bg-transparent"
        />
      )}
    </div>
  );
}
