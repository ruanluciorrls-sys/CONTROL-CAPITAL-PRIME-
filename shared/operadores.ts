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

export function resumirMetasOperador(metas: readonly { status: string; resultado: number }[]) {
  return metas.reduce((resumo, meta) => {
    if (meta.status === "finalizada") {
      resumo.resultado += meta.resultado;
      resumo.finalizadas++;
    } else if (meta.status === "andamento") resumo.emAndamento++;
    else if (meta.status === "enviada") resumo.naoIniciadas++;
    return resumo;
  }, { resultado: 0, finalizadas: 0, emAndamento: 0, naoIniciadas: 0 });
}
