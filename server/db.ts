import { validarExclusao } from "./gestao-contas";
import { eq, ne, desc, sql, inArray, and, asc, isNull, isNotNull, or, getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { InsertUser, users, casas, relatorios, contas, userSettings, gastosProxy, Casa, Relatorio, InsertCasa, InsertRelatorio, Conta, InsertConta, UserSettings, GastoProxy, InsertGastoProxy, slots, Slot, InsertSlot, plataformas, PlataformaDb, InsertPlataforma, pushConfig, PushConfig, pushSubscriptions, PushSubscriptionRow, InsertPushSubscription, receitas, Receita, InsertReceita, pixTags, chavesPix, PixTag, ChavePix, InsertPixTag, InsertChavePix, redeNotas } from "../drizzle/schema";
import bcrypt from "bcryptjs";
import { ENV } from './_core/env';
import { plataformasPadrao } from "./plataformas-padrao";
import { ordemRelatorios, plataformasPessoais } from "../drizzle/schema";
import { redeAvisos, redeJogos } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { operadoresVinculos as ov, operadoresMetas as om } from "../drizzle/schema";
import { blocosNotas, metasFaturamento, preferenciasOperadores } from "../drizzle/schema";
import { diaEmBrasilia, metaParaDia, somarDias } from "@shared/meta-faturamento";
import { centavosFinanceiros, resultadoDoRelatorioCentavos } from "@shared/faturamento-diario";
import type { salvarBlocoNotasInput } from "@shared/bloco-notas";
import type { MetaFaturamento } from "@shared/meta-faturamento";
import type { casaDaReceitaInput } from "@shared/receitas-manuais";
import { exigeOrigemBlogueiros } from "@shared/receitas-manuais";
import { alterarLixeiraOperadorInput, calcularLinhasOperador, centavos, editarAcompanhamentoOperadorInput, metaOperadorInput, salvarOperacaoInput, previaOperadorInput } from "@shared/operadores";
import type { EventoGestaoOperador } from "@shared/operadores";
import type { z } from "zod";
import { nanoid } from "nanoid";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      const client = postgres(process.env.DATABASE_URL, {
        ssl: "require",
        max: 5,                 // no máximo 5 conexões por instância (evita estourar o limite do Supabase)
        idle_timeout: 20,       // fecha conexões ociosas após 20s (libera vagas em deploys seguidos)
        max_lifetime: 60 * 30,  // recicla conexões a cada 30min
        connect_timeout: 15,    // falha rápido em vez de travar
      });
      _db = drizzle(client);
      
      // Auto-create plataformas table if it does not exist
      _db.execute(sql`
        CREATE TABLE IF NOT EXISTS plataformas (
          id TEXT PRIMARY KEY,
          nome TEXT NOT NULL,
          "diasPrazo" INTEGER NOT NULL,
          dia TEXT NOT NULL,
          "criadoEm" TIMESTAMP NOT NULL DEFAULT NOW()
        )
      `).then(async () => {
        // Seed default platforms and missing custom platforms to ensure 36 platforms are active
        const defaultPlats = [
          { id: "1",  nome: "WE",      diasPrazo: 4, dia: "SEGUNDA-FEIRA" },
          { id: "2",  nome: "777CLUBE",diasPrazo: 3, dia: "SEGUNDA-FEIRA" },
          { id: "3",  nome: "EK",      diasPrazo: 4, dia: "TERÇA-FEIRA" },
          { id: "4",  nome: "VOY",     diasPrazo: 4, dia: "TERÇA-FEIRA" },
          { id: "5",  nome: "888",     diasPrazo: 3, dia: "TERÇA-FEIRA" },
          { id: "6",  nome: "MANGA",   diasPrazo: 3, dia: "TERÇA-FEIRA" },
          { id: "7",  nome: "ANJO",    diasPrazo: 3, dia: "TERÇA-FEIRA" },
          { id: "8",  nome: "GAME",    diasPrazo: 6, dia: "TERÇA-FEIRA" },
          { id: "9",  nome: "91",      diasPrazo: 3, dia: "QUARTA-FEIRA" },
          { id: "10", nome: "OKOK",    diasPrazo: 3, dia: "QUARTA-FEIRA" },
          { id: "11", nome: "A8",      diasPrazo: 7, dia: "QUARTA-FEIRA" },
          { id: "12", nome: "DY",      diasPrazo: 4, dia: "QUARTA-FEIRA" },
          { id: "13", nome: "MK",      diasPrazo: 4, dia: "QUARTA-FEIRA" },
          { id: "14", nome: "WP",      diasPrazo: 7, dia: "QUARTA-FEIRA" },
          { id: "15", nome: "W1",      diasPrazo: 3, dia: "QUINTA-FEIRA" },
          { id: "16", nome: "DZ",      diasPrazo: 0, dia: "QUINTA-FEIRA" },
          { id: "17", nome: "777CLUBE",diasPrazo: 4, dia: "QUINTA-FEIRA" },
          { id: "18", nome: "WE",      diasPrazo: 3, dia: "SEXTA-FEIRA" },
          { id: "19", nome: "MANGA",   diasPrazo: 4, dia: "SEXTA-FEIRA" },
          { id: "20", nome: "ANJO",    diasPrazo: 4, dia: "SEXTA-FEIRA" },
          { id: "21", nome: "888",     diasPrazo: 4, dia: "SEXTA-FEIRA" },
          { id: "22", nome: "VOY",     diasPrazo: 3, dia: "SÁBADO" },
          { id: "23", nome: "91",      diasPrazo: 4, dia: "SÁBADO" },
          { id: "24", nome: "EK",      diasPrazo: 3, dia: "SÁBADO" },
          { id: "25", nome: "W1",      diasPrazo: 4, dia: "DOMINGO" },
          { id: "26", nome: "DY",      diasPrazo: 3, dia: "DOMINGO" },
          { id: "27", nome: "MK",      diasPrazo: 3, dia: "DOMINGO" },
          // As 9 plataformas adicionadas pelo administrador reconstruídas da primeira screenshot
          { id: "101", nome: "COROA",     diasPrazo: 5, dia: "SEGUNDA-FEIRA" },
          { id: "102", nome: "EQUIPE 777",diasPrazo: 5, dia: "SEGUNDA-FEIRA" },
          { id: "103", nome: "BOI",        diasPrazo: 6, dia: "QUARTA-FEIRA" },
          { id: "104", nome: "M9",         diasPrazo: 3, dia: "QUARTA-FEIRA" },
          { id: "105", nome: "EQUIPE 777",diasPrazo: 3, dia: "QUINTA-FEIRA" },
          { id: "106", nome: "COROA",     diasPrazo: 3, dia: "QUINTA-FEIRA" },
          { id: "107", nome: "COROA",     diasPrazo: 3, dia: "SEXTA-FEIRA" },
          { id: "108", nome: "EQUIPE 777",diasPrazo: 3, dia: "SÁBADO" },
          { id: "109", nome: "COROA",     diasPrazo: 3, dia: "DOMINGO" },
        ];
        console.log("[Database] Checking / Seeding default and custom platforms...");
        // Um único envio ao Postgres na inicialização; não sobrescreve as personalizações.
        await _db!.execute(sql`
          WITH padrao AS (
            SELECT DISTINCT ON (v.nome, v.dia) v.*
            FROM jsonb_to_recordset(${JSON.stringify(defaultPlats)}::jsonb)
              AS v(id text, nome text, "diasPrazo" integer, dia text)
            ORDER BY v.nome, v.dia, v.id::integer
          )
          INSERT INTO plataformas(id,nome,"diasPrazo",dia)
          SELECT p.id,p.nome,p."diasPrazo",p.dia FROM padrao p
          WHERE NOT EXISTS (SELECT 1 FROM plataformas x WHERE x.nome=p.nome AND x.dia=p.dia)
          ON CONFLICT (id) DO NOTHING
        `);
      }).catch(err => console.error("[Database] Failed to auto-create / seed plataformas table:", err));
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onConflictDoUpdate({
      target: users.openId,
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function registrarPresenca(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ lastSignedIn: new Date() })
    .where(and(eq(users.id, id), sql`(${users.lastSignedIn} is null or ${users.lastSignedIn} < now() - interval '1 minute')`));
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function listAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).where(sql`${users.loginMethod} IS DISTINCT FROM 'excluido'`).orderBy(desc(users.createdAt));
}

let operadoresReady: Promise<void> | undefined;
export async function ensureOperadoresSchema() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco indisponível." });
  operadoresReady ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:operadores'))`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS operadores_vinculos (
      gestor_id integer NOT NULL REFERENCES users(id), operador_id integer NOT NULL REFERENCES users(id),
      ativo boolean NOT NULL DEFAULT true, PRIMARY KEY (gestor_id, operador_id)
    )`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS operadores_metas (
      id varchar(64) PRIMARY KEY, gestor_id integer NOT NULL, operador_id integer NOT NULL,
      nome text NOT NULL, plataforma text NOT NULL, link text, prazo date NOT NULL,
      quantidade integer, alvo integer NOT NULL CHECK (alvo > 0), salario integer NOT NULL CHECK (salario >= 0),
      receita integer NOT NULL DEFAULT 0, resultado bigint NOT NULL DEFAULT 0,
      depositado bigint NOT NULL DEFAULT 0, depositos integer NOT NULL DEFAULT 0,
      status text NOT NULL DEFAULT 'enviada' CHECK (status IN ('enviada', 'andamento', 'finalizada')),
      linhas jsonb NOT NULL DEFAULT '[]'::jsonb, revisao integer NOT NULL DEFAULT 0,
      atualizada_em timestamp NOT NULL DEFAULT NOW(),
      FOREIGN KEY (gestor_id, operador_id) REFERENCES operadores_vinculos(gestor_id, operador_id)
    )`);
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS operadores_metas_vinculo ON operadores_metas (gestor_id, operador_id)`);
    await tx.execute(sql`ALTER TABLE operadores_metas
      ADD COLUMN IF NOT EXISTS pedido_edicao_em timestamp,
      ADD COLUMN IF NOT EXISTS motivo_edicao text,
      ADD COLUMN IF NOT EXISTS edicao_liberada_em timestamp,
      ADD COLUMN IF NOT EXISTS lixeira_em timestamp,
      ADD COLUMN IF NOT EXISTS acordo jsonb,
      ADD COLUMN IF NOT EXISTS previa jsonb,
      ADD COLUMN IF NOT EXISTS historico_gestao jsonb NOT NULL DEFAULT '[]'::jsonb`);
    await tx.execute(sql`ALTER TABLE operadores_vinculos ENABLE ROW LEVEL SECURITY`);
    await tx.execute(sql`ALTER TABLE operadores_metas ENABLE ROW LEVEL SECURITY`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS preferencias_operadores (
      gestor_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, visivel boolean NOT NULL DEFAULT true
    )`);
    await tx.execute(sql`ALTER TABLE preferencias_operadores ENABLE ROW LEVEL SECURITY`);
  }).catch(error => { operadoresReady = undefined; throw error; });
  await operadoresReady;
  return db;
}

export async function obterVisibilidadeOperadores(gestorId: number) {
  const db = await ensureOperadoresSchema();
  const [preferencia] = await db.select({ visivel: preferenciasOperadores.visivel }).from(preferenciasOperadores)
    .where(eq(preferenciasOperadores.gestorId, gestorId));
  return preferencia?.visivel ?? true;
}

export async function salvarVisibilidadeOperadores(gestorId: number, visivel: boolean) {
  const db = await ensureOperadoresSchema();
  await db.insert(preferenciasOperadores).values({ gestorId, visivel })
    .onConflictDoUpdate({ target: preferenciasOperadores.gestorId, set: { visivel } });
  return { visivel };
}

const vinculoOperador = (gestorId: number, operadorId: number) =>
  and(eq(ov.gestorId, gestorId), eq(ov.operadorId, operadorId));
