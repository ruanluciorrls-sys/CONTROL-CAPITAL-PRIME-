import { z } from "zod";

export const tiposReceitaManual = { montante: "Montante", dep: "DEP" } as const;
export type TipoReceitaManual = keyof typeof tiposReceitaManual;
export type OrigemReceita = "manual" | "blogueiros";
export const valorAbsolutoReceita = /^\d{1,8}(?:\.\d{1,2})?$/;

const valorDaOperacao = z.string().regex(valorAbsolutoReceita);
const camposComposicao = z.object({
  deposito: valorDaOperacao,
  saque: valorDaOperacao,
  pagamento: valorDaOperacao,
});
export type ComposicaoReceita = z.infer<typeof camposComposicao>;
export const composicaoReceitaInput = camposComposicao
  .refine(dados => Object.values(dados).some(valor => Number(valor) > 0), "Informe pelo menos um valor maior que zero.")
  .refine(dados => Math.abs(calcularComposicaoReceita(dados).liquido) <= 9_999_999_999, "O resultado excede o limite do lançamento.");

export function calcularComposicaoReceita({ deposito, saque, pagamento }: ComposicaoReceita) {
  const emCentavos = (valor: string) => Math.round(Number(valor) * 100);
  const saldoOperacao = emCentavos(saque) - emCentavos(deposito);
  const liquido = saldoOperacao + emCentavos(pagamento);
  return { saldoOperacao, liquido, valor: (liquido / 100).toFixed(2) };
}

export function normalizarValorDaOperacao(valor: string) {
  const texto = valor.trim();
  return /^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(texto)
    ? texto.replace(/\./g, "").replace(",", ".") : texto.replace(",", ".");
}

export const casaDaReceitaInput = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("existente"), id: z.string().min(1).max(64) }),
  z.object({ tipo: z.literal("plataforma"), id: z.string().min(1).max(128) }),
  z.object({ tipo: z.literal("manual"), nome: z.string().trim().min(1).max(150) }),
]).nullable();

export const receitaManualInput = z.object({
  valor: z.string().refine(valor => valorAbsolutoReceita.test(valor.replace(/^-/, "")) && Number(valor) !== 0, "Informe um valor diferente de zero.").optional(),
  composicao: composicaoReceitaInput.optional(),
  data: z.string().date(),
  descricao: z.string().trim().max(1500).nullable().optional(),
  tipoReceita: z.enum(["montante", "dep"]).nullable().optional(),
  jogos: z.string().trim().max(1500).nullable().optional(),
  casa: casaDaReceitaInput.optional(),
  origem: z.enum(["manual", "blogueiros"]).optional(),
  blogueiro: z.string().trim().min(1).max(120).nullable().optional(),
  quantidadeDeps: z.number().int().min(0).max(100_000).nullable().optional(),
  montanteAlvo: z.string().regex(valorAbsolutoReceita).nullable().optional(),
  proximaNota: z.string().trim().max(1500).nullable().optional(),
});

type CamposDeBlogueiros = Pick<z.infer<typeof receitaManualInput>, "valor" | "blogueiro" | "quantidadeDeps" | "montanteAlvo" | "proximaNota">;
export function exigeOrigemBlogueiros(dados: CamposDeBlogueiros & { composicao?: ComposicaoReceita | null }) {
  return dados.composicao != null || Number(dados.valor) < 0 || dados.blogueiro != null || dados.quantidadeDeps != null || dados.montanteAlvo != null || dados.proximaNota != null;
}

export const criarReceitaManualInput = receitaManualInput.refine(
  dados => (dados.valor === undefined) !== (dados.composicao === undefined),
  "Informe o valor manual ou os dados da operação."
).refine(
  dados => dados.origem === "blogueiros" || !exigeOrigemBlogueiros(dados),
  "Cálculos, prejuízos e anotações de blogueiros pertencem a Blogueiros / Bônus."
);

export const editarReceitaManualInput = receitaManualInput.omit({ origem: true }).partial()
  .extend({ id: z.string().min(1).max(64) })
  .refine(dados => dados.valor === undefined || dados.composicao === undefined, "Use apenas uma forma de lançamento.");

export function resumirReceitasManuais(lancamentos: readonly { valor: string | number }[]) {
  let receitas = 0;
  let prejuizos = 0;
  for (const { valor } of lancamentos) {
    const centavos = Math.round((Number(valor) || 0) * 100);
    if (centavos >= 0) receitas += centavos;
    else prejuizos -= centavos;
  }
  return { receitas: receitas / 100, prejuizos: prejuizos / 100, saldo: (receitas - prejuizos) / 100 };
}
