import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { somarMeses } from "../shared/prazos";
export function validarExclusao(
  conta: { role: string; id: number; email: string | null },
  adminId: number,
  confirmacao: string
) {
  if (conta.role !== "user" || conta.id === adminId)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Administradores e a própria conta são protegidos.",
    });
  if (!conta.email?.trim() || conta.email.trim() !== confirmacao.trim())
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Digite o e-mail exato para confirmar.",
    });
}
export function fimCadastro(
  p: { meses?: number; subscriptionExpiresAt?: string },
  agora = new Date()
) {
  const invalido = () =>
    new TRPCError({
      code: "BAD_REQUEST",
      message: "Escolha 1, 2 ou 3 meses ou um vencimento futuro.",
    });
  if ((p.meses !== undefined) === (p.subscriptionExpiresAt !== undefined))
    throw invalido();
  if (p.meses !== undefined) {
    if (!Number.isInteger(p.meses) || p.meses < 1 || p.meses > 3)
      throw invalido();
    return somarMeses(agora, p.meses);
  }
  if (
    !z.iso.datetime({ offset: true }).safeParse(p.subscriptionExpiresAt).success
  )
    throw invalido();
  const data = new Date(p.subscriptionExpiresAt!);
  if (!(+data > +agora)) throw invalido();
  return data;
}