const acessoNegado = () => new TRPCError({ code: "FORBIDDEN", message: "Seu vínculo com a equipe não está ativo." });
const metaNaoEncontrada = () => new TRPCError({ code: "NOT_FOUND", message: "Meta não encontrada." });
const operacaoMudou = () => new TRPCError({ code: "CONFLICT", message: "A meta mudou em outra sessão. Recarregue a planilha antes de continuar." });
const resumoOperador = {
  id: om.id, operadorId: om.operadorId, nome: om.nome, plataforma: om.plataforma, link: om.link,
  prazo: sql<string>`${om.prazo}::text`, quantidade: om.quantidade, alvo: om.alvo, salario: om.salario,
  status: om.status, receita: om.receita, resultado: om.resultado, revisao: om.revisao,
  depositado: om.depositado, depositos: om.depositos,
  atualizadaEm: om.atualizadaEm, lixeiraEm: om.lixeiraEm,
  pedidoEdicaoEm: om.pedidoEdicaoEm, edicaoLiberadaEm: om.edicaoLiberadaEm,
};
const detalheOperador = { ...resumoOperador, linhas: om.linhas, motivoEdicao: om.motivoEdicao };
const resumoGestorOperador = { ...resumoOperador, acordo: om.acordo };
const detalheGestorOperador = { ...detalheOperador, acordo: om.acordo, historicoGestao: om.historicoGestao };

function registrarGestaoOperador(acao: EventoGestaoOperador["acao"], autor: string | null, em: Date, campos = sql`ARRAY[]::text[]`) {
  return sql`jsonb_build_array(jsonb_build_object('acao', ${acao}::text, 'autor', ${autor || "Administrador principal"}::text,
    'em', ${em.toISOString()}::text, 'campos', ${campos})) ||
    CASE WHEN jsonb_array_length(${om.historicoGestao}) >= 50 THEN ${om.historicoGestao} - 49 ELSE ${om.historicoGestao} END`;
}

async function comOperadorAtivo<T>(gestorId: number, operadorId: number, executar: (tx: TransacaoDb) => Promise<T>) {
  const db = await ensureOperadoresSchema();
  return db.transaction(async tx => {
    const [vinculo] = await tx.select({ ativo: ov.ativo }).from(ov)
      .where(and(vinculoOperador(gestorId, operadorId), eq(ov.ativo, true))).for("share");
    if (!vinculo) throw acessoNegado();
    return executar(tx);
  });
}

export async function operadorTemAcesso(gestorId: number, operadorId: number) {
  const db = await ensureOperadoresSchema();
  const [vinculo] = await db.select({ ativo: ov.ativo }).from(ov).where(vinculoOperador(gestorId, operadorId));
  return vinculo?.ativo === true;
}

export async function cadastrarOperador(gestorId: number, email: string) {
  const db = await ensureOperadoresSchema();
  const contas = await db.select({ id: users.id }).from(users)
    .where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, eq(users.isActive, 1),
      eq(users.role, "user"), inArray(users.subscriptionStatus, ["active", "trial"]))).limit(2);
  if (contas.length !== 1) throw new TRPCError({
    code: "BAD_REQUEST", message: "Use o e-mail de uma conta comum ativa. Se necessário, crie a conta no Painel Admin.",
  });
  const operadorId = contas[0].id;
  await db.insert(ov).values({ gestorId, operadorId }).onConflictDoUpdate({
    target: [ov.gestorId, ov.operadorId], set: { ativo: true },
  });
}

export async function desativarOperador(gestorId: number, operadorId: number) {
  const db = await ensureOperadoresSchema();
  await db.transaction(async tx => {
    await tx.update(ov).set({ ativo: false }).where(vinculoOperador(gestorId, operadorId));
    await tx.update(om).set({ previa: null })
      .where(and(eq(om.gestorId, gestorId), eq(om.operadorId, operadorId), isNotNull(om.previa)));
  });
}

export async function listarEquipeOperadores(gestorId: number) {
  const db = await ensureOperadoresSchema();
  const [pessoas, metas] = await Promise.all([
    db.select({ id: users.id, nome: users.name, email: users.email, ativo: ov.ativo }).from(ov)
      .innerJoin(users, eq(users.id, ov.operadorId)).where(eq(ov.gestorId, gestorId)).orderBy(asc(users.name)),
    db.select(resumoGestorOperador).from(om).where(eq(om.gestorId, gestorId)).orderBy(desc(om.atualizadaEm)),
  ]);
  return { pessoas, metas };
}

export async function resumirEquipeOperadores(gestorId: number) {
  const db = await ensureOperadoresSchema();
  const [resumo] = await db.select({
    resultado: sql<number>`coalesce(sum(${om.resultado}), 0)`.mapWith(Number),
    participacao: sql<number>`coalesce(sum(round((
      CASE WHEN ${om.acordo}->>'base' = 'sobra' THEN (${om.acordo}->>'sobra')::numeric
        ELSE greatest(0, ${om.resultado}) END
    ) * (${om.acordo}->>'percentual')::numeric / 10000)), 0)`.mapWith(Number),
    finalizadas: sql<number>`count(*)`.mapWith(Number),
  }).from(om).where(and(eq(om.gestorId, gestorId), eq(om.status, "finalizada"), isNull(om.lixeiraEm)));
  return resumo;
}

export async function alterarLixeiraMetaOperador(gestorId: number, autor: string | null, input: z.infer<typeof alterarLixeiraOperadorInput>) {
  const db = await ensureOperadoresSchema();
  const agora = new Date();
  const [meta] = await db.update(om).set({
    lixeiraEm: input.naLixeira ? agora : null,
    previa: null,
    atualizadaEm: agora,
    revisao: sql`${om.revisao} + 1`,
    historicoGestao: registrarGestaoOperador(input.naLixeira ? "Movida para a lixeira" : "Restaurada", autor, agora),
  }).where(and(eq(om.gestorId, gestorId), eq(om.id, input.id), eq(om.revisao, input.revisao),
    input.naLixeira ? isNull(om.lixeiraEm) : isNotNull(om.lixeiraEm))).returning(resumoGestorOperador);
  if (!meta) throw new TRPCError({ code: "CONFLICT", message: "A meta mudou ou não está mais disponível. Atualize a lista e tente novamente." });
  return meta;
}

export async function editarAcompanhamentoOperador(gestorId: number, autor: string | null, input: z.infer<typeof editarAcompanhamentoOperadorInput>) {
  const db = await ensureOperadoresSchema();
  const agora = new Date();
  const { meta: dados, acordo } = input;
  const campos = sql`array_remove(ARRAY[
    ${dados ? sql`CASE WHEN ${om.nome} IS DISTINCT FROM ${dados.nome} THEN 'Nome' END` : sql`NULL`},
    ${dados ? sql`CASE WHEN ${om.prazo} IS DISTINCT FROM ${dados.prazo}::date THEN 'Prazo' END` : sql`NULL`},
    ${dados ? sql`CASE WHEN ${om.link} IS DISTINCT FROM ${dados.link || null} THEN 'Link' END` : sql`NULL`},
    CASE WHEN ${om.acordo} IS DISTINCT FROM ${acordo ? JSON.stringify(acordo) : null}::jsonb THEN 'Acordo' END
  ]::text[], NULL)`;
  const [meta] = await db.update(om).set({
    ...(dados && { nome: dados.nome, prazo: dados.prazo, link: dados.link || null }),
    acordo, previa: null, atualizadaEm: agora, revisao: sql`${om.revisao} + 1`,
    historicoGestao: sql`CASE WHEN cardinality(${campos}) > 0 THEN
      ${registrarGestaoOperador("Acompanhamento editado", autor, agora, campos)} ELSE ${om.historicoGestao} END`,
  }).where(and(eq(om.gestorId, gestorId), eq(om.id, input.id), eq(om.revisao, input.revisao),
    isNull(om.lixeiraEm), dados ? inArray(om.status, ["enviada", "andamento"]) : undefined))
    .returning(detalheGestorOperador);
  if (!meta) throw operacaoMudou();
  return meta;
}

export async function enviarMetaOperador(gestorId: number, input: z.infer<typeof metaOperadorInput>) {
  return comOperadorAtivo(gestorId, input.operadorId, async tx => {
    const id = nanoid();
    await tx.insert(om).values({ ...input, link: input.link || null, gestorId, id });
    return { id };
  });
}

export async function listarMinhasMetasOperador(gestorId: number, operadorId: number) {
  return comOperadorAtivo(gestorId, operadorId, async tx => ({
    metas: await tx.select(resumoOperador).from(om).where(and(eq(om.gestorId, gestorId), eq(om.operadorId, operadorId), isNull(om.lixeiraEm)))
      .orderBy(desc(om.atualizadaEm)),
  }));
}

export async function consultarMetaOperador(gestorId: number, id: string, operadorId: number) {
  return comOperadorAtivo(gestorId, operadorId, async tx => {
    const [meta] = await tx.select(detalheOperador).from(om).where(and(eq(om.id, id), eq(om.gestorId, gestorId),
      eq(om.operadorId, operadorId), isNull(om.lixeiraEm)));
    if (!meta) throw metaNaoEncontrada();
    return meta;
  });
}

export async function acompanharMetaOperador(gestorId: number, id: string) {
  const db = await ensureOperadoresSchema();
  const [meta] = await db.select({ ...detalheGestorOperador, previa: om.previa, vinculoAtivo: ov.ativo })
    .from(om).leftJoin(ov, and(eq(ov.gestorId, om.gestorId), eq(ov.operadorId, om.operadorId)))
    .where(and(eq(om.id, id), eq(om.gestorId, gestorId)));
  if (!meta) throw metaNaoEncontrada();
  const { previa, vinculoAtivo, ...confirmada } = meta;
  return { ...confirmada, previa: vinculoAtivo && !meta.lixeiraEm && meta.status === "andamento" &&
    previa && previa.revisao === meta.revisao && previa.expiraEm > Date.now() ? previa.rascunho : null };
}

export async function atualizarPreviaOperador(gestorId: number, operadorId: number, input: z.infer<typeof previaOperadorInput>) {
  return comOperadorAtivo(gestorId, operadorId, async tx => {
    const [meta] = await tx.update(om).set({
      previa: input.rascunho ? { rascunho: input.rascunho, revisao: input.revisao, expiraEm: Date.now() + 60_000 } : null,
    }).where(and(eq(om.id, input.id), eq(om.gestorId, gestorId), eq(om.operadorId, operadorId),
      eq(om.status, "andamento"), eq(om.revisao, input.revisao), isNull(om.lixeiraEm))).returning({ id: om.id });
    if (!meta) throw operacaoMudou();
    return { atualizado: true };
  });
}

export async function iniciarMetaOperador(gestorId: number, operadorId: number, id: string) {
  return comOperadorAtivo(gestorId, operadorId, async tx => {
    const [meta] = await tx.update(om).set({ status: "andamento", atualizadaEm: new Date(), revisao: sql`${om.revisao} + 1` })
      .where(and(eq(om.id, id), eq(om.gestorId, gestorId), eq(om.operadorId, operadorId), eq(om.status, "enviada"), isNull(om.lixeiraEm)))
      .returning(detalheOperador);
    if (!meta) throw operacaoMudou();
    return meta;
  });
}

export async function salvarMetaOperador(gestorId: number, operadorId: number, input: z.infer<typeof salvarOperacaoInput>) {
  const linhas = calcularLinhasOperador(input.linhas);
  const resultado = linhas.reduce((total, linha) => total + centavos(linha.resultado), input.receita);
  const depositado = linhas.reduce((total, linha) => total + centavos(linha.deposito), 0);
  const depositos = linhas.filter(linha => linha.deposito > 0).length;
  return comOperadorAtivo(gestorId, operadorId, async tx => {
    const [meta] = await tx.update(om).set({
      linhas, resultado, depositado, depositos, receita: input.receita, previa: null,
      status: input.bauConfirmado ? "finalizada" : "andamento",
      atualizadaEm: new Date(), revisao: sql`${om.revisao} + 1`,
    }).where(and(eq(om.id, input.id), eq(om.gestorId, gestorId), eq(om.operadorId, operadorId),
      eq(om.status, "andamento"), eq(om.revisao, input.revisao), isNull(om.lixeiraEm))).returning(detalheOperador);
    if (!meta) throw operacaoMudou();
    return meta;
  });
}

