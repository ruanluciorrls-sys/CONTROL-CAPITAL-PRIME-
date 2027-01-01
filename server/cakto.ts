import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import { somarMeses } from "../shared/prazos";
import { normalizarEventoCakto } from "./caktoEvento";

const link = (checkout: boolean) =>
  z
    .string()
    .trim()
    .max(1000)
    .url()
    .refine(s => {
      try {
        new URL(s);
      } catch {
        return false;
      }
      const u = new URL(s);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.port &&
        u.pathname.length > 1 &&
        (checkout
          ? u.hostname === "pay.cakto.com.br"
          : u.hostname.endsWith(".cakto.com.br"))
      );
    }, "Confira o link oficial da Cakto.")
    .nullable();

export const configurarCaktoInput = z
  .object({
    produtoId: z
      .string()
      .trim()
      .regex(/^[\w-]{1,128}$/),
    diasPlano: z.number().int().min(1).max(3660),
    checkout: link(true),
    convite: link(false),
    segredo: z.string().trim().min(20).max(512).optional(),
  })
  .strict();
export const ativarCaktoInput = z
  .object({
    codigo: z.string().regex(/^[\w-]{43}$/),
    nome: z.string().trim().min(2).max(100),
    senha: z
      .string()
      .min(10)
      .max(72)
      .refine(v => Buffer.byteLength(v) <= 72 && !v.includes("\0")),
  })
  .strict();

export type ConfigCakto = Omit<
  z.infer<typeof configurarCaktoInput>,
  "segredo"
> & { segredo: string };
type EventoNormalizado = NonNullable<ReturnType<typeof normalizarEventoCakto>>;
// Pedidos anteriores à inclusão destes campos continuam válidos.
export type EventoCakto = Omit<EventoNormalizado, "inicio" | "afiliadoEmail" | "ofertaId"> & {
  inicio?: Date | null;
  ofertaId?: string | null;
  afiliadoEmail?: string | null;
};
export type CompraCakto = EventoCakto & {
  id: string;
  usuarioId: number | null;
};

