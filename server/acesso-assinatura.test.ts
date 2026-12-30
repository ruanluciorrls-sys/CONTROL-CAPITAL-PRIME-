import { describe, expect, it } from "vitest";
import { acessoCaktoPermitido } from "../shared/acesso-assinatura";

const agora = new Date("2026-01-01T12:00:00Z");
const cliente = {
  role: "user",
  isActive: 1,
  subscriptionStatus: "active",
  assinaturaCakto: true,
  subscriptionExpiresAt: "2026-01-01T09:00:00.001-03:00",
};

describe("acessoCaktoPermitido", () => {
  it("permite ate o instante anterior ao vencimento, em ISO ou Date", () => {
    expect(acessoCaktoPermitido(cliente, agora)).toBe(true);
    const data = new Date(cliente.subscriptionExpiresAt);
    expect(acessoCaktoPermitido({ ...cliente, subscriptionExpiresAt: data }, agora)).toBe(true);
    expect(acessoCaktoPermitido(cliente, data)).toBe(false);
  });

  it.each([undefined, null, "", "invalida", new Date(NaN), new Date(0), agora])(
    "nega prazo ausente, invalido ou vencido: %s",
    subscriptionExpiresAt => {
      expect(acessoCaktoPermitido({ ...cliente, subscriptionExpiresAt }, agora)).toBe(false);
    },
  );

  it.each([{ isActive: 0 }, { isActive: 2 }, { subscriptionStatus: "inactive" }, { subscriptionStatus: "trial" }])(
    "nega mesmo com prazo futuro: %o",
    alteracao => {
      expect(acessoCaktoPermitido({ ...cliente, ...alteracao }, agora)).toBe(false);
    },
  );

  it("nao interfere em administradores ou contas sem gestao Cakto", () => {
    const conta = { role: "user", isActive: 0, subscriptionStatus: "inactive" };
    expect(acessoCaktoPermitido(conta, agora)).toBe(true);
    expect(acessoCaktoPermitido({ ...conta, assinaturaCakto: false }, agora)).toBe(true);
    expect(acessoCaktoPermitido({ ...conta, assinaturaCakto: null }, agora)).toBe(true);
    expect(acessoCaktoPermitido({ ...conta, role: "admin", assinaturaCakto: true }, agora)).toBe(true);
  });
});
