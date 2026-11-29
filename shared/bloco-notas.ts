import { z } from "zod";

export const LIMITE_BLOCO_NOTAS = 20_000;
export const contaBlocoNotasInput = z.object({ contaId: z.number().int().positive() });
export const salvarBlocoNotasInput = contaBlocoNotasInput.extend({
  texto: z.string().max(LIMITE_BLOCO_NOTAS).refine(texto => !texto.includes("\0"), "O texto tem um caractere inválido."),
  revisao: z.number().int().min(0).max(2_147_483_646),
});
