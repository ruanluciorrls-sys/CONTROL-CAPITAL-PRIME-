import { createHash, randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { users } from "../drizzle/schema";
import { getDb } from "./db";
import { origemCakto } from "./cakto";

export const pedirSenhaInput = z.object({ email: z.string().trim().max(320).email().toLowerCase() }).strict();
export const novaSenhaInput = z.object({
  codigo: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  senha: z.string().min(10).max(72).refine(s => s.trim().length > 0 && Buffer.byteLength(s) <= 72),
}).strict();

type Banco = NonNullable<Awaited<ReturnType<typeof getDb>>>;
const hash = (valor: string) => createHash("sha256").update(valor).digest("hex");
const negar = () => new TRPCError({ code: "BAD_REQUEST", message: "Este link expirou ou já foi usado. Solicite outro." });
const indisponivel = () => new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Envio indisponível. Fale com o suporte pelo WhatsApp."});
let preparo: Promise<void> | undefined;

async function bancoSenha() {
  const db = await getDb();
  if (!db) throw indisponivel();
  preparo ??= db.transaction(async t => {
    await t.execute(sql`select pg_advisory_xact_lock(hashtext('prime:senha:setup'))`);
    await t.execute(sql`create table if not exists prime_senha_link (
      usuario integer primary key references users(id) on delete cascade,
      resumo text unique not null, vinculo text not null, expira timestamptz not null)`);
    await t.execute(sql`create table if not exists prime_senha_limite (
      chave text primary key, inicio timestamptz not null, total integer not null)`);
    await t.execute(sql`alter table prime_senha_link enable row level security`);
    await t.execute(sql`alter table prime_senha_limite enable row level security`);
  }).catch(e => { preparo=undefined; throw e; });
  await preparo;
  return db;
}

// Compartilhado pelas instâncias. Nunca salvar o IP ou endereço em texto aberto.
async function permitir(db:Banco, alvo:string, max:number, segundos:number) {
  const registros = await db.execute(sql`
    insert into prime_senha_limite (chave,inicio,total) values (${hash(alvo)}, now(), 1)
    on conflict (chave) do update set
      total=case when prime_senha_limite.inicio < now() - ${segundos} * interval '1 second'
            then 1 else prime_senha_limite.total+1 end,
      inicio=case when prime_senha_limite.inicio < now() - ${segundos} * interval '1 second'
            then now() else prime_senha_limite.inicio end
    returning total`);
  return Number(registros[0]?.total)<=max;
}

function vinculo(u: typeof users.$inferSelect) {
  return hash(JSON.stringify([u.id,u.email,u.openId,u.passwordHash,u.role,u.loginMethod]));
}
function elegivel(u: typeof users.$inferSelect | undefined) {
  return !!(u?.isActive === 1 && u.passwordHash && u.email && u.loginMethod !== "excluido"
    && u.openId && /^(local_|cakto_)/.test(u.openId) && u.openId !== process.env.OWNER_OPEN_ID);
}

// O envio acontece depois da mesma resposta pública para todo e-mail válido.
export async function solicitarSenha(email:string,ip:string) {
  const chave=process.env.RESEND_API_KEY, de=process.env.CAKTO_EMAIL_FROM;
  if(!chave || !de) throw indisponivel();
  const origem=origemCakto();
  const db=await bancoSenha();
  if (await permitir(db,"ip:"+ip,100,900) && await permitir(db,"curto:"+email,1,60)
    && await permitir(db,"longo:"+email,4,3600)) {
    void enviarRecuperacao(db,email,origem,de,chave).catch(() => {
      console.warn("[Senha] Não foi possível entregar o e-mail de recuperação.");
    });
  }
  return {ok:true as const};
}

async function enviarRecuperacao(db:Banco,email:string,origem:string,de:string,chave:string) {
  const codigo=randomBytes(32).toString("base64url"), resumo=hash(codigo);
  const para=await db.transaction(async t=>{
    await t.execute(sql`delete from prime_senha_link where expira <= now()`);
    await t.execute(sql`delete from prime_senha_limite where inicio < now()-interval '1 day'`);
    const encontradas=await t.select().from(users).where(sql`lower(btrim(${users.email}))=${email}`).limit(2).for("update");
    const u=encontradas[0];
    if(encontradas.length!==1 || !elegivel(u))return null;
    await t.execute(sql`insert into prime_senha_link (usuario,resumo,vinculo,expira)
      values (${u.id},${resumo},${vinculo(u)},now()+interval '20 minutes')
      on conflict (usuario) do update set resumo=excluded.resumo,vinculo=excluded.vinculo,expira=excluded.expira`);
    return u.email!;
  });
  if(!para)return;
  const link=origem+"/login#redefinir="+codigo;
  const resp=await fetch("https://api.resend.com/emails",{
    method:"POST",signal:AbortSignal.timeout(10000),
    headers:{Authorization:"Bearer "+chave,"Content-Type":"application/json"},
    body:JSON.stringify({from:de,to:[para],subject:"Capital Prime | Redefina sua senha",
      text:"Recebemos uma solicitação para redefinir sua senha da Capital Prime.\n\n"+link+"\n\nEste link é de uso único e vence em 20 minutos. Não compartilhe este link ou sua senha. Se não foi você, ignore este e-mail. Sua senha continua igual."})
  });
  if(!resp.ok) {
    await db.execute(sql`delete from prime_senha_link where resumo=${resumo}`);
    throw Error("Falha no remetente");
  }
}

export async function trocarSenhaPorLink(input:z.infer<typeof novaSenhaInput>,ip:string) {
  const db=await bancoSenha();
  if(!await permitir(db,"troca:"+ip,100,900))throw negar();
  const resumo=hash(input.codigo);
  const [pedido]=await db.execute(sql`select usuario,vinculo from prime_senha_link where resumo=${resumo} and expira>now()`);
  if(!pedido)throw negar();
  const passwordHash=await bcrypt.hash(input.senha,12);
  return db.transaction(async t=>{
    const [u]=await t.select().from(users).where(eq(users.id,Number(pedido.usuario))).for("update");
    if(!u || !elegivel(u) || vinculo(u)!==pedido.vinculo)throw negar();
    const [usado]=await t.execute(sql`delete from prime_senha_link where resumo=${resumo} and usuario=${u.id} and expira>clock_timestamp() returning usuario`);
    if(!usado)throw negar();
    // A sessão atual é identificada pelo openId local. Não alterar plano, status ou dados da conta.
    await t.update(users).set({passwordHash,openId:"local_"+randomBytes(24).toString("hex"),updatedAt:new Date()})
      .where(and(eq(users.id,u.id),eq(users.isActive,1)));
    return {ok:true as const};
  });
}
