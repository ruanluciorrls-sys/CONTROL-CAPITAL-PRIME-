import { describe, expect, it } from "vitest";
import { validarExclusao, fimCadastro } from "./gestao-contas";

describe("validarExclusao", () => {
  const conta = { role: "user", id: 2, email: "cliente@example.com" };
  const adminId = 1;

  it("permite excluir outra conta comum com o e-mail correto", () => {
    expect(() => validarExclusao(conta, adminId, conta.email)).not.toThrow();
  });

  it("impede excluir outro administrador mesmo com o e-mail correto", () => {
    expect(() => validarExclusao({ ...conta, role: "admin" }, adminId, conta.email)).toThrow();
  });

  it("impede excluir a propria conta pelo ID, independentemente do papel", () => {
    expect(() => validarExclusao(conta, conta.id, conta.email)).toThrow();
  });

  it.each(["outro@example.com", "", "cliente@example.com.br"])(
    "rejeita confirmacao incorreta: %j",
    confirmacao => {
      expect(() => validarExclusao(conta, adminId, confirmacao)).toThrow();
    },
  );

  it("nao aceita confirmacao vazia para conta sem e-mail", () => {
    expect(() => validarExclusao({ ...conta, email: null }, adminId, "")).toThrow();
  });
});

describe("fimCadastro", () => {
  const inicio = "2027-01-31T15:30:00.000Z";

  it.each([
    [1, "2027-02-28T15:30:00.000Z"],
    [2, "2027-03-31T15:30:00.000Z"],
    [3, "2027-04-30T15:30:00.000Z"],
  ] as const)("soma %i mes(es) sem ultrapassar o mes de destino", (meses, esperado) => {
    expect(fimCadastro({ meses }, new Date(inicio))).toEqual(new Date(esperado));
  });

  it("ajusta o dia 31 para 29 de fevereiro em ano bissexto", () => {
    const agora = new Date("2028-01-31T15:30:00.000Z");
    expect(fimCadastro({ meses: 1 }, agora)).toEqual(new Date("2028-02-29T15:30:00.000Z"));
  });

  it.each([-1, 0, 1.5, 4, NaN])("rejeita quantidade de meses invalida: %s", meses => {
    expect(() => fimCadastro({ meses }, new Date(inicio))).toThrow();
  });

  it("exige meses ou data de vencimento", () => {
    expect(() => fimCadastro({}, new Date(inicio))).toThrow();
  });

  it("aceita uma data ISO futura e preserva o instante indicado pelo fuso", () => {
    const subscriptionExpiresAt = "2027-01-31T12:30:00.001-03:00";
    expect(fimCadastro({ subscriptionExpiresAt }, new Date(inicio))).toEqual(
      new Date("2027-01-31T15:30:00.001Z"),
    );
  });

  it.each([
    "",
    "data-invalida",
    "2027-13-01T00:00:00Z",
    "2027-01-31T15:29:59.999Z",
    inicio,
  ])("rejeita data invalida ou nao futura: %j", subscriptionExpiresAt => {
    expect(() => fimCadastro({ subscriptionExpiresAt }, new Date(inicio))).toThrow();
  });
});
