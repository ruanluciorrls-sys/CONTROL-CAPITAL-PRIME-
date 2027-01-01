import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { bancoCakto, configCakto } from "./db";
import {
  abrirCakto,
  protegerCakto,
  podeConfigurarCakto,
  hashCakto,
} from "./cakto";
import { faseCobranca, whatsappBR } from "../shared/mensalidade";
import { produtoPrime } from "../shared/cakto-produto";

// O preço é cobrado pela oferta de assinatura da Cakto, nunca pelo navegador.
export function checkoutMensal(url: string | null, env = process.env) {
  if (
    !url ||
    env.CAKTO_MENSAL_VALIDADO !== "1" ||
    !env.CAKTO_OFERTA_MENSAL_ID?.trim() ||
    url !== env.CAKTO_CHECKOUT_MENSAL ||
    url !== produtoPrime.checkout
  )
    return null;
  try {
    const u = new URL(url);
    if (
      u.origin !== "https://pay.cakto.com.br" ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !/^\/[a-zA-Z0-9_-]+$/.test(u.pathname)
    )
      return null;
    u.searchParams.set('coupon', 'prime20');
    return u.href;
  } catch {
    return null;
  }
}
let preparando: Promise<void> | undefined;
async function tabelas() {
  const banco = await bancoCakto(true);
  if (!banco)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Banco indisponível.",
    });
  preparando ??= banco
    .transaction(async t => {
      await t.execute(
        sql`select pg_advisory_xact_lock(hashtext('prime:mensalidade-schema'))`
      );
      await t.execute(
        sql`create table if not exists prime_cobranca_contato(usuario integer primary key references users(id) on delete cascade,telefone text,consentimento timestamptz,atualizado timestamptz not null default now())`
      );
      await t.execute(
        sql`create table if not exists prime_cobranca_email(usuario integer references users(id) on delete cascade, vencimento timestamptz not null,tipo text not null,tentativa timestamptz not null default now(),enviado timestamptz,primary key(usuario,vencimento,tipo))`
      );
      await t.execute(
        sql`alter table prime_cobranca_contato enable row level security`
      );
      await t.execute(
        sql`alter table prime_cobranca_email enable row level security`
      );
    })
    .catch(e => {
      preparando = undefined;
      throw e;
    });
  await preparando;
  return banco;
}
export const preferenciaTelefone = z
  .object({ telefone: z.string().trim().max(32), autoriza: z.boolean() })
  .strict();
export async function salvarContato(
  id: number,
  input: z.infer<typeof preferenciaTelefone>
) {
  let n: string | null = null;
  try {
    if (input.autoriza) n = whatsappBR(input.telefone);
  } catch {}
  if (input.autoriza && (!n || !podeConfigurarCakto()))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Confira o celular com DDD e a configuração da integração.",
    });
  const banco = await tabelas();
  if (!n) {
    await banco.execute(
      sql`delete from prime_cobranca_contato where usuario=${id}`
    );
    return { final: null };
  }
  const valor = protegerCakto(n);
  await banco.execute(sql`insert into prime_cobranca_contato(usuario,telefone,consentimento) values(${id},${valor},now())
  on conflict(usuario) do update set telefone=excluded.telefone,consentimento=now(),atualizado=now()`);
  return { final: n.slice(-4) };
}
export async function meuContato(id: number) {
  const banco = await tabelas();
  const [r] = await banco.execute(
    sql`select telefone from prime_cobranca_contato where usuario=${id} and consentimento is not null`
  );
  return {
    final: r?.telefone ? abrirCakto(String(r.telefone)).slice(-4) : null,
  };
}
const consulta = sql`select u.id,u.name,u.email,to_char(u."subscriptionExpiresAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as fim,c.telefone,c.consentimento,
 u."subscriptionStatus" as situacao,
 (select max(enviado) from prime_cobranca_email e where e.usuario=u.id and e.vencimento=date_trunc('milliseconds',u."subscriptionExpiresAt") at time zone 'UTC') as aviso
 from users u left join prime_cobranca_contato c on c.usuario=u.id
 where u.role='user' and u."isActive"=1 and (u."subscriptionStatus"='active' or (u."subscriptionStatus"='inactive' and u."loginMethod"='cakto' and u."subscriptionExpiresAt"<=now() at time zone 'UTC')) and u."subscriptionExpiresAt" is not null
 and u."subscriptionExpiresAt" > (now() at time zone 'UTC') - interval '7 days'
 and u."subscriptionExpiresAt" <= (now() at time zone 'UTC') + interval '3 days'
 order by u."subscriptionExpiresAt",u.id`;
