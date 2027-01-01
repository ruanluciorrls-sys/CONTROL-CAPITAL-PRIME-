import { checkoutMensal } from "./mensalidade";
import { somarMeses } from "../shared/prazos";
import { sql, eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { users, type User } from "../drizzle/schema";
import { getDb, configCakto } from "./db";
import {
  elegivel,
  linkOficial,
  conviteOficial,
  resumoIndicacoes,
  inicioPlano,
} from "./afiliacao";
import type { CompraCakto, ConfigCakto } from "./cakto";

type DB = NonNullable<Awaited<ReturnType<typeof getDb>>>;

let preparando: Promise<void> | undefined;
async function banco() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Banco indisponível.",
    });
  preparando ??= db
    .transaction(async t => {
      await t.execute(
        sql`select pg_advisory_xact_lock(hashtext('prime:afiliados:estrutura'))`
      );
      await t.execute(sql`create table if not exists prime_afiliados(
    usuario integer primary key references users(id) on delete cascade, link text unique, pendente text,
    bloqueado boolean not null default false, email_aprovado text unique, inicio_manual timestamptz,
    alterado_em timestamptz not null default now())`);
      await t.execute(
        sql`alter table prime_afiliados enable row level security`
      );
      if (
        (
          await t.execute(
            sql`select to_regclass('prime_cakto_pedidos') as nome`
          )
        )[0]?.nome
      )
        await t.execute(
          sql`create index if not exists prime_cakto_afiliado on prime_cakto_pedidos ((registro->>'afiliadoEmail'))`
        );
    })
    .catch(e => {
      preparando = undefined;
      throw e;
    });
  await preparando;
  return db;
}
type Perfil = {
  usuario: number;
  link: string | null;
  pendente: string | null;
  bloqueado: boolean;
  email_aprovado: string | null;
  inicio_manual: Date | string | null;
};
type Conta = Pick<
  User,
  | "id"
  | "email"
  | "role"
  | "isActive"
  | "subscriptionStatus"
  | "subscriptionExpiresAt"
  | "loginMethod"
  | "name"
