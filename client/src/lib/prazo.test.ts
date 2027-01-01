import { expect, it } from "vitest";
import { formatarDia } from "./prazo";

it("mostra a data do lançamento sem voltar um dia pelo fuso", () => {
  expect(formatarDia("2026-12-01")).toBe("01/12/2026");
  expect(formatarDia("2026-12-02T01:30:00.000Z")).toBe("01/12/2026");
  expect(formatarDia("")).toBe("");
  expect(formatarDia("inválida")).toBe("");
});
