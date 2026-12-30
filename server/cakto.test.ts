import { createHmac } from "node:crypto";
import { expect, it, vi, afterEach } from "vitest";
import {
  autenticarEntregaCakto,
  assinaturaValida,
  protegerCakto,
  abrirCakto,
  configurarCaktoInput,
} from "./cakto";
import { produtoPrime } from "../shared/cakto-produto";
afterEach(() => vi.unstubAllEnvs());
it("aceita somente entregas assinadas com os bytes originais dentro da janela", () => {
  const t = "1800000000",
    agora = Number(t) * 1000,
    chave = "chave-de-teste-local";
  const dados = Buffer.from('{"teste": true}');
  const h =
    "v1=" +
    createHmac("sha256", chave)
      .update(t + ".")
      .update(dados)
      .digest("hex");
  expect(assinaturaValida(dados, t, h, chave, agora)).toBe(true);
  expect(
    assinaturaValida(Buffer.from('{"teste":true}'), t, h, chave, agora)
  ).toBe(false);
  expect(assinaturaValida(dados, t, h, chave, agora + 301000)).toBe(false);
  expect(assinaturaValida(dados, t, h, "outra", agora)).toBe(false);
});
it("não devolve o segredo em claro e exige a chave original", () => {
  vi.stubEnv("CAKTO_CONFIG_KEY", "A".repeat(40));
  const segredo = "segredo-exclusivo-do-teste",
    salvo = protegerCakto(segredo);
  expect(salvo).not.toContain(segredo);
  expect(abrirCakto(salvo)).toBe(segredo);
  vi.stubEnv("CAKTO_CONFIG_KEY", "B".repeat(40));
  expect(() => abrirCakto(salvo)).toThrow();
});
it("valida o checkout e rejeita links fora do provedor", () => {
  const cfg = {
    produtoId: produtoPrime.produtoId,
    diasPlano: 30,
    checkout: produtoPrime.checkout,
    convite: null,
  };
  expect(configurarCaktoInput.safeParse(cfg).success).toBe(true);
  for (const checkout of [
    "inválido",
    "https://pay.cakto.com.br.example.org/a",
    "http://pay.cakto.com.br/a",
  ]) {
    expect(configurarCaktoInput.safeParse({ ...cfg, checkout }).success).toBe(
      false
    );
  }
});

it("aceita a credencial oficial do corpo apenas na ausência completa dos cabeçalhos", () => {
  const chave = "segredo-ficticio-para-teste";
  const corpo = Buffer.from(JSON.stringify({ secret: chave }));
  expect(autenticarEntregaCakto(corpo, "", "", chave, chave)).toBe(true);
  for (const incorreto of [
    "",
    null,
    {},
    undefined,
    chave.slice(1),
    "x".repeat(chave.length),
  ]) {
    expect(autenticarEntregaCakto(corpo, "", "", chave, incorreto)).toBe(false);
  }
  for (const [tempo, assinatura] of [
    ["123", ""],
    ["", "v1=errada"],
    ["123", "v1=errada"],
  ]) {
    expect(autenticarEntregaCakto(corpo, tempo, assinatura, chave, chave)).toBe(
      false
    );
  }
});
