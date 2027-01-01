import { expect, it, vi } from "vitest";
import { registrarAba, anteciparConsultas, prepararAba } from "./prepararAba";
it("compartilha o módulo e tenta novamente após falha", async () => {
 const importar=vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue("ok");
 const ler=registrarAba("demo", importar);
 prepararAba("demo");
 await expect(ler()).rejects.toThrow("offline");
 expect(importar).toHaveBeenCalledTimes(1);
 prepararAba("demo");
 await expect(ler()).resolves.toBe("ok");
 expect(importar).toHaveBeenCalledTimes(2);
});
it("inicia despesas e receitas juntas sem consultar contas", () => {
 const consulta=()=>({list:{prefetch:vi.fn()}});
 const utils={receitas:consulta(), gastosProxy:consulta(), contas:consulta()};
 anteciparConsultas("faturamento",utils as unknown as Parameters<typeof anteciparConsultas>[1]);
 for(const c of [utils.receitas,utils.gastosProxy]) expect(c.list.prefetch).toHaveBeenCalledTimes(1);
 expect(utils.contas.list.prefetch).not.toHaveBeenCalled();
});
