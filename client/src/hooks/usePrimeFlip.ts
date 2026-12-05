import { useLayoutEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { Flip } from "gsap/dist/Flip";
import { PRIME_REDUCED_MOTION } from "@/lib/primeMotion";

export function usePrimeFlip(scope: RefObject<HTMLElement | null>) {
  const snapshot = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const animation = useRef<ReturnType<typeof Flip.from> | null>(null);
  const targets = () => Array.from(scope.current?.querySelectorAll<HTMLElement>("[data-flip-id]") ?? [])
    .slice(0, 15).filter(node => node.getClientRects().length > 0);

  useLayoutEffect(() => {
    const antes = snapshot.current;
    snapshot.current = null;
    if (!antes || window.matchMedia?.(PRIME_REDUCED_MOTION).matches) return;
    const depois = targets();
    if (!depois.length) return;
    animation.current = Flip.from(antes, {
      targets: depois, duration: 0.22, ease: "power2.out", simple: true, scale: true, prune: true,
    });
  });

  useLayoutEffect(() => {
    const motion = window.matchMedia?.(PRIME_REDUCED_MOTION);
    const limpar = () => {
      animation.current?.progress(1).kill();
      animation.current = null;
      snapshot.current = null;
    };
    const mudouMovimento = () => { if (motion?.matches) limpar(); };
    motion?.addEventListener?.("change", mudouMovimento);
    return () => {
      motion?.removeEventListener?.("change", mudouMovimento);
      limpar();
    };
  }, []);

  return () => {
    if (window.matchMedia?.(PRIME_REDUCED_MOTION).matches) return;
    animation.current?.progress(1).kill();
    const antes = targets();
    if (!antes.length) return;
    gsap.registerPlugin(Flip);
    snapshot.current = Flip.getState(antes, { simple: true });
  };
}
