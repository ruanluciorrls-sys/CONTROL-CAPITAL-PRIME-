import { z } from "zod";

const limiteCentavos = 100_000_000;
export const centavosOperador = z.number().int().min(0).max(limiteCentavos);
const valorLinha = z.number().finite().min(0).max(limiteCentavos / 100)
  .refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001, "Use até duas casas decimais.");
const valoresLinha = z.object({
  deposito: valorLinha, redeposito: valorLinha, saque: valorLinha, bau: valorLinha,
});
export type LinhaOperador = z.infer<typeof valoresLinha> & { numero: number; resultado: number };
export const calcularLinhasOperador = (linhas: z.infer<typeof valoresLinha>[]): LinhaOperador[] =>
  linhas.map((linha, i) => ({
    ...linha, numero: i + 1,
    resultado: (centavos(linha.saque) - centavos(linha.deposito) - centavos(linha.redeposito) + centavos(linha.bau)) / 100,
  }));
export const centavos = (valor: number) => Math.round(valor * 100);

export const identificadorMeta = z.string().min(1).max(64);
export const metaOperadorInput = z.object({
  operadorId: z.number().int().positive(),
  nome: z.string().trim().min(1).max(150),
  plataforma: z.string().trim().min(1).max(100),
  link: z.union([z.literal(""), z.string().max(1000).url().refine(s => /^https?:\/\//i.test(s))]).optional(),
  prazo: z.string().date().refine(s => s >= "2000-01-01" && s <= "2100-12-31"),
  quantidade: z.number().int().positive().max(100000).nullable(),
  alvo: centavosOperador.refine(n => n > 0),
  salario: centavosOperador,
});
export const salvarOperacaoInput = z.object({
  id: identificadorMeta,
  revisao: z.number().int().nonnegative(),
  receita: centavosOperador,
  linhas: z.array(valoresLinha).max(500),
  bauConfirmado: z.literal(true).optional(),
});

export const rascunhoOperador = z.object({
  edicao: valoresLinha.extend({ numero: z.number().int().min(1).max(500) }).nullable(),
  nova: valoresLinha.nullable(),
  receita: centavosOperador.nullable(),
}).refine(({ edicao, nova, receita }) => edicao !== null || nova !== null || receita !== null);
export type RascunhoOperador = z.infer<typeof rascunhoOperador>;
export type PreviaOperador = { rascunho: RascunhoOperador; revisao: number; expiraEm: number };
export const previaOperadorInput = salvarOperacaoInput.pick({ id: true, revisao: true }).extend({
  rascunho: rascunhoOperador.nullable(),
});

export const alterarLixeiraOperadorInput = salvarOperacaoInput.pick({ id: true, revisao: true }).extend({
  naLixeira: z.boolean(),
});

const percentualAcordo = z.number().int().min(1).max(10_000);
export const acordoOperadorInput = z.discriminatedUnion("base", [
  z.object({ base: z.literal("lucro"), percentual: percentualAcordo }),
  z.object({ base: z.literal("sobra"), percentual: percentualAcordo, sobra: centavosOperador }),
]);
export type AcordoOperador = z.infer<typeof acordoOperadorInput>;
export type EventoGestaoOperador = {
  acao: "Movida para a lixeira" | "Restaurada" | "Acompanhamento editado";
  autor: string;
  em: string;
  campos: string[];
};

export const editarAcompanhamentoOperadorInput = alterarLixeiraOperadorInput.pick({ id: true, revisao: true }).extend({
  meta: metaOperadorInput.pick({ nome: true, prazo: true, link: true }).optional(),
  acordo: acordoOperadorInput.nullable(),
});

export function calcularParticipacaoOperador(resultado: number, acordo?: AcordoOperador | null) {
  if (!acordo) return null;
  const base = acordo.base === "sobra" ? acordo.sobra : Math.max(0, resultado);
  return Math.round(base * acordo.percentual / 10_000);
}

export function resumirMetasOperador(metas: readonly {
  status: string; resultado: number; lixeiraEm?: Date | null; acordo?: AcordoOperador | null;
}[]) {
  return metas.reduce((resumo, meta) => {
    if (meta.lixeiraEm) return resumo;
    if (meta.status === "finalizada") {
      resumo.resultado += meta.resultado;
      resumo.participacao += calcularParticipacaoOperador(meta.resultado, meta.acordo) ?? 0;
      resumo.finalizadas++;
    } else if (meta.status === "andamento") resumo.emAndamento++;
    else if (meta.status === "enviada") resumo.naoIniciadas++;
    return resumo;
  }, { resultado: 0, participacao: 0, finalizadas: 0, emAndamento: 0, naoIniciadas: 0 });
}