>;
const colunas = {
  id: users.id,
  email: users.email,
  role: users.role,
  isActive: users.isActive,
  subscriptionStatus: users.subscriptionStatus,
  subscriptionExpiresAt: users.subscriptionExpiresAt,
  loginMethod: users.loginMethod,
  name: users.name,
};
const emailConta = (conta: Conta) => conta.email?.trim().toLowerCase() ?? "";
async function lerPedidos(db: DB, email?: string) {
  const lista = await db.execute(sql`select registro from prime_cakto_pedidos
   ${email === undefined ? sql`where registro->>'afiliadoEmail' is not null or usuario is not null` : sql`where comprador=${email} or registro->>'afiliadoEmail'=${email}`}
   order by (registro->>'ocorridoEm')::timestamptz desc`);
  return lista.map(l => {
    const p = l.registro as CompraCakto;
    return {
      ...p,
      ocorridoEm: new Date(p.ocorridoEm),
      vencimento: p.vencimento ? new Date(p.vencimento) : null,
      inicio: p.inicio ? new Date(p.inicio) : null,
    };
  });
}
function perfil(
  u: Conta,
  f: Perfil | undefined,
  compras: CompraCakto[],
  cfg: ConfigCakto | null
) {
  const email = emailConta(u),
    vence = u.subscriptionExpiresAt ?? null;
  const inicio = inicioPlano(
    u,
    compras.filter(p => p.email === email),
    u.loginMethod !== "cakto" && f?.inicio_manual
      ? new Date(f.inicio_manual)
      : null
  );
  const ativo = elegivel(u) && !!email;
  const liberado = ativo && !f?.bloqueado && !!checkoutMensal(cfg?.checkout ?? null);
  const confirmado = !!email && f?.email_aprovado === email;
  const resumo = resumoIndicacoes(confirmado ? compras : [], email);
  return {
    inicio,
    vence,
    ativo,
    bloqueado: f?.bloqueado ?? false,
    link: confirmado ? (f?.link ?? null) : null,
    pendente: f?.pendente ?? null,
    convite: liberado ? (cfg?.convite ?? null) : null,
    ...resumo,
  };
}
export async function meuAfiliado(u: Conta) {
  const db = await banco();
  const [f] = await db.execute(
    sql`select * from prime_afiliados where usuario=${u.id}`
  );
  const cfg = await configCakto();
  const pessoa = perfil(
    u,
    f as Perfil | undefined,
    cfg && elegivel(u) ? await lerPedidos(db, emailConta(u)) : [],
    cfg
  );
  if (!checkoutMensal(cfg?.checkout ?? null)) pessoa.link=null;
  else if (pessoa.link) {
    const url = new URL(pessoa.link);
    url.searchParams.set("coupon","prime20");
    pessoa.link = url.href;
  }
  if (!pessoa.ativo || pessoa.bloqueado)
    return {
      ...pessoa,
      pendente: null,
      link: null,
      convite: null,
      vendas: 0,
      compradores: 0,
      comissaoCentavos: 0,
      pedidos: [],
    };
  return pessoa;
}
export async function painelAfiliados() {
  const db = await banco();
  const cfg = await configCakto();
  const perfis = (await db.execute(
    sql`select * from prime_afiliados`
  )) as unknown as Perfil[];
  const porId = new Map(perfis.map(f => [f.usuario, f]));
  const [usuarios, pedidos] = await Promise.all([
    db
      .select(colunas)
      .from(users)
      .where(sql`${users.role}='user' and ${users.loginMethod} is distinct from 'excluido'`)
      .orderBy(users.name, users.id),
    cfg ? lerPedidos(db) : Promise.resolve([]),
  ]);
  const indice = new Map<string, CompraCakto[]>();
  for (const p of pedidos)
    for (const conta of new Set([p.email, p.afiliadoEmail])) {
      if (!conta) continue;
      if (!indice.has(conta)) indice.set(conta, []);
      indice.get(conta)!.push(p);
    }
  return {
    convite: cfg?.convite ?? null,
    usuarios: usuarios.map(u => {
      const {
        pedidos: _,
        convite: __,
        ...dados
      } = perfil(u, porId.get(u.id), indice.get(emailConta(u)) ?? [], cfg);
      return {
        id: u.id,
        nome: u.name ?? "Sem nome",
        email: u.email ?? "",
        ...dados,
      };
    }),
  };
}
const faltaConfig = () =>
  new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Configure o produto da Cakto primeiro.",
  });
export async function salvarConvite(admin: number, url: string | null) {
  const db = await banco();
  if (!(await configCakto())) throw faltaConfig();
  return db.transaction(async t => {
    const [atual] = await t.execute(
      sql`select config->>'produtoId' as produto from prime_cakto_config where id=1 for update`
    );
    if (!atual) throw faltaConfig();
    const convite = conviteOficial(url, String(atual.produto));
    await t.execute(
      sql`update prime_cakto_config set config=jsonb_set(config,'{convite}',coalesce(to_jsonb(${convite}::text),'null'::jsonb)),alterado_por=${admin},atualizado_em=now() where id=1`
    );
    return { ok: true };
  });
}
export const acaoAfiliado = z
  .object({
    usuarioId: z.number().int().positive(),
    acao: z.enum(["aprovar", "recusar", "bloquear", "liberar", "definir"]),
    link: z.string().trim().min(1).max(900).optional(),
  })
  .strict();
