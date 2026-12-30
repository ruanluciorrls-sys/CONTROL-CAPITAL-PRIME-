import { describe, expect, it } from "vitest";
import { lerReferencia, registrarReferencia } from "./referenciaPrime";

describe("Referência de lançamento", () => {
  it("preserva anotações e não empilha a referência ao editar", () => {
    const primeira = registrarReferencia("Exemplo", "dep", "50.25", 1);
    const nota = lerReferencia(primeira);
    expect(nota).toEqual({ texto: "Exemplo", dep: "50.25", vezes: 1 });
    const segunda = registrarReferencia(nota.texto, "montante", "500", 3);
    expect(lerReferencia(segunda)).toEqual({ texto: "Exemplo", dep: undefined, vezes: 3 });
    expect(registrarReferencia(lerReferencia(segunda).texto,null,"",3)).toBe("Exemplo");
  });
  it("mantém o texto antigo e não inventa uma anotação sem valor", () => {
    expect(lerReferencia("DEP R$ 42").texto).toBe("DEP R$ 42");
    expect(registrarReferencia("", "dep", "", 1)).toBeNull();
    expect(lerReferencia(registrarReferencia("", "dep", "25", 1)).dep).toBe("25");
  });
});
