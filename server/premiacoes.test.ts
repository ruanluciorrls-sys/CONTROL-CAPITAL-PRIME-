// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { gerirPlacaInput, PLACAS, solicitarPlacaInput, taxaPlacaInput } from "../shared/premiacoes";

// Use somente um Postgres local descartável: PG_TESTE_URL=postgres://...@127.0.0.1:5432/teste
const url = process.env.PG_TESTE_URL;
const ehLocal = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname) && new URL(url).pathname === "/teste";
const local = vi.hoisted(() => ({ db: null as any, relatorios: [] as any[], receitas: [] as any[] }));
vi.mock("./db", () => ({
  getDb: async () => local.db,
  getRelatoriosByUserId: async (id: number) => local.relatorios.filter(r => r.userId === id),
  getReceitasByUserId: async (id: number) => local.receitas.filter(r => r.userId === id),
}));

const entrega = { destinatario: "Ana Souza", telefone: "(11) 91234-5678", cep: "01001-000", rua: "Rua Um", numero: "10", complemento: "", bairro: "Centro", cidade: "São Paulo", uf: "sp" };
const pedido = { nivel: 10_000, nomePlaca: "Ana Souza", entrega };
const link = "https://pay.cakto.com.br/abc123";

describe("entradas", () => {
  it("normaliza o endereço e recusa faixa ou campo inválido", () => {
    expect(solicitarPlacaInput.parse(pedido).entrega).toMatchObject({ telefone: "11912345678", cep: "01001000", uf: "SP" });
    expect(solicitarPlacaInput.safeParse({ ...pedido, nivel: 15_000 }).success).toBe(false);
    expect(solicitarPlacaInput.safeParse({ ...pedido, usuario: 2 }).success).toBe(false);
  });
  it("só aceita pagamento no checkout da Cakto, junto com a taxa", () => {
    expect(taxaPlacaInput.safeParse({ nivel: 10_000, taxaCentavos: 19900, link }).success).toBe(true);
    for (const ruim of ["http://pay.cakto.com.br/a", "https://pay.cakto.com.br.golpe.com/a", "https://x@pay.cakto.com.br/a", "https://pay.cakto.com.br/", "javascript:alert(1)", null])
      expect(taxaPlacaInput.safeParse({ nivel: 10_000, taxaCentavos: 19900, link: ruim }).success).toBe(false);
  });
  it("exige motivo e rastreio", () => {
    expect(gerirPlacaInput.safeParse({ id: 1, acao: "recusar", motivo: " " }).success).toBe(false);
    expect(gerirPlacaInput.safeParse({ id: 1, acao: "enviar" }).success).toBe(false);
  });
  it("mantém as faixas em ordem", () => {
    expect(PLACAS.map(p => p.nivel)).toEqual([10, 20, 30, 40, 50, 100, 500, 1000].map(n => n * 1000));
  });
});

