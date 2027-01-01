import { sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { z } from "zod";
import { getDb, getReceitasByUserId, getRelatoriosByUserId } from "./db";
import { abrirCakto, podeConfigurarCakto, protegerCakto } from "./cakto";
import { apurarMovimentosPorDia, totaisNoPeriodo } from "../shared/faturamento-diario";
import { diaEmBrasilia } from "../shared/meta-faturamento";
import {
  PLACAS, type EntregaPlaca, type gerirPlacaInput, type SituacaoPlaca, type solicitarPlacaInput, type taxaPlacaInput,
} from "../shared/premiacoes";

let preparando: Promise<void> | undefined;
async function banco() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco indisponível." });
  preparando ??= db.transaction(async t => {
    await t.execute(sql`select pg_advisory_xact_lock(hashtext('prime:premiacoes:estrutura'))`);
    await t.execute(sql`create table if not exists prime_placas_taxas(
      nivel integer primary key, taxa_centavos integer not null, link text not null, alterado_em timestamptz not null default now())`);
    await t.execute(sql`create table if not exists prime_placas(
      id serial primary key, usuario integer not null references users(id) on delete cascade, nivel integer not null,
      situacao text not null default 'analise', nome_placa text not null, entrega text,
      total_centavos bigint not null, operacoes_centavos bigint not null, metas integer not null,
      taxa_centavos integer, link text, motivo text, rastreio text,
      criado_em timestamptz not null default now(), alterado_em timestamptz not null default now(), unique(usuario, nivel))`);
    await t.execute(sql`alter table prime_placas_taxas enable row level security`);
    await t.execute(sql`alter table prime_placas enable row level security`);
  }).catch(e => { preparando = undefined; throw e; });
  await preparando;
  return db;
}

/** Mesmo total da página Faturamento: metas finalizadas e receitas, antes das despesas. */
async function faturamentoDe(usuario: number) {
  const [relatorios, receitas] = await Promise.all([getRelatoriosByUserId(usuario), getReceitasByUserId(usuario)]);
  const t = totaisNoPeriodo(apurarMovimentosPorDia(relatorios, receitas, []), "", diaEmBrasilia());
  return {
    totalCentavos: t.lucro,
    operacoesCentavos: t.ganhosOperacoes + t.perdasOperacoes,
    metas: relatorios.filter(r => r.status === "finalizado").length,
  };
}

type Linha = {
  id: number; usuario: number; nivel: number; situacao: SituacaoPlaca; nome_placa: string; entrega: string | null;
  total_centavos: string | number; operacoes_centavos: string | number; metas: number;
  taxa_centavos: number | null; link: string | null; motivo: string | null; rastreio: string | null; criado_em: string | Date;
};
type Taxa = { nivel: number; taxa_centavos: number; link: string };
const lerTaxas = async (db: Awaited<ReturnType<typeof banco>>) =>
  new Map(((await db.execute(sql`select nivel, taxa_centavos, link from prime_placas_taxas`)) as unknown as Taxa[]).map(t => [t.nivel, t]));

export async function minhasPlacas(usuario: number) {
  const db = await banco();
  const [{ totalCentavos }, taxas, pedidos] = await Promise.all([
    faturamentoDe(usuario),
    lerTaxas(db),
    db.execute(sql`select * from prime_placas where usuario=${usuario}`) as unknown as Promise<Linha[]>,
  ]);
  const porNivel = new Map([...pedidos].map(p => [p.nivel, p]));
  return {
    totalCentavos,
    placas: PLACAS.map(({ nivel }) => {
      const p = porNivel.get(nivel);
      return {
        nivel,
        liberada: totalCentavos >= nivel * 100,
        taxaCentavos: p?.taxa_centavos ?? taxas.get(nivel)?.taxa_centavos ?? null,
        pedido: p ? {
          situacao: p.situacao, nomePlaca: p.nome_placa, motivo: p.motivo, rastreio: p.rastreio,
          link: p.situacao === "aguardando_pagamento" ? p.link : null,
        } : null,
      };
    }),
  };
}

