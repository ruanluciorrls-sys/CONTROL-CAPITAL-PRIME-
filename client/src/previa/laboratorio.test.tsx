import { describe, expect, it } from "vitest";
import { simular } from "./laboratorio";
import type { ReceitaManual } from "../pages/FaturamentoReceitas";
import type { Plataforma } from "@/lib/plataformas";

const vazio = () => ({ receitas: [] as ReceitaManual[], plataformas: [] as Plataforma[], removidas: [] as string[] });

describe("Lançamentos isolados", () => {
  it("edita uma cópia da plataforma sem alterar nem apagar a original", () => {
    const local = vazio(), exemplo = {nome: "Aurora",dia:"DOMINGO",diasPrazo:4};
    const real = {...exemplo, nome:"Catálogo",id:"original"};
    simular("plataformas.create",exemplo,local,[real],1);
    const id = local.plataformas[0].id;
    simular("plataformas.update",{...exemplo,id,nome:"Aurora 2"},local,[real],1);
    expect(local.plataformas[0].nome).toBe("AURORA 2");
    expect(() => simular("plataformas.update",{...exemplo,id:"nao-existe"},local,[real],1)).toThrow();
    expect(() => simular("plataformas.delete",{id:real.id},local,[real],1)).toThrow();
    expect(real.nome).toBe("Catálogo");
    simular("plataformas.delete",{id},local,[real],1);
    expect(local.plataformas).toHaveLength(0);
    simular("plataformas.update",{...real,nome:"Editado"},local,[real],1);
    expect(local.plataformas[0].nome).toBe("EDITADO");
    expect(real.nome).toBe("Catálogo");
    expect(() => simular("plataformas.delete",{id:real.id},local,[real],1)).toThrow();
  });
  it("não repete o nome normalizado no calendário de teste nem no real", () => {
    const pessoal = vazio();
    const modelo = { nome: "PLATAFORMA", dia:"DOMINGO", diasPrazo:3 };
    simular("plataformas.create", modelo, pessoal, [], 1);
    simular("plataformas.create", {...modelo,nome:" PlátaformA "}, pessoal, [], 1);
    expect(pessoal.plataformas).toHaveLength(1);
    const existente = { ...modelo, id:"calendario" };
    const copia = vazio();
    expect(simular("plataformas.create", modelo, copia, [existente], 1)).toBe(existente);
    expect(copia.plataformas).toHaveLength(0);
  });
  it("o multiplicador é referência: não triplica o lucro nem duplica ao editar", () => {
    const local = vazio();
    const dados = { origem:"blogueiros", data:"2026-12-27", tipoReceita:"montante", montanteAlvo:"500",
      multiplicador:3, composicao:{deposito:"500",saque:"464",pagamento:"100"} };
    simular("receitas.create",dados,local,[],12);
    expect(local.receitas[0]).toMatchObject({ valor:"64.00", multiplicador:3, userId:12 });
    const id = local.receitas[0].id;
    simular("receitas.update",{...dados,id,composicao:{...dados.composicao,pagamento:"0"}},local,[],12);
    expect(local.receitas).toHaveLength(1);
    expect(local.receitas[0].valor).toBe("-36.00");
    simular("receitas.delete",{id},local,[],12);
    expect(local.receitas).toHaveLength(0);
  });
  it("o bônus aceita um único valor, prejuízo tem sinal e o DEP não muda o valor", () => {
    const local = vazio();
    simular("receitas.create",{origem:"blogueiros",valor:"1.15"},local,[],9);
    simular("receitas.create",{origem:"blogueiros",tipoReceita:"dep",valor:"-3.03",valorDep:"50"},local,[],9);
    expect(local.receitas.map(r=>r.valor)).toEqual(["-3.03","1.15"]);
    expect(() => simular("settings.update",{},local,[],9)).toThrow();
    expect(() => simular("receitas.create",{valor:"1",casa:{tipo:"plataforma",id:"removida"}},local,[],9)).toThrow();
  });
});