function chave() {
  const valor = process.env.CAKTO_CONFIG_KEY || process.env.JWT_SECRET;
  return valor && Buffer.byteLength(valor) >= 32
    ? createHmac("sha256", valor).update("capital-prime/cakto/v1").digest()
    : null;
}
export function podeConfigurarCakto() {
  return chave() !== null;
}
export function protegerCakto(segredo: string) {
  const chaveAtual = chave();
  if (!chaveAtual) throw Error("Chave de proteção ausente");
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", chaveAtual, iv);
  return Buffer.concat([
    iv,
    c.update(segredo, "utf8"),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64");
}
export function abrirCakto(texto: string) {
  const chaveAtual = chave();
  if (!chaveAtual) throw Error("Chave de proteção indisponível");
  const selado = Buffer.from(texto, "base64");
  const d = createDecipheriv("aes-256-gcm", chaveAtual, selado.subarray(0, 12));
  d.setAuthTag(selado.subarray(-16));
  return Buffer.concat([
    d.update(selado.subarray(12, -16)),
    d.final(),
  ]).toString("utf8");
}
export const hashCakto = (entrada: string) =>
  createHash("sha256").update(entrada).digest("hex");
export const codigoCakto = () => randomBytes(32).toString("base64url");
export function assinaturaValida(
  corpo: Buffer,
  tempo: string,
  assinatura: string,
  segredo: string,
  agora = Date.now()
) {
  if (
    !segredo ||
    !/^\d{10}$/.test(tempo) ||
    Math.abs(agora / 1000 - Number(tempo)) > 300
  )
    return false;
  const esperado = createHmac("sha256", segredo)
    .update(tempo + ".")
    .update(corpo)
    .digest();
  return assinatura.split(",").some(s => {
    const valor = s.trim();
    return (
      /^v1=[\da-f]{64}$/i.test(valor) &&
      timingSafeEqual(Buffer.from(valor.slice(3), "hex"), esperado)
    );
  });
}

function vencimentoPlano(inicio: Date, dias: number) {
  if (dias % 365 === 0) return somarMeses(inicio, (dias / 365) * 12);
  if (dias % 30 === 0) return somarMeses(inicio, dias / 30);
  return new Date(inicio.getTime() + dias * 86400000);
}

// O registro JSON pode trazer o início como texto ISO.
function inicioPago(compra: CompraCakto) {
  if (compra.inicio != null) return new Date(compra.inicio);
  return compra.status === "aprovado" ? compra.ocorridoEm : null;
}

// Um registro por pedido. Reembolso e contestação ganham inclusive de aprovação atrasada.
export function conciliarPedido(
  anterior: CompraCakto | undefined,
  novo: EventoCakto,
  dias: number
): CompraCakto | null {
  const estorno = novo.status === "reembolsado" || novo.status === "chargeback";
  if (anterior) {
    if (
      anterior.email !== novo.email ||
      anterior.produtoId !== novo.produtoId ||
      (anterior.assinaturaId &&
        novo.assinaturaId &&
        anterior.assinaturaId !== novo.assinaturaId)
    )
      throw Error("Identidade de pedido divergente");
    if (
      anterior.status === "reembolsado" ||
      anterior.status === "chargeback" ||
      anterior.id === novo.eventoId
    )
      return null;
    if (
      !estorno &&
      (novo.ocorridoEm < anterior.ocorridoEm ||
        novo.status === "pendente" ||
        (anterior.status === "aprovado" &&
          !novo.evento.startsWith("subscription_")))
    )
      return null;
  }
  const aprovado = novo.status === "aprovado";
  const inicioAnterior = anterior ? inicioPago(anterior) : null;
  const inicio =
    novo.inicio ?? inicioAnterior ?? (aprovado ? novo.ocorridoEm : null);
  // Uma retomada sem novo pagamento não reinicia o período pago.
  const mesmoPeriodo =
    !novo.inicio ||
    !inicioAnterior ||
    novo.inicio.getTime() === inicioAnterior.getTime();
  const conflitoAfiliado =
    anterior?.afiliadoEmail && novo.afiliadoEmail &&
    anterior.afiliadoEmail !== novo.afiliadoEmail;
  const prazo =
    novo.vencimento ??
    (mesmoPeriodo ? anterior?.vencimento : null) ??
    vencimentoPlano(inicio ?? novo.ocorridoEm, dias);
  return {
    ...novo,
    ofertaId: novo.ofertaId ?? anterior?.ofertaId ?? null,
    inicio,
    id: novo.eventoId,
    usuarioId: anterior?.usuarioId ?? null,
    assinaturaId: novo.assinaturaId ?? anterior?.assinaturaId ?? null,
    afiliado: novo.afiliado ?? anterior?.afiliado ?? null,
    afiliadoEmail: conflitoAfiliado
      ? null
      : (novo.afiliadoEmail ?? anterior?.afiliadoEmail ?? null),
    comissaoCentavos:
      novo.comissaoCentavos ?? anterior?.comissaoCentavos ?? null,
    vencimento: estorno
      ? null
      : aprovado
        ? prazo
        : (anterior?.vencimento ?? null),
  };
}

export function prazoCakto(pedidos: CompraCakto[], agora = new Date()) {
  let fim = 0;
  for (const p of pedidos) {
    if (
      !p.vencimento ||
      p.status === "reembolsado" ||
      p.status === "chargeback" ||
      p.status === "pendente"
    )
      continue;
    const inicio = inicioPago(p);
    if (inicio && !(inicio <= agora)) continue;
    if (p.vencimento.getTime() > fim) fim = p.vencimento.getTime();
  }
  return fim > agora.getTime() ? new Date(fim) : null;
}

export function origemCakto() {
  const origem =
    process.env.CAKTO_APP_URL || "https://control-capital-prime.vercel.app";
  const url = new URL(origem);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Origem Cakto inválida");
  return url.origin;
}
export async function enviarAcessoCakto(email: string, link: string) {
  const chave = process.env.RESEND_API_KEY,
    remetente = process.env.CAKTO_EMAIL_FROM;
  if (!chave || !remetente) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + chave,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: remetente,
        to: [email],
        subject: "Ative seu acesso ao Capital Prime",
        text:
          "Pagamento confirmado. Cadastre sua senha neste link de uso único, válido por 24 horas:\n" +
          link +
          "\n\nSe não reconhece esta compra, não compartilhe o link.",
      }),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Entregas sem os dois cabeçalhos usam o segredo do corpo, conforme o contrato da Cakto.
 * Com qualquer cabeçalho presente, a assinatura completa continua obrigatória. */
export function autenticarEntregaCakto(
  corpo: Buffer,
  instante: string,
  assinatura: string,
  chave: string,
  segredoCorpo: unknown
) {
  if (instante || assinatura)
    return assinaturaValida(corpo, instante, assinatura, chave);
  if (!chave || typeof segredoCorpo !== "string" || !segredoCorpo) return false;
  const enviado = Buffer.from(segredoCorpo, "utf8");
  const esperado = Buffer.from(chave, "utf8");
  return (
    enviado.length === esperado.length && timingSafeEqual(enviado, esperado)
  );
}
