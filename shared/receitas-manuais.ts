import { z } from "zod";

export const tiposReceitaManual = { montante: "Montante", dep: "DEP" } as const;
export type TipoReceitaManual = keyof typeof tiposReceitaManual;

export const casaDaReceitaInput = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("existente"), id: z.string().min(1).max(64) }),
  z.object({ tipo: z.literal("plataforma"), id: z.string().min(1).max(128) }),
  z.object({ tipo: z.literal("manual"), nome: z.string().trim().min(1).max(150) }),
]).nullable();

export const receitaManualInput = z.object({
  valor: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).refine(valor => Number(valor) > 0, "Informe um valor positivo."),
  data: z.string().date(),
  descricao: z.string().trim().max(1500).nullable().optional(),
  tipoReceita: z.enum(["montante", "dep"]).nullable().optional(),
  jogos: z.string().trim().max(1500).nullable().optional(),
  casa: casaDaReceitaInput.optional(),
});