export async function pedirEdicaoOperador(gestorId: number, operadorId: number, id: string, motivo: string | undefined) {
  return comOperadorAtivo(gestorId, operadorId, async tx => {
    const agora = new Date();
    const [meta] = await tx.update(om).set({ pedidoEdicaoEm: agora, motivoEdicao: motivo || null, atualizadaEm: agora })
      .where(and(eq(om.id, id), eq(om.gestorId, gestorId), eq(om.operadorId, operadorId),
        eq(om.status, "finalizada"), isNull(om.pedidoEdicaoEm), isNull(om.lixeiraEm))).returning(detalheOperador);
    if (!meta) throw new TRPCError({ code: "CONFLICT", message: "Só é possível pedir a edição de um relatório finalizado sem pedido pendente." });
    return meta;
  });
}

export async function liberarEdicaoOperador(gestorId: number, id: string) {
  const db = await ensureOperadoresSchema();
  const agora = new Date();
  const [meta] = await db.update(om).set({
    status: "andamento", pedidoEdicaoEm: null, edicaoLiberadaEm: agora,
    atualizadaEm: agora, revisao: sql`${om.revisao} + 1`,
  }).where(and(eq(om.id, id), eq(om.gestorId, gestorId), eq(om.status, "finalizada"), isNull(om.lixeiraEm),
    sql`${om.pedidoEdicaoEm} IS NOT NULL`,
    sql`EXISTS (SELECT 1 FROM ${ov} WHERE ${ov.gestorId} = ${om.gestorId} AND ${ov.operadorId} = ${om.operadorId} AND ${ov.ativo})`,
  )).returning(detalheGestorOperador);
  if (!meta) throw new TRPCError({ code: "CONFLICT", message: "Não há pedido pendente de um operador ativo para este relatório." });
  return meta;
}

let blocosNotasReady: Promise<void> | undefined;
async function ensureBlocosNotasSchema() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco indisponível." });
  blocosNotasReady ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:blocos-notas'))`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS blocos_notas (
      user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      texto text NOT NULL, revisao integer NOT NULL, salvo_em timestamp NOT NULL
    )`);
    await tx.execute(sql`ALTER TABLE blocos_notas ENABLE ROW LEVEL SECURITY`);
  }).catch(error => { blocosNotasReady = undefined; throw error; });
  await blocosNotasReady;
  return db;
}

const dadosBlocoNotas = { texto: blocosNotas.texto, revisao: blocosNotas.revisao, salvoEm: blocosNotas.salvoEm };

export async function obterBlocoNotas(userId: number) {
  const db = await ensureBlocosNotasSchema();
  const [nota] = await db.select(dadosBlocoNotas).from(blocosNotas).where(eq(blocosNotas.userId, userId));
  return nota ?? { texto: "", revisao: 0, salvoEm: null };
}

export async function salvarBlocoNotas(userId: number, { texto, revisao }: Pick<z.infer<typeof salvarBlocoNotasInput>, "texto" | "revisao">) {
  const db = await ensureBlocosNotasSchema();
  const dados = { texto, revisao: revisao + 1, salvoEm: new Date() };
  const [salva] = revisao === 0
    ? await db.insert(blocosNotas).values({ userId, ...dados }).onConflictDoNothing().returning(dadosBlocoNotas)
    : await db.update(blocosNotas).set(dados).where(and(eq(blocosNotas.userId, userId), eq(blocosNotas.revisao, revisao)))
      .returning(dadosBlocoNotas);
  if (salva) return salva;
  const atual = await obterBlocoNotas(userId);
  if (atual.revisao > 0 && atual.texto === texto) return atual;
  throw new TRPCError({ code: "CONFLICT", message: "O bloco de notas mudou em outra aba ou aparelho." });
}

let metasFaturamentoReady: Promise<void> | undefined;
async function ensureMetasFaturamentoSchema() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco indisponível." });
  metasFaturamentoReady ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:meta-faturamento'))`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS metas_faturamento (
      user_id integer PRIMARY KEY REFERENCES users(id), meta jsonb NOT NULL
    )`);
    await tx.execute(sql`ALTER TABLE metas_faturamento ADD COLUMN IF NOT EXISTS aviso_exibido boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS aviso_diario_em date`);
    await tx.execute(sql`UPDATE metas_faturamento SET aviso_diario_em = (meta->>'data')::date
      WHERE aviso_diario_em IS NULL AND aviso_exibido AND meta->>'tipo' = 'hoje'`);
    await tx.execute(sql`ALTER TABLE metas_faturamento ENABLE ROW LEVEL SECURITY`);
  }).catch(error => { metasFaturamentoReady = undefined; throw error; });
  await metasFaturamentoReady;
  return db;
}

export async function obterMetaFaturamento(userId: number) {
  const db = await ensureMetasFaturamentoSchema();
  const [salva] = await db.select({ meta: metasFaturamento.meta }).from(metasFaturamento).where(eq(metasFaturamento.userId, userId));
  return salva?.meta ?? null;
}

export async function salvarMetaFaturamento(userId: number, entrada: MetaFaturamento) {
  const db = await ensureMetasFaturamentoSchema();
  const meta = metaParaDia(entrada, diaEmBrasilia());
  const mesmaMetaDiaria = sql`${metasFaturamento.meta}->>'tipo' = 'hoje' AND excluded.meta->>'tipo' = 'hoje'
    AND ${metasFaturamento.meta}->>'valorCentavos' = excluded.meta->>'valorCentavos'`;
  await db.insert(metasFaturamento).values({ userId, meta }).onConflictDoUpdate({
    target: metasFaturamento.userId,
    set: {
      meta,
      avisoExibido: sql`CASE WHEN ${metasFaturamento.meta} = excluded.meta THEN ${metasFaturamento.avisoExibido} ELSE false END`,
      avisoDiarioEm: sql`CASE WHEN ${mesmaMetaDiaria} THEN ${metasFaturamento.avisoDiarioEm} ELSE NULL END`,
    },
  });
  return meta;
}

export async function registrarAvisoMetaFaturamento(userId: number, meta: MetaFaturamento) {
  const db = await ensureMetasFaturamentoSchema();
  if (meta.tipo === "hoje") {
    const hoje = diaEmBrasilia();
    if (meta.data !== hoje) return { exibir: false };
    const [marcada] = await db.update(metasFaturamento).set({ avisoDiarioEm: hoje })
      .where(and(eq(metasFaturamento.userId, userId),
        sql`${metasFaturamento.meta}->>'tipo' = 'hoje' AND ${metasFaturamento.meta}->>'valorCentavos' = ${String(meta.valorCentavos)}`,
        sql`${metasFaturamento.avisoDiarioEm} IS DISTINCT FROM ${hoje}::date`))
      .returning({ userId: metasFaturamento.userId });
    return { exibir: Boolean(marcada) };
  }
  const [marcada] = await db.update(metasFaturamento).set({ avisoExibido: true })
    .where(and(eq(metasFaturamento.userId, userId), eq(metasFaturamento.meta, meta), eq(metasFaturamento.avisoExibido, false)))
    .returning({ userId: metasFaturamento.userId });
  return { exibir: Boolean(marcada) };
}

export async function createUserWithPassword(data: {
  subscriptionExpiresAt?: Date|null;
  name: string;
  email: string;
  password: string;
  role?: 'user' | 'admin';
}) {
  const db = await getDb();
  if (!db) throw new Error('Database not available');
  data.email=data.email.trim().toLowerCase();
  if(!data.name.trim() || (data.role!=="admin" && !(data.subscriptionExpiresAt && +data.subscriptionExpiresAt>Date.now())))throw new TRPCError({code:"BAD_REQUEST",message:"Informe o nome e um prazo futuro."});
  const passwordHash = await bcrypt.hash(data.password, 12);
  const openId = `local_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return db.transaction(async t=>{
    // Serializa o recadastro com renovações e tentativas simultâneas.
    await t.execute(sql`SELECT pg_advisory_xact_lock(hashtext('prime:cakto:email:'||${data.email}::text))`);
    const antiga = await contaDoEmail(t, data.email);
    if (antiga) {
      if (antiga.role !== "user" || antiga.loginMethod !== "excluido" || antiga.isActive !== 0)
        throw new TRPCError({ code: "CONFLICT", message: "Este e-mail já tem uma conta. Se estiver bloqueada, desbloqueie pelo painel." });
      // Cadastro novo, nunca entrega relatórios ou sessões da pessoa anterior.
      await t.update(users).set({ email: null, updatedAt: new Date() }).where(eq(users.id, antiga.id));
    }
    const [inserido]=await t.insert(users).values({
    name: data.name,
    email: data.email,
    passwordHash,
    openId,
    role: data.role ?? 'user',
    subscriptionStatus: 'active',subscriptionExpiresAt:data.subscriptionExpiresAt??null,
    isActive: 1,
    lastSignedIn: new Date(),
  }).returning();
  return inserido;
  });
}

export async function verifyUserPassword(email: string, password: string) {
  const user = await getUserByEmail(email);
  if (!user || !user.passwordHash || user.loginMethod==="excluido") return null;
  if (!user.isActive) return null;
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return null;
  return user;
}

export async function updateUserPassword(userId: number, newPassword: string) {
  const db = await getDb();
  if (!db) return;
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await db.update(users).set({ passwordHash } as any).where(eq(users.id, userId));
}

export async function updateUserSubscription(userId: number, data: {
  subscriptionStatus: 'active' | 'inactive' | 'trial';
  subscriptionExpiresAt?: Date | null;
  meses?: number;
}) {
  const { registrarPrazoManual } = await import("./afiliados");
  return registrarPrazoManual(userId,data);
}

export async function toggleUserActive(userId:number,isActive:boolean,admin:number){
 const db=await getDb();if(!db)throw new TRPCError({code:"SERVICE_UNAVAILABLE"});
 if(admin===userId)throw new TRPCError({code:"FORBIDDEN",message:"Você não pode bloquear a própria conta."});
 const [u]=await db.update(users).set({isActive:isActive?1:0,updatedAt:new Date(),
 ...(!isActive?{openId:sql`case when ${users.openId} ~ '^(local_|cakto_)' then ${"local_"+codigoCakto()} else ${users.openId} end`}:{})})
   .where(and(eq(users.id,userId),sql`${users.loginMethod} IS DISTINCT FROM 'excluido'`)).returning({id:users.id});
 if(!u)throw new TRPCError({code:"NOT_FOUND",message:"Conta não disponível."});
}
export async function excluirConta(id:number,admin:number,email:string){
 const db=await getDb();if(!db)throw new TRPCError({code:"SERVICE_UNAVAILABLE"});
 return db.transaction(async t=>{
 const [u]=await t.select().from(users).where(eq(users.id,id)).for("update");
 if(!u||u.loginMethod==="excluido")throw new TRPCError({code:"NOT_FOUND",message:"Conta não encontrada."});
 validarExclusao(u,admin,email);
 await t.update(users).set({isActive:0,loginMethod:"excluido",email:null,passwordHash:null,subscriptionStatus:"inactive",updatedAt:new Date()}).where(eq(users.id,id));
 if((await t.execute(sql`select to_regclass('prime_cobranca_contato') as nome`))[0]?.nome)await t.execute(sql`delete from prime_cobranca_contato where usuario=${id}`);
 return {success:true};
 });
}

// Casas queries
let metaRecargaReady: Promise<unknown> | undefined;

async function ensureMetaRecargaSchema() {
  const db = await getDb();
  if (!db) return null;
  metaRecargaReady ??= db.execute(sql`ALTER TABLE casas
    ADD COLUMN IF NOT EXISTS "metaRecarga" NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS "salarioRecarga" NUMERIC(10, 2)`)
    .catch(error => {
      metaRecargaReady = undefined;
      throw error;
    });
  await metaRecargaReady;
  return db;
}

