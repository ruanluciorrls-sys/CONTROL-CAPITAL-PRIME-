import { createHmac } from "node:crypto";
import { expect, it, vi, afterEach } from "vitest";
import {
  autenticarEntregaCakto,
  assinaturaValida,
  protegerCakto,
  abrirCakto,
  configurarCaktoInput,
  conciliarPedido,
  prazoCakto,
  type CompraCakto,
  type EventoCakto,
} from "./cakto";
import { produtoPrime } from "../shared/cakto-produto";
import { normalizarEventoCakto } from "./caktoEvento";
import { somarMeses } from "../shared/prazos";

afterEach(() => {
  vi.unstubAllEnvs();
});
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

const pagamento = new Date("2024-01-31T23:45:12.123Z");
function compra(dias: number, campos: Partial<EventoCakto> = {}): CompraCakto {
  const evento = normalizarEventoCakto({
    event: "purchase_approved",
    data: {
      id: "p1",
      product: { id: 12 },
      customer: { email: "cliente@example.com" },
      amount: 50,
      createdAt: "2024-01-20T10:00:00Z",
      paidAt: pagamento.toISOString(),
    },
  })!;
  return conciliarPedido(undefined, { ...evento, ...campos }, dias)!;
}

it.each([
  [30, "2024-02-29"],
  [60, "2024-03-31"],
  [90, "2024-04-30"],
  [180, "2024-07-31"],
  [360, "2025-01-31"],
  [365, "2025-01-31"],
  [7, "2024-02-07"],
])("calcula o plano de %i a partir do pagamento em UTC", (dias, data) => {
  expect(compra(dias).vencimento).toEqual(new Date(data + "T23:45:12.123Z"));
});

it("limita ao último dia do mês de destino sem alterar a origem", () => {
  const origem = new Date("2023-12-31T00:00Z");
  expect(somarMeses(origem, 2)).toEqual(new Date("2024-02-29T00:00Z"));
  expect(somarMeses(origem, 14)).toEqual(new Date("2025-02-28T00:00Z"));
  expect(origem).toEqual(new Date("2023-12-31T00:00Z"));
});

it("preserva o vencimento real, início e afiliado ao retomar sem novo pagamento", () => {
  const vencimento = new Date("2024-02-15T12:00Z");
  const venda = compra(30, { vencimento, afiliadoEmail: "ana@example.com" });
  const retomada = conciliarPedido(venda, {
    ...venda, eventoId: "p1:subscription_resumed", evento: "subscription_resumed",
    ocorridoEm: new Date("2024-02-10T10:00Z"),
    inicio: null, vencimento: null, afiliadoEmail: null,
  }, 30);
  expect(retomada).toMatchObject({
    inicio: pagamento, vencimento, afiliadoEmail: "ana@example.com",
  });
  expect(prazoCakto([venda], vencimento)).toBeNull();
});

it("conta a renovação sem vencimento a partir do novo pagamento", () => {
  const venda = compra(30);
  const inicio = new Date("2024-02-29T10:00Z");
  const renovada = conciliarPedido(venda, {
    ...venda, eventoId: "p1:subscription_renewed", evento: "subscription_renewed",
    inicio, ocorridoEm: inicio, vencimento: null,
  }, 30);
  expect(renovada?.vencimento).toEqual(new Date("2024-03-29T10:00Z"));
});

it("não antecipa compras futuras, inclusive após ler o JSON do pedido", () => {
  const venda = compra(30);
  const futura = compra(90, { inicio: new Date("2024-02-10T00:00Z") });
  const antes = new Date("2024-02-09T23:59:59.999Z");
  const registro: CompraCakto = JSON.parse(JSON.stringify(futura));
  const recarregada = {
    ...registro,
    ocorridoEm: new Date(registro.ocorridoEm),
    vencimento: new Date(registro.vencimento!),
  };
  for (const pedido of [futura, recarregada]) {
    expect(prazoCakto([pedido], antes)).toBeNull();
    expect(prazoCakto([venda, pedido], antes)).toEqual(venda.vencimento);
    expect(prazoCakto([pedido], futura.inicio!)).toEqual(futura.vencimento);
  }
});

it("mantém pedidos legados sem os campos novos e respeita estornos", () => {
  const { inicio, afiliadoEmail, ...legado } = compra(30);
  expect(prazoCakto([legado], new Date("2024-01-30"))).toBeNull();
  expect(prazoCakto([legado], pagamento)).toEqual(legado.vencimento);
  const estorno = conciliarPedido(legado, {
    ...legado, eventoId: "p1:refund", evento: "refund", status: "reembolsado",
  }, 30)!;
  expect(prazoCakto([estorno], pagamento)).toBeNull();
});

it("não troca a identificação do afiliado por outra conta divergente", () => {
  const venda = compra(30, { afiliadoEmail: "ana@example.com" });
  const atual = conciliarPedido(venda, {
    ...venda,
    eventoId: "p1:subscription_created",
    evento: "subscription_created",
    afiliadoEmail: "outra@example.com",
  }, 30);
  expect(atual?.afiliadoEmail).toBeNull();
});