export async function solicitarPlaca(usuario: number, input: z.infer<typeof solicitarPlacaInput>) {
  const db = await banco();
  if (!podeConfigurarCakto()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Os pedidos estão indisponíveis no momento." });
  const f = await faturamentoDe(usuario);
  if (f.totalCentavos < input.nivel * 100)
    throw new TRPCError({ code: "FORBIDDEN", message: "Essa placa ainda não foi liberada." });
  const taxa = (await lerTaxas(db)).get(input.nivel);
  if (!taxa) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Os pedidos desta placa ainda não foram abertos." });
  // A taxa vista no pedido é a cobrada, mesmo que o valor da faixa mude depois.
  const gravadas = await db.execute(sql`insert into prime_placas
    (usuario,nivel,nome_placa,entrega,total_centavos,operacoes_centavos,metas,taxa_centavos,link)
    values(${usuario},${input.nivel},${input.nomePlaca},${protegerCakto(JSON.stringify(input.entrega))},
      ${f.totalCentavos},${f.operacoesCentavos},${f.metas},${taxa.taxa_centavos},${taxa.link})
    on conflict(usuario,nivel) do update set situacao='analise', nome_placa=excluded.nome_placa, entrega=excluded.entrega,
      total_centavos=excluded.total_centavos, operacoes_centavos=excluded.operacoes_centavos, metas=excluded.metas,
      taxa_centavos=excluded.taxa_centavos, link=excluded.link, motivo=null, rastreio=null, criado_em=now(), alterado_em=now()
    where prime_placas.situacao='recusada' returning id`);
  if (!gravadas.length) throw new TRPCError({ code: "CONFLICT", message: "Você já pediu essa placa." });
  return { ok: true };
}

function abrirEntrega(texto: string | null): EntregaPlaca | null {
  try { return texto ? JSON.parse(abrirCakto(texto)) : null; } catch { return null; }
}

export async function painelPlacas() {
  const db = await banco();
  const [taxas, pedidos] = await Promise.all([
    lerTaxas(db),
    db.execute(sql`select p.*, u.name as nome, u.email from prime_placas p join users u on u.id=p.usuario
      where u."loginMethod" is distinct from 'excluido' order by p.criado_em desc, p.id desc`) as unknown as Promise<(Linha & { nome: string | null; email: string | null })[]>,
  ]);
  return {
    taxas: PLACAS.map(({ nivel }) => ({ nivel, taxaCentavos: taxas.get(nivel)?.taxa_centavos ?? null, link: taxas.get(nivel)?.link ?? null })),
    pedidos: [...pedidos].map(p => ({
      id: p.id, nivel: p.nivel, situacao: p.situacao, nome: p.nome ?? "Sem nome", email: p.email ?? "", nomePlaca: p.nome_placa,
      entrega: abrirEntrega(p.entrega), totalCentavos: Number(p.total_centavos), operacoesCentavos: Number(p.operacoes_centavos),
      metas: p.metas, taxaCentavos: p.taxa_centavos, motivo: p.motivo, rastreio: p.rastreio, criadoEm: new Date(p.criado_em),
    })),
  };
}

export async function salvarTaxaPlaca({ nivel, taxaCentavos, link }: z.infer<typeof taxaPlacaInput>) {
  const db = await banco();
  if (taxaCentavos === null) await db.execute(sql`delete from prime_placas_taxas where nivel=${nivel}`);
  else await db.execute(sql`insert into prime_placas_taxas(nivel,taxa_centavos,link) values(${nivel},${taxaCentavos},${link})
    on conflict(nivel) do update set taxa_centavos=excluded.taxa_centavos, link=excluded.link, alterado_em=now()`);
  return { ok: true };
}

export async function gerirPlaca(input: z.infer<typeof gerirPlacaInput>) {
  const db = await banco();
  const { id } = input;
  // Cada ação só vale a partir da etapa anterior. Depois de paga, a placa não pode ser recusada por aqui.
  const mudanca = input.acao === "aprovar" ? sql`situacao='aguardando_pagamento' , motivo=null where id=${id} and situacao='analise'`
    : input.acao === "recusar" ? sql`situacao='recusada', motivo=${input.motivo} where id=${id} and situacao in ('analise','aguardando_pagamento')`
    : input.acao === "pago" ? sql`situacao='producao' where id=${id} and situacao='aguardando_pagamento'`
    : sql`situacao='enviada', rastreio=${input.rastreio} where id=${id} and situacao in ('producao','enviada')`;
  const [p] = await db.execute(sql`update prime_placas set alterado_em=now(), ${mudanca} returning usuario, nivel`);
  if (!p) throw new TRPCError({ code: "CONFLICT", message: "O pedido mudou de etapa. Atualize a lista." });
  return { usuario: Number(p.usuario), nivel: Number(p.nivel) };
}