export async function getCasasByUserId(userId: number): Promise<Casa[]> {
  const db = await ensureMetaRecargaSchema();
  if (!db) return [];
  return db.select().from(casas).where(eq(casas.userId, userId));
}

export async function getNomeCasa(userId: number, casaId: string): Promise<string | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const [casa] = await db.select({ nome: casas.nome }).from(casas)
    .where(and(eq(casas.id, casaId), eq(casas.userId, userId))).limit(1);
  return casa?.nome;
}

export async function createCasa(casa: InsertCasa): Promise<Casa | null> {
  const db = await ensureMetaRecargaSchema();
  if (!db) return null;
  await db.insert(casas).values(casa);
  return db.select().from(casas).where(eq(casas.id, casa.id)).limit(1).then(r => r[0] || null);
}

export async function updateCasa(id: string, userId: number, data: Partial<InsertCasa>): Promise<void> {
  const db = await ensureMetaRecargaSchema();
  if (!db) return;
  await db.update(casas).set({ ...data, atualizadoEm: new Date() }).where(and(eq(casas.id, id), eq(casas.userId, userId)));
}

export async function deleteCasa(id: string, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(casas).where(and(eq(casas.id, id), eq(casas.userId, userId)));
}

// Relatórios queries
export async function getRelatoriosByUserId(userId: number): Promise<Relatorio[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(relatorios).where(eq(relatorios.userId, userId));
}

export async function getIdsRelatoriosReordenaveis(userId: number, ids: string[]): Promise<string[]> {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponivel.");
  const rows = await db.select({ id: relatorios.id }).from(relatorios).where(and(
    eq(relatorios.userId, userId),
    eq(relatorios.status, "ativo"),
    isNull(relatorios.reembolso),
    inArray(relatorios.id, ids),
  ));
  return rows.map(row => row.id);
}

let ordemRelatoriosReady: Promise<unknown> | undefined;

async function ensureOrdemRelatoriosSchema() {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponivel.");
  ordemRelatoriosReady ??= db.execute(sql`CREATE TABLE IF NOT EXISTS "ordemRelatorios" (
    "userId" INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    ids JSONB NOT NULL
  )`).catch(error => {
    ordemRelatoriosReady = undefined;
    throw error;
  });
  await ordemRelatoriosReady;
  return db;
}

export async function getOrdemRelatorios(userId: number): Promise<string[]> {
  const db = await ensureOrdemRelatoriosSchema();
  const [row] = await db.select({ ids: ordemRelatorios.ids }).from(ordemRelatorios)
    .where(eq(ordemRelatorios.userId, userId));
  return row?.ids ?? [];
}

export async function salvarOrdemRelatorios(userId: number, ids: string[]): Promise<void> {
  const db = await ensureOrdemRelatoriosSchema();
  await db.insert(ordemRelatorios).values({ userId, ids })
    .onConflictDoUpdate({ target: ordemRelatorios.userId, set: { ids } });
}

/** Garante as colunas extras na tabela relatorios (sem migration manual). */
export async function ensureRelatorioPrazo(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS prazo text`);
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS "finalizadoEm" timestamp`);
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS etiqueta text`);
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS jogos text`);
    await db.execute(sql`ALTER TABLE casas ADD COLUMN IF NOT EXISTS "redeNome" text`);
    await db.execute(sql`ALTER TABLE contas ADD COLUMN IF NOT EXISTS maquina text`);
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS reembolso text`);
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS "reembolsadoEm" timestamp`);
    await db.execute(sql`ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS "valorReembolso" numeric(10,2)`);
    await db.execute(sql`ALTER TABLE casas ADD COLUMN IF NOT EXISTS reembolso text`);
    await db.execute(sql`ALTER TABLE casas ADD COLUMN IF NOT EXISTS "reembolsadoEm" timestamp`);
    // Backfill: relatórios finalizados que ficaram sem data de finalização recebem a última atualização
    // (evita que o lucro seja atribuído à data de CRIAÇÃO no Faturamento). Só toca em quem está NULL.
    await db.execute(sql`UPDATE relatorios SET "finalizadoEm" = "atualizadoEm" WHERE status = 'finalizado' AND "finalizadoEm" IS NULL`);
    console.log("[Relatorios] Colunas extras prontas.");
  } catch (e) {
    console.error("[Relatorios] Falha ao criar colunas:", e);
  }
}

export async function getRelatorioById(id: string, userId: number): Promise<Relatorio | null> {
  const db = await getDb();
  if (!db) return null;
  return db.select().from(relatorios).where(and(eq(relatorios.id, id), eq(relatorios.userId, userId))).limit(1).then(r => r[0] || null);
}

export async function createRelatorio(relatorio: InsertRelatorio, iniciarMeta = false): Promise<Relatorio | null> {
  const db = await (iniciarMeta ? ensureMetaRecargaSchema() : getDb());
  if (!db) return null;
  if (iniciarMeta) {
    return db.transaction(async tx => {
      const [meta] = await tx.select({ metaRecarga: casas.metaRecarga, salarioRecarga: casas.salarioRecarga })
        .from(casas).where(and(eq(casas.id, relatorio.casaId), eq(casas.userId, relatorio.userId),
          eq(casas.status, "ativa"), isNull(casas.reembolso))).for("update");
      if (!meta) throw new TRPCError({ code: "NOT_FOUND", message: "A meta não está disponível." });
      const [vinculado] = await tx.select({ id: relatorios.id }).from(relatorios)
        .where(and(eq(relatorios.casaId, relatorio.casaId), eq(relatorios.userId, relatorio.userId),
          ne(relatorios.status, "lixeira"))).limit(1);
      if (vinculado) throw new TRPCError({ code: "CONFLICT", message: "Esta meta já tem um relatório." });

      const [criado] = await tx.insert(relatorios).values({
        ...relatorio,
        cooperacao: relatorio.cooperacao ?? (meta.metaRecarga != null ? meta.salarioRecarga : null) ?? "0",
      }).returning();
      return criado ?? null;
    });
  }
  await db.insert(relatorios).values(relatorio);
  return db.select().from(relatorios).where(eq(relatorios.id, relatorio.id)).limit(1).then(r => r[0] || null);
}

export async function updateRelatorio(
  id: string,
  userId: number,
  data: Partial<InsertRelatorio>,
  options?: { compartilharJogos?: { texto: string }; finalizarMeta?: boolean },
) {
  const match = and(eq(relatorios.id, id), eq(relatorios.userId, userId));
  const agora = new Date();
  const { finalizadoEm: dataLegada, ...dados } = data;
  const fechamentoLegado = sql`case when ${relatorios.status} = 'finalizado' then ${relatorios.atualizadoEm} end`;
  const primeiraData = data.status === "finalizado"
    ? sql`coalesce(${fechamentoLegado}, ${agora.toISOString()}::timestamp)`
    : data.status === "ativo" ? fechamentoLegado
      : dataLegada ? sql`${dataLegada.toISOString()}::timestamp` : null;
  const atualizacao = {
    ...dados,
    atualizadoEm: agora,
    ...(primeiraData && { finalizadoEm: sql`coalesce(${relatorios.finalizadoEm}, ${primeiraData})` }),
  };
  const campos = { casaId: relatorios.casaId, finalizadoEm: relatorios.finalizadoEm, atualizadoEm: relatorios.atualizadoEm };
  const compartilhamento = options?.compartilharJogos;
  const jogos = data.jogos?.trim() ?? "";
  if (compartilhamento) {
    if (data.status !== "finalizado" || data.jogos === undefined || (!jogos && !compartilhamento.texto.trim())) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Para compartilhar, finalize o relatório e informe jogos ou uma observação." });
    }
  }
  const db = compartilhamento ? await ensureFeedRedeSchema() : await getDb();
  if (!db) throw new Error("Banco indisponível.");
  if (compartilhamento || options?.finalizarMeta) {
    return db.transaction(async tx => {
      const [relatorio] = await tx.update(relatorios).set(atualizacao)
        .where(and(match, eq(relatorios.status, "ativo")))
        .returning(campos);
      if (!relatorio) {
        const [existente] = await tx.select({ id: relatorios.id }).from(relatorios).where(match);
        if (!existente) throw new TRPCError({ code: "NOT_FOUND", message: "Relatório não encontrado." });
        throw new TRPCError({ code: "CONFLICT", message: "O relatório não está mais ativo." });
      }
      let dataFimMeta: string | null = null;
      if (options?.finalizarMeta) {
        const dia = diaEmBrasilia(relatorio.finalizadoEm ?? agora);
        const [casa] = await tx.update(casas).set({
          status: "finalizada", atualizadoEm: agora,
          dataFim: sql`case when ${casas.status} = 'finalizada' then coalesce(${casas.dataFim}, ${dia}::date) else ${dia}::date end`,
        }).where(and(eq(casas.id, relatorio.casaId), eq(casas.userId, userId),
          inArray(casas.status, ["ativa", "finalizada"]))).returning({ dataFim: sql<string>`${casas.dataFim}::text` });
        if (!casa) throw new TRPCError({ code: "CONFLICT", message: "A meta vinculada não está disponível para finalizar." });
        dataFimMeta = casa.dataFim;
      }
      if (compartilhamento) await registrarJogosDaRede(tx, id, userId, { jogos, texto: compartilhamento.texto });
      return { ...relatorio, dataFimMeta };
    });
  }
  const [relatorio] = await db.update(relatorios).set(atualizacao).where(match).returning(campos);
  if (!relatorio) throw new TRPCError({ code: "NOT_FOUND", message: "Relatório não encontrado." });
  return { ...relatorio, dataFimMeta: null };
}

export async function deleteRelatorio(id: string, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(relatorios).where(and(eq(relatorios.id, id), eq(relatorios.userId, userId)));
}

export async function concluirReembolsoRelatorio(id: string, userId: number, valor: number) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível.");
  const agora = new Date();
  return db.transaction(async tx => {
    const [rel] = await tx.update(relatorios).set({
      valorReembolso: valor.toFixed(2), reembolso: "concluido", status: "finalizado",
      reembolsadoEm: agora, finalizadoEm: sql`coalesce(${relatorios.finalizadoEm}, ${agora.toISOString()}::timestamp)`, atualizadoEm: agora,
    }).where(and(eq(relatorios.id, id), eq(relatorios.userId, userId),
      eq(relatorios.status, "ativo"), eq(relatorios.reembolso, "pendente"))).returning();
    if (!rel) return null;
    const dia = diaEmBrasilia(rel.finalizadoEm ?? agora);
    const [casa] = await tx.update(casas).set({
      status: "finalizada", dataFim: sql`case when ${casas.status} = 'finalizada' then coalesce(${casas.dataFim}, ${dia}::date) else ${dia}::date end`,
      reembolso: "concluido", reembolsadoEm: agora, atualizadoEm: agora,
    }).where(and(eq(casas.id, rel.casaId), eq(casas.userId, userId),
      inArray(casas.status, ["ativa", "finalizada"]))).returning({ id: casas.id });
    if (!casa) throw new Error("A meta vinculada não está disponível para finalizar.");
    return rel;
  });
}

export async function salvarValorReembolso(id: string, userId: number, valor: number) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível.");
  const [rel] = await db.update(relatorios)
    .set({ valorReembolso: valor.toFixed(2), atualizadoEm: new Date() })
    .where(and(eq(relatorios.id, id), eq(relatorios.userId, userId),
      eq(relatorios.status, "ativo"), eq(relatorios.reembolso, "pendente")))
    .returning({ id: relatorios.id });
  return Boolean(rel);
}

// Contas queries
export async function getContasByUserId(userId: number): Promise<Conta[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(contas).where(eq(contas.userId, userId));
}

export async function createConta(conta: InsertConta): Promise<Conta | null> {
  const db = await getDb();
  if (!db) return null;
  await db.insert(contas).values(conta);
  return db.select().from(contas).where(eq(contas.id, conta.id)).limit(1).then(r => r[0] || null);
}

export async function updateConta(id: string, userId: number, data: Partial<InsertConta>): Promise<void> {
  const db = await getDb();
  if (!db) return;
  if (!Object.keys(data).length) return;
  await db.update(contas).set(data).where(and(eq(contas.id, id), eq(contas.userId, userId)));
}

