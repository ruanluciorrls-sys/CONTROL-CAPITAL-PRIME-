import { useState, useSyncExternalStore } from "react";
import { PRIME_REDUCED_MOTION } from "@/lib/primeMotion";

const storageKey = "prime-ambient-mode";
type AmbientMode = "system" | "on" | "off";

function readMode(): AmbientMode {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "on" || saved === "off") return saved;
    if (localStorage.getItem("prime-ambient-pause") === "1") return "off";
  } catch {
    // The current session still works if browser storage is unavailable.
  }
  return "system";
}

const reducedMotion = () => window.matchMedia?.(PRIME_REDUCED_MOTION);
const getReduced = () => reducedMotion()?.matches === true;
function subscribeReduced(notify: () => void) {
  const query = reducedMotion();
  query?.addEventListener?.("change", notify);
  return () => query?.removeEventListener?.("change", notify);
}

export function usePrimeAmbient() {
  const [mode, setMode] = useState(readMode);
  const reduced = useSyncExternalStore(subscribeReduced, getReduced, () => false);
  const stoppedBySystem = mode === "system" && reduced;
  const paused = mode === "off" || stoppedBySystem;
  const toggle = () => {
    const next = paused ? "on" : "off";
    setMode(next);
    try { localStorage.setItem(storageKey, next); } catch { /* Keep the session preference. */ }
  };
  return { paused, stoppedBySystem, forceMotion: mode === "on", toggle };
}
