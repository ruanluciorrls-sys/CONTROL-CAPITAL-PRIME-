import { expect, it } from "vitest";
import {
  mensalidade,
  planoPlaca,
  whatsappBR,
  faseCobranca,
  reaisPlano,
} from "../shared/mensalidade";
import { checkoutMensal, mensagemPlano } from "./mensalidade";
import { produtoPrime } from "../shared/cakto-produto";
it("preço único 24 na entrada e 30 nos ciclos seguintes, sem placa cobrada", () => {
  expect(mensalidade.primeira).toBe(
    (mensalidade.mensal * (100 - mensalidade.desconto)) / 100
  );
  expect(reaisPlano(mensalidade.primeira)).toBe("R$ 24,00");
  expect(reaisPlano(mensalidade.mensal)).toBe("R$ 30,00");
  expect(planoPlaca.precoCentavos).toBeNull();
});
it("usa somente a oferta conferida e aplica o desconto da primeira cobrança", () => {
  const url = produtoPrime.checkout;
  const cfg = {
    CAKTO_MENSAL_VALIDADO: "1",
    CAKTO_OFERTA_MENSAL_ID: "id-da-assinatura",
    CAKTO_CHECKOUT_MENSAL: url,
  } as NodeJS.ProcessEnv;
  expect(checkoutMensal(url, cfg)).toBe(url+"?coupon=prime20");
  expect(
    checkoutMensal(url, { ...cfg, CAKTO_MENSAL_VALIDADO: "0" })
  ).toBeNull();
  for (const checkout of [
    "https://pay.cakto.com.br/outra",
    url + "?coupon=prime20",
    null,
    "https://pay.cakto.com.br.example.org/x",
    "https://host.example.org/abc",
  ]) {
    expect(
      checkoutMensal(checkout, {
        ...cfg,
        CAKTO_CHECKOUT_MENSAL: checkout ?? "",
      })
    ).toBeNull();
  }
});
it("tem janelas exclusivas, sem recuperação antecipada", () => {
  const agora = new Date("2027-01-01T11:30:00Z");
  expect(
    [80, 72, 25, 24, 1, 0, -3, -169].map(h =>
      faseCobranca(new Date(+agora + h * 3600000), agora)
    )
  ).toEqual([
    null,
    "proximo",
    "proximo",
    "amanha",
    "amanha",
    "nao_renovou",
    "nao_renovou",
    null,
  ]);
  expect(mensagemPlano(agora, agora).subject).toContain("Renovação");
  expect(mensagemPlano(new Date(+agora + 1000), agora).text).toContain(
    "não faça outra compra"
  );
});
it("normaliza DDD e permite remover número", () => {
  expect(whatsappBR("+55 (11) 99876-5432")).toBe("5511998765432");
  expect(whatsappBR("")).toBeNull();
  expect(() => whatsappBR("123")).toThrow();
});
