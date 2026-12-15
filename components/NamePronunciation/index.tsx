import React, { useCallback, useEffect, useRef } from "react";
import { useWebHaptics } from "web-haptics/react";
import {
  Bands,
  MATRIX_CSS_HEIGHT,
  MATRIX_CSS_WIDTH,
  MatrixMotion,
  MatrixPhase,
  VOICE_ENVELOPE,
  VoiceLevel,
  renderEmberMatrix,
  sampleAnalyserBands,
} from "./emberMatrix";

const AUDIO_SRC = "/audio/hemanth-soni.mp3";
// Delay showing the loading wave so fast cache/network fetches never flicker.
const LOADING_DELAY_MS = 120;
const ERROR_HOLD_MS = 2400;

type Clip = { data: ArrayBuffer; buffer: AudioBuffer | null };

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

// Older Safari only supports the callback form of decodeAudioData.
function decodeAudio(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const result = ctx.decodeAudioData(data, resolve, reject);
    if (result && typeof result.then === "function") result.then(resolve, reject);
  });
}

// Before the first tap there is no live AudioContext, so prefetched audio
// decodes ahead of time on a shared OfflineAudioContext.
let offlineDecoder: OfflineAudioContext | null = null;
function getDecoder(live: AudioContext | null): BaseAudioContext | null {
  if (live) return live;
  if (offlineDecoder) return offlineDecoder;
  const Ctor =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  try {
    offlineDecoder = Ctor ? new Ctor(1, 1, 44100) : null;
  } catch {
    offlineDecoder = null;
  }
  return offlineDecoder;
}

