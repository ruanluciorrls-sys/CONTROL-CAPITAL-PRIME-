import type { CSSProperties } from "react";

export function PrimeAtmosphere({ fundo, paused = false }: { fundo?: string | null; paused?: boolean }) {
  const personalizado = Boolean(fundo && fundo !== "/fundo.png");
  return <div aria-hidden="true" className="prime-atmosphere" data-paused={paused} data-custom={personalizado}
    style={personalizado ? { "--prime-custom-bg": `url(${JSON.stringify(fundo)})` } as CSSProperties : undefined}>
    {personalizado && <span className="prime-wallpaper" />}
    <span className="prime-star-drift prime-stars-far" />
    <span className="prime-star-drift prime-stars-near" />
  </div>;
}

export function PrimeEmblem({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`prime-medallion ${className}`}>
    <img src="/icon.svg" alt="" width="48" height="48" draggable="false" />
  </span>;
}
