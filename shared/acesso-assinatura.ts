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
  if (usuario.role === "admin") return true;
  if (usuario.assinaturaCakto !== true) {
    if (!usuario.subscriptionExpiresAt || usuario.subscriptionStatus === "inactive") return true;
    return new Date(usuario.subscriptionExpiresAt).getTime() > agora.getTime();
  }
  if (usuario.isActive !== 1 || usuario.subscriptionStatus !== "active") return false;

  const prazo = usuario.subscriptionExpiresAt;
  const fim = prazo instanceof Date ? prazo.getTime() : Date.parse(prazo ?? "");
  return Number.isFinite(fim) && fim > agora.getTime();
}
