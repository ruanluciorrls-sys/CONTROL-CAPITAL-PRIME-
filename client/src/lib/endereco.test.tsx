import { beforeEach, expect, it } from "vitest";
import { destinoNovo, receberMudanca } from "./endereco";

const antigo = { hostname: "control-capital-prime.vercel.app", pathname: "/login", search: "?a=1", hash: "" };
beforeEach(() => localStorage.clear());

it("leva só o endereço antigo para o novo e preserva os links de acesso", () => {
  expect(destinoNovo(antigo, localStorage)).toBe("https://capitalprime.site/login?a=1");
  localStorage.setItem("slots-favoritos-v1", '["x"]');
  expect(destinoNovo({ ...antigo, hash: "#ativar=abc" }, localStorage)).toBe("https://capitalprime.site/login?a=1#ativar=abc");
  for (const hostname of ["capitalprime.site", "localhost", "teste.vercel.app"])
    expect(destinoNovo({ ...antigo, hostname }, localStorage)).toBeNull();
});

it("leva o histórico do aparelho sem substituir o que já existe", () => {
  const historico = '[{"mes":"2026-06","label":"Jun 2026","lucro":1234.5}]';
  localStorage.setItem("faturamento-historico-v1", historico);
  localStorage.setItem("slots-favoritos-v1", '["Ação"]');
  localStorage.setItem("outra", '["não vai"]');
  const hash = new URL(destinoNovo(antigo, localStorage)!).hash;
  localStorage.clear();
  localStorage.setItem("slots-favoritos-v1", '["daqui"]');
  expect(receberMudanca(hash, localStorage)).toBe(true);
  expect(localStorage.getItem("faturamento-historico-v1")).toBe(historico);
  expect(localStorage.getItem("slots-favoritos-v1")).toBe('["daqui"]');
  expect(localStorage.getItem("outra")).toBeNull();
  expect(receberMudanca("#mudanca=%", localStorage)).toBe(true);
  expect(receberMudanca("#ativar=abc", localStorage)).toBe(false);
});
