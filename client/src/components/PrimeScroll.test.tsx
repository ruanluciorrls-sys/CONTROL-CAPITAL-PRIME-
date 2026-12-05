import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrimeScroll from "./PrimeScroll";

function Painel({ tab }: { tab: string }) {
  const root = useRef<HTMLElement>(null);
  return <>
    <main ref={root} tabIndex={-1} style={{ overflowY: "auto" }}>{tab}</main>
    <PrimeScroll target={root} tab={tab} />
  </>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("rolagem do painel", () => {
  it("acompanha o contêiner real e volta ao início sem animar quando solicitado", () => {
    let frame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => { frame = callback; return 1; });
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
    render(<Painel tab="Faturamento" />);
    const main = screen.getByRole("main");
    Object.defineProperties(main, {
      clientHeight: { value: 600 },
      scrollHeight: { value: 1800 },
      scrollTo: { value: vi.fn() },
    });
    act(() => frame?.(1));
    expect(screen.queryByRole("button", { name: "Voltar ao topo" })).not.toBeInTheDocument();

    main.scrollTop = 600;
    fireEvent.scroll(main);
    act(() => frame?.(2));
    expect(document.querySelector(".prime-scroll-progress")).toHaveStyle({ transform: "scaleX(0.5)" });
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao topo" }));
    expect(main.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    expect(main).toHaveFocus();

    main.scrollTop = 0;
    fireEvent.scroll(main);
    act(() => frame?.(3));
    expect(screen.queryByRole("button", { name: "Voltar ao topo" })).not.toBeInTheDocument();
  });
});
