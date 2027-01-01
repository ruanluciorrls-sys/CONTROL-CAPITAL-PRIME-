import { createHash } from "node:crypto";
import { z } from "zod";

const estados = {
  purchase_approved: "aprovado",
  purchase_refused: "cancelado",
  refund: "reembolsado",
  chargeback: "chargeback",
  pix_gerado: "pendente",
  boleto_gerado: "pendente",
  picpay_gerado: "pendente",
  openfinance_nubank_gerado: "pendente",
  pix_expirado: "cancelado",
  subscription_created: "aprovado",
  subscription_renewed: "aprovado",
  subscription_renewal_pending: "pendente",
  subscription_renewal_refused: "atrasado",
  subscription_late: "atrasado",
  subscription_late_recovered: "aprovado",
  subscription_canceled: "cancelado",
  subscription_paused: "cancelado",
  subscription_resumed: "aprovado",
} as const;

const id = z.union([z.string().trim().regex(/^[\w-]{1,128}$/), z.int().positive().transform(String)]);
const dataISO = z.iso.datetime({ offset: true }).transform(s => new Date(s)).pipe(z.date());
const dinheiro = z.union([z.number(), z.string()]).transform((valor, ctx) => {
  const partes = /^(\d{1,14})(?:\.(\d{1,2}))?$/.exec(String(valor));
  const n = partes ? Number(partes[1] + (partes[2] ?? "").padEnd(2, "0")) : NaN;
  if (Number.isSafeInteger(n)) return n;
  ctx.addIssue({ code: "custom", message: "Valor monetario invalido" });
  return z.NEVER;
});

const email = z.email().max(254);
const entrega = z.object({
  event: z.enum(Object.keys(estados) as (keyof typeof estados)[]),
  data: z.object({
    id,
    status: z.string().optional(),
    customer: z.object({ email: z.string().trim().toLowerCase().pipe(email) }),
    product: z.object({ id }),
    offer: z.object({ id }).nullish(),
    currency: z.literal("BRL").optional(),
    amount: dinheiro,
    affiliate: z.string().trim().toLowerCase().nullish(),
    commissions: z.array(z.object({
      type: z.string(),
      user: z.string().trim().toLowerCase(),
      name: z.string().trim().nullish(),
      totalAmount: dinheiro.nullish(),
    })).optional(),
    subscription: z.object({
      id,
      next_payment_date: dataISO.nullish(),
      canceledAt: dataISO.nullish(),
      updatedAt: dataISO.nullish(),
    }).nullish(),
    renewalPending: z.object({ moment: z.enum(["pix_generated", "pix_expired"]) }).nullish(),
    createdAt: dataISO,
    paidAt: dataISO.nullish(),
    canceledAt: dataISO.nullish(),
    refundedAt: dataISO.nullish(),
    chargedbackAt: dataISO.nullish(),
  }),
});

// V1: https://docs.cakto.com.br/conceitos/webhooks
// O handler autentica antes. V2 (lista), outras moedas e pedidos sem valor
// ficam fora deste contrato. Pedido de reembolso nao equivale a reembolso.
export function normalizarEventoCakto(body: unknown) {
  const resultado = entrega.safeParse(body);
  if (!resultado.success) return null;
  const { event: evento, data: d } = resultado.data;
  const assinatura = d.subscription;
  if (evento.startsWith("subscription_") && !assinatura) return null;
  const status = estados[evento];
  if (status === "aprovado" && d.status != null && d.status !== "paid") return null;

  // Data da transicao, nao do envio. Sem marca especifica, createdAt e
  // apenas a origem do pedido: nao prova a ordem de mudancas da assinatura.
  let ocorridoEm = d.createdAt;
  if (evento === "refund") ocorridoEm = d.refundedAt ?? d.createdAt;
  else if (evento === "chargeback") ocorridoEm = d.chargedbackAt ?? d.createdAt;
  else if (evento === "subscription_canceled")
    ocorridoEm = assinatura?.canceledAt ?? assinatura?.updatedAt ?? d.canceledAt ?? d.createdAt;
  else if (evento === "subscription_resumed" || evento === "subscription_late_recovered")
    ocorridoEm = assinatura?.updatedAt ?? d.paidAt ?? d.createdAt;
  else if (status === "aprovado") ocorridoEm = d.paidAt ?? d.createdAt;
  else if (evento.startsWith("subscription_"))
    ocorridoEm = d.canceledAt ?? assinatura?.updatedAt ?? d.createdAt;
  else if (status === "cancelado") ocorridoEm = d.canceledAt ?? d.createdAt;

  // O contrato so garante e-mail. Pseudonimo estavel, nao o login nem
  // o trecho antes de @. Nunca atribuir comissao de produtor/coprodutor.
  const afiliados = d.commissions?.filter(c => c.type === "affiliate") ?? [];
  const comissao = d.affiliate
    ? afiliados.find(c => c.user === d.affiliate)
    : afiliados.length === 1 ? afiliados[0] : undefined;
  const conta = d.affiliate || comissao?.user;
  const semConflito = afiliados.every(c => c.user === conta);
  const afiliadoEmail = semConflito && email.safeParse(conta).success
    ? conta ?? null : null;
  const nome = comissao?.name;
  const afiliado = nome && !nome.includes("@")
    ? nome
    : conta ? "Afiliado " + createHash("sha256").update(conta).digest("hex").slice(0, 16) : null;

  // Uma transicao por tipo e pedido. Pix vencido de renovacao nao cancela
  // a assinatura. Reenvios do mesmo momento nao geram nova venda.
  const momento = evento === "subscription_renewal_pending" ? d.renewalPending?.moment : null;
  return {
    eventoId: [d.id, evento, momento].filter(Boolean).join(":"),
    pedidoId: d.id,
    evento,
    email: d.customer.email,
    produtoId: d.product.id,
    ofertaId: d.offer?.id ?? null,
    assinaturaId: assinatura?.id ?? null,
    status,
    valorCentavos: d.amount,
    afiliado,
    afiliadoEmail,
    comissaoCentavos: comissao?.totalAmount ?? null,
    ocorridoEm,
    inicio: d.paidAt ?? null,
    // Proxima cobranca da assinatura, nunca o vencimento do Pix/boleto.
    vencimento: assinatura?.next_payment_date ?? null,
  };
}
