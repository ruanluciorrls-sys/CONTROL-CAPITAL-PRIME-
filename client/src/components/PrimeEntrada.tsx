import type { RefObject } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import { primeScroller } from "@/lib/primeMotion";

gsap.registerPlugin(useGSAP);

export default function PrimeEntrada({ scope, fase }: { scope: RefObject<HTMLElement | null>; fase?: string }) {
  useGSAP(() => {
    const root = scope.current;
    if (!root || !window.matchMedia) return;
    const blocos = Array.from(root.querySelectorAll<HTMLElement>("[data-prime-entrada]"))
      .filter(bloco => bloco.getClientRects().length > 0);
    if (!blocos.length) return;

    const scroller = primeScroller(root);
    const viewport = scroller instanceof HTMLElement ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const motion = gsap.matchMedia(root);
    motion.add("(prefers-reduced-motion: no-preference)", ctx => {
      const proximos = blocos.filter(bloco => {
        const rect = bloco.getBoundingClientRect();
        return rect.bottom > viewport.top && rect.top < viewport.bottom;
      });
      if (proximos.length) {
        gsap.timeline().fromTo(proximos, { opacity: 0.86, y: 5 }, {
          opacity: 1, y: 0, duration: 0.24, stagger: 0.035, ease: "power2.out", clearProps: "opacity,transform",
        });
      }

      const abaixo = blocos.filter(bloco => bloco.dataset.primeEntrada === "rolagem" && bloco.getBoundingClientRect().top >= viewport.bottom);
      if (!abaixo.length) return;
      gsap.registerPlugin(ScrollTrigger);
      for (const bloco of abaixo) {
        ScrollTrigger.create({
          trigger: bloco,
          scroller,
          start: "top 94%",
          once: true,
          onEnter: () => {
            ctx.add(() => {
              gsap.fromTo(bloco, { opacity: 0.9, y: 6 }, {
                opacity: 1, y: 0, duration: 0.22, ease: "power2.out", clearProps: "opacity,transform",
              });
            });
          },
        });
      }
    });
    return () => motion.revert();
  }, { scope, dependencies: [fase], revertOnUpdate: true });
  return null;
}
