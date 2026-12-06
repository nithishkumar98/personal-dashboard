// Haptics + click sound for the mobile dock. Both strengths (0–100) are stored on this device.
const KEY = { sound: "ld-sound", haptics: "ld-haptics" } as const;
export type FeelKind = keyof typeof KEY;
const DEFAULT = { sound: 60, haptics: 70 };

export const getFeel = (k: FeelKind): number => {
  try { const v = localStorage.getItem(KEY[k]); if (v !== null) return Math.min(100, Math.max(0, Number(v) || 0)); } catch { /* storage may be blocked */ }
  return DEFAULT[k];
};
export const setFeel = (k: FeelKind, v: number) => { try { localStorage.setItem(KEY[k], String(Math.round(v))); } catch { /* ignore */ } };

/** Vibrate; the strength slider scales how long each pulse lasts. Browsers without vibration (iPhone) ignore it. */
export const buzz = (ms: number | number[] = 8) => {
  const s = getFeel("haptics") / 100; if (s <= 0) return;
  try {
    const f = (n: number) => Math.max(2, Math.round(n * (0.4 + s * 1.4)));
    navigator.vibrate?.(Array.isArray(ms) ? ms.map(f) : f(ms));
  } catch { /* not supported */ }
};

// A short mechanical "tick", synthesised so no audio file is needed. Browsers only allow it after a touch.
let ac: AudioContext | null = null;
export const unlockAudio = () => {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ac = ac ?? new C();
    if (ac.state === "suspended") void ac.resume();
    return ac;
  } catch { return null; }
};
export const click = (strong = false) => {
  const vol = getFeel("sound") / 100; if (vol <= 0) return;
  const a = unlockAudio(); if (!a) return;
  const t = a.currentTime;
  const mk = (type: OscillatorType, f0: number, f1: number, dur: number, v: number) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(Math.max(0.0002, v * vol * 1.6), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.01);
  };
  mk("square", strong ? 1500 : 2100, 700, 0.022, strong ? 0.07 : 0.045); // the click
  mk("sine", strong ? 190 : 260, 90, strong ? 0.07 : 0.045, strong ? 0.2 : 0.12); // the thump behind it
};
export const tick = () => { buzz(6); click(false); };
