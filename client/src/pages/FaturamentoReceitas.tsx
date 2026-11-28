import { useRef, useState } from "react";
import type { FormEvent } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { z } from "zod";
import type { AppRouter } from "../../../server/routers";
import type { CasaData } from "@/lib/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dataFinanceira, diaEmBrasilia } from "@shared/meta-faturamento";
import { receitaManualInput } from "@shared/receitas-manuais";

export type ReceitaManual = inferRouterOutputs<AppRouter>["receitas"]["list"][number];
export type DadosReceitaManual = z.infer<typeof receitaManualInput>;

const campo = "min-h-11 w-full min-w-0 rounded-xl border border-white/20 bg-[#070e20] px-3 py-2 text-base text-white";
const botao = "min-h-11 rounded-xl border border-white/20 px-4 text-sm font-semibold";
const acao = "min-h-11 rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-[#050b18] disabled:opacity-50";
const modal = "max-h-[90dvh] overflow-y-auto border-[#d4a017]/25 bg-[#0c1529] text-white sm:max-w-lg";

export function dataDaReceita(data: ReceitaManual["data"]) {
  return dataFinanceira(data)?.split("-").reverse().join("/") ?? "Data não informada";
}

export function FormularioReceita({ receita, casas, salvando, onFechar, onSalvar }: {
  receita: ReceitaManual | null;
  casas: Pick<CasaData, "id" | "nome">[];
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (dados: DadosReceitaManual) => Promise<void>;
}) {
  const casaInicial = receita?.casaId ? "casa:" + receita.casaId : receita?.casaNome ? "manual" : "";
  const [selecao, setSelecao] = useState(casaInicial);
  const [manual, setManual] = useState(receita?.casaId ? "" : receita?.casaNome ?? "");
  const [data, setData] = useState(() => dataFinanceira(receita?.data) ?? diaEmBrasilia());
  const [falha, setFalha] = useState("");
  const enviando = useRef(false);
  const casaAnteriorAusente = receita?.casaId && !casas.some(casa => casa.id === receita.casaId);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (salvando || enviando.current) return;
    setFalha("");
    const form = new FormData(e.currentTarget);
    const casa = receita?.casaId && selecao === casaInicial ? undefined
      : selecao === "manual" ? { tipo: "manual", nome: manual }
        : selecao.startsWith("casa:") ? { tipo: "existente", id: selecao.slice(5) } : null;
    const dados = receitaManualInput.safeParse({
      valor: String(form.get("valor") ?? "").trim().replace(",", "."),
      descricao: String(form.get("descricao") ?? "").trim() || null,
      jogos: String(form.get("jogos") ?? "").trim() || null,
      data, casa,
    });
    if (!dados.success) { setFalha("Confira o valor, a data e o nome da casa."); return; }
    enviando.current = true;
    try { await onSalvar(dados.data); }
    catch (e) { setFalha(e instanceof Error ? e.message : "Não foi possível salvar a receita. Tente novamente."); }
    finally { enviando.current = false; }
  }

  return <Dialog open onOpenChange={aberto => { if (!aberto && !salvando) onFechar(); }}>
    <DialogContent className={modal} showCloseButton={!salvando}>
      <DialogHeader>
        <DialogTitle>{receita ? "Editar receita" : "Adicionar receita"}</DialogTitle>
        <DialogDescription className="text-white/70">Registre o ganho e deixe uma anotação para consultar depois.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={enviar}>
        <fieldset disabled={salvando} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">Valor (R$)<input name="valor" required type="text" inputMode="decimal"
            defaultValue={receita?.valor ?? ""} placeholder="Ex.: 200,00" className={campo} /></label>
          <div className="flex min-w-0 items-end gap-2">
            <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">Data<input type="date" required value={data} onChange={e => setData(e.target.value)} className={campo} /></label>
            <button type="button" className={botao + " shrink-0 text-[#f3d078]"} onClick={() => setData(diaEmBrasilia())}>Hoje</button>
          </div>
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Casa
            <select value={selecao} onChange={e => setSelecao(e.target.value)} className={campo}>
              <option value="">Sem casa vinculada</option>
              <option value="manual">Digitar nome da casa</option>
              {casaAnteriorAusente && <option value={casaInicial}>{receita?.casaNome || "Casa original"} (histórico)</option>}
              {casas.length > 0 && <optgroup label="Minhas casas">
                {casas.map(casa => <option key={casa.id} value={"casa:" + casa.id}>{casa.nome}</option>)}
              </optgroup>}
            </select>
          </label>
          {selecao === "manual" && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Nome da casa
            <input required value={manual} onChange={e => setManual(e.target.value)} maxLength={150} placeholder="Ex.: Manga" className={campo} />
          </label>}
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Descrição
            <textarea name="descricao" rows={2} maxLength={1500} defaultValue={receita?.descricao ?? ""} placeholder="Ex.: bônus ou receita de uma operação" className={campo} />
          </label>
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Jogos
            <textarea name="jogos" rows={2} maxLength={1500} defaultValue={receita?.jogos ?? ""} placeholder="Anote os jogos que fez, um por linha ou separados por vírgula" className={campo} />
          </label>
        </fieldset>
        {falha && <p className="text-sm text-red-300" role="alert">{falha}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={botao} disabled={salvando} onClick={onFechar}>Cancelar</button>
          <button disabled={salvando} className={acao}>{salvando ? "Salvando..." : receita ? "Salvar alterações" : "Adicionar receita"}</button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function DetalhesReceita({ receita, onFechar, onEditar }: { receita: ReceitaManual; onFechar: () => void; onEditar: () => void }) {
  return <Dialog open onOpenChange={aberto => { if (!aberto) onFechar(); }}>
    <DialogContent className={modal}>
      <DialogHeader>
        <DialogTitle>Detalhes da receita</DialogTitle>
        <DialogDescription className="text-white/70">Lançamento manual de {dataDaReceita(receita.data)}.</DialogDescription>
      </DialogHeader>
      <p className="text-2xl font-black text-emerald-300">{Number(receita.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
      <dl className="space-y-3">
        {[
          ["Casa", receita.casaNome || "Sem casa vinculada"],
          ["Descrição", receita.descricao || "Sem descrição"],
          ["Jogos", receita.jogos || "Nenhum jogo anotado"],
        ].map(([titulo, valor]) => <div key={titulo} className="min-w-0 rounded-xl bg-white/5 p-3">
          <dt className="text-sm font-bold text-[#f3d078]">{titulo}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-white/85">{valor}</dd>
        </div>)}
      </dl>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={botao} onClick={onFechar}>Fechar</button>
        <button type="button" className={acao} onClick={onEditar}>Editar receita</button>
      </div>
    </DialogContent>
  </Dialog>;
}
