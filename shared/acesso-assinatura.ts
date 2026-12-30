export function acessoCaktoPermitido(
  usuario: {
    role: string;
    isActive: number;
    subscriptionStatus: string;
    subscriptionExpiresAt?: Date | string | null;
    assinaturaCakto?: boolean | null;
  },
  agora = new Date(),
): boolean {
  if (usuario.role === "admin" || usuario.assinaturaCakto !== true) return true;
  if (usuario.isActive !== 1 || usuario.subscriptionStatus !== "active") return false;

  const prazo = usuario.subscriptionExpiresAt;
  const fim = prazo instanceof Date ? prazo.getTime() : Date.parse(prazo ?? "");
  return Number.isFinite(fim) && fim > agora.getTime();
}