export async function deleteConta(id: string, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(contas).where(and(eq(contas.id, id), eq(contas.userId, userId)));
}

// Funcoes de configuracoes de usuario
let settingsReady: Promise<unknown> | undefined;

async function ensureSharedSettingsSchema() {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  settingsReady ??= db.execute(sql`ALTER TABLE "userSettings" ADD COLUMN IF NOT EXISTS tema TEXT`)
    .catch(error => {
      settingsReady = undefined;
      throw error;
    });
  await settingsReady;
  return db;
}

export async function getUserSettings(userId: number): Promise<UserSettings | null> {
  const db = await ensureSharedSettingsSchema();
  const result = await db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1);
  return result[0] || null;
}

export async function getPrimaryAdminId(): Promise<number | undefined> {
  const db = await getDb();
  if (!db) return;
  const [admin] = await db.select({ id: users.id }).from(users)
    .where(eq(users.role, "admin"))
    .orderBy(sql`(${users.openId} IS NOT DISTINCT FROM ${ENV.ownerOpenId}) DESC`, asc(users.id))
    .limit(1);
  return admin?.id;
}

export async function updateUserSettings(userId: number, data: Partial<UserSettings>): Promise<void> {
  const db = await ensureSharedSettingsSchema();
  if (!Object.keys(data).length) return;
  const settings = { ...data, userId, atualizadoEm: new Date() };
  await db.insert(userSettings).values(settings)
    .onConflictDoUpdate({ target: userSettings.userId, set: settings });
}

// Gastos Proxy queries
export async function getGastosProxyByUserId(userId: number): Promise<GastoProxy[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(gastosProxy).where(eq(gastosProxy.userId, userId)).orderBy(desc(gastosProxy.data));
}

export async function createGastoProxy(gasto: InsertGastoProxy): Promise<GastoProxy | null> {
  const db = await getDb();
  if (!db) return null;
  await db.insert(gastosProxy).values(gasto);
  return db.select().from(gastosProxy).where(eq(gastosProxy.id, gasto.id)).limit(1).then(r => r[0] || null);
}

// Despesas são privadas: o filtro pela conta impede alterar ou excluir o registro de outro usuário.
const gastoDoUsuario = (id: string, userId: number) => and(eq(gastosProxy.id, id), eq(gastosProxy.userId, userId));

export async function updateGastoProxy(id: string, userId: number, data: Partial<Omit<InsertGastoProxy, "id" | "userId">>): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  const filtro = gastoDoUsuario(id, userId);
  const [salvo] = Object.values(data).some(valor => valor !== undefined)
    ? await db.update(gastosProxy).set(data).where(filtro).returning({ id: gastosProxy.id })
    : await db.select({ id: gastosProxy.id }).from(gastosProxy).where(filtro);
  if (!salvo) throw new TRPCError({ code: "NOT_FOUND", message: "Despesa não encontrada." });
}

export async function deleteGastoProxy(id: string, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  const [apagado] = await db.delete(gastosProxy).where(gastoDoUsuario(id, userId)).returning({ id: gastosProxy.id });
  if (!apagado) throw new TRPCError({ code: "NOT_FOUND", message: "Despesa não encontrada." });
}

export async function getTotalGastosProxy(userId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const result = await db.select().from(gastosProxy).where(eq(gastosProxy.userId, userId));
  return result.reduce((sum, gasto) => sum + parseFloat(gasto.valor.toString()), 0);
}

// ── Receitas manuais (bônus / ganhos avulsos) ──
let receitasReady: Promise<void> | undefined;
async function ensureReceitasSchema() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco indisponível." });
  receitasReady ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:receitas'))`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS receitas (
      id varchar(64) PRIMARY KEY,
      "userId" integer NOT NULL,
      valor numeric(10,2) NOT NULL,
      descricao text,
      data date NOT NULL,
      "criadoEm" timestamp DEFAULT now() NOT NULL
    )`);
    await tx.execute(sql`ALTER TABLE receitas
      ADD COLUMN IF NOT EXISTS casa_id varchar(64), ADD COLUMN IF NOT EXISTS casa_nome text, ADD COLUMN IF NOT EXISTS jogos text,
      ADD COLUMN IF NOT EXISTS plataforma_id text, ADD COLUMN IF NOT EXISTS tipo_receita text,
      ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'manual', ADD COLUMN IF NOT EXISTS blogueiro text,
      ADD COLUMN IF NOT EXISTS quantidade_deps integer, ADD COLUMN IF NOT EXISTS proxima_nota text,
      ADD COLUMN IF NOT EXISTS montante_alvo numeric(10,2), ADD COLUMN IF NOT EXISTS composicao jsonb`);
    await tx.execute(sql`ALTER TABLE receitas ENABLE ROW LEVEL SECURITY`);
  }).catch(error => { receitasReady = undefined; throw error; });
  await receitasReady;
  return db;
}

export async function ensureReceitasTable(): Promise<void> {
  try { await ensureReceitasSchema(); }
  catch (e) { console.error("[Receitas] Falha ao preparar tabela:", e); }
}

const camposReceita = { ...getTableColumns(receitas), data: sql<string>`${receitas.data}::text` };

export async function getReceitasByUserId(userId: number): Promise<Receita[]> {
  const db = await ensureReceitasSchema();
  return db.select(camposReceita).from(receitas).where(eq(receitas.userId, userId)).orderBy(desc(receitas.data), desc(receitas.criadoEm));
}

export async function resolverCasaDaReceita(userId: number, casa: z.infer<typeof casaDaReceitaInput> | undefined) {
  if (casa === undefined) return {};
  if (!casa) return { casaId: null, casaNome: null, plataformaId: null };
  if (casa.tipo === "manual") return { casaId: null, casaNome: casa.nome, plataformaId: null };
  if (casa.tipo === "plataforma") {
    const db = await ensurePlataformasTable();
    const [compartilhada] = await db.select({ nome: plataformas.nome }).from(plataformas).where(eq(plataformas.id, casa.id));
    const plataforma = compartilhada ?? (await db.select({ nome: plataformasPessoais.nome }).from(plataformasPessoais)
      .where(and(eq(plataformasPessoais.id, casa.id), eq(plataformasPessoais.userId, userId))))[0];
    if (!plataforma) throw new TRPCError({ code: "NOT_FOUND", message: "Plataforma não encontrada no seu catálogo." });
    return { casaId: null, casaNome: plataforma.nome, plataformaId: casa.id };
  }
  const nome = await getNomeCasa(userId, casa.id);
  if (!nome) throw new TRPCError({ code: "NOT_FOUND", message: "Casa não encontrada na sua conta." });
  return { casaId: casa.id, casaNome: nome, plataformaId: null };
}

export async function createReceita(receita: InsertReceita): Promise<Receita> {
  const db = await ensureReceitasSchema();
  const [criada] = await db.insert(receitas).values(receita).returning(camposReceita);
  if (!criada) throw new Error("Receita não gravada.");
  return criada;
}

const receitaDoUsuario = (id: string, userId: number) => and(eq(receitas.id, id), eq(receitas.userId, userId));

export async function updateReceita(id: string, userId: number, data: Partial<Omit<InsertReceita, "id" | "userId" | "origem">>): Promise<Receita> {
  const db = await ensureReceitasSchema();
  const filtro = and(
    receitaDoUsuario(id, userId),
    exigeOrigemBlogueiros(data) ? eq(receitas.origem, "blogueiros") : undefined,
    data.valor !== undefined && !data.composicao ? isNull(receitas.composicao) : undefined,
  );
  const [salva] = Object.keys(data).length
    ? await db.update(receitas).set(data).where(filtro).returning(camposReceita)
    : await db.select(camposReceita).from(receitas).where(filtro);
  if (!salva) throw new TRPCError({ code: "NOT_FOUND", message: "Receita não encontrada." });
  return salva;
}

export async function deleteReceita(id: string, userId: number): Promise<void> {
  const db = await ensureReceitasSchema();
  const [apagada] = await db.delete(receitas).where(receitaDoUsuario(id, userId)).returning({ id: receitas.id });
  if (!apagada) throw new TRPCError({ code: "NOT_FOUND", message: "Receita não encontrada." });
}

// Queries para slots
let slotsReady: Promise<void> | undefined;

export async function ensureSlotsTable() {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  slotsReady ??= db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:slots'))`);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS slots (
        id SERIAL PRIMARY KEY, provider TEXT NOT NULL, performance TEXT NOT NULL,
        name TEXT NOT NULL UNIQUE, tag TEXT NOT NULL DEFAULT '', image TEXT,
        hidden BOOLEAN NOT NULL DEFAULT FALSE, "criadoEm" TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await tx.execute(sql`ALTER TABLE slots ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE`);
  }).catch(error => {
    slotsReady = undefined;
    throw error;
  });
  await slotsReady;
  return db;
}

export async function getSlots(): Promise<Slot[]> {
  const db = await ensureSlotsTable();
  return db.select().from(slots).orderBy(desc(slots.criadoEm));
}

export async function createSlot(slot: InsertSlot): Promise<Slot | null> {
  const db = await ensureSlotsTable();
  await db.insert(slots).values(slot);
  return db.select().from(slots).where(eq(slots.name, slot.name)).limit(1).then(r => r[0] || null);
}

export async function updateSlot(id: number, data: Partial<InsertSlot>): Promise<void> {
  const db = await ensureSlotsTable();
  await db.update(slots).set(data).where(eq(slots.id, id));
}

export async function deleteSlot(id: number): Promise<void> {
  const db = await ensureSlotsTable();
  await db.delete(slots).where(eq(slots.id, id));
}

/** Oculta um slot pelo nome (usado p/ esconder um item do catálogo fixo). */
export async function hideSlotByName(name: string, provider: string, performance: string): Promise<void> {
  const db = await ensureSlotsTable();
  const existing = await db.select().from(slots).where(eq(slots.name, name)).limit(1).then(r => r[0]);
  if (existing) {
    await db.update(slots).set({ hidden: true }).where(eq(slots.id, existing.id));
  } else {
    await db.insert(slots).values({ name, provider, performance, tag: "", hidden: true });
  }
}

// ── Chaves PIX & Tags ──────────────────────────────────────────────────────
export async function ensureChavesPixTables(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS pix_tags (
      id varchar(64) PRIMARY KEY,
      "userId" integer NOT NULL,
      nome text NOT NULL,
      cor text NOT NULL,
      "criadoEm" timestamp DEFAULT now() NOT NULL
    )`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS chaves_pix (
      id varchar(64) PRIMARY KEY,
      "userId" integer NOT NULL,
      chave text NOT NULL,
      tipo text NOT NULL,
      banco text,
      "tagId" varchar(64),
      "criadoEm" timestamp DEFAULT now() NOT NULL
    )`);
    await ensureFeedRedeSchema();
    console.log("[ChavesPix] Tabelas prontas.");
  } catch (e) {
    console.error("[ChavesPix] Falha ao criar tabelas:", e);
  }
}

export async function getPixTags(userId: number): Promise<PixTag[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(pixTags).where(eq(pixTags.userId, userId)).orderBy(desc(pixTags.criadoEm));
}

export async function createPixTag(tag: InsertPixTag): Promise<PixTag | null> {
  const db = await getDb();
  if (!db) return null;
  await db.insert(pixTags).values(tag);
  return db.select().from(pixTags).where(eq(pixTags.id, tag.id)).limit(1).then(r => r[0] || null);
}

export async function deletePixTag(userId: number, id: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  // Remove a tag das chaves que a usavam e apaga a tag
  await db.update(chavesPix).set({ tagId: null }).where(and(eq(chavesPix.userId, userId), eq(chavesPix.tagId, id)));
  await db.delete(pixTags).where(and(eq(pixTags.userId, userId), eq(pixTags.id, id)));
}

export async function getChavesPix(userId: number): Promise<ChavePix[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(chavesPix).where(eq(chavesPix.userId, userId)).orderBy(desc(chavesPix.criadoEm));
}

