// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { lerPixProtegido, protegerPix } from "./operadores-pix";

afterEach(() => { vi.unstubAllEnvs(); });

it("protege a chave com nonce aleatorio e exige o mesmo vinculo para abrir", () => {
  vi.stubEnv("OPERADORES_PIX_KEY", "e".repeat(64));
  const valor = "operador@example.test";
  const protegido = protegerPix(valor, "gestor:operador");
  expect(protegido).not.toContain(valor);
  expect(protegerPix(valor, "gestor:operador")).not.toBe(protegido);
  expect(lerPixProtegido(protegido, "gestor:operador")).toBe(valor);
  expect(() => lerPixProtegido(protegido, "gestor:outro")).toThrow();
});

it("recusa guardar chaves sem segredo configurado", () => {
  vi.stubEnv("OPERADORES_PIX_KEY", "");
  expect(() => protegerPix("operador@example.test", "gestor:operador")).toThrow(/indisponível/);
});
