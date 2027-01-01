import { beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

// Precisa do driver real: o PGlite aceita Date em sql`` e escondia a falha.
// Use somente um Postgres local descartável, com SSL: PG_TESTE_URL=postgres://...@127.0.0.1:5432/teste
const url = process.env.PG_TESTE_URL;
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname) && new URL(url).pathname === "/teste"; // o teste recria o banco

describe.skipIf(!local)("datas e filtros por conta no Postgres real", () => {
  let banco: typeof import("./db");
  let db: NonNullable<Awaited<ReturnType<typeof import("./db")["getDb"]>>>;
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    banco = await import("./db");
    db = (await banco.getDb())!;
    await db.execute(sql`DROP SCHEMA public CASCADE`);
    await db.execute(sql`CREATE SCHEMA public`);
    await db.execute(sql`CREATE TABLE users (id int PRIMARY KEY, "openId" text, name text, email text, "passwordHash" text,
      "loginMethod" text, role text DEFAULT 'user', "subscriptionStatus" text DEFAULT 'active', "subscriptionExpiresAt" timestamp,
      "isActive" int DEFAULT 1, "createdAt" timestamp DEFAULT now(), "updatedAt" timestamp DEFAULT now(), "lastSignedIn" timestamp DEFAULT now())`);
    await db.execute(sql`INSERT INTO users (id, email) VALUES (1, 'Ana@teste.com'), (2, 'duplo@teste.com'), (3, 'DUPLO@teste.com')`);
    await db.execute(sql`CREATE TABLE relatorios (id text, "userId" int, rows jsonb, status text, cooperacao numeric, reembolso text,
      "valorReembolso" numeric, "finalizadoEm" timestamp, "atualizadoEm" timestamp, "criadoEm" timestamp)`);
    await db.execute(sql`CREATE TABLE push_subscriptions (id serial, user_id int, endpoint text, subscription jsonb, device text, criado_em timestamp DEFAULT now())`);
  });

  it("soma o lucro do dia em Brasília, inclusive o último segundo", async () => {
    await db.execute(sql`INSERT INTO relatorios (id, "userId", rows, status, cooperacao, "finalizadoEm", "atualizadoEm") VALUES
      ('a', 1, '[{"resultado":100}]', 'finalizado', 50, '2026-12-31 15:00', now()),
      ('b', 1, '[{"resultado":-30}]', 'finalizado', 0, '2027-01-01 02:59:59.5', now()),
      ('c', 1, '[{"resultado":7}]', 'finalizado', 0, null, '2026-12-31 12:00'),
      ('d', 1, '[{"resultado":999}]', 'finalizado', 0, '2027-01-01 03:00', now()),
      ('e', 2, '[{"resultado":999}]', 'finalizado', 0, '2026-12-31 15:00', now())`);
    await expect(banco.getResumoFinalizadosPeriodo(1, new Date("2026-12-31T00:00:00-03:00"), new Date("2026-12-31T23:59:59.999-03:00")))
      .resolves.toEqual({ lucro: 127, metas: 3 });
  });

  it("renova o plano de uma conta manual", async () => {
    const { registrarPrazoManual } = await import("./afiliados");
    await registrarPrazoManual(1, { subscriptionStatus: "active", meses: 1 });
    const conta = await banco.getUserById(1);
    expect(conta?.subscriptionStatus).toBe("active");
    expect(+conta!.subscriptionExpiresAt!).toBeGreaterThan(Date.now() + 27 * 86400000);
    const [inicio] = await db.execute(sql`SELECT abs(extract(epoch FROM now() - inicio_manual)) < 60 AS agora FROM prime_afiliados WHERE usuario = 1`);
    expect(inicio.agora).toBe(true);
  });

  it("encontra o e-mail sem diferenciar maiúsculas, mas não escolhe entre duas contas", async () => {
    expect((await banco.getUserByEmail(" ana@TESTE.com "))?.id).toBe(1);
    expect((await banco.getUserByEmail("DUPLO@teste.com"))?.id).toBe(3);
    expect(await banco.getUserByEmail("Duplo@teste.com")).toBeUndefined();
  });

  it("só remove a inscrição de notificação da própria conta", async () => {
    await db.execute(sql`INSERT INTO push_subscriptions (user_id, endpoint, subscription) VALUES (1, 'https://push/1', '{}')`);
    const total = async () => Number((await db.execute(sql`SELECT count(*) AS n FROM push_subscriptions`))[0].n);
    await banco.deletePushSubscription("https://push/1", 2);
    expect(await total()).toBe(1);
    await banco.deletePushSubscription("https://push/1", 1);
    expect(await total()).toBe(0);
  });
});