export async function createChavesPix(list: InsertChavePix[]): Promise<void> {
  const db = await getDb();
  if (!db || list.length === 0) return;
  await db.insert(chavesPix).values(list);
}

export async function deleteChavesPix(userId: number, ids: string[]): Promise<void> {
  const db = await getDb();
  if (!db || ids.length === 0) return;
  await db.delete(chavesPix).where(and(eq(chavesPix.userId, userId), inArray(chavesPix.id, ids)));
}

export async function setTagChaves(userId: number, ids: string[], tagId: string | null): Promise<void> {
  const db = await getDb();
  if (!db || ids.length === 0) return;
  await db.update(chavesPix).set({ tagId }).where(and(eq(chavesPix.userId, userId), inArray(chavesPix.id, ids)));
}

// ── Feed compartilhado por rede ────────────────────────────────────────────
let feedRedeReady: Promise<void> | undefined;

async function ensureFeedRedeSchema() {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  feedRedeReady ??= db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:feed-rede'))`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS rede_notas (
      rede varchar(80) PRIMARY KEY,
      texto text,
      tom text DEFAULT 'neutro' NOT NULL,
      "atualizadoPor" text,
      "atualizadoEm" timestamp DEFAULT now() NOT NULL
    )`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS rede_avisos (
      id serial PRIMARY KEY, rede varchar(80) NOT NULL, texto text NOT NULL,
      tom text NOT NULL, autor text NOT NULL, "criadoEm" timestamptz DEFAULT now() NOT NULL
    )`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS rede_jogos (
      id serial PRIMARY KEY, rede varchar(80) NOT NULL, jogos text NOT NULL, texto text,
      autor text NOT NULL, "criadoEm" timestamptz DEFAULT now() NOT NULL
    )`);
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS rede_avisos_feed_idx ON rede_avisos (rede, "criadoEm" DESC, id DESC)`);
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS rede_jogos_feed_idx ON rede_jogos (rede, "criadoEm" DESC, id DESC)`);
    await tx.execute(sql`ALTER TABLE rede_notas ENABLE ROW LEVEL SECURITY`);
    await tx.execute(sql`ALTER TABLE rede_avisos ENABLE ROW LEVEL SECURITY`);
    await tx.execute(sql`ALTER TABLE rede_jogos ENABLE ROW LEVEL SECURITY`);
  }).catch(error => {
    feedRedeReady = undefined;
    throw error;
  });
  await feedRedeReady;
  return db;
}

const EMAIL_NO_FEED = /[\p{L}\p{N}.!#$%&'*+/=?^_`{|}~-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*/gu;
const textoDoFeed = (texto: string) => texto.trim().replace(EMAIL_NO_FEED, "[e-mail removido]");
const nomeDoFeed = (nome: string | null) => (
  nome?.replace(EMAIL_NO_FEED, "").replace(/<\s*>/g, "").trim() || "Operador"
);
const ordemAvisos = [desc(redeAvisos.criadoEm), desc(redeAvisos.id)];

export async function getRedeNotas(rede?: string) {
  const db = await ensureFeedRedeSchema();
  const redeLegada = sql<string>`upper(btrim(${redeNotas.rede}))`;
  const [legadas, novas] = await Promise.all([
    db.select().from(redeNotas).where(rede === undefined ? undefined : eq(redeLegada, rede)),
    rede === undefined
      ? db.selectDistinctOn([redeAvisos.rede]).from(redeAvisos).orderBy(redeAvisos.rede, ...ordemAvisos)
      : db.select().from(redeAvisos).where(eq(redeAvisos.rede, rede)).orderBy(...ordemAvisos),
  ]);
  const avisos = [
    ...novas.map(nota => ({
      id: `aviso:${nota.id}`, rede: nota.rede, texto: textoDoFeed(nota.texto),
      tom: nota.tom, atualizadoPor: nomeDoFeed(nota.autor), atualizadoEm: nota.criadoEm,
    })),
    ...legadas.flatMap(nota => nota.texto?.trim() ? [{
      id: `legado:${nota.rede}`, rede: nota.rede.trim().toUpperCase(), texto: textoDoFeed(nota.texto),
      tom: nota.tom, atualizadoPor: nomeDoFeed(nota.atualizadoPor), atualizadoEm: nota.atualizadoEm,
    }] : []),
  ].sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime());
  if (rede !== undefined) return avisos;
  // O Dashboard legado usa a rede como chave e exibe só a prévia mais recente.
  const vistas = new Set<string>();
  return avisos.filter(aviso => {
    if (vistas.has(aviso.rede)) return false;
    vistas.add(aviso.rede);
    return true;
  });
}

export async function publicarAvisoDaRede(
  rede: string, texto: string, tom: typeof redeAvisos.$inferInsert.tom, nome: string | null,
): Promise<void> {
  const db = await ensureFeedRedeSchema();
  await db.insert(redeAvisos).values({ rede, texto: textoDoFeed(texto), tom, autor: nomeDoFeed(nome) });
}

export async function getJogosDaRede(rede: string) {
  const db = await ensureFeedRedeSchema();
  const { jogos, autor, criadoEm, texto } = redeJogos;
  const publicacoes = await db.select({ jogos, autor, criadoEm, texto }).from(redeJogos)
    .where(eq(redeJogos.rede, rede)).orderBy(desc(criadoEm), desc(redeJogos.id));
  return publicacoes.map(item => ({
    jogos: textoDoFeed(item.jogos), autor: nomeDoFeed(item.autor), criadoEm: item.criadoEm,
    texto: item.texto ? textoDoFeed(item.texto) || null : null,
  }));
}

type TransacaoDb = Parameters<Parameters<NonNullable<Awaited<ReturnType<typeof getDb>>>["transaction"]>[0]>[0];

export async function registrarJogosDaRede(
  tx: TransacaoDb, relatorioId: string, userId: number, publicacao: { jogos: string; texto: string },
): Promise<void> {
  const jogos = publicacao.jogos.trim();
  const texto = publicacao.texto.trim();
  if ((!jogos && !texto) || jogos.length > 2000 || texto.length > 2000) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Informe jogos ou uma observação, com até 2.000 caracteres por campo." });
  }
  const [origem] = await tx.select({ rede: casas.redeNome, nome: users.name })
    .from(relatorios)
    .innerJoin(casas, and(eq(casas.id, relatorios.casaId), eq(casas.userId, relatorios.userId)))
    .innerJoin(users, eq(users.id, relatorios.userId))
    .where(and(eq(relatorios.id, relatorioId), eq(relatorios.userId, userId), eq(relatorios.status, "finalizado")));
  const rede = origem?.rede?.trim().toUpperCase();
  if (!origem || !rede || rede.length > 80 || rede.includes("@")) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Cadastre uma rede válida na meta antes de compartilhar os jogos." });
  }
  await tx.insert(redeJogos).values({
    rede, jogos: textoDoFeed(jogos), texto: textoDoFeed(texto) || null, autor: nomeDoFeed(origem.nome),
  });
}

let plataformasReady: Promise<void> | undefined;

export async function ensurePlataformasTable() {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  plataformasReady ??= db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:plataformas'))`);
    const [table] = await tx.execute<{ existing: boolean }>(sql`
      SELECT to_regclass('plataformas') IS NOT NULL AS existing
    `);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS plataformas (
        id TEXT PRIMARY KEY, nome TEXT NOT NULL, "diasPrazo" INTEGER NOT NULL,
        dia TEXT NOT NULL, "criadoEm" TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS plataformas_pessoais (
        id TEXT PRIMARY KEY, "userId" INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        nome TEXT NOT NULL, "diasPrazo" INTEGER NOT NULL, dia TEXT NOT NULL,
        "criadoEm" TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS plataformas_pessoais_user_id_idx ON plataformas_pessoais ("userId")`);
    await tx.execute(sql`ALTER TABLE plataformas_pessoais ENABLE ROW LEVEL SECURITY`);
    if (!table.existing) await tx.insert(plataformas).values(plataformasPadrao);
  }).catch(error => {
    plataformasReady = undefined;
    throw error;
  });
  await plataformasReady;
  return db;
}

export async function getPlataformas(): Promise<PlataformaDb[]> {
  const db = await ensurePlataformasTable();
  return db.select().from(plataformas)
    .orderBy(asc(plataformas.criadoEm), asc(plataformas.id));
}

export async function getPlataformasPessoais(userId: number): Promise<PlataformaDb[]> {
  const db = await ensurePlataformasTable();
  const { id, nome, diasPrazo, dia, criadoEm } = plataformasPessoais;
  return db.select({ id, nome, diasPrazo, dia, criadoEm }).from(plataformasPessoais)
    .where(eq(plataformasPessoais.userId, userId))
    .orderBy(asc(criadoEm), asc(id));
}

export async function importarPlataformasCompartilhadas(items: Omit<InsertPlataforma, "id">[], gerarId: () => string) {
  const db = await ensurePlataformasTable();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('capital-prime:plataformas'))`);
    const atuais = await tx.select({ nome: plataformas.nome, dia: plataformas.dia }).from(plataformas);
    const chave = (item: { nome: string; dia: string }) => JSON.stringify([item.nome.trim().toUpperCase(), item.dia.trim().toUpperCase()]);
    const existentes = new Set(atuais.map(chave));
    const novas = items.filter(item => {
      const key = chave(item);
      if (existentes.has(key)) return false;
      existentes.add(key);
      return true;
    });
    if (novas.length) await tx.insert(plataformas).values(novas.map(item => ({ ...item, id: gerarId() })));
    return novas.length;
  });
}

export async function createPlataforma(plat: InsertPlataforma, userId: number | null) {
  const db = await ensurePlataformasTable();
  if (userId === null) {
    const [created] = await db.insert(plataformas).values(plat).returning();
    return created;
  }
  const [created] = await db.insert(plataformasPessoais).values({ ...plat, userId }).returning();
  const { userId: owner, ...item } = created;
  return item;
}

export async function updatePlataforma(id: string, userId: number | null, data: Partial<InsertPlataforma>) {
  const db = await ensurePlataformasTable();
  const table = userId === null ? plataformas : plataformasPessoais;
  const scope = userId === null ? eq(plataformas.id, id)
    : and(eq(plataformasPessoais.id, id), eq(plataformasPessoais.userId, userId));
  const [updated] = await db.update(table).set(data).where(scope).returning({ id: table.id });
  return updated;
}

export async function deletePlataforma(id: string, userId: number | null) {
  const db = await ensurePlataformasTable();
  const table = userId === null ? plataformas : plataformasPessoais;
  const scope = userId === null ? eq(plataformas.id, id)
    : and(eq(plataformasPessoais.id, id), eq(plataformasPessoais.userId, userId));
  const [deleted] = await db.delete(table).where(scope).returning({ id: table.id });
  return deleted;
}