const emailPronto = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.CAKTO_EMAIL_FROM);
export async function painelMensal() {
  const db = await tabelas(),
    cfg = await configCakto();
  const contatos = await db.execute(consulta);
  return {
    checkout: checkoutMensal(cfg?.checkout ?? null),
    email: emailPronto() && process.env.PRIME_AVISOS_EMAIL === "1",
    contatos: contatos.map(r => {
      let whatsapp: string | null = null;
      if (r.telefone && r.consentimento)
        try {
          whatsapp = abrirCakto(String(r.telefone));
        } catch {}
      return {
        id: Number(r.id),
        nome: String(r.name || "Assinante"),
        email: String(r.email ?? ""),
        vence: new Date(r.fim as string),
        aviso: r.aviso ? new Date(r.aviso as string) : null,
        whatsapp,
      };
    }),
  };
}
export function mensagemPlano(fim: Date, agora = new Date()) {
  const data = fim.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const venceu = +fim <= +agora;
  return {
    subject: venceu
      ? "Capital Prime | Renovação não identificada"
      : "Capital Prime | Sua assinatura vence em breve",
    text:
      (venceu
        ? "Seu acesso venceu em " +
          data +
          " e ainda não identificamos a renovação."
        : "O próximo vencimento do seu acesso é " +
          data +
          " (horário de Brasília).") +
      "\n\nConfira a assinatura e o meio de pagamento na área de compras da Cakto. Se a renovação é automática, não faça outra compra. Se já pagou, desconsidere este aviso. Em caso de dúvida, fale com o suporte do Capital Prime.",
  };
}
export async function processarAvisos() {
  if (process.env.PRIME_AVISOS_EMAIL !== "1" || !emailPronto()) return;
  const db = await tabelas(),
    agora = new Date();
  for (const r of await db.execute(consulta)) {
    const fim = new Date(r.fim as string),
      tipo = faseCobranca(fim, agora);
    if (!tipo || !r.email || !Number.isFinite(+fim)) continue;
    const id = Number(r.id);
    const [pedido] =
      await db.execute(sql`insert into prime_cobranca_email(usuario,vencimento,tipo)
  select id,${fim.toISOString()}::timestamptz,${tipo} from users where id=${id} and "isActive"=1 and ("subscriptionStatus"='active' or ("subscriptionStatus"='inactive' and "loginMethod"='cakto' and "subscriptionExpiresAt" <= now() at time zone 'UTC')) and date_trunc('milliseconds',"subscriptionExpiresAt")=(${fim.toISOString()}::timestamptz at time zone 'UTC') and email=${String(r.email)}
  on conflict(usuario,vencimento,tipo) do update set tentativa=now()
  where prime_cobranca_email.enviado is null and prime_cobranca_email.tentativa<now()-interval '45 minutes' returning usuario`);
    if (!pedido) continue;
    const key = hashCakto([id, fim.toISOString(), tipo].join(":"));
    try {
      const resposta = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": "plano-" + key,
        },
        body: JSON.stringify({
          from: process.env.CAKTO_EMAIL_FROM,
          to: [String(r.email)],
          ...mensagemPlano(fim, agora),
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (resposta.ok)
        await db.execute(
          sql`update prime_cobranca_email set enviado=now() where usuario=${id} and vencimento=${fim.toISOString()}::timestamptz and tipo=${tipo}`
        );
      else
        console.warn(
          "[Assinatura] Provedor não aceitou o aviso:",
          resposta.status
        );
    } catch {
      console.warn("[Assinatura] Falha temporária no aviso.");
    }
  }
}
export function iniciarCobrancas() {
  if (process.env.PRIME_AVISOS_EMAIL !== "1" || !emailPronto()) return;
  let rodando = false;
  const tick = async () => {
    if (rodando) return;
    rodando = true;
    try {
      await processarAvisos();
    } catch {
      console.warn("[Assinatura] Avisos temporariamente indisponíveis.");
    } finally {
      rodando = false;
    }
  };
  void tick();
  setInterval(tick, 30 * 60_000).unref();
}
