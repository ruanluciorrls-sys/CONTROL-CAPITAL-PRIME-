import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PrimeAtmosphere } from "../PrimeAtmosphere";

afterEach(cleanup);

describe("papel de parede do painel", () => {
  it("retira os meteoros ao sair do Dashboard e mantém a pausa", () => {
    const {container,rerender} = render(<PrimeAtmosphere meteoros paused />);
    expect(container.querySelectorAll(".cp-meteoro")).toHaveLength(7);
    expect(container.firstChild).toHaveAttribute("data-paused", "true");
    rerender(<PrimeAtmosphere />);
    expect(container.querySelectorAll(".cp-meteoro")).toHaveLength(0);
    expect(container.querySelectorAll(".prime-sky-streak")).toHaveLength(1);
  });
  it.each([undefined, "/fundo.png", "/meu-fundo.png", "data:image/png;base64,AAAA"])(
    "mantem as duas camadas de estrelas para %s",
    (fundo) => {
      const { container } = render(<PrimeAtmosphere fundo={fundo} />);
      const atmosfera = container.querySelector<HTMLElement>(".prime-atmosphere");
      const temImagem = Boolean(fundo && fundo !== "/fundo.png");
      expect(atmosfera).toHaveAttribute("aria-hidden", "true");
      expect(atmosfera?.querySelectorAll(".prime-star-drift")).toHaveLength(2);
      expect(Boolean(atmosfera?.querySelector(".prime-wallpaper"))).toBe(temImagem);
      if (temImagem) expect(atmosfera?.style.getPropertyValue("--prime-custom-bg")).toContain(fundo);
    },
  );

  it("transmite a pausa sem remover o papel de parede ou as estrelas", () => {
    const { container, rerender } = render(<PrimeAtmosphere fundo="/meu-fundo.png" />);
    const papel = container.querySelector(".prime-wallpaper");
    rerender(<PrimeAtmosphere fundo="/meu-fundo.png" paused />);
    expect(container.querySelector(".prime-atmosphere")).toHaveAttribute("data-paused", "true");
    expect(container.querySelector(".prime-wallpaper")).toBe(papel);
    expect(container.querySelectorAll(".prime-star-drift")).toHaveLength(2);
  });
});
