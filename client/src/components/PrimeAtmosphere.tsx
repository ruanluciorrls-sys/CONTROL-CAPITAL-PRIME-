import type { CSSProperties } from "react";
import { visualPrime } from "@/previa/modo";
import coroa from "../previa/coroa.svg";

export function PrimeAtmosphere({ meteoros = false, fundo, paused = false, forceMotion = false }: {
  meteoros?: boolean; fundo?: string | null; paused?: boolean; forceMotion?: boolean;
}) {
  const personalizado = Boolean(fundo && fundo !== "/fundo.png");
  return <div aria-hidden="true" className="prime-atmosphere" data-paused={paused} data-custom={personalizado} data-force-motion={forceMotion}
    style={personalizado ? { "--prime-custom-bg": `url(${JSON.stringify(fundo)})` } as CSSProperties : undefined}>
    {personalizado && <span className="prime-wallpaper" />}
    <span className="prime-star-drift prime-stars-far" />
    <span className="prime-star-drift prime-stars-near" />
    {meteoros ? Array.from({ length: 7 }, (_, i) => (
      <span key={i} className="prime-sky-streak cp-meteoro" />
    )) : <span className="prime-sky-streak" />}
  </div>;
}

export function AmbientControl({ paused, stoppedBySystem, toggle }: {
  paused: boolean; stoppedBySystem: boolean; toggle: () => void;
}) {
  const status = stoppedBySystem ? "Pausada pelo sistema" : paused ? "Pausada" : "Ligada";
  return <button type="button" className="prime-ambient-control" aria-label="Animação de fundo"
    aria-pressed={!paused} title={paused ? "Ativar animação neste site" : "Pausar animação"} onClick={toggle}>
    <span aria-hidden="true" className="prime-ambient-spark">✦</span>
    <span>Animação de fundo</span>
    <span className="prime-ambient-state" aria-live="polite">{status}</span>
  </button>;
}

export function PrimeEmblem({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`prime-medallion ${className}`}>
    <img src={visualPrime ? coroa : "/icon.svg"} alt="" width="48" height="48" draggable="false" />
  </span>;
}