// ── Push Notifications ──
/** Cria a tabela de inscrições de push automaticamente (sem precisar de SQL manual). */
export async function ensurePushTable(): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS push_subscriptions (
      id serial PRIMARY KEY,
      user_id integer NOT NULL,
      endpoint text NOT NULL UNIQUE,
      subscription jsonb NOT NULL,
      criado_em timestamp DEFAULT now() NOT NULL
    )`);
    // device = 'mobile' | 'desktop' (para a opção "só celular")
    await db.execute(sql`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS device text`);
    // Acumulado de ciclos por dia (para o resumo diário no push)
    await db.execute(sql`CREATE TABLE IF NOT EXISTS push_daily (
      user_id integer NOT NULL,
      dia text NOT NULL,
      lucro numeric DEFAULT 0 NOT NULL,
      ciclos integer DEFAULT 0 NOT NULL,
      PRIMARY KEY (user_id, dia)
    )`);
    // Preferências de push por usuário
    await db.execute(sql`CREATE TABLE IF NOT EXISTS push_prefs (
      user_id integer PRIMARY KEY,
      so_celular boolean DEFAULT false NOT NULL
    )`);
    // Histórico de avisos (para o sino mostrar os ciclos passados)
    await db.execute(sql`CREATE TABLE IF NOT EXISTS push_log (
      id serial PRIMARY KEY,
      user_id integer NOT NULL,
      titulo text NOT NULL,
      corpo text NOT NULL,
      cor text,
      criado_em timestamp DEFAULT now() NOT NULL
    )`);
    console.log("[Push] Tabelas de push prontas.");
  } catch (e) {
    console.error("[Push] Falha ao criar tabelas de push:", e);
  }
}

/** Dia atual no horário do Brasil (UTC-3), formato YYYY-MM-DD. */
export function diaBrasil(d: Date = new Date()): string {
  return new Date(d.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Acumula o resultado de um ciclo no total do dia (para o resumo diário).
 *  ciclosDelta = 1 para ciclo novo; 0 para ajuste de valor numa edição. */
export async function acumularCicloDia(userId: number, lucro: number, ciclosDelta: number = 1): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.execute(sql`
      INSERT INTO push_daily (user_id, dia, lucro, ciclos)
      VALUES (${userId}, ${diaBrasil()}, ${lucro}, ${ciclosDelta})
      ON CONFLICT (user_id, dia)
      DO UPDATE SET lucro = push_daily.lucro + ${lucro}, ciclos = push_daily.ciclos + ${ciclosDelta}
    `);
  } catch (e) { console.error("[Push] acumularCicloDia:", e); }
}

export async function getResumoDia(userId: number, dia: string): Promise<{ lucro: number; ciclos: number } | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    const res: any = await db.execute(sql`SELECT lucro, ciclos FROM push_daily WHERE user_id = ${userId} AND dia = ${dia} LIMIT 1`);
    const rows = (res as any).rows ?? res;
    const row = rows?.[0];
    return row ? { lucro: Number(row.lucro) || 0, ciclos: Number(row.ciclos) || 0 } : null;
  } catch { return null; }
}

/** Lucro REAL (soma dos ciclos + cooperação) e nº de metas finalizadas num período (por finalizadoEm). */
export async function getResumoFinalizadosPeriodo(userId: number, ini: Date, fim: Date): Promise<{ lucro: number; metas: number }> {
  const db = await getDb();
  if (!db) return { lucro: 0, metas: 0 };
  try {
    const res: any = await db.execute(sql`
      SELECT rows, cooperacao, reembolso, "valorReembolso" FROM relatorios
      WHERE "userId" = ${userId} AND status = 'finalizado'
        AND "finalizadoEm" >= ${ini} AND "finalizadoEm" <= ${fim}
    `);
    const linhas = (res as any).rows ?? res ?? [];
    let lucro = 0;
    for (const r of linhas) {
      const rows = Array.isArray(r.rows) ? r.rows : [];
      const soma = rows.reduce((s: number, row: any) => s + (Number(row?.resultado) || 0), 0);
      lucro += soma + (Number(r.cooperacao) || 0)
        + (r.reembolso === "concluido" ? Number(r.valorReembolso) || 0 : 0);
    }
    return { lucro, metas: linhas.length };
  } catch (e) { console.error("[Push] getResumoFinalizadosPeriodo:", e); return { lucro: 0, metas: 0 }; }
}

/** Saldo dos lançamentos manuais entre duas datas (YYYY-MM-DD). */
export async function getReceitasPeriodo(userId: number, iniDia: string, fimDia: string): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  try {
    const res: any = await db.execute(sql`
      SELECT COALESCE(SUM(valor), 0) AS total FROM receitas
      WHERE "userId" = ${userId} AND data >= ${iniDia} AND data <= ${fimDia}
    `);
    const rows = (res as any).rows ?? res ?? [];
    return Number(rows[0]?.total) || 0;
  } catch { return 0; }
}

export async function obterRankingFinanceiro(inicio: string, fim: string) {
  const db = await ensureReceitasSchema();
  const inicioUtc = sql`((${inicio}::date::timestamp AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'UTC')`;
  const fimUtc = sql`((${somarDias(fim, 1)}::date::timestamp AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'UTC')`;
  const dataFechamento = sql`coalesce(${relatorios.finalizadoEm}, ${relatorios.atualizadoEm}, ${relatorios.criadoEm})`;
  const fechado = sql`(${relatorios.status} = 'finalizado' AND ${dataFechamento} >= ${inicioUtc} AND ${dataFechamento} < ${fimUtc})`;
  const [contasRanking, operacoes, receitasSomadas, gastosSomados] = await Promise.all([
    db.select({ id: users.id, nome: users.name }).from(users),
    db.select({
      userId: relatorios.userId,
      casaId: relatorios.casaId,
      rede: casas.redeNome,
      fechado: sql<boolean>`${fechado}`,
      resultados: sql<(number | string)[] | null>`case when ${fechado} then jsonb_path_query_array(${relatorios.rows}, '$[*].resultado') end`,
      cooperacao: relatorios.cooperacao,
      reembolso: relatorios.reembolso,
      valorReembolso: relatorios.valorReembolso,
    }).from(relatorios)
      .leftJoin(casas, and(eq(casas.id, relatorios.casaId), eq(casas.userId, relatorios.userId)))
      .where(and(ne(relatorios.status, "lixeira"),
        sql`(${fechado} OR (${relatorios.criadoEm} >= ${inicioUtc} AND ${relatorios.criadoEm} < ${fimUtc}))`)),
    db.select({ userId: receitas.userId, total: sql<string>`sum(${receitas.valor})` }).from(receitas)
      .where(sql`${receitas.data} BETWEEN ${inicio}::date AND ${fim}::date`).groupBy(receitas.userId),
    db.select({ userId: gastosProxy.userId, total: sql<string>`sum(${gastosProxy.valor})` }).from(gastosProxy)
      .where(sql`${gastosProxy.data} BETWEEN ${inicio}::date AND ${fim}::date`).groupBy(gastosProxy.userId),
  ]);

  const usuariosRanking = new Map(contasRanking.map(({ id, nome }) => {
    const nomeCadastrado = nome?.replace(/<?[^\s<>@]+@[^\s<>@]+>?/g, "").trim();
    const usuario = { id, nome: nomeCadastrado || `Usuário #${id}`, saldo: 0, fechados: 0, comMovimento: false };
    return [id, usuario] as const;
  }));
  const redes = new Map<string | null, { casas: Set<string>; pessoas: Set<number>; fechados: number; resultado: number }>();
  for (const op of operacoes) {
    const usuario = usuariosRanking.get(op.userId);
    if (!usuario) continue;
    const chave = op.rede && !op.rede.includes("@") ? op.rede.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase() || null : null;
    const rede = redes.get(chave) ?? { casas: new Set<string>(), pessoas: new Set<number>(), fechados: 0, resultado: 0 };
    rede.casas.add(op.casaId);
    rede.pessoas.add(op.userId);
    if (op.fechado) {
      const resultado = resultadoDoRelatorioCentavos({ ...op, status: "finalizado",
        rows: op.resultados?.map(resultado => ({ resultado })) });
      usuario.saldo += resultado;
      usuario.fechados++;
      usuario.comMovimento = true;
      rede.resultado += resultado;
      rede.fechados++;
    }
    redes.set(chave, rede);
  }
  for (const [linhas, sinal] of [[receitasSomadas, 1], [gastosSomados, -1]] as const) {
    for (const { userId, total } of linhas) {
      const usuario = usuariosRanking.get(userId);
      if (!usuario) continue;
      usuario.saldo += sinal * centavosFinanceiros(total);
      usuario.comMovimento = true;
    }
  }
  return {
    usuarios: [...usuariosRanking.values()].sort((a, b) => Number(b.comMovimento) - Number(a.comMovimento)
      || b.saldo - a.saldo || a.nome.localeCompare(b.nome, "pt-BR") || a.id - b.id),
    plataformas: [...redes].map(([nome, rede]) => ({
      nome, casas: rede.casas.size, pessoas: rede.pessoas.size, fechados: rede.fechados, resultado: rede.resultado,
    })),
  };
}

export async function getUsuariosComResumoDia(dia: string): Promise<number[]> {
  const db = await getDb();
  if (!db) return [];
  try {
    const res: any = await db.execute(sql`SELECT user_id FROM push_daily WHERE dia = ${dia} AND ciclos > 0`);
    const rows = (res as any).rows ?? res;
    return (rows || []).map((x: any) => Number(x.user_id));
  } catch { return []; }
}

/** Registra um aviso no histórico (para o sino mostrar). Mantém os últimos ~50 por usuário. */
export async function logPush(userId: number, titulo: string, corpo: string, cor?: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.execute(sql`INSERT INTO push_log (user_id, titulo, corpo, cor) VALUES (${userId}, ${titulo}, ${corpo}, ${cor || null})`);
    await db.execute(sql`DELETE FROM push_log WHERE user_id = ${userId} AND id NOT IN (
      SELECT id FROM push_log WHERE user_id = ${userId} ORDER BY id DESC LIMIT 50
    )`);
  } catch (e) { console.error("[Push] logPush:", e); }
}

export async function getPushLog(userId: number, limit: number = 30): Promise<Array<{ id: number; titulo: string; corpo: string; cor: string | null; criadoEm: string }>> {
  const db = await getDb();
  if (!db) return [];
  try {
    const res: any = await db.execute(sql`SELECT id, titulo, corpo, cor, criado_em FROM push_log WHERE user_id = ${userId} ORDER BY id DESC LIMIT ${limit}`);
    const rows = (res as any).rows ?? res;
    return (rows || []).map((r: any) => ({
      id: Number(r.id),
      titulo: String(r.titulo),
      corpo: String(r.corpo),
      cor: r.cor ?? null,
      criadoEm: r.criado_em instanceof Date ? r.criado_em.toISOString() : String(r.criado_em),
    }));
  } catch { return []; }
}

export async function getPushSoCelular(userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  try {
    const res: any = await db.execute(sql`SELECT so_celular FROM push_prefs WHERE user_id = ${userId} LIMIT 1`);
    const rows = (res as any).rows ?? res;
    const row = rows?.[0];
    return !!(row && (row.so_celular === true || row.so_celular === "t"));
  } catch { return false; }
}

export async function setPushSoCelular(userId: number, soCelular: boolean): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.execute(sql`
      INSERT INTO push_prefs (user_id, so_celular) VALUES (${userId}, ${soCelular})
      ON CONFLICT (user_id) DO UPDATE SET so_celular = ${soCelular}
    `);
  } catch (e) { console.error("[Push] setPushSoCelular:", e); }
}

export async function getPushConfig(): Promise<PushConfig | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    const r = await db.select().from(pushConfig).limit(1);
    return r[0] || null;
  } catch { return null; }
}

export async function savePushSubscription(userId: number, sub: any, device?: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const endpoint = sub?.endpoint;
  if (!endpoint) return;
  try {
    await db.insert(pushSubscriptions)
      .values({ userId, endpoint, subscription: sub, device: device || null } as InsertPushSubscription)
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, subscription: sub, ...(device ? { device } : {}) } });
  } catch (e) {
    console.error("[Push] Falha ao salvar inscrição:", e);
  }
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try { await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)); } catch {}
}

export async function getPushSubscriptionsByUser(userId: number): Promise<PushSubscriptionRow[]> {
  const db = await getDb();
  if (!db) return [];
  try { return db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)); } catch { return []; }
}

export async function getAllPushSubscriptions(): Promise<PushSubscriptionRow[]> {
  const db = await getDb();
  if (!db) return [];
  try { return db.select().from(pushSubscriptions); } catch { return []; }
}

// TODO: add feature queries here as your schema grows.

import {protegerCakto, hashCakto, codigoCakto, prazoCakto, origemCakto, enviarAcessoCakto, conciliarPedido, type ConfigCakto, type EventoCakto, type CompraCakto} from "./cakto";