type Operacao = Omit<z.infer<typeof acaoAfiliado>, "acao"> & {
  acao: z.infer<typeof acaoAfiliado>["acao"] | "solicitar";
};
export async function alterarAfiliado(input: Operacao) {
  const db = await banco();
  const id = input.usuarioId;
  const cfg = await configCakto();
  try {
    return await db.transaction(async t => {
      const [u] = await t
        .select(colunas)
        .from(users)
        .where(eq(users.id, id))
        .for("update");
      if (!u || u.role !== "user")
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assinante não encontrado.",
        });
      await t.execute(
        sql`insert into prime_afiliados(usuario) values(${id}) on conflict do nothing`
      );
      const [f] = await t.execute(
        sql`select * from prime_afiliados where usuario=${id} for update`
      );
      if (input.acao === "bloquear" || input.acao === "liberar") {
        await t.execute(
          sql`update prime_afiliados set bloqueado=${input.acao === "bloquear"},alterado_em=now() where usuario=${id}`
        );
      } else if (input.acao === "recusar") {
        await t.execute(
          sql`update prime_afiliados set pendente=null,alterado_em=now() where usuario=${id}`
        );
      } else {
        const email = emailConta(u);
        if (!elegivel(u) || !email || f.bloqueado)
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "É necessária uma assinatura ativa e sem bloqueio.",
          });
        if (!cfg?.checkout) throw faltaConfig();
        if (!checkoutMensal(cfg.checkout)) throw new TRPCError({code:"PRECONDITION_FAILED",message:"Valide o checkout de R$ 24 na primeira ativação e R$ 30 nas próximas antes de liberar vendas."});
        const codigo = input.link ?? "";
        const link = linkOficial(
          input.acao === "definir" && /^[\w-]{1,128}$/.test(codigo)
            ? new URL("?affiliate=" + codigo, cfg.checkout).href
            : codigo,
          cfg.checkout
        );
        if (input.acao === "solicitar") {
          await t.execute(
            sql`update prime_afiliados set pendente=${link},alterado_em=now() where usuario=${id}`
          );
        } else {
          if (input.acao === "aprovar" && link !== f.pendente)
            throw new TRPCError({
              code: "CONFLICT",
              message: "O pedido mudou. Atualize antes de aprovar.",
            });
          await t.execute(
            sql`update prime_afiliados set email_aprovado=${email}, link=${link},pendente=null,alterado_em=now() where usuario=${id}`
          );
        }
      }
      return { ok: true };
    });
  } catch (e: any) {
    if (e.code === "23505" || e.cause?.code === "23505")
      throw new TRPCError({
        code: "CONFLICT",
        message: "Esse link ou cadastro já está em uso.",
      });
    throw e;
  }
}

export async function registrarPrazoManual(
  userId: number,
  data: {
    subscriptionStatus: "active" | "inactive" | "trial";
    subscriptionExpiresAt?: Date | null;
    meses?: number;
  }
) {
  const db = await banco();
  await db.transaction(async t => {
    const [conta] = await t
      .select(colunas)
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (!conta || conta.loginMethod === "excluido")
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Conta não encontrada.",
      });
    const agora = new Date();
    const pagamento = conta.loginMethod === "cakto";
    const vigente =
      conta.subscriptionStatus === "active" &&
      conta.subscriptionExpiresAt &&
      +conta.subscriptionExpiresAt > +agora;
    const base =
      vigente && conta.subscriptionExpiresAt
        ? conta.subscriptionExpiresAt
        : agora;
    const ate = pagamento && !data.meses && data.subscriptionExpiresAt==null ? conta.subscriptionExpiresAt : data.meses
      ? somarMeses(base, data.meses)
      : (data.subscriptionExpiresAt ?? null);
    if (
      data.subscriptionStatus === "active" &&
      conta.role === "user" &&
      (!ate || !(+ate > +agora))
    )
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Escolha um prazo ou vencimento no futuro.",
      });
    if (
      pagamento &&
      (data.meses || Number(ate) !== Number(conta.subscriptionExpiresAt))
    )
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "O prazo deste cliente é gerenciado pela Cakto. Atualize o painel.",
      });
    await t
      .update(users)
      .set({
        subscriptionStatus: data.subscriptionStatus,
        subscriptionExpiresAt: ate,
        updatedAt: agora,
      })
      .where(eq(users.id, userId));
    if (!pagamento) {
      const inicio = data.subscriptionStatus === "active" ? agora : null;
      await t.execute(sql`insert into prime_afiliados(usuario,inicio_manual) values(${userId},${inicio})
 on conflict(usuario) do update set inicio_manual=case when ${!!vigente} and excluded.inicio_manual is not null then coalesce(prime_afiliados.inicio_manual,excluded.inicio_manual) else excluded.inicio_manual end`);
    }
  });
}
