import { describe, expect, it } from "vitest";
import { normalizarEventoCakto as normalizar } from "./caktoEvento";

// Exemplos ficticios. O segredo nao participa da normalizacao.
const pedido = {
  id: "pedido-1",
  customer: { email: " Cliente@Example.com ", phone: "ignorar" },
  product: { id: 12 },
  currency: "BRL",
  amount: 19.99,
  createdAt: "2026-04-01T10:00:00-03:00",
};
function corpo(event: string, dados: Record<string, unknown> = {}) {
  return { secret: "exemplo-ficticio", event, data: { ...pedido, ...dados } };
}

describe("normalizarEventoCakto", () => {
  it("retorna somente o contrato, com valores em centavos e data do pagamento", () => {
    const body = corpo("purchase_approved", {
      paidAt: "2026-04-02T10:00:00.123456-03:00",
      status: "paid",
      affiliate: "a@example.com",
      commissions: [
        { type: "producer", user: "p@example.com", totalAmount: 10 },
        { type: "affiliate", user: "A@example.com", name: "Ana", totalAmount: 0.29 },
      ],
      subscription: { id: "sub1", next_payment_date: "2026-05-02T13:00:00Z" },
    });
    expect(normalizar(body)).toEqual({
      eventoId: "pedido-1:purchase_approved", pedidoId: "pedido-1",
      evento: "purchase_approved", email: "cliente@example.com", produtoId: "12",
      ofertaId: null, assinaturaId: "sub1", status: "aprovado", valorCentavos: 1999,
      afiliado: "Ana", afiliadoEmail: "a@example.com", comissaoCentavos: 29,
      inicio: new Date("2026-04-02T13:00:00.123Z"),
      ocorridoEm: new Date("2026-04-02T13:00:00.123Z"),
      vencimento: new Date("2026-05-02T13:00:00Z"),
    });
  });

  it("pseudonimiza o afiliado sem expor e-mail ou somar o produtor", () => {
    const dados = { affiliate: "ANA@example.com", commissions: [
      { type: "producer", user: "p@example.com", totalAmount: 10 },
      { type: "affiliate", user: "ana@example.com", name: "Ana <ana@example.com>", totalAmount: 0 },
    ] };
    const venda = normalizar(corpo("purchase_approved", dados));
    expect(venda?.afiliado).toMatch(/^Afiliado [a-f0-9]{16}$/);
    expect(venda?.comissaoCentavos).toBe(0);
    expect(normalizar(corpo("refund", { affiliate: "ana@example.com" }))?.afiliado).toBe(venda?.afiliado);
  });

  it("separa o pagamento da atualização da assinatura", () => {
    const retomada = normalizar(corpo("subscription_resumed", {
      paidAt: pedido.createdAt,
      subscription: { id: 1, updatedAt: "2026-04-12T00:00:00Z" },
    }));
    expect(retomada?.inicio).toEqual(new Date(pedido.createdAt));
    expect(retomada?.ocorridoEm).toEqual(new Date("2026-04-12T00:00:00Z"));
    expect(normalizar(corpo("pix_gerado"))?.inicio).toBeNull();
  });

  it("aceita o e-mail de uma única fonte de afiliado, sem usá-lo como nome", () => {
    const usuario = " Nome+Prime@Example.com ";
    for (const dados of [
      { affiliate: usuario },
      { commissions: [{ type: "affiliate", user: usuario }] },
    ]) {
      const venda = normalizar(corpo("purchase_approved", dados));
      expect(venda?.afiliadoEmail).toBe("nome+prime@example.com");
      expect(venda?.afiliado).not.toContain("@");
    }
  });

  it("não identifica por produtor, e-mail inválido ou dados conflitantes", () => {
    const a = { type: "affiliate", user: "a@example.com" };
    const b = { type: "affiliate", user: "b@example.com" };
    for (const dados of [
      { affiliate: "inválido" },
      { commissions: [{ ...a, type: "producer" }] },
      { commissions: [{ ...a, user: "sem-arroba" }] },
      { commissions: [a, b] },
      { affiliate: a.user, commissions: [b] },
      { affiliate: a.user, commissions: [a, b] },
    ]) {
      expect(normalizar(corpo("purchase_approved", dados))?.afiliadoEmail).toBeNull();
    }
  });

  it("deduplica reenvios sem confundir Pix vencido com pagamento tardio", () => {
    const pix = corpo("pix_expirado");
    const resultado = normalizar(pix);
    expect(resultado).toMatchObject({ status: "cancelado", assinaturaId: null,
      vencimento: null, afiliado: null, comissaoCentavos: null });
    expect(normalizar({ ...pix, secret: "outro" })).toEqual(resultado);
    expect(normalizar(corpo("purchase_approved"))?.eventoId).not.toBe(resultado?.eventoId);
  });

  it.each([
    ["refund", "reembolsado", "refundedAt"],
    ["chargeback", "chargeback", "chargedbackAt"],
    ["pix_expirado", "cancelado", "canceledAt"],
  ])("%s usa a data da mudanca", (evento, status, campo) => {
    const data = "2026-04-10T22:00:00Z";
    expect(normalizar(corpo(evento, { paidAt: pedido.createdAt, [campo]: data })))
      .toMatchObject({ status, ocorridoEm: new Date(data) });
  });

  it.each([
    ["subscription_renewed", "aprovado"], ["subscription_late", "atrasado"],
    ["subscription_canceled", "cancelado"], ["subscription_renewal_refused", "atrasado"],
    ["subscription_late_recovered", "aprovado"],
  ])("%s exige assinatura", (evento, status) => {
    expect(normalizar(corpo(evento))).toBeNull();
    expect(normalizar(corpo(evento, { subscription: { id: 22 } })))
      .toMatchObject({ assinaturaId: "22", status });
  });

  it("Pix de renovacao vencido continua pendente", () => {
    const evento = (moment: string) => normalizar(corpo("subscription_renewal_pending", {
      subscription: { id: "sub1" }, renewalPending: { moment },
    }));
    expect(evento("pix_expired")?.status).toBe("pendente");
    expect(evento("pix_expired")?.eventoId).not.toBe(evento("pix_generated")?.eventoId);
  });

  it.each([null, [], {}, { event: "purchase_approved", data: [pedido] },
    corpo("refund_requested"), corpo("desconhecido"), corpo("toString"),
    ...[{ id: "" }, { customer: { email: "x" } }, { product: {} }, { amount: null },
      { currency: "USD" }, { amount: -1 }, { amount: 0.001 }, { amount: "12x" },
      { createdAt: "2026-02-31T12:00:00Z" }, { status: "waiting_payment" },
    ].map(d => corpo("purchase_approved", d)),
  ])("rejeita entrada invalida ou nao suportada %#", body => {
    expect(normalizar(body)).toBeNull();
  });
});