// Integração Cakto: nenhuma mudança nas tabelas de clientes existentes.
type BancoCakto = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type TxCakto = Parameters<Parameters<BancoCakto["transaction"]>[0]>[0];
let preparandoCakto:Promise<void>|undefined;
export async function bancoCakto(criar = false) {
  const banco=await getDb();
  if(!banco)throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Banco indisponível."});
  if(!preparandoCakto && !criar){
    const [tabela]=await banco.execute(sql`select to_regclass('prime_cakto_config') as nome`);
    if(!tabela?.nome)return null;
  }
  preparandoCakto ??=banco.transaction(async t=>{
    await t.execute(sql`select pg_advisory_xact_lock(hashtext('prime:cakto:schema'))`);
    await t.execute(sql`CREATE TABLE IF NOT EXISTS prime_cakto_config (
      id integer PRIMARY KEY CHECK(id=1), config jsonb NOT NULL, alterado_por integer NOT NULL REFERENCES users(id),
      atualizado_em timestamptz NOT NULL DEFAULT now())`);
    await t.execute(sql`CREATE TABLE IF NOT EXISTS prime_cakto_pedidos (
      pedido text PRIMARY KEY, comprador text NOT NULL, registro jsonb NOT NULL,
      usuario integer REFERENCES users(id) ON DELETE SET NULL, recebido_em timestamptz NOT NULL DEFAULT now())`);
    await t.execute(sql`CREATE INDEX IF NOT EXISTS prime_cakto_cliente ON prime_cakto_pedidos(comprador)`);
    await t.execute(sql`CREATE TABLE IF NOT EXISTS prime_cakto_eventos (
      chave text PRIMARY KEY, pedido text NOT NULL, tipo text NOT NULL, recebido_em timestamptz NOT NULL DEFAULT now())`);
    await t.execute(sql`CREATE TABLE IF NOT EXISTS prime_cakto_convites (
      comprador text PRIMARY KEY, codigo_hash text UNIQUE NOT NULL, expira timestamptz NOT NULL)`);
    await t.execute(sql`ALTER TABLE prime_cakto_convites ENABLE ROW LEVEL SECURITY`);
    await t.execute(sql`ALTER TABLE prime_cakto_config ENABLE ROW LEVEL SECURITY`);
    await t.execute(sql`ALTER TABLE prime_cakto_pedidos ENABLE ROW LEVEL SECURITY`);
    await t.execute(sql`ALTER TABLE prime_cakto_eventos ENABLE ROW LEVEL SECURITY`);
  }).catch(e=>{preparandoCakto=undefined;throw e;});
  await preparandoCakto;
  return banco;
}

export async function configCakto(){
  const banco=await bancoCakto();
  if(!banco)return null;
  const [atual]=await banco.execute(sql`select config from prime_cakto_config where id=1`);
  return (atual?.config as ConfigCakto|undefined)??null;
}

export async function gravarConfigCakto(admin:number, opcoes:Omit<ConfigCakto,"segredo"> & {segredo?:string}){
  const banco=await bancoCakto(true);
  if(!banco)throw Error("Banco indisponível");
  return banco.transaction(async t=>{
    await t.execute(sql`select pg_advisory_xact_lock(hashtext('prime:cakto:config'))`);
    const [linha]=await t.execute(sql`select config from prime_cakto_config where id=1`);
    const anterior=linha?.config as ConfigCakto|undefined;
    if(anterior && anterior.produtoId!==opcoes.produtoId){
      const [existe]=await t.execute(sql`select 1 from prime_cakto_pedidos limit 1`);
      if(existe) throw new TRPCError({code:"CONFLICT",message:"Já existem pedidos deste produto."});
    }
    if(!opcoes.segredo&&!anterior?.segredo)throw new TRPCError({code:"BAD_REQUEST",message:"Informe o segredo da integração."});
    const config={...opcoes,convite:anterior?.produtoId===opcoes.produtoId?anterior.convite:null,segredo:opcoes.segredo?protegerCakto(opcoes.segredo):anterior!.segredo};
    await t.execute(sql`INSERT INTO prime_cakto_config(id,config,alterado_por) VALUES (1,${JSON.stringify(config)}::jsonb,${admin})
      ON CONFLICT(id) DO UPDATE SET config=excluded.config, alterado_por=excluded.alterado_por, atualizado_em=now()`);
    return {ok:true as const};
  });
}

type RegistroPedido={registro:unknown;usuario:unknown};
function lerCompraCakto(linha:RegistroPedido):CompraCakto{
  const compra=linha.registro as CompraCakto;
  return {...compra,usuarioId:linha.usuario==null?null:Number(linha.usuario),
    inicio:compra.inicio?new Date(compra.inicio):null,ocorridoEm:new Date(compra.ocorridoEm),vencimento:compra.vencimento ? new Date(compra.vencimento) : null};
}
export async function vendasCakto(){
  const banco=await bancoCakto();
  if(!banco)return [];
  const lista=await banco.execute<RegistroPedido>(sql`SELECT registro,usuario FROM prime_cakto_pedidos ORDER BY (registro->>'ocorridoEm') DESC LIMIT 500`);
  return lista.map(lerCompraCakto);
}
async function comprasDoEmail(t:TxCakto,email:string){
  await t.execute(sql`SELECT pg_advisory_xact_lock(hashtext('prime:cakto:email:'||${email}::text))`);
  const lista=await t.execute<RegistroPedido>(sql`SELECT registro,usuario FROM prime_cakto_pedidos WHERE comprador=${email} FOR UPDATE`);
  return lista.map(lerCompraCakto);
}
async function contaDoEmail(t:TxCakto,email:string){
  const contas=await t.select().from(users).where(sql`lower(btrim(${users.email}))=${email}`).limit(2).for("update");
  if(contas.length>1)throw new TRPCError({code:"CONFLICT",message:"Há mais de uma conta com esse e-mail."});
  return contas[0];
}
async function aplicarPlanoCakto(t:TxCakto,email:string,usuarioId:number,fim:Date|null){
  await t.update(users).set({loginMethod:"cakto",subscriptionStatus:fim?"active":"inactive",subscriptionExpiresAt:fim,updatedAt:new Date()})
    .where(and(eq(users.id,usuarioId),eq(users.role,"user")));
  await t.execute(sql`UPDATE prime_cakto_pedidos SET usuario=${usuarioId} WHERE comprador=${email}`);
  await t.execute(sql`DELETE FROM prime_cakto_convites WHERE comprador=${email}`);
}

async function gerarConviteCakto(t:TxCakto,email:string){
  const codigo=codigoCakto();
  await t.execute(sql`INSERT INTO prime_cakto_convites(comprador,codigo_hash,expira)
    VALUES(${email},${hashCakto(codigo)},now()+interval '24 hours')
    ON CONFLICT(comprador) DO UPDATE SET codigo_hash=excluded.codigo_hash, expira=excluded.expira`);
  return origemCakto()+"/login#ativar="+codigo;
}

export async function registrarEventoCakto(evento:EventoCakto,config:ConfigCakto){
  const banco=await bancoCakto();
  if(!banco)throw Error("Cakto indisponível");
  const email=evento.email;
  return banco.transaction(async t=>{
    const [cfg]=await t.execute(sql`SELECT config FROM prime_cakto_config WHERE id=1 FOR SHARE`);
    const vigente=cfg?.config as ConfigCakto|undefined;
    if(vigente?.produtoId!==evento.produtoId||vigente.segredo!==config.segredo)throw Error("Configuração mudou");
    const pedidos=await comprasDoEmail(t,email);
    const [entrega]=await t.execute(sql`INSERT INTO prime_cakto_eventos(chave,pedido,tipo)
      VALUES(${evento.eventoId},${evento.pedidoId},${evento.evento}) ON CONFLICT DO NOTHING RETURNING chave`);
    if(!entrega)return null;
    const anterior=pedidos.find(p=>p.pedidoId===evento.pedidoId);
    const mensal=process.env.CAKTO_OFERTA_MENSAL_ID?.trim();
    const cicloMensal=mensal && (evento.ofertaId===mensal || (!evento.ofertaId && (anterior?.ofertaId===mensal || pedidos.some(p=>p.ofertaId===mensal && p.assinaturaId && p.assinaturaId===evento.assinaturaId))));
    const atual=conciliarPedido(anterior,evento,cicloMensal?30:vigente.diasPlano);
    if(atual && cicloMensal)atual.ofertaId=mensal;
    if(!atual)return null;
    if(anterior)await t.execute(sql`UPDATE prime_cakto_pedidos SET registro=${JSON.stringify(atual)}::jsonb,
       recebido_em=now() WHERE pedido=${evento.pedidoId} AND comprador=${email}`);
    else await t.execute(sql`INSERT INTO prime_cakto_pedidos (pedido,comprador,registro)
      VALUES(${evento.pedidoId},${email},${JSON.stringify(atual)}::jsonb)`);
    const fim=prazoCakto([...pedidos.filter(p=>p.pedidoId!==evento.pedidoId),atual]);
    const conta=await contaDoEmail(t,email);
    if(conta?.loginMethod==="excluido")return null;
    if(conta?.role==="user" && conta.loginMethod==="cakto"){
      await aplicarPlanoCakto(t,email,conta.id,fim);
      return null;
    }
    if(!fim)await t.execute(sql`DELETE FROM prime_cakto_convites WHERE comprador=${email}`);
    // Nunca assumir o controle de uma conta avulsa só por receber um e-mail.
    if(conta||!fim||atual.status!=="aprovado"||anterior?.status==="aprovado"||!process.env.RESEND_API_KEY||!process.env.CAKTO_EMAIL_FROM)return null;
    return gerarConviteCakto(t,email);
  });
}

export async function vincularCompraCakto(pedidoId:string){
  const banco=await bancoCakto();
  const negado=()=>new TRPCError({code:"BAD_REQUEST",message:"Verifique o pedido e a situação da conta."});
  if(!banco)throw negado();
  const [compra]=await banco.execute(sql`SELECT comprador FROM prime_cakto_pedidos WHERE pedido=${pedidoId}`);
  if(!compra)throw negado();
  const email=String(compra.comprador);
  const acesso=await banco.transaction(async t=>{
    const pedidos=await comprasDoEmail(t,email);
    const pedido=pedidos.find(p=>p.pedidoId===pedidoId);
    if(!pedido||pedido.status!=="aprovado"||!prazoCakto([pedido])||pedido.usuarioId!==null)throw negado();
    const conta=await contaDoEmail(t,email);
    if(conta){
      if(conta.role!=="user"||!conta.isActive)throw negado();
      await aplicarPlanoCakto(t,email,conta.id,prazoCakto(pedidos));
      return {usuarioId:conta.id,link:null};
    }
    return {usuarioId:null, link:await gerarConviteCakto(t,email)};
  });
  const enviado=acesso.link?await enviarAcessoCakto(email,acesso.link):false;
  return {...acesso,enviado,link:enviado?null:acesso.link};
}

export async function ativarCompraCakto(input:{codigo:string;nome:string;senha:string}){
  const negar=()=>new TRPCError({code:"BAD_REQUEST",message:"Link indisponível ou expirado."});
  const banco=await bancoCakto();
  if(!banco)throw negar();
  const hash=hashCakto(input.codigo);
  const [convite]=await banco.execute(sql`SELECT comprador FROM prime_cakto_convites WHERE codigo_hash=${hash} AND expira>now()`);
  if(!convite)throw negar();
  const email=String(convite.comprador);
  const passwordHash=await bcrypt.hash(input.senha,12);
  return banco.transaction(async t=>{
    const pedidos=await comprasDoEmail(t,email);
    const [uso]=await t.execute(sql`DELETE FROM prime_cakto_convites WHERE comprador=${email} AND codigo_hash=${hash} AND expira>now() RETURNING comprador`);
    const fim=prazoCakto(pedidos);
    if(!uso||!fim||pedidos.some(p=>p.usuarioId!=null)||await contaDoEmail(t,email))throw negar();
    const [novo]=await t.insert(users).values({
      openId:"cakto_"+codigoCakto(), name:input.nome,email,passwordHash,role:"user",loginMethod:"cakto",
      subscriptionStatus:"active",subscriptionExpiresAt:fim,isActive:1
    }).returning({id:users.id});
    await aplicarPlanoCakto(t,email,novo.id,fim);
    return {ok:true as const};
  });
}
