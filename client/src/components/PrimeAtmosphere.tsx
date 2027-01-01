import { useEffect, useState, type CSSProperties } from "react";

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

/** Logo em 3D. "calmo" dá uma volta de vez em quando; "continuo" gira sem parar. */
export function PrimeEmblem({ className = "", giro }: { className?: string; giro?: "calmo" | "continuo" }) {
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    if (!giro) return;
    const tira = new Image();
    tira.onload = () => setPronto(true);
    tira.src = "/prime-3d-giro.webp";
    return () => { tira.onload = null; };
  }, [giro]);
  return <span aria-hidden="true" className={`prime-medallion ${className}`} data-giro={giro} data-pronto={pronto || undefined}>
    <img src="/prime-3d.webp" alt="" width="48" height="48" draggable="false" />
    {giro && <span className="prime-giro"><span /></span>}
  </span>;
}

/** Espera com a logo girando. Só aparece depois de um instante, para não piscar. */
export function CarregandoPrime({ texto = "Carregando...", tela = false }: { texto?: string; tela?: boolean }) {
  return <div role="status" className={`prime-carregando ${tela ? "min-h-screen" : "py-16"}`}>
    <PrimeEmblem giro="continuo" />
    <p>{texto}</p>
  </div>;
}
