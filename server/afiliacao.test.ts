import { expect, it } from "vitest";
import {
  elegivel,
  linkOficial,
  conviteOficial,
  resumoIndicacoes,
  inicioPlano,
} from "./afiliacao";
import { produtoPrime } from "../shared/cakto-produto";
import { somarMeses } from "../shared/prazos";
import type { CompraCakto } from "./cakto";

const email = "parceiro@example.org",
  agora = new Date("2026-01-31T14:30:00Z");
const titular = {
  role: "user",
  isActive: 1,
  subscriptionStatus: "active",
  subscriptionExpiresAt: somarMeses(agora, 1),
};
it("separa o convite do link de venda e elimina parâmetros de redirecionamento", () => {
  const oficial = produtoPrime.checkout + "?affiliate=abc12";
  expect(linkOficial(oficial + "&redirect=outro", produtoPrime.checkout)).toBe(
    oficial
  );
  expect(conviteOficial(produtoPrime.convite, produtoPrime.produtoId)).toBe(
    produtoPrime.convite
  );
  for (const u of [
    produtoPrime.convite,
    produtoPrime.checkout,
    "https://pay.cakto.com.br/errado?affiliate=abc",
    oficial + "&affiliate=abc",
    oficial.replace("pay.", "pay.fake."),
    oficial.replace("https://", "https://user@"),
  ])
    expect(() => linkOficial(u, produtoPrime.checkout)).toThrow();
  expect(() => conviteOficial(produtoPrime.convite, "outro")).toThrow();
});
it("só libera o programa em conta ativa, antes do instante de vencimento", () => {
  expect(elegivel(titular, agora)).toBe(true);
  for (const alteracao of [
    { role: "admin" },
    { isActive: 0 },
    { subscriptionStatus: "trial" },
    { subscriptionStatus: "inactive" },
    { subscriptionExpiresAt: agora },
  ]) {
    expect(elegivel({ ...titular, ...alteracao }, agora)).toBe(false);
  }
});
it("separa compradores de vendas, não soma estornos e não devolve e-mails", () => {
  const pedido = {
    pedidoId: "abc",
    email: "comprador@example.org",
    afiliadoEmail: email,
    status: "aprovado",
    comissaoCentavos: 1200,
    valorCentavos: 5000,
    ocorridoEm: agora,
    inicio: agora,
    vencimento: titular.subscriptionExpiresAt,
  } as CompraCakto;
  const convertido = resumoIndicacoes(
    [
      pedido,
      { ...pedido, pedidoId: "abc2", comissaoCentavos: null },
      { ...pedido, pedidoId: "r", status: "reembolsado" },
      { ...pedido, pedidoId: "p", afiliadoEmail: "outro@example.org" },
      { ...pedido, pedidoId: "a", email },
    ],
    email
  );
  expect(convertido).toMatchObject({
    compradores: 1,
    vendas: 2,
    comissaoCentavos: 1200,
  });
  expect(convertido.pedidos).toHaveLength(3);
  expect(JSON.stringify(convertido)).not.toContain("@");
  expect(inicioPlano(titular, [pedido], null, agora)).toEqual(agora);
});
it("1, 2 e 3 meses não viram 30, 60 e 90 dias", () => {
  expect(
    [1, 2, 3].map(n => somarMeses(agora, n).toISOString().slice(0, 10))
  ).toEqual(["2026-02-28", "2026-03-31", "2026-04-30"]);
});
