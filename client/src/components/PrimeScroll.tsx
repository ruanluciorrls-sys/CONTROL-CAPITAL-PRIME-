import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUp } from "lucide-react";
import { createPortal } from "react-dom";
import { PRIME_REDUCED_MOTION, primeScroller, primeScrollPosition } from "@/lib/primeMotion";

export default function PrimeScroll({ target, tab }: { target: RefObject<HTMLElement | null>; tab: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const [mostrarTopo, setMostrarTopo] = useState(false);

  useEffect(() => {
    let frame: number | undefined;
    let estavaVisivel: boolean | undefined;
    const atualizar = () => {
      frame = undefined;
      const { top, max } = primeScrollPosition(primeScroller(target.current));
      const proporcao = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${proporcao})`;
      const visivel = top > 480;
      if (visivel !== estavaVisivel) {
        estavaVisivel = visivel;
        setMostrarTopo(visivel);
      }
    };
    const agendar = () => { frame ??= window.requestAnimationFrame(atualizar); };
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(agendar);
    if (target.current) resize?.observe(target.current);
    resize?.observe(document.documentElement);
    window.addEventListener("scroll", agendar, { capture: true, passive: true });
    window.addEventListener("resize", agendar, { passive: true });
    agendar();
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      resize?.disconnect();
      window.removeEventListener("scroll", agendar, true);
      window.removeEventListener("resize", agendar);
    };
  }, [tab, target]);

  if (typeof document === "undefined") return null;
  return createPortal(<>
    <div ref={bar} className="prime-scroll-progress" aria-hidden="true" />
    {mostrarTopo && <button type="button" className="prime-back-top" aria-label="Voltar ao topo" title="Voltar ao topo" onClick={() => {
      const behavior = window.matchMedia?.(PRIME_REDUCED_MOTION).matches ? "instant" : "smooth";
      target.current?.focus({ preventScroll: true });
      primeScroller(target.current).scrollTo?.({ top: 0, behavior });
    }}><ArrowUp size={18} aria-hidden="true" /></button>}
  </>, document.body);
}