describe.skipIf(!ehLocal)("pedidos de placa", () => {
  let client: any;
  let m: typeof import("./premiacoes");
  beforeAll(async () => {
    vi.stubEnv("CAKTO_CONFIG_KEY", "chave-de-teste-com-mais-de-32-caracteres");
    const [{ default: postgres }, { drizzle }] = await Promise.all([import("postgres"), import("drizzle-orm/postgres-js")]);
    client = postgres(url!, { connection: { search_path: "placas_teste" }, onnotice: () => {} });
    const db = local.db = drizzle(client);
    await db.execute(sql`drop schema if exists placas_teste cascade`);
    await db.execute(sql`create schema placas_teste`);
    await db.execute(sql`create table users(id int primary key, name text, email text, "loginMethod" text)`);
    await db.execute(sql`insert into users values (1,'Ana','ana@example.test',null),(2,'Bia','bia@example.test',null)`);
    local.relatorios = [
      { userId: 1, status: "finalizado", finalizadoEm: "2026-12-01T12:00:00Z", rows: [{ resultado: 9000 }], cooperacao: 0 },
      { userId: 1, status: "ativo", criadoEm: "2026-12-01T12:00:00Z", rows: [{ resultado: 90000 }], cooperacao: 0 },
      { userId: 2, status: "finalizado", finalizadoEm: "2026-12-01T12:00:00Z", rows: [{ resultado: 9999.99 }], cooperacao: 0 },
    ];
    local.receitas = [{ userId: 1, valor: "1000.00", data: "2026-12-02", origem: "manual" }, { userId: 2, valor: "5000", data: "2999-01-01", origem: "manual" }];
    m = await import("./premiacoes");
  });
  afterAll(async () => { await client?.end(); vi.unstubAllEnvs(); });

  const entrada = () => solicitarPlacaInput.parse(pedido);
  const primeira = async (id: number) => (await m.minhasPlacas(id)).placas[0];

  it("libera exatamente na faixa e ignora meta aberta e receita futura", async () => {
    expect(await m.minhasPlacas(1)).toMatchObject({ totalCentavos: 1_000_000, placas: [{ liberada: true, taxaCentavos: null }, { liberada: false }, {}, {}, {}, {}, {}, {}] });
    expect((await m.minhasPlacas(2)).placas[0].liberada).toBe(false);
  });
  it("não aceita pedido sem taxa aberta nem de quem não bateu a faixa", async () => {
    await expect(m.solicitarPlaca(1, entrada())).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await m.salvarTaxaPlaca({ nivel: 10_000, taxaCentavos: 19900, link });
    await expect(m.solicitarPlaca(2, entrada())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("segue as etapas na ordem, com endereço protegido e taxa travada", async () => {
    await m.solicitarPlaca(1, entrada());
    await expect(m.solicitarPlaca(1, entrada())).rejects.toMatchObject({ code: "CONFLICT" });
    const [bruto] = await local.db.execute(sql`select entrega from prime_placas`);
    expect(bruto.entrega).not.toContain("Rua Um");
    let [p] = (await m.painelPlacas()).pedidos;
    expect(p).toMatchObject({ nome: "Ana", metas: 1, totalCentavos: 1_000_000, operacoesCentavos: 900_000, entrega: { rua: "Rua Um" } });
    expect((await primeira(1)).pedido).toMatchObject({ situacao: "analise", link: null });
    expect((await primeira(2)).pedido).toBeNull();

    await expect(m.gerirPlaca({ id: p.id, acao: "pago" })).rejects.toMatchObject({ code: "CONFLICT" });
    await m.gerirPlaca({ id: p.id, acao: "recusar", motivo: "Falta comprovante" });
    expect((await primeira(1)).pedido).toMatchObject({ situacao: "recusada", motivo: "Falta comprovante" });
    await m.solicitarPlaca(1, entrada());
    [p] = (await m.painelPlacas()).pedidos;
    await m.salvarTaxaPlaca({ nivel: 10_000, taxaCentavos: 29900, link });
    expect(await m.gerirPlaca({ id: p.id, acao: "aprovar" })).toEqual({ usuario: 1, nivel: 10_000 });
    expect(await primeira(1)).toMatchObject({ taxaCentavos: 19900, pedido: { situacao: "aguardando_pagamento", link, motivo: null } });
    await m.gerirPlaca({ id: p.id, acao: "pago" });
    await expect(m.gerirPlaca({ id: p.id, acao: "recusar", motivo: "tarde demais" })).rejects.toMatchObject({ code: "CONFLICT" });
    await m.gerirPlaca({ id: p.id, acao: "enviar", rastreio: "BR123456789" });
    expect((await primeira(1)).pedido).toMatchObject({ situacao: "enviada", rastreio: "BR123456789", link: null });
  });
  it("remover a taxa fecha os pedidos", async () => {
    await m.salvarTaxaPlaca({ nivel: 10_000, taxaCentavos: null, link: null });
    expect((await primeira(2)).taxaCentavos).toBeNull();
  });
});
