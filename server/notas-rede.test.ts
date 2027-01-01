// @vitest-environment node
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { LIMITE_BLOCO_NOTAS } from "@shared/bloco-notas";
import { diaEmBrasilia } from "@shared/meta-faturamento";
import { apurarMovimentosPorDia, totaisNoPeriodo } from "@shared/faturamento-diario";

// The integration cases use a disposable in-memory Postgres, never DATABASE_URL.
type ExecutorSql = {
  query: <T>(sql: string, params?: unknown[], options?: {
    rowMode: "array" | "object";
    parsers: Record<number, (value: string) => string>;
  }) => Promise<{ rows: T[] }>;
};
type PostgresLocal = ExecutorSql & {
  exec: (sql: string) => Promise<unknown>;
  transaction: <T>(run: (tx: ExecutorSql) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};
const local = vi.hoisted(() => ({ client: null as PostgresLocal | null }));
vi.mock("postgres", () => ({ default: () => {
  if (!local.client) throw new Error("Este teste nao pode acessar um banco externo.");
  const client = local.client;
  return {
    ...driverLocal(client),
    begin: <T>(run: (tx: ReturnType<typeof driverLocal>) => Promise<T>) => (
      client.transaction(tx => run(driverLocal(tx)))
    ),
  };
} }));
vi.mock("./push", async importOriginal => ({
  ...await importOriginal<typeof import("./push")>(),
  nomeDaMeta: vi.fn(async () => "Meta de teste"),
  sendPushToUser: vi.fn(),
}));

function driverLocal(executor: ExecutorSql) {
  const texto = (value: string) => value;
  return {
    options: { parsers: {}, serializers: {} },
    unsafe(sql: string, params: unknown[]) {
      const run = (rowMode: "array" | "object") => executor.query(sql, params, {
        rowMode,
        parsers: { 1114: texto, 1184: texto },
      }).then(result => result.rows);
      return {
        then: (resolve: (rows: unknown[]) => unknown, reject: (error: unknown) => unknown) => run("object").then(resolve, reject),
        // Ignore the unrelated background seed on the single in-memory connection.
        values: () => sql.includes('from "plataformas" where nome =') ? Promise.resolve([[]]) : run("array"),
      };
    },
  };
}

import { concluirReembolsoRelatorio, getReceitasPeriodo, updateRelatorio } from "./db";
import { appRouter } from "./routers";

function caller(id: number | null, name = "Ana", role: "user" | "admin" = "user", setHeader = vi.fn()) {
  const now = new Date();
  return appRouter.createCaller({
    req: {} as TrpcContext["req"],
    res: { setHeader } as unknown as TrpcContext["res"],
    user: id === null ? null : {
      id, name, email: "privado@example.test", openId: null, loginMethod: null,
      passwordHash: null, role, subscriptionStatus: "active",
      subscriptionExpiresAt: null, isActive: 1, createdAt: now, updatedAt: now, lastSignedIn: now,
    },
  });
}

describe("notasRede sem banco", () => {
  it("exige sessao para consultar ou publicar", async () => {
    const visitante = caller(null);
    const rede = "VOY";
    await expect(visitante.notasRede.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(visitante.notasRede.avisos({ rede })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(visitante.notasRede.jogos({ rede })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(visitante.notasRede.upsert({ rede, texto: "Aviso", tom: "bom" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejeita campos invalidos antes de acessar o banco", async () => {
    const { notasRede } = caller(1);
    await expect(notasRede.jogos({ rede: " " })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(notasRede.jogos({ rede: "privado@example.test" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(notasRede.upsert({ rede: "VOY", texto: " ", tom: "neutro" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

const pglitePath = process.env.FEED_REDE_PGLITE;
describe("bloco de notas sem banco", () => {
  it("exige sessao, confere a conta e rejeita texto invalido", async () => {
    const entrada = { contaId: 1, texto: "Nota", revisao: 0 };
    await expect(caller(null).blocoNotas.obter({ contaId: 1 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller(null).blocoNotas.salvar(entrada)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller(2).blocoNotas.obter({ contaId: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(2).blocoNotas.salvar(entrada)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(1).blocoNotas.salvar({ ...entrada, texto: "x".repeat(LIMITE_BLOCO_NOTAS + 1) }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller(1).blocoNotas.salvar({ ...entrada, texto: "linha\0" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe.skipIf(!pglitePath)("feed de rede e reembolso em Postgres local", () => {
  beforeAll(async () => {
    const { PGlite } = createRequire(import.meta.url)(pglitePath!) as { PGlite: new () => PostgresLocal };
    local.client = new PGlite();
    vi.stubEnv("DATABASE_URL", "postgres://in-memory-test");
    await local.client.exec(`
      CREATE TABLE users (id integer PRIMARY KEY, name text);
      CREATE TABLE casas (
        id varchar(64) PRIMARY KEY, "userId" integer, "redeNome" text, nome text,
        status text DEFAULT 'ativa', reembolso text, "dataFim" date, "reembolsadoEm" timestamp, "atualizadoEm" timestamp
      );
      CREATE TABLE relatorios (
        id varchar(64) PRIMARY KEY, "userId" integer, "casaId" varchar(64),
        status text, jogos text, "atualizadoEm" timestamp, rows jsonb,
        agente text, prazo text, "finalizadoEm" timestamp, etiqueta text, "valorReembolso" numeric(10,2),
        reembolso text, "reembolsadoEm" timestamp, cooperacao numeric(10,2), "criadoEm" timestamp DEFAULT now()
      );
      CREATE TABLE rede_notas (
        rede varchar(80) PRIMARY KEY, texto text, tom text, "atualizadoPor" text, "atualizadoEm" timestamp
      );
      INSERT INTO users VALUES (1, 'Ana <ana@example.test>'), (2, 'bruno@example.test');
      INSERT INTO casas (id, "userId", "redeNome", nome) VALUES
        ('a', 1, ' voy ', 'META PRIVADA'), ('b', 2, 'EK', 'OUTRA META'),
        ('sem-rede', 1, NULL, 'NOME QUE NAO PODE VIRAR REDE');
      INSERT INTO casas (id, "userId", nome, status, reembolso, "atualizadoEm") VALUES
        ('casa-reembolso', 1, 'REEMBOLSO', 'ativa', 'pendente', '2025-01-01'),
        ('casa-reembolso-alheia', 2, 'OUTRO REEMBOLSO', 'ativa', 'pendente', '2025-01-01');
      INSERT INTO relatorios (id, "userId", "casaId", status, jogos, "atualizadoEm", rows) VALUES
        ('legado', 1, 'a', 'finalizado', 'HISTORICO PRIVADO', now(), '[]'),
        ('a1', 1, 'a', 'ativo', NULL, now(), '[]'),
        ('a2', 1, 'a', 'ativo', 'JOGOS ANTERIORES PRIVADOS', now(), '[]'),
        ('a3', 1, 'a', 'ativo', 'JOGOS ANTERIORES PRIVADOS', now(), '[]'),
        ('b1', 2, 'b', 'ativo', NULL, now(), '[]'),
        ('b2-rota', 2, 'b', 'ativo', 'PRIVADO ANTERIOR', now(), '[]'),
        ('sem-rede', 1, 'sem-rede', 'ativo', NULL, now(), '[]'),
        ('casa-alheia', 1, 'b', 'ativo', NULL, now(), '[]');
      INSERT INTO relatorios (id, "userId", "casaId", status, reembolso, "valorReembolso", "atualizadoEm", rows) VALUES
        ('reembolso', 1, 'casa-reembolso', 'ativo', 'pendente', 25, '2025-01-01', '[]'),
        ('reembolso-casa-alheia', 1, 'casa-reembolso-alheia', 'ativo', 'pendente', 25, '2025-01-01', '[]');
      INSERT INTO rede_notas VALUES (' voy ', 'Aviso legado', 'ruim', 'Legado <privado@example.test>', '2025-01-02');
    `);
  }, 20_000);

  afterAll(async () => {
    await local.client?.close();
    vi.unstubAllEnvs();
  });

  it("altera e exclui somente despesas da propria conta", async () => {
    await local.client!.exec(`CREATE TABLE "gastosProxy" (
      id varchar(64) PRIMARY KEY, "userId" integer NOT NULL, valor numeric(10,2) NOT NULL, descricao text,
      data date NOT NULL, "criadoEm" timestamp DEFAULT now() NOT NULL, "atualizadoEm" timestamp DEFAULT now() NOT NULL
    )`);
    const ana = caller(1).gastosProxy;
    const bruno = caller(2).gastosProxy;
    await ana.create({ valor: "50.00", descricao: "Proxy", data: "2027-01-01" });
    const [gasto] = await ana.list();
    await expect(bruno.update({ id: gasto.id, valor: "1.00" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(bruno.update({ id: gasto.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(bruno.delete({ id: gasto.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await ana.list()).toEqual([gasto]);
    await ana.update({ id: gasto.id, valor: "60.00" });
    expect(await ana.list()).toMatchObject([{ id: gasto.id, valor: "60.00", descricao: "Proxy" }]);
    await ana.delete({ id: gasto.id });
    expect(await ana.list()).toEqual([]);
    await local.client!.exec('DROP TABLE "gastosProxy"');
  });

  it("salva o bloco separado por conta sem sobrescrever outra revisao e protege a tabela com RLS", async () => {
    const setHeader = vi.fn();
    const ana = caller(1, "Ana", "user", setHeader).blocoNotas;
    const bruno = caller(2).blocoNotas;
    const primeira = { contaId: 1, texto: "  Lembrete\n\nSegunda linha\n", revisao: 0 };
    expect(await ana.obter({ contaId: 1 })).toEqual({ texto: "", revisao: 0, salvoEm: null });
    expect(setHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store");
    const salva = await ana.salvar(primeira);
    expect(salva).toMatchObject({ texto: primeira.texto, revisao: 1, salvoEm: expect.any(Date) });
    expect(await ana.salvar(primeira)).toEqual(salva);
    await expect(ana.salvar({ ...primeira, texto: "Rascunho atrasado" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await ana.obter({ contaId: 1 })).toEqual(salva);
    expect(await bruno.obter({ contaId: 2 })).toEqual({ texto: "", revisao: 0, salvoEm: null });
    await bruno.salvar({ contaId: 2, texto: "Texto privado de Bruno", revisao: 0 });
    await ana.salvar({ contaId: 1, texto: "", revisao: salva.revisao });
    expect(await ana.obter({ contaId: 1 })).toMatchObject({ texto: "", revisao: 2 });
    expect(await bruno.obter({ contaId: 2 })).toMatchObject({ texto: "Texto privado de Bruno", revisao: 1 });

    await local.client!.exec("CREATE ROLE leitor_bloco; GRANT SELECT ON blocos_notas TO leitor_bloco");
    await local.client!.transaction(async tx => {
      await tx.query("SET LOCAL ROLE leitor_bloco");
      expect((await tx.query("SELECT * FROM blocos_notas")).rows).toEqual([]);
    });
  });

  it("mantem o aviso legado com data e acumula contribuicoes de duas contas", async () => {
    const ana = caller(1, "Ana <ana@example.test>");
    const bruno = caller(2, "Bruno");
    await ana.notasRede.upsert({ rede: "  voy ", texto: "Aviso da Ana", tom: "bom" });
    await bruno.notasRede.upsert({ rede: "VOY", texto: "Aviso do Bruno", tom: "neutro" });
    const avisos = await ana.notasRede.avisos({ rede: "voy" });
    expect(avisos.map(nota => [nota.texto, nota.atualizadoPor])).toEqual([
      ["Aviso do Bruno", "Bruno"], ["Aviso da Ana", "Ana"], ["Aviso legado", "Legado"],
    ]);
    expect(avisos[2].atualizadoEm).toEqual(new Date("2025-01-02T00:00:00Z"));
    expect(await bruno.notasRede.avisos({ rede: "VOY" })).toEqual(avisos);
    expect(await bruno.notasRede.list()).toEqual([avisos[0]]);
    expect(await bruno.notasRede.avisos({ rede: "EK" })).toEqual([]);
  });

  it("nao faz backfill nem publica ao salvar jogos sem adesao", async () => {
    await updateRelatorio("legado", 1, { status: "finalizado", jogos: "PRIVADO ATUALIZADO" });
    await expect(caller(2).notasRede.jogos({ rede: "VOY" })).resolves.toEqual([]);
  });

  it("publica apenas durante a transicao ativa, na rede da casa e com retorno minimo", async () => {
    const data = { status: "finalizado", jogos: "  Jogo da Ana  ", rows: [{ saque: 12345, login: "PRIVADO" }] } as const;
    await updateRelatorio("a1", 1, { ...data, rows: [...data.rows] }, { compartilharJogos: { texto: "Bom, ana@example.test" } });
    await expect(updateRelatorio("a1", 1, { status: "finalizado", jogos: "Repetido" }, {
      compartilharJogos: { texto: "" },
    })).rejects.toMatchObject({ code: "CONFLICT" });
    await updateRelatorio("b1", 2, { status: "finalizado", jogos: "" }, { compartilharJogos: { texto: "Observação sem jogos" } });
    expect(await caller(2).notasRede.jogos({ rede: " voy " })).toEqual([
      { jogos: "Jogo da Ana", autor: "Ana", criadoEm: expect.any(Date), texto: "Bom, [e-mail removido]" },
    ]);
    expect(await caller(1).notasRede.jogos({ rede: "EK" })).toEqual([
      { jogos: "", autor: "Operador", criadoEm: expect.any(Date), texto: "Observação sem jogos" },
    ]);
    await updateRelatorio("a2", 1, { status: "finalizado", jogos: "Novo jogo" }, { compartilharJogos: { texto: " " } });
    expect((await caller(2).notasRede.jogos({ rede: "VOY" }))[0]).toEqual({
      jogos: "Novo jogo", autor: "Ana", criadoEm: expect.any(Date), texto: null,
    });
  });

  it("reverte a finalizacao se a casa nao tem rede ou nao pertence a conta", async () => {
    const optIn = { compartilharJogos: { texto: "Dica" } };
    const update = { status: "finalizado", jogos: "Jogo" } as const;
    await expect(updateRelatorio("sem-rede", 1, update, optIn)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(updateRelatorio("casa-alheia", 1, update, optIn)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(updateRelatorio("a3", 2, update, optIn)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateRelatorio("a3", 1, { status: "finalizado" }, optIn)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const { rows } = await local.client!.query<{ status: string }>(
      "SELECT status FROM relatorios WHERE id IN ('sem-rede', 'casa-alheia', 'a3')",
    );
    expect(rows).toEqual([{ status: "ativo" }, { status: "ativo" }, { status: "ativo" }]);
  });

  it("aceita observacao sem jogos no contrato de relatorios.update", async () => {
    const bruno = caller(2);
    await expect(bruno.relatorios.update({
      id: "b2-rota", status: "finalizado", jogos: "", compartilharJogos: { texto: "Somente via rota" },
    })).resolves.toMatchObject({ success: true, finalizacao: { casaId: "b", dataFimMeta: null, finalizadoEm: expect.any(Date) } });
    expect((await caller(1).notasRede.jogos({ rede: "EK" }))[0]).toEqual({
      jogos: "", autor: "Operador", criadoEm: expect.any(Date), texto: "Somente via rota",
    });
  });

  it("finaliza a meta junto com o relatorio somente quando solicitado", async () => {
    await local.client!.exec(`
      INSERT INTO casas (id, "userId", nome, status) VALUES ('meta-completa', 1, 'COMPLETA', 'ativa');
      INSERT INTO relatorios (id, "userId", "casaId", status, rows) VALUES
        ('so-relatorio', 1, 'meta-completa', 'ativo', '[]'),
        ('com-meta', 1, 'meta-completa', 'ativo', '[]');
    `);
    const ana = caller(1);
    await expect(ana.relatorios.update({ id: "so-relatorio", status: "finalizado", jogos: "" })).resolves.toMatchObject({
      success: true, finalizacao: { dataFimMeta: null, finalizadoEm: expect.any(Date) },
    });
    const estadoDaMeta = () => local.client!.query<{ status: string }>("SELECT status FROM casas WHERE id = 'meta-completa'");
    expect((await estadoDaMeta()).rows[0].status).toBe("ativa");
    await expect(ana.relatorios.update({ id: "com-meta", status: "finalizado", jogos: "", finalizarMeta: true })).resolves.toMatchObject({
      success: true, finalizacao: { casaId: "meta-completa", dataFimMeta: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
    });
    expect((await estadoDaMeta()).rows[0].status).toBe("finalizada");
  });

  it("reverte toda a finalizacao se a meta ou o compartilhamento nao puderem ser gravados", async () => {
    await local.client!.exec(`
      INSERT INTO relatorios (id, "userId", "casaId", status, rows) VALUES
        ('falha-meta', 1, 'b', 'ativo', '[]'),
        ('falha-feed', 1, 'sem-rede', 'ativo', '[]');
    `);
    const ana = caller(1);
    await expect(ana.relatorios.update({ id: "falha-meta", status: "finalizado", finalizarMeta: true })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ana.relatorios.update({ id: "falha-feed", status: "finalizado", finalizarMeta: true, jogos: "Jogo", compartilharJogos: { texto: "" } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const { rows } = await local.client!.query("SELECT status FROM relatorios WHERE id IN ('falha-meta', 'falha-feed')");
    expect(rows).toEqual([{ status: "ativo" }, { status: "ativo" }]);
    expect((await local.client!.query("SELECT status FROM casas WHERE id IN ('b', 'sem-rede')")).rows).toEqual([{ status: "ativa" }, { status: "ativa" }]);
  });

  it("mantem o primeiro fechamento ao reabrir, corrigir e finalizar de novo em outro dia", async () => {
    await local.client!.exec(`
      INSERT INTO casas (id, "userId", nome, status) VALUES ('meta-revisada', 1, 'META REVISADA', 'ativa');
      INSERT INTO relatorios (id, "userId", "casaId", status, rows, cooperacao) VALUES
        ('relatorio-revisado', 1, 'meta-revisada', 'ativo', '[{"resultado":100}]', 0);
    `);
    const id = "relatorio-revisado";
    const ana = caller(1);
    const original = new Date("2026-12-07T02:30:00Z");
    const revisao = new Date("2026-12-07T15:00:00Z");
    vi.setSystemTime(original);
    try {
      await expect(ana.relatorios.update({ id, status: "finalizado", finalizarMeta: true })).resolves.toMatchObject({
        finalizacao: { finalizadoEm: original, dataFimMeta: "2026-12-06" },
      });
      vi.setSystemTime(revisao);
      await ana.relatorios.update({ id, status: "ativo" });
      expect((await ana.relatorios.list()).find(rel => rel.id === id)).toMatchObject({ status: "ativo", finalizadoEm: original });
      await ana.relatorios.update({ id, rows: [{ resultado: 104 }] });
      await expect(ana.relatorios.update({ id, status: "finalizado", jogos: "" })).resolves.toMatchObject({
        finalizacao: { finalizadoEm: original, atualizadoEm: revisao },
      });
      const rels = (await ana.relatorios.list()).filter(rel => rel.id === id);
      expect(rels).toHaveLength(1);
      const movimentos = apurarMovimentosPorDia(rels, [], []);
      expect(totaisNoPeriodo(movimentos, "2026-12-06", "2026-12-06").lucro).toBe(10400);
      expect(totaisNoPeriodo(movimentos, "2026-12-07", "2026-12-07").lucro).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("nao deixa o feed exposto pela API direta do banco", async () => {
    await local.client!.exec(`
      CREATE ROLE feed_leitor;
      GRANT SELECT ON rede_notas, rede_avisos, rede_jogos TO feed_leitor;
    `);
    await local.client!.transaction(async tx => {
      await tx.query("SET LOCAL ROLE feed_leitor");
      const { rows } = await tx.query<{ total: number }>(`
        SELECT (SELECT count(*) FROM rede_notas)
          + (SELECT count(*) FROM rede_avisos) + (SELECT count(*) FROM rede_jogos) AS total
      `);
      expect(Number(rows[0].total)).toBe(0);
    });
  });

  describe("concluirReembolsoRelatorio", () => {
    it("confirma R$ 100 e finaliza o relatorio e a casa vinculada na mesma transacao", async () => {
      const concluido = await concluirReembolsoRelatorio("reembolso", 1, 100);
      expect(concluido).toMatchObject({
        status: "finalizado", reembolso: "concluido", valorReembolso: "100.00",
        reembolsadoEm: expect.any(Date), finalizadoEm: expect.any(Date),
      });
      const instante = concluido!.reembolsadoEm!;
      const dia = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(instante);
      const { rows } = await local.client!.query(`
        SELECT r.status AS "statusRelatorio", r.reembolso AS "reembolsoRelatorio",
          r."valorReembolso"::text AS valor, r."finalizadoEm" AT TIME ZONE 'UTC' AS "finalizadoEm",
          r."reembolsadoEm" AT TIME ZONE 'UTC' AS "dataRelatorio",
          c.status AS "statusCasa", c.reembolso AS "reembolsoCasa", c."dataFim"::text AS "dataFim",
          c."reembolsadoEm" AT TIME ZONE 'UTC' AS "dataCasa"
        FROM relatorios r JOIN casas c ON c.id = r."casaId"
        WHERE r.id = 'reembolso'
      `);
      expect(rows).toEqual([{
        statusRelatorio: "finalizado", reembolsoRelatorio: "concluido", valor: "100.00",
        finalizadoEm: instante, dataRelatorio: instante, statusCasa: "finalizada",
        reembolsoCasa: "concluido", dataFim: dia, dataCasa: instante,
      }]);
    });

    it("reverte a alteracao do relatorio se a casa vinculada for de outra conta", async () => {
      const lerEstado = async () => (await local.client!.query(`
        SELECT to_jsonb(r) AS relatorio, to_jsonb(c) AS casa
        FROM relatorios r JOIN casas c ON c.id = r."casaId"
        WHERE r.id = 'reembolso-casa-alheia'
      `)).rows;
      const antes = await lerEstado();
      expect(antes).toMatchObject([{
        relatorio: { userId: 1, status: "ativo", reembolso: "pendente", valorReembolso: 25 },
        casa: { userId: 2, status: "ativa", reembolso: "pendente" },
      }]);
      await expect(concluirReembolsoRelatorio("reembolso-casa-alheia", 1, 100)).rejects.toThrow(/meta vinculada/);
      expect(await lerEstado()).toEqual(antes);
    });
  });

  it("isola o piloto, calcula ciclos no servidor e preserva o historico apos finalizar", async () => {
    await local.client!.exec(`
      ALTER TABLE users ADD COLUMN email text, ADD COLUMN "openId" text,
        ADD COLUMN role text DEFAULT 'user', ADD COLUMN "isActive" integer DEFAULT 1,
        ADD COLUMN "subscriptionStatus" text DEFAULT 'active';
      INSERT INTO users (id, name, email, role) VALUES
        (3, 'Gestor do piloto', 'gestor@example.test', 'admin'),
        (4, 'Outro administrador', 'admin2@example.test', 'admin'),
        (5, 'Ana operadora', 'ana.operadora@example.test', 'user'),
        (6, 'Outro operador', 'outro.operador@example.test', 'user');
    `);
    const gestor = caller(3, "Gestor", "admin");
    const outroAdmin = caller(4, "Outro", "admin");
    const ana = caller(5);
    const outro = caller(6);
    const entrada = { operadorId: 5, nome: "Meta piloto", plataforma: "Rede", prazo: "2026-12-01",
      link: "https://example.test/conta", quantidade: null, alvo: 90000, salario: 25000 };

    await expect(caller(null).operadores.minhasMetas()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller(null).operadores.resumoEquipe()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outroAdmin.operadores.equipe()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outroAdmin.operadores.resumoEquipe()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ana.operadores.resumoEquipe()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ana.operadores.minhasMetas()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await ana.auth.me())?.podeUsarAreaOperador).toBe(false);
    await expect(gestor.operadores.enviar(entrada)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(gestor.operadores.cadastrar({ email: "admin2@example.test" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await gestor.operadores.cadastrar({ email: "ANA.OPERADORA@example.test" });
    await gestor.operadores.cadastrar({ email: "outro.operador@example.test" });
    expect((await ana.auth.me())?.podeUsarAreaOperador).toBe(true);

    const { id } = await gestor.operadores.enviar(entrada);
    expect((await ana.operadores.minhasMetas()).metas).toMatchObject([{ id, status: "enviada", prazo: entrada.prazo }]);
    expect((await outro.operadores.minhasMetas()).metas).toEqual([]);
    await expect(outro.operadores.minhaMeta({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(outro.operadores.iniciar({ id })).rejects.toMatchObject({ code: "CONFLICT" });
    const inicio = await ana.operadores.iniciar({ id });
    await expect(ana.operadores.iniciar({ id })).rejects.toMatchObject({ code: "CONFLICT" });
    const linhas = [{ deposito: 80, redeposito: 20, saque: 140, bau: 10.50, numero: 99, resultado: 123456 }];
    const dados = { id, revisao: inicio.revisao, linhas, receita: 2500 };
    const rascunho = { edicao: null, nova: { deposito: 80, redeposito: 20, saque: 140, bau: 10.50 }, receita: 2500 };
    const previa = { id, revisao: inicio.revisao, rascunho };
    await expect(outro.operadores.atualizarPrevia(previa)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(outroAdmin.operadores.acompanhar({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ana.operadores.acompanhar({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await ana.operadores.atualizarPrevia(previa)).toEqual({ atualizado: true });
    expect(await gestor.operadores.acompanhar({ id })).toMatchObject({
      previa: rascunho, linhas: [], resultado: 0, receita: 0, revisao: inicio.revisao,
    });
    expect(await ana.operadores.minhaMeta({ id })).not.toHaveProperty("previa");
    expect((await gestor.operadores.equipe()).metas.find(meta => meta.id === id)).not.toHaveProperty("previa");
    await ana.operadores.atualizarPrevia({ ...previa, rascunho: null });
    expect(await gestor.operadores.acompanhar({ id })).toMatchObject({ previa: null });
    await ana.operadores.atualizarPrevia(previa);
    await local.client!.query("UPDATE operadores_metas SET previa = jsonb_set(previa, '{expiraEm}', '0') WHERE id = $1", [id]);
    expect(await gestor.operadores.acompanhar({ id })).toMatchObject({ previa: null });
    await ana.operadores.atualizarPrevia(previa);
    const salvo = await ana.operadores.salvar(dados);
    expect(salvo).toMatchObject({ resultado: 7550, depositado: 8000, depositos: 1, salario: 25000, linhas: [{ numero: 1, resultado: 50.50 }] });
    expect(await gestor.operadores.acompanhar({ id })).toMatchObject({
      previa: null, status: "andamento", linhas: [{ bau: 10.50, resultado: 50.50 }], resultado: 7550,
    });
    await expect(ana.operadores.atualizarPrevia(previa)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await gestor.operadores.resumoEquipe()).toEqual({ resultado: 0, participacao: 0, finalizadas: 0 });
    await expect(outro.operadores.salvar({ ...dados, revisao: salvo.revisao })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ana.operadores.salvar(dados)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ana.operadores.salvar({ ...dados, revisao: salvo.revisao, bauConfirmado: false } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const concluida = await ana.operadores.salvar({ ...dados, revisao: salvo.revisao, bauConfirmado: true });
    expect(concluida).toMatchObject({ status: "finalizada", resultado: 7550, salario: 25000 });
    expect(await gestor.operadores.resumoEquipe()).toEqual({ resultado: 7550, participacao: 0, finalizadas: 1 });
    await expect(ana.operadores.salvar({ ...dados, revisao: concluida.revisao })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(Object.keys(appRouter._def.procedures).filter(nome =>
      nome.startsWith("operadores.") && /pix|pagamento/i.test(nome)
    )).toEqual([]);
    await expect(gestor.operadores.liberarEdicao({ id })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(outro.operadores.pedirEdicao({ id, motivo: "Não sou o responsável" })).rejects.toMatchObject({ code: "CONFLICT" });
    const pedido = await ana.operadores.pedirEdicao({ id, motivo: "  Corrigir saque  " });
    expect(pedido).toMatchObject({ status: "finalizada", pedidoEdicaoEm: expect.any(Date), motivoEdicao: "Corrigir saque" });
    await expect(ana.operadores.pedirEdicao({ id })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ana.operadores.salvar({ ...dados, revisao: pedido.revisao })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ana.operadores.liberarEdicao({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outroAdmin.operadores.liberarEdicao({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const liberada = await gestor.operadores.liberarEdicao({ id });
    expect(liberada).toMatchObject({
      status: "andamento", pedidoEdicaoEm: null, edicaoLiberadaEm: expect.any(Date), revisao: concluida.revisao + 1, linhas: concluida.linhas,
    });
    expect(await gestor.operadores.resumoEquipe()).toEqual({ resultado: 0, participacao: 0, finalizadas: 0 });
    await expect(gestor.operadores.liberarEdicao({ id })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ana.operadores.salvar({ ...dados, revisao: concluida.revisao })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await ana.operadores.salvar({ ...dados, revisao: liberada.revisao, bauConfirmado: true })).toMatchObject({ status: "finalizada" });
    const outraMeta = await gestor.operadores.enviar({ ...entrada, operadorId: 6, nome: "Operação com perda" });
    const outroInicio = await outro.operadores.iniciar(outraMeta);
    await outro.operadores.salvar({
      id: outraMeta.id, revisao: outroInicio.revisao, linhas: [{ deposito: 10, saque: 0, redeposito: 0, bau: 0 }],
      receita: 0, bauConfirmado: true,
    });
    expect(await gestor.operadores.resumoEquipe()).toEqual({ resultado: 6550, participacao: 0, finalizadas: 2 });
    expect((await ana.operadores.minhasMetas()).metas).toMatchObject([{ id, resultado: 7550 }]);
    await ana.operadores.pedirEdicao({ id });
    await gestor.operadores.desativar({ operadorId: 5 });
    await expect(ana.operadores.minhasMetas()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(gestor.operadores.liberarEdicao({ id })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await gestor.operadores.resumoEquipe()).toEqual({ resultado: 6550, participacao: 0, finalizadas: 2 });
    expect(await gestor.operadores.acompanhar({ id })).toMatchObject({ status: "finalizada", salario: 25000 });

    await local.client!.exec("GRANT SELECT ON operadores_vinculos, operadores_metas TO feed_leitor");
    await local.client!.transaction(async tx => {
      await tx.query("SET LOCAL ROLE feed_leitor");
      expect((await tx.query("SELECT * FROM operadores_metas")).rows).toEqual([]);
      expect((await tx.query("SELECT * FROM operadores_vinculos")).rows).toEqual([]);
    });
  });

  it("protege o acordo, permite corrigir a meta e arquiva e restaura com a revisao e o historico", async () => {
    const gestor = caller(3, "Gestor", "admin");
    const outroAdmin = caller(4, "Outro", "admin");
    const operador = caller(6);
    const antes = await gestor.operadores.resumoEquipe();
    const { id } = await gestor.operadores.enviar({ operadorId: 6, nome: "Para testar a lixeira",
      plataforma: "Rede", prazo: "2026-12-01", quantidade: 5, alvo: 50000, salario: 25000 });
    const andamento = await operador.operadores.iniciar({ id });
    const dados = { id, linhas: [{ deposito: 80, redeposito: 0, saque: 100, bau: 0 }], receita: 0 };
    const salvo = await operador.operadores.salvar({ ...dados, revisao: andamento.revisao });
    const pedido = { id, revisao: salvo.revisao, naLixeira: true };
    await expect(operador.operadores.alterarLixeira(pedido)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outroAdmin.operadores.alterarLixeira(pedido)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const acordo = { base: "sobra", percentual: 3000, sobra: 5000 } as const;
    await expect(operador.operadores.editarAcompanhamento({ id, revisao: salvo.revisao, acordo })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const editada = await gestor.operadores.editarAcompanhamento({
      id, revisao: salvo.revisao, acordo, meta: { nome: "Teste editado", prazo: "2026-12-02", link: "https://example.test/filha" },
    });
    expect(editada).toMatchObject({ acordo, linhas: salvo.linhas, resultado: 2000, salario: 25000,
      historicoGestao: [{ acao: "Acompanhamento editado", autor: "Gestor", campos: ["Nome", "Prazo", "Link", "Acordo"] }] });
    const recebida = await operador.operadores.minhaMeta({ id });
    expect(recebida).toMatchObject({ nome: "Teste editado", prazo: "2026-12-02", resultado: 2000 });
    expect(recebida).not.toHaveProperty("acordo");
    expect(recebida).not.toHaveProperty("historicoGestao");
    expect((await operador.operadores.minhasMetas()).metas.find(meta => meta.id === id)).not.toHaveProperty("acordo");
    await expect(gestor.operadores.alterarLixeira(pedido)).rejects.toMatchObject({ code: "CONFLICT" });
    const arquivada = await gestor.operadores.alterarLixeira({ ...pedido, revisao: editada.revisao });
    expect(arquivada).toMatchObject({ lixeiraEm: expect.any(Date), status: "andamento" });
    expect((await operador.operadores.minhasMetas()).metas.some(meta => meta.id === id)).toBe(false);
    await expect(operador.operadores.minhaMeta({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(operador.operadores.salvar({ ...dados, revisao: arquivada.revisao })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(gestor.operadores.editarAcompanhamento({ id, revisao: arquivada.revisao, acordo: null })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await gestor.operadores.acompanhar({ id })).toMatchObject({ linhas: salvo.linhas, historicoGestao: [
      { acao: "Movida para a lixeira" }, { acao: "Acompanhamento editado" },
    ] });
    const restaurada = await gestor.operadores.alterarLixeira({ ...pedido, naLixeira: false, revisao: arquivada.revisao });
    expect(restaurada).toMatchObject({ status: "andamento", lixeiraEm: null, acordo, resultado: 2000 });
    const finalizada = await operador.operadores.salvar({ ...dados, revisao: restaurada.revisao, bauConfirmado: true });
    expect(await gestor.operadores.resumoEquipe()).toEqual({ resultado: antes.resultado + 2000,
      participacao: antes.participacao + 1500, finalizadas: antes.finalizadas + 1 });
    await expect(gestor.operadores.editarAcompanhamento({ id, revisao: finalizada.revisao, acordo, meta: { nome: "Não permitido", prazo: "2026-12-02" } }))
      .rejects.toMatchObject({ code: "CONFLICT" });
    const recalculada = await gestor.operadores.editarAcompanhamento({ id, revisao: finalizada.revisao, acordo: { base: "lucro", percentual: 3000 } });
    expect((await gestor.operadores.resumoEquipe()).participacao).toBe(antes.participacao + 600);
    await gestor.operadores.alterarLixeira({ ...pedido, revisao: recalculada.revisao });
    expect(await gestor.operadores.resumoEquipe()).toEqual(antes);
  });

  it("guarda a meta de faturamento por conta, sem compartilhar nem migrar dados de operador", async () => {
    const ana = caller(1);
    const bruno = caller(2);
    const meta = { tipo: "7dias" as const, data: "2026-11-26", valorCentavos: 12000 };
    await expect(caller(null).faturamentoMeta.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(ana.faturamentoMeta.salvar({ ...meta, data: null })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await ana.faturamentoMeta.get()).toBeNull();
    expect(await ana.faturamentoMeta.salvar(meta)).toEqual(meta);
    expect(await bruno.faturamentoMeta.get()).toBeNull();
    await bruno.faturamentoMeta.salvar({ tipo: "acumulada", data: null, valorCentavos: 100000 });
    expect(await ana.faturamentoMeta.get()).toEqual(meta);
    await local.client!.exec("GRANT SELECT ON metas_faturamento TO feed_leitor");
    await local.client!.transaction(async tx => {
      await tx.query("SET LOCAL ROLE feed_leitor");
      expect((await tx.query("SELECT * FROM metas_faturamento")).rows).toEqual([]);
    });
  });

  it("oculta o painel só para o gestor principal e preserva as metas e o acesso da equipe", async () => {
    const gestor = caller(3, "Gestor", "admin");
    const outroAdmin = caller(4, "Outro", "admin");
    const operador = caller(6);
    const antes = await gestor.operadores.equipe();
    expect((await gestor.auth.me())?.operadoresVisiveis).toBe(true);
    await expect(outroAdmin.admin.operadoresVisiveis({ visivel: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(operador.admin.operadoresVisiveis({ visivel: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await gestor.admin.operadoresVisiveis({ visivel: false })).toEqual({ visivel: false });
    expect((await gestor.auth.me())?.operadoresVisiveis).toBe(false);
    expect((await operador.auth.me())?.podeUsarAreaOperador).toBe(true);
    expect((await operador.operadores.minhasMetas()).metas.length).toBeGreaterThan(0);
    expect(await gestor.operadores.equipe()).toEqual(antes);
    await gestor.admin.operadoresVisiveis({ visivel: true });
    expect((await gestor.auth.me())?.operadoresVisiveis).toBe(true);
  });

  it("registra a primeira comemoração por conta e valida a configuração atual", async () => {
    const ana = caller(1);
    const bruno = caller(2);
    const meta = { tipo: "hoje" as const, data: diaEmBrasilia(), valorCentavos: 10000 };
    await ana.faturamentoMeta.salvar(meta);
    await bruno.faturamentoMeta.salvar(meta);
    expect(await ana.faturamentoMeta.registrarAviso({ ...meta, valorCentavos: 500 })).toEqual({ exibir: false });
    expect(await ana.faturamentoMeta.registrarAviso(meta)).toEqual({ exibir: true });
    await ana.faturamentoMeta.salvar(meta);
    expect(await ana.faturamentoMeta.registrarAviso(meta)).toEqual({ exibir: false });
    expect(await bruno.faturamentoMeta.registrarAviso(meta)).toEqual({ exibir: true });
    const nova = { ...meta, valorCentavos: 20000 };
    await ana.faturamentoMeta.salvar(nova);
    expect(await ana.faturamentoMeta.registrarAviso(meta)).toEqual({ exibir: false });
    expect(await ana.faturamentoMeta.registrarAviso(nova)).toEqual({ exibir: true });
  });

  it("permite uma comemoração diária por Brasília após a virada sem reconfigurar a meta", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const ana = caller(1).faturamentoMeta;
      vi.setSystemTime(new Date("2026-12-04T02:59:59Z"));
      const meta = { tipo: "hoje" as const, data: "2026-12-03", valorCentavos: 30000 };
      expect(await ana.salvar({ ...meta, data: "2026-11-29" })).toEqual(meta);
      expect(await ana.registrarAviso(meta)).toEqual({ exibir: true });
      expect(await ana.registrarAviso(meta)).toEqual({ exibir: false });
      vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
      expect(await ana.registrarAviso(meta)).toEqual({ exibir: false });
      const hoje = { ...meta, data: "2026-12-04" };
      expect(await ana.registrarAviso(hoje)).toEqual({ exibir: true });
      await ana.salvar(hoje);
      expect(await ana.registrarAviso(hoje)).toEqual({ exibir: false });
    } finally { vi.useRealTimers(); }
  });

  it("mantém receitas antigas e guarda casa e jogos apenas para o dono do lançamento", async () => {
    await local.client!.exec(`
      CREATE TABLE receitas (
        id varchar(64) PRIMARY KEY, "userId" integer NOT NULL, valor numeric(10,2) NOT NULL,
        descricao text, data date NOT NULL, "criadoEm" timestamp DEFAULT now() NOT NULL
      );
      INSERT INTO receitas (id,"userId",valor,descricao,data) VALUES ('legado-receita',1,65,'Antiga','2025-01-01');
    `);
    const ana = caller(1), bruno = caller(2);
    expect((await ana.receitas.list()).find(r => r.id === "legado-receita")).toMatchObject({
      valor: "65.00", descricao: "Antiga", jogos: null, casaId: null, casaNome: null,
    });
    const dados = { valor: "120.50", data: "2026-11-27", descricao: "Bônus", jogos: "Jogo A\nJogo B" };
    const vinculada = await ana.receitas.create({ ...dados, casa: { tipo: "existente", id: "a" } });
    expect(vinculada).toMatchObject({ casaId: "a", casaNome: "META PRIVADA", jogos: dados.jogos, descricao: dados.descricao, data: dados.data });
    const manual = await ana.receitas.create({ ...dados, casa: { tipo: "manual", nome: "  Manga nova  " } });
    expect(manual).toMatchObject({ casaId: null, casaNome: "Manga nova" });
    await expect(ana.receitas.create({ ...dados, casa: { tipo: "existente", id: "b" } })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(bruno.receitas.update({ id: vinculada.id, jogos: "alteração indevida" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(bruno.receitas.delete({ id: vinculada.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await bruno.receitas.list()).toEqual([]);
    await local.client!.exec("UPDATE casas SET nome = 'Casa renomeada' WHERE id = 'a'");
    const editada = await ana.receitas.update({ id: vinculada.id, descricao: "Bônus atualizado" });
    expect(editada.receita).toMatchObject({ casaId: "a", casaNome: "META PRIVADA", jogos: dados.jogos, descricao: "Bônus atualizado" });
    await local.client!.exec("GRANT SELECT ON receitas TO feed_leitor");
    await local.client!.transaction(async tx => {
      await tx.query("SET LOCAL ROLE feed_leitor");
      expect((await tx.query("SELECT * FROM receitas")).rows).toEqual([]);
    });
  });

  it("classifica a receita sem alterar o valor e permite apenas plataformas do catálogo da conta", async () => {
    const gestor = caller(3, "Gestor", "admin"), ana = caller(1), bruno = caller(2);
    await gestor.plataformas.create({ id: "plataforma-compartilhada", nome: "Game", diasPrazo: 3, dia: "TERÇA-FEIRA" });
    await ana.plataformas.create({ id: "plataforma-privada", nome: "Teste privada", diasPrazo: 3, dia: "TERÇA-FEIRA" });
    const dados = { valor: "120.50", data: "2026-11-27" };
    const dep = await bruno.receitas.create({ ...dados, tipoReceita: "dep", casa: { tipo: "plataforma", id: "plataforma-compartilhada" } });
    expect(dep).toMatchObject({ casaId: null, casaNome: "GAME", plataformaId: "plataforma-compartilhada", tipoReceita: "dep", valor: "120.50" });
    await expect(bruno.receitas.create({ ...dados, casa: { tipo: "plataforma", id: "plataforma-privada" } })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const montante = await ana.receitas.create({ ...dados, tipoReceita: "montante", casa: { tipo: "plataforma", id: "plataforma-privada" } });
    expect(montante).toMatchObject({ casaNome: "TESTE PRIVADA", tipoReceita: "montante" });
    const manual = await ana.receitas.update({ id: montante.id, casa: { tipo: "manual", nome: "Outra casa" }, tipoReceita: null });
    expect(manual.receita).toMatchObject({ casaNome: "Outra casa", plataformaId: null, tipoReceita: null, valor: "120.50" });
  });

  it("soma prejuízos do diário uma vez, preserva o legado e mantém o histórico privado", async () => {
    const ana = caller(1).receitas, bruno = caller(2).receitas;
    const data = diaEmBrasilia();
    const comum = await ana.create({ data, valor: "20.00" });
    expect(comum.origem).toBe("manual");
    await expect(ana.create({ data, valor: "-40.10" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(ana.update({ id: comum.id, valor: "-20.00" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await ana.create({ data, valor: "100.25", origem: "blogueiros", tipoReceita: "montante" });
    const perda = await ana.create({ data: "2026-01-01", valor: "-40.10", origem: "blogueiros", tipoReceita: "dep",
      blogueiro: "Campanha Luz", quantidadeDeps: 30, jogos: "Coelho", descricao: "O que aconteceu", proximaNota: "Próxima observação" });
    expect(perda).toMatchObject({ data, valor: "-40.10", quantidadeDeps: 30, origem: "blogueiros", proximaNota: "Próxima observação" });
    expect((await ana.list()).filter(item => item.data === data)).toHaveLength(3);
    expect(await getReceitasPeriodo(1, data, data)).toBe(80.15);
    expect(await getReceitasPeriodo(2, data, data)).toBe(0);
    await expect(bruno.update({ id: perda.id, valor: "-1.00" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(bruno.delete({ id: perda.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await ana.update({ id: perda.id, valor: "-50.25" })).receita.origem).toBe("blogueiros");
    expect(await getReceitasPeriodo(1, data, data)).toBe(70);
    await ana.delete({ id: perda.id });
    expect(await getReceitasPeriodo(1, data, data)).toBe(120.25);
  });

  it("grava somente o saldo da operação calculada e atualiza a mesma linha, sem compartilhar a composição", async () => {
    const ana = caller(10).receitas, bruno = caller(11).receitas;
    const data = diaEmBrasilia();
    const composicao = { deposito: "500.00", saque: "464.00", pagamento: "100.00" };
    const entrada = { data, origem: "blogueiros" as const, composicao };
    await expect(ana.create({ ...entrada, origem: "manual" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(ana.create({ ...entrada, valor: "999.00" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(ana.create({ ...entrada, composicao: { ...composicao, saque: "-464.00" } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(ana.create({ ...entrada, composicao: { deposito: "0", saque: "99999999.99", pagamento: "0.01" } }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    const calculada = await ana.create(entrada);
    expect(calculada).toMatchObject({ data, valor: "64.00", composicao });
    expect(await getReceitasPeriodo(10, data, data)).toBe(64);
    expect(await bruno.list()).toEqual([]);
    await expect(bruno.update({ id: calculada.id, composicao })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(ana.update({ id: calculada.id, valor: "999.00" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const perda = await ana.update({ id: calculada.id, composicao: { ...composicao, pagamento: "0" } });
    expect(perda.receita).toMatchObject({ id: calculada.id, data, valor: "-36.00" });
    const bonus = await ana.create({ data, valor: "10.01", origem: "blogueiros" });
    expect(bonus).toMatchObject({ valor: "10.01", composicao: null });
    expect(await getReceitasPeriodo(10, data, data)).toBe(-25.99);
    const empate = await ana.update({ id: calculada.id, composicao: { ...composicao, pagamento: "36.00" } });
    expect(empate.receita).toMatchObject({ id: calculada.id, data, valor: "0.00" });
    expect(await ana.list()).toHaveLength(2);
    expect(await getReceitasPeriodo(10, data, data)).toBe(10.01);
  });

  it("inicia uma meta só uma vez, copia o salário para o relatório e permite recriar apenas para casa ativa", async () => {
    await local.client!.exec(`INSERT INTO casas (id, "userId", nome) VALUES ('nova-recarga', 1, 'Recarga nova')`);
    const ana = caller(1);
    await ana.casas.update({ id: "nova-recarga", metaRecarga: "2500", salarioRecarga: "200.50" });
    const inicio = { casaId: "nova-recarga", rows: [], iniciarMeta: true };
    await expect(caller(2).relatorios.create(inicio)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const [a, b] = await Promise.allSettled([ana.relatorios.create(inicio), ana.relatorios.create(inicio)]);
    expect([a, b].map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const criado = a.status === "fulfilled" ? a.value : b.status === "fulfilled" ? b.value : null;
    expect(criado).toMatchObject({ agente: "", status: "ativo", cooperacao: "200.50" });
    if (!criado || !("id" in criado)) throw new Error("Relatório não encontrado");
    await ana.relatorios.update({ id: criado.id, status: "finalizado" });
    await expect(ana.relatorios.create(inicio)).rejects.toMatchObject({ code: "CONFLICT" });
    await ana.relatorios.update({ id: criado.id, status: "lixeira" });
    const segundo = await ana.relatorios.create({ ...inicio, cooperacao: "0" });
    expect(segundo).toMatchObject({ cooperacao: "0.00" });
    if (!("id" in segundo)) throw new Error("Relatório não encontrado");
    await ana.relatorios.update({ id: segundo.id, status: "finalizado", finalizarMeta: true });
    await ana.relatorios.update({ id: segundo.id, status: "lixeira" });
    await expect(ana.relatorios.create(inicio)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("protege o ranking e agrega resultados por usuário e plataforma no período de Brasília", async () => {
    const filtro = { periodo: "mes" } as const;
    const setHeader = vi.fn();
    const gestor = caller(3, "Gestor", "admin", setHeader);
    await expect(caller(null).ranking(filtro)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(1).ranking(filtro)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(4, "Outro admin", "admin").ranking(filtro)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await local.client!.exec(`
      CREATE TABLE "gastosProxy" ("userId" integer, valor numeric(10,2), data date);
      INSERT INTO users (id, name) VALUES (41, 'Léo Ramon <leo@example.test>'), (42, 'Juan'), (43, 'Sem operações');
      INSERT INTO casas (id, "userId", "redeNome", nome) VALUES
        ('rank-a', 41, ' Manga ', 'Nome privado'),
        ('rank-b', 42, 'MANGA', 'Outra conta'),
        ('rank-c', 42, 'VOY', 'Conta pessoal'),
        ('rank-d', 42, 'MANGA', 'Outra casa em operação');
      INSERT INTO relatorios (id, "userId", "casaId", status, "finalizadoEm", "criadoEm", rows, cooperacao, reembolso, "valorReembolso") VALUES
        ('rank-win', 41, 'rank-a', 'finalizado', '2028-01-01 03:00:00', '2027-12-31', '[{"resultado":150.25}]', 10, 'concluido', 15),
        ('rank-older', 41, 'rank-a', 'finalizado', '2028-01-01 02:59:59', '2027-12-31', '[{"resultado":9999}]', 0, NULL, NULL),
        ('rank-loss', 42, 'rank-b', 'finalizado', '2028-01-15 03:00:00', '2028-01-15', '[{"resultado":"-30.01"}]', 0, NULL, NULL),
        ('rank-trash', 42, 'rank-c', 'lixeira', '2028-01-15', '2028-01-14', '[{"resultado":9999}]', 0, NULL, NULL),
        ('rank-active', 42, 'rank-d', 'ativo', NULL, '2028-01-07', '[{"resultado":9999}]', 0, NULL, NULL);
      INSERT INTO receitas (id, "userId", valor, data) VALUES ('rank-receita', 41, 5.25, '2028-01-05'), ('rank-futura', 42, 999, '2028-01-16');
      INSERT INTO "gastosProxy" VALUES (41, 6.50, '2028-01-05'), (42, 1, '2028-01-15');
    `);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2028-01-16T02:59:59Z"));
      const mensal = await gestor.ranking(filtro);
      expect(setHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store");
      expect(mensal).toMatchObject({ inicio: "2028-01-01", fim: "2028-01-15" });
      expect(mensal.usuarios.slice(0, 2)).toMatchObject([
        { id: 41, nome: "Léo Ramon", saldo: 17400, fechados: 1, comMovimento: true },
        { id: 42, nome: "Juan", saldo: -3101, fechados: 1, comMovimento: true },
      ]);
      expect(mensal.usuarios.find(u => u.id === 43)).toMatchObject({ comMovimento: false });
      expect(mensal.plataformas).toEqual([{ nome: "MANGA", casas: 3, pessoas: 2, fechados: 2, resultado: 14524 }]);
      expect(JSON.stringify(mensal)).not.toMatch(/@example\.test|Nome privado|Outra conta|rank-a/);
      const hoje = await gestor.ranking({ periodo: "hoje" });
      expect(hoje.usuarios[0]).toMatchObject({ id: 42, saldo: -3101 });
      expect(hoje.plataformas).toEqual([{ nome: "MANGA", casas: 1, pessoas: 1, fechados: 1, resultado: -3001 }]);
    } finally {
      vi.useRealTimers();
    }
  });
});
