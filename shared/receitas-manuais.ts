import { z } from "zod";

export const tiposReceitaManual = { montante: "Montante", dep: "DEP" } as const;
export type TipoReceitaManual = keyof typeof tiposReceitaManual;
export type OrigemReceita = "manual" | "blogueiros";
export const valorAbsolutoReceita = /^\d{1,8}(?:\.\d{1,2})?$/;

export const casaDaReceitaInput = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("existente"), id: z.string().min(1).max(64) }),
  z.object({ tipo: z.literal("plataforma"), id: z.string().min(1).max(128) }),
  z.object({ tipo: z.literal("manual"), nome: z.string().trim().min(1).max(150) }),
]).nullable();

export const receitaManualInput = z.object({
  valor: z.string().refine(valor => valorAbsolutoReceita.test(valor.replace(/^-/, "")) && Number(valor) !== 0, "Informe um valor diferente de zero."),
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

export function exigeOrigemBlogueiros(dados: Partial<z.infer<typeof receitaManualInput>>) {
  return Number(dados.valor) < 0 || dados.blogueiro != null || dados.quantidadeDeps != null || dados.montanteAlvo != null || dados.proximaNota != null;
}

export const criarReceitaManualInput = receitaManualInput.refine(
  dados => dados.origem === "blogueiros" || !exigeOrigemBlogueiros(dados),
  "Prejuízos e anotações de blogueiros pertencem a Blogueiros / Bônus."
);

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