export default function NamePronunciation({ children }: { children: React.ReactNode }) {
  const { trigger } = useWebHaptics();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusRef = useRef<HTMLSpanElement | null>(null);

  // Canvas logical CSS dimensions (matched to whole device pixels).
  const canvasSizeRef = useRef({ width: MATRIX_CSS_WIDTH, height: MATRIX_CSS_HEIGHT });

  // Web Audio & <audio> fallback state.
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const elementRef = useRef<HTMLAudioElement | null>(null);
  const playbackModeRef = useRef<"none" | "analyser" | "element">("none");
  const clipRef = useRef<Clip | null>(null);
  const loadPromiseRef = useRef<Promise<Clip | null> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const playIdRef = useRef(0);
  const playStartedAtRef = useRef(0);

  // Timers for loading grace window and error auto-clear.
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animation state kept outside React so 60 fps painting never re-renders.
  const motionRef = useRef<MatrixMotion>(new MatrixMotion(0));
  const voiceLevelRef = useRef<VoiceLevel>(new VoiceLevel());
  const bandsRef = useRef<Bands>([0, 0, 0, 0]);
  const originRef = useRef(0);
  const lastFrameRef = useRef(0);
  const hoverRef = useRef(false);
  const focusRef = useRef(false);
  const darkRef = useRef(false);
  const reduceRef = useRef(false);
  const frameRef = useRef(0);
  const timeBufRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const freqBufRef = useRef<Float32Array<ArrayBuffer> | null>(null);

  const clearTimers = useCallback(() => {
    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }
    if (errorTimerRef.current) {
      clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }
  }, []);

  const announce = useCallback((text: string) => {
    if (statusRef.current) statusRef.current.textContent = text;
  }, []);

  const drawFrame = useCallback((now: number) => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    if (!originRef.current) originRef.current = now;
    const dtMs = lastFrameRef.current ? Math.min(50, Math.max(0, now - lastFrameRef.current)) : 16;
    lastFrameRef.current = now;

    const motion = motionRef.current;
    const reduce = reduceRef.current;

    if (motion.current === "speaking" && !reduce) {
      if (playbackModeRef.current === "analyser" && analyserRef.current && ctxRef.current) {
        const analyser = analyserRef.current;
        if (!timeBufRef.current || timeBufRef.current.length !== analyser.fftSize) {
          timeBufRef.current = new Float32Array(analyser.fftSize);
        }
        if (!freqBufRef.current || freqBufRef.current.length !== analyser.frequencyBinCount) {
          freqBufRef.current = new Float32Array(analyser.frequencyBinCount);
        }
        const sampled = sampleAnalyserBands(
          analyser,
          ctxRef.current.sampleRate,
          timeBufRef.current,
          freqBufRef.current,
          voiceLevelRef.current,
          dtMs / 1000
        );
        // Fast attack, smooth release for crisp organic ember response.
        const prev = bandsRef.current;
        bandsRef.current = [
          prev[0] + (sampled[0] - prev[0]) * (sampled[0] > prev[0] ? 0.6 : 0.25),
          prev[1] + (sampled[1] - prev[1]) * (sampled[1] > prev[1] ? 0.6 : 0.25),
          prev[2] + (sampled[2] - prev[2]) * (sampled[2] > prev[2] ? 0.6 : 0.25),
          prev[3] + (sampled[3] - prev[3]) * (sampled[3] > prev[3] ? 0.6 : 0.25),
        ];
      } else if (playbackModeRef.current === "element") {
        const elapsed = elementRef.current
          ? elementRef.current.currentTime
          : Math.max(0, (now - playStartedAtRef.current) / 1000);
        const idx = Math.min(VOICE_ENVELOPE.length - 1, Math.max(0, Math.floor(elapsed * 60)));
        bandsRef.current = VOICE_ENVELOPE[idx];
      }
    }

    renderEmberMatrix(
      g,
      motion,
      now,
      originRef.current,
      bandsRef.current,
      darkRef.current,
      reduce,
      canvasSizeRef.current.width,
      canvasSizeRef.current.height,
      canvas.width,
      canvas.height
    );
  }, []);

  const tick = useCallback(
    function step(now: number) {
      drawFrame(now);
      const motion = motionRef.current;
      const reduce = reduceRef.current;
      const settled = motion.isSettled(now, reduce);
      if (settled && (reduce || motion.current === "idle")) {
        frameRef.current = 0;
        lastFrameRef.current = 0;
        return;
      }
      frameRef.current = requestAnimationFrame(step);
    },
    [drawFrame]
  );

  const wake = useCallback(() => {
    if (frameRef.current) return;
    lastFrameRef.current = performance.now();
    frameRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const setPhase = useCallback(
    (next: MatrixPhase) => {
      const now = performance.now();
      motionRef.current.set(next, now);
      const button = buttonRef.current;
      if (button) {
        if (next === "idle") delete button.dataset.phase;
        else button.dataset.phase = next;
      }
      wake();
    },
    [wake]
  );

  const restPhase = useCallback((): MatrixPhase => {
    return hoverRef.current || focusRef.current ? "hover" : "idle";
  }, []);

  const stopPlayback = useCallback(() => {
    playbackModeRef.current = "none";
    if (sourceRef.current) {
      sourceRef.current.onended = null;
      try {
        sourceRef.current.stop();
      } catch {}
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (elementRef.current) {
      elementRef.current.onended = elementRef.current.onerror = null;
      elementRef.current.pause();
      if (elementRef.current.src.startsWith("blob:")) {
        URL.revokeObjectURL(elementRef.current.src);
      }
      elementRef.current = null;
    }
  }, []);

  const fetchClip = useCallback((): Promise<Clip | null> => {
    if (clipRef.current) return Promise.resolve(clipRef.current);
    if (loadPromiseRef.current) return loadPromiseRef.current;

    const controller = new AbortController();
    abortRef.current = controller;
    const promise = (async (): Promise<Clip | null> => {
      try {
        const response = await fetch(AUDIO_SRC, {
          cache: "force-cache",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Audio request failed: ${response.status}`);
        const data = await response.arrayBuffer();
        let buffer: AudioBuffer | null = null;
        const decoder = getDecoder(ctxRef.current);
        if (decoder) {
          try {
            // decodeAudioData detaches its input; keep original bytes for <audio> fallback.
            buffer = await decodeAudio(decoder, data.slice(0));
          } catch {}
        }
        const clip: Clip = { data, buffer };
        clipRef.current = clip;
        return clip;
      } catch {
        return null;
      } finally {
        if (loadPromiseRef.current === promise) loadPromiseRef.current = null;
        if (abortRef.current === controller) abortRef.current = null;
      }
    })();

    loadPromiseRef.current = promise;
    return promise;
  }, []);

  const prefetch = useCallback(() => {
    if (!clipRef.current && !loadPromiseRef.current) {
      void fetchClip();
    }
  }, [fetchClip]);

  const finishPlayback = useCallback(
    (id: number) => {
      if (id !== playIdRef.current) return;
      clearTimers();
      stopPlayback();
      announce("");
      setPhase(restPhase());
    },
    [announce, clearTimers, restPhase, setPhase, stopPlayback]
  );

  const showError = useCallback(
    (id: number) => {
      if (id !== playIdRef.current) return;
      clearTimers();
      stopPlayback();
      announce("Could not play pronunciation audio.");
      setPhase("error");
      errorTimerRef.current = setTimeout(() => {
        errorTimerRef.current = null;
        if (id !== playIdRef.current) return;
        announce("");
        setPhase(restPhase());
      }, ERROR_HOLD_MS);
    },
    [announce, clearTimers, restPhase, setPhase, stopPlayback]
  );

  const playElement = useCallback(
    (clip: Clip, id: number) => {
      voiceLevelRef.current.reset();
      bandsRef.current = [0, 0, 0, 0];
      const url = URL.createObjectURL(new Blob([clip.data], { type: "audio/mpeg" }));
      const audio = new Audio(url);
      elementRef.current = audio;
      playbackModeRef.current = "element";
      playStartedAtRef.current = performance.now();
      audio.onended = () => finishPlayback(id);
      audio.onerror = () => showError(id);
      setPhase("speaking");
      audio.play().catch(() => showError(id));
    },
    [finishPlayback, setPhase, showError]
  );

  const startClip = useCallback(
    async (clip: Clip, id: number, resumed: Promise<void> | null) => {
      if (id !== playIdRef.current) return;
      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }

      const ctx = ctxRef.current;
      const analyser = analyserRef.current;
      if (!ctx || !analyser) {
        playElement(clip, id);
        return;
      }

      let buffer = clip.buffer;
      if (!buffer) {
        try {
          buffer = await decodeAudio(ctx, clip.data.slice(0));
          clip.buffer = buffer;
        } catch {
          if (id === playIdRef.current) playElement(clip, id);
          return;
        }
        if (id !== playIdRef.current) return;
      }

      voiceLevelRef.current.reset();
      bandsRef.current = [0, 0, 0, 0];
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(analyser);
      source.onended = () => finishPlayback(id);
      sourceRef.current = source;
      playbackModeRef.current = "analyser";
      playStartedAtRef.current = performance.now();
      source.start();
      setPhase("speaking");

      if (ctx.state === "running" || !resumed) return;
      await Promise.race([resumed, new Promise<void>((resolve) => setTimeout(resolve, 1000))]);
      if (id !== playIdRef.current || (ctx.state as AudioContextState) === "running") return;
      // Context stayed locked: fall back cleanly to <audio> with the fitted envelope.
      stopPlayback();
      playElement(clip, id);
    },
    [finishPlayback, playElement, setPhase, stopPlayback]
  );

  const ensureContext = useCallback(() => {
    const Ctor = getAudioContextCtor();
    if (ctxRef.current || !Ctor) return;
    try {
      const ctx = new Ctor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.45;
      analyser.connect(ctx.destination);
      ctxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {}
  }, []);

  const play = useCallback(() => {
    trigger();
    clearTimers();
    stopPlayback();
    announce("");
    const id = ++playIdRef.current;

    ensureContext();
    const ctx = ctxRef.current;
    const resumed = ctx && ctx.state !== "running" ? ctx.resume().catch(() => {}) : null;

    if (clipRef.current) {
      void startClip(clipRef.current, id, resumed);
      return;
    }

    loadingTimerRef.current = setTimeout(() => {
      loadingTimerRef.current = null;
      if (id === playIdRef.current) setPhase("loading");
    }, LOADING_DELAY_MS);

    void fetchClip().then((clip) => {
      if (id !== playIdRef.current) return;
      if (clip) void startClip(clip, id, resumed);
      else showError(id);
    });
  }, [announce, clearTimers, ensureContext, fetchClip, setPhase, showError, startClip, stopPlayback, trigger]);

  const onPointerEnter = useCallback(
    (event: React.PointerEvent) => {
      prefetch();
      if (event.pointerType === "touch") return;
      hoverRef.current = true;
      if (motionRef.current.current === "idle") setPhase("hover");
    },
    [prefetch, setPhase]
  );

  const onPointerLeave = useCallback(() => {
    hoverRef.current = false;
    buttonRef.current?.classList.remove("pressed");
    if (motionRef.current.current === "hover" && !focusRef.current) setPhase("idle");
  }, [setPhase]);

  const onPointerDown = useCallback(() => {
    buttonRef.current?.classList.add("pressed");
    ensureContext();
    prefetch();
  }, [ensureContext, prefetch]);

  const onPointerUp = useCallback(() => {
    buttonRef.current?.classList.remove("pressed");
  }, []);

  const onFocus = useCallback(() => {
    prefetch();
    // Only treat keyboard focus as active hover; mouse clicks also focus buttons.
    const isKeyboardFocus = !!buttonRef.current?.matches(":focus-visible");
    focusRef.current = isKeyboardFocus;
    if (isKeyboardFocus && motionRef.current.current === "idle") setPhase("hover");
  }, [prefetch, setPhase]);

  const onBlur = useCallback(() => {
    focusRef.current = false;
    if (motionRef.current.current === "hover" && !hoverRef.current) setPhase("idle");
  }, [setPhase]);

  // Size the canvas backing store to whole device pixels at any DPR or zoom.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let media: MediaQueryList | null = null;
    const resize = (width: number, height: number) => {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      drawFrame(performance.now());
    };
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(([entry]) => {
        const box = entry?.devicePixelContentBoxSize?.[0];
        if (box) resize(box.inlineSize, box.blockSize);
      });
      try {
        observer.observe(canvas, { box: "device-pixel-content-box" });
      } catch {
        observer.disconnect();
        observer = null;
      }
    }
    const fit = () => {
      const zoom = (canvas as unknown as { currentCSSZoom?: number }).currentCSSZoom || 1;
      const scale = window.devicePixelRatio * zoom;
      const deviceW = Math.round(MATRIX_CSS_WIDTH * scale);
      const deviceH = Math.round(MATRIX_CSS_HEIGHT * scale);
      const cssW = deviceW / scale;
      const cssH = deviceH / scale;
      canvasSizeRef.current = { width: cssW, height: cssH };
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      if (observer) drawFrame(performance.now());
      else resize(deviceW, deviceH);

      media?.removeEventListener("change", fit);
      media = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`) || null;
      media?.addEventListener("change", fit);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      media?.removeEventListener("change", fit);
      observer?.disconnect();
    };
  }, [drawFrame]);

  // Track system dark mode and reduced motion preference.
  useEffect(() => {
    const darkQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    const reduceQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => {
      darkRef.current = !!darkQuery?.matches;
      reduceRef.current = !!reduceQuery?.matches;
      drawFrame(performance.now());
      wake();
    };
    update();
    darkQuery?.addEventListener("change", update);
    reduceQuery?.addEventListener("change", update);
    return () => {
      darkQuery?.removeEventListener("change", update);
      reduceQuery?.removeEventListener("change", update);
    };
  }, [drawFrame, wake]);

  // Warm the audio clip once the page is idle so the first tap plays at 0 ms.
  useEffect(() => {
    let idle = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(prefetch, { timeout: 4000 });
      else timer = setTimeout(prefetch, 1500);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      if (idle) window.cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  }, [prefetch]);

  // Full cleanup on unmount.
  useEffect(() => {
    const playId = playIdRef;
    return () => {
      playId.current++;
      clearTimers();
      stopPlayback();
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      abortRef.current?.abort();
      abortRef.current = null;
      loadPromiseRef.current = null;
      ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
      analyserRef.current = null;
    };
  }, [clearTimers, stopPlayback]);

  return (
    <span className="inline-flex items-center gap-1.5">
      {children}
      <button
        ref={buttonRef}
        type="button"
        onClick={play}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onFocus={onFocus}
        onBlur={onBlur}
        className="np"
        aria-label="Play name pronunciation"
        title="Hear how it's pronounced"
      >
        <canvas
          ref={canvasRef}
          className="matrix"
          width={MATRIX_CSS_WIDTH}
          height={MATRIX_CSS_HEIGHT}
          aria-hidden="true"
        />
      </button>
      <span ref={statusRef} className="sr-only" aria-live="polite" />
      <style jsx>{`
        .np {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: ${MATRIX_CSS_WIDTH}px;
          height: 28px;
          /* 28px vertical tap target without growing the heading line box. */
          margin: -2px 0;
          padding: 0;
          border: 0;
          background: none;
          cursor: pointer;
          outline: none;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
          transition: transform 85ms ease-out;
        }
        .np.pressed {
          transform: scale(0.94);
        }
        .matrix {
          display: block;
          width: ${MATRIX_CSS_WIDTH}px;
          height: ${MATRIX_CSS_HEIGHT}px;
          pointer-events: none;
        }
        @media (prefers-reduced-motion: reduce) {
          .np {
            transition: none;
          }
          .np.pressed {
            transform: none;
          }
        }
      `}</style>
    </span>
  );
}
