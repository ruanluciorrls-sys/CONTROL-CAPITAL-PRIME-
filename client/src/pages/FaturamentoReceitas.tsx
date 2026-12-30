import { sinalSaldo } from "../lib/sinalSaldo";
import { useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { z } from "zod";
import type { AppRouter } from "../../../server/routers";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";
import { trpc } from "@/lib/trpc";
import { visualPrime } from "@/previa/modo";
import { LancamentoPrime, type ReferenciaPrime } from "@/previa/LancamentoPrime";
import { useDiaEmBrasilia } from "@/hooks/useDiaEmBrasilia";
import { dataFinanceira, diaEmBrasilia } from "@shared/meta-faturamento";
import {
  calcularComposicaoReceita, composicaoReceitaInput, normalizarValorDaOperacao, receitaManualInput,
  tiposReceitaManual, valorAbsolutoReceita, type ComposicaoReceita,
} from "@shared/receitas-manuais";

export type ReceitaManual = inferRouterOutputs<AppRouter>["receitas"]["list"][number];
export type DadosReceitaManual = z.infer<typeof receitaManualInput> & ReferenciaPrime;
export type MovimentoBlogueiros = "receita" | "prejuizo" | "bonus";
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatarLancamentoManual = (valor: number) => (valor < 0 ? "-" : valor > 0 ? "+" : "") + moeda.format(Math.abs(valor));
export const descricaoMovimentoReceita = (valor: number) => valor < 0 ? "Prejuízo" : valor > 0 ? "Receita" : "Sem lucro ou prejuízo";
export const textoBuscaLancamento = (r: ReceitaManual) => normalizarBuscaRelatorio([
  r.casaNome, r.tipoReceita && tiposReceitaManual[r.tipoReceita], r.descricao, r.jogos, r.blogueiro,
  r.proximaNota, r.origem === "blogueiros" ? "Blogueiros / Bônus" : "",
  r.composicao && "Cálculo automático", descricaoMovimentoReceita(Number(r.valor)),
].filter(Boolean).join(" "));

const campo = "min-h-11 w-full min-w-0 rounded-xl border border-white/20 bg-[#070e20] px-3 py-2 text-base text-white";
const botao = "min-h-11 rounded-xl border border-white/20 px-4 text-sm font-semibold";
const acao = "min-h-11 rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-[#050b18] disabled:opacity-50";
const modal = "max-h-[90dvh] overflow-y-auto border-[#d4a017]/25 bg-[#0c1529] text-white sm:max-w-lg";
const camposOperacao = [
  ["deposito", "Depositei (R$)", "Ex.: 500,00"],
  ["saque", "Saquei (R$)", "Ex.: 464,00"],
  ["pagamento", "Recebi do blogueiro (R$)", "Ex.: 100,00"],
] as const;

export function dataDaReceita(data: ReceitaManual["data"]) {
  return dataFinanceira(data)?.split("-").reverse().join("/") ?? "Data não informada";
}

const separarJogos = (texto: string) => texto.split(/[\n,;]+/).map(jogo => jogo.trim()).filter(Boolean);

export function FormularioReceita(props: Parameters<typeof FormularioOriginal>[0]) {
  if (visualPrime && !props.receita?.blogueiro && !props.receita?.proximaNota && !props.receita?.quantidadeDeps && (props.receita ? props.receita.origem === "blogueiros" : props.movimentoInicial !== undefined)) {
    return <LancamentoPrime {...props} />;
  }
  return <FormularioOriginal {...props} />;
}

function FormularioOriginal({ receita, receitasSalvas, salvando, onFechar, onSalvar, movimentoInicial }: {
  receita: ReceitaManual | null;
  receitasSalvas: ReceitaManual[];
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (dados: DadosReceitaManual) => Promise<void>;
  movimentoInicial?: MovimentoBlogueiros;
}) {
  const blogueiros = receita?.origem === "blogueiros" || (!receita && movimentoInicial !== undefined);
  const formularioSimples = blogueiros || movimentoInicial !== undefined;
  const hoje = useDiaEmBrasilia();
  const catalogo = trpc.plataformas.list.useQuery(undefined, { staleTime: 60_000, enabled: !formularioSimples });
  const plataformas = useMemo(() => {
    const nomes = new Set<string>();
    const ids = new Set<string>();
    return (catalogo.data ?? []).filter(plataforma => {
      const nome = normalizarBuscaRelatorio(plataforma.nome.trim());
      if (nomes.has(nome) || ids.has(plataforma.id)) return false;
      nomes.add(nome);
      ids.add(plataforma.id);
      return true;
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [catalogo.data]);
  const origemVinculada = Boolean(receita?.plataformaId || receita?.casaId);
  const casaInicial = receita?.plataformaId ? "plataforma:" + receita.plataformaId :
    receita?.casaId ? "legado" : receita?.casaNome ? "manual" : "";
  const [selecao, setSelecao] = useState(casaInicial);
  const [manual, setManual] = useState(origemVinculada ? "" : receita?.casaNome ?? "");
  const [casaDigitada, setCasaDigitada] = useState(receita?.casaNome ?? "");
  const [data, setData] = useState(() => dataFinanceira(receita?.data) ?? diaEmBrasilia());
  const [tipo, setTipo] = useState<"" | "dep" | "montante">(receita?.tipoReceita ?? "");
  const [quantidadeDeps, setQuantidadeDeps] = useState(String(receita?.quantidadeDeps ?? ""));
  const [montanteAlvo, setMontanteAlvo] = useState(receita?.montanteAlvo ?? "");
  const [movimento, setMovimento] = useState<MovimentoBlogueiros>(() =>
    receita ? Number(receita.valor) < 0 ? "prejuizo" : "receita" : movimentoInicial ?? "receita");
  const escolherModo = blogueiros && !receita && movimentoInicial === "receita";
  const [automatico, setAutomatico] = useState(() => Boolean(receita?.composicao) || escolherModo);
  const [valorManual, setValorManual] = useState(receita?.valor?.replace(/^-/, "") ?? "");
  const [operacao, setOperacao] = useState<ComposicaoReceita>(() => receita?.composicao ?? { deposito: "", saque: "", pagamento: "" });
  const composicao = automatico ? composicaoReceitaInput.safeParse({
    deposito: normalizarValorDaOperacao(operacao.deposito),
    saque: normalizarValorDaOperacao(operacao.saque),
    pagamento: normalizarValorDaOperacao(operacao.pagamento) || "0",
  }) : null;
  const previa = composicao?.success ? calcularComposicaoReceita(composicao.data) : null;
  const perda = blogueiros && !automatico && movimento === "prejuizo";
  const tituloNovo = perda ? "Registrar prejuízo" : "Adicionar receita";
  const [jogos, setJogos] = useState(receita?.jogos ?? "");
  const [mostrarMaisJogos, setMostrarMaisJogos] = useState(false);
  const [falha, setFalha] = useState("");
  const enviando = useRef(false);
  const casaAnteriorAusente = origemVinculada && !plataformas.some(plataforma => "plataforma:" + plataforma.id === casaInicial);
  const jogosSalvos = useMemo(() => {
    const unicos = new Map<string, string>();
    const maisRecentes = [...receitasSalvas].sort((a, b) => Number(new Date(b.criadoEm)) - Number(new Date(a.criadoEm)));
    for (const receitaSalva of maisRecentes) {
      for (const jogo of separarJogos(receitaSalva.jogos ?? "")) {
        const chave = normalizarBuscaRelatorio(jogo);
        if (chave && !unicos.has(chave)) unicos.set(chave, jogo);
      }
    }
    return [...unicos];
  }, [receitasSalvas]);
  const selecionados = new Set(separarJogos(jogos).map(normalizarBuscaRelatorio));

  function alternarJogo(chave: string, nome: string) {
    if (selecionados.has(chave)) {
      setJogos(separarJogos(jogos).filter(jogo => normalizarBuscaRelatorio(jogo) !== chave).join("\n"));
    } else {
      const texto = jogos.trimEnd();
      setJogos(texto ? texto + "\n" + nome : nome);
    }
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (salvando || enviando.current) return;
    setFalha("");
    const form = new FormData(e.currentTarget);
    const nomeDigitado = casaDigitada.trim();
    const casa = formularioSimples
      ? origemVinculada && nomeDigitado === receita?.casaNome?.trim() ? undefined : nomeDigitado ? { tipo: "manual", nome: nomeDigitado } : null
      : origemVinculada && selecao === casaInicial ? undefined
      : selecao === "manual" ? { tipo: "manual", nome: manual }
        : selecao.startsWith("plataforma:") ? { tipo: "plataforma", id: selecao.slice("plataforma:".length) } : null;
    const valor = normalizarValorDaOperacao(valorManual);
    if (composicao && !composicao.success) {
      setFalha(composicao.error.issues[0]?.path.length
        ? "Confira o depósito, o saque e o pagamento. Use valores sem sinal e até duas casas decimais."
        : composicao.error.issues[0]?.message ?? "Confira os valores da operação.");
      return;
    }
    if (!automatico && (!valorAbsolutoReceita.test(valor) || Number(valor) <= 0)) {
      setFalha("Digite um valor maior que zero, sem sinal.");
      return;
    }
    const dados = receitaManualInput.safeParse({
      ...(composicao?.success ? { composicao: composicao.data } : { valor: perda ? "-" + valor : valor }),
      descricao: String(form.get("descricao") ?? "").trim() || null,
      tipoReceita: tipo || null,
      jogos: jogos.trim() || null,
      data: formularioSimples && !receita ? diaEmBrasilia() : data, casa,
      ...(blogueiros && {
        ...(!receita && { origem: "blogueiros" }),
        blogueiro: String(form.get("blogueiro") ?? "").trim() || null,
        quantidadeDeps: tipo === "dep" ? quantidadeDeps === "" ? null : Number(quantidadeDeps)
          : receita?.tipoReceita === tipo ? undefined : null,
        montanteAlvo: tipo === "montante" ? montanteAlvo.trim().replace(",", ".") || null
          : receita?.tipoReceita === tipo ? undefined : null,
      }),
    });
    if (!dados.success) { setFalha("Confira a data, a casa e os demais campos do lançamento."); return; }
    enviando.current = true;
    try { await onSalvar(dados.data); }
    catch (e) { setFalha(e instanceof Error ? e.message : "Não foi possível salvar o lançamento. Tente novamente."); }
    finally { enviando.current = false; }
  }

  return <Dialog open onOpenChange={aberto => { if (!aberto && !salvando) onFechar(); }}>
    <DialogContent className={modal} showCloseButton={!salvando}>
      <DialogHeader>
        <DialogTitle>{receita ? blogueiros ? "Editar lançamento" : "Editar receita" : tituloNovo}</DialogTitle>
        <DialogDescription className="text-white/70">{blogueiros
          ? "Blogueiros / Bônus · o lançamento entra automaticamente no Faturamento."
          : "Registre o ganho e deixe uma anotação para consultar depois."}</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={enviar}>
        <fieldset disabled={salvando} className="grid min-w-0 gap-3 sm:grid-cols-2">
          {escolherModo && <div role="group" aria-label="Forma de lançamento" className="grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-[#070e20] p-1 sm:col-span-2">
            {([[true, "Calcular operação"], [false, "Valor manual / Bônus"]] as const).map(([modo, texto]) => <button
              type="button" key={String(modo)} aria-pressed={automatico === modo}
              className={"min-h-11 rounded-lg px-2 py-1 text-sm font-bold " + (automatico === modo
                ? "bg-[#d4a017]/20 text-[#f3d078]" : "text-slate-300 hover:bg-white/5")}
              onClick={() => { setAutomatico(modo); setFalha(""); }}>{texto}
            </button>)}
          </div>}
          {blogueiros && receita && !automatico && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Movimento
            <select value={movimento} onChange={e => setMovimento(e.target.value === "prejuizo" ? "prejuizo" : "receita")} className={campo}>
              <option value="receita">Receita</option><option value="prejuizo">Prejuízo</option>
            </select>
          </label>}
          {automatico ? <div className="grid min-w-0 gap-3 rounded-xl border border-[#d4a017]/25 bg-[#070e20]/70 p-3 sm:col-span-2">
            <div className="grid gap-2 sm:grid-cols-3">
              {camposOperacao.map(([chave, rotulo, exemplo]) => <label key={chave} className="grid min-w-0 content-start gap-1 text-sm font-semibold">
                {rotulo}<input required={chave !== "pagamento"} type="text" inputMode="decimal" maxLength={13}
                  value={operacao[chave]} placeholder={exemplo} className={campo}
                  onChange={e => setOperacao(atual => ({ ...atual, [chave]: e.target.value }))} />
              </label>)}
            </div>
            <p className="text-xs text-slate-300">Informe só o que já recebeu. Se o pagamento vier depois, você pode editar este lançamento ou registrar um bônus separado, sem somar nos dois.</p>
            <div role="status" className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
              {previa && <p className="text-xs text-slate-300">Saldo antes do pagamento: {formatarLancamentoManual(previa.saldoOperacao / 100)}</p>}
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-semibold">
                <span>{!previa || previa.liquido === 0 ? "Resultado líquido" : previa.liquido > 0 ? "Lucro líquido" : "Prejuízo líquido"}</span>
                <strong className={"text-xl font-black tabular-nums " + (previa && previa.liquido !== 0
                  ? previa.liquido > 0 ? "text-emerald-300" : "text-red-300" : "text-slate-200")}>
                  {previa ? formatarLancamentoManual(previa.liquido / 100) : "—"}
                </strong>
              </p>
              <p className="text-xs text-slate-300">Saque + pagamento − depósito. Só o resultado vai para o Faturamento.</p>
            </div>
          </div> : <label className="grid gap-1 text-sm font-semibold">Valor (R$)<input name="valor" required type="text" inputMode="decimal"
            value={valorManual} onChange={e => setValorManual(e.target.value)} placeholder="Ex.: 200,00" className={campo} /></label>}
          {formularioSimples ? <div className={"grid gap-1 text-sm font-semibold" + (automatico ? " sm:col-span-2" : "")}>
            <span>Data do lançamento</span><p className="flex min-h-11 items-center rounded-xl border border-white/15 bg-white/5 px-3 text-white/80">
              {receita ? dataDaReceita(data) : "Hoje · " + dataDaReceita(hoje)}
            </p>
          </div> : <div className="flex min-w-0 items-end gap-2">
            <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">Data<input type="date" required value={data} onChange={e => setData(e.target.value)} className={campo} /></label>
            <button type="button" className={botao + " shrink-0 text-[#f3d078]"} onClick={() => setData(diaEmBrasilia())}>Hoje</button>
          </div>}
          {formularioSimples ? <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Nome da casa (opcional)
            <input value={casaDigitada} onChange={e => setCasaDigitada(e.target.value)} maxLength={150} placeholder="Digite o nome da casa" className={campo} />
          </label> : <>
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Casa
            <select value={selecao} onChange={e => setSelecao(e.target.value)} className={campo}>
              <option value="">Sem casa vinculada</option>
              <option value="manual">Digitar nome da casa</option>
              {casaAnteriorAusente && <option value={casaInicial}>{receita?.casaNome || "Casa original"} (histórico)</option>}
              {plataformas.length > 0 && <optgroup label="Catálogo de plataformas">
                {plataformas.map(plataforma => <option key={plataforma.id} value={"plataforma:" + plataforma.id}>{plataforma.nome}</option>)}
              </optgroup>}
            </select>
          </label>
          {catalogo.isPending && <p role="status" className="text-xs text-white/70 sm:col-span-2">Carregando plataformas...</p>}
          {catalogo.isError && <p className="text-xs text-amber-200 sm:col-span-2">Catálogo indisponível. Você pode digitar a casa ou <button type="button" className="underline" onClick={() => void catalogo.refetch()}>tentar novamente</button>.</p>}
          {selecao === "manual" && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Nome da casa
            <input required value={manual} onChange={e => setManual(e.target.value)} maxLength={150} placeholder="Ex.: Manga" className={campo} />
          </label>}
          </>}
          {blogueiros && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Blogueiro ou campanha (opcional)
            <input name="blogueiro" maxLength={120} defaultValue={receita?.blogueiro ?? ""} className={campo} />
          </label>}
          <label className={"grid gap-1 text-sm font-semibold" + (blogueiros ? "" : " sm:col-span-2")}>{blogueiros ? "Tipo de lançamento" : "Tipo de receita"}
            <select name="tipoReceita" value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)} className={campo}>
              <option value="">Sem tipo</option>
              {Object.entries(tiposReceitaManual).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </select>
          </label>
          {blogueiros && tipo === "dep" && <label className="grid gap-1 text-sm font-semibold">Quantidade de DEPs (opcional)
            <input type="number" inputMode="numeric" min={0} max={100000} step={1} value={quantidadeDeps} onChange={e => setQuantidadeDeps(e.target.value)} className={campo} />
          </label>}
          {blogueiros && tipo === "montante" && <label className="grid gap-1 text-sm font-semibold">Montante de referência (R$, opcional)
            <input type="text" inputMode="decimal" maxLength={11} value={montanteAlvo} onChange={e => setMontanteAlvo(e.target.value)}
              placeholder="Não altera o valor do lançamento" className={campo} />
          </label>}
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Descrição
            <textarea name="descricao" rows={2} maxLength={1500} defaultValue={receita?.descricao ?? ""} placeholder={blogueiros ? "Ex.: o que aconteceu e o que você observou" : "Ex.: bônus ou receita de uma operação"} className={campo} />
          </label>
          <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Jogos
            <textarea name="jogos" rows={2} maxLength={1500} value={jogos} onChange={e => setJogos(e.target.value)} placeholder="Anote os jogos que fez, um por linha ou separados por vírgula" className={campo} />
          </label>
          {jogosSalvos.length > 0 && <div role="group" aria-label="Jogos salvos" className="min-w-0 space-y-2 sm:col-span-2">
            <p className="text-xs font-semibold text-[#f3d078]">Jogos salvos · toque para adicionar</p>
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
              {(mostrarMaisJogos ? jogosSalvos : jogosSalvos.slice(0, 8)).map(([chave, nome]) => (
                <button type="button" key={chave} aria-pressed={selecionados.has(chave)}
                  disabled={!selecionados.has(chave) && jogos.trimEnd().length + (jogos.trimEnd() ? 1 : 0) + nome.length > 1500}
                  onClick={() => alternarJogo(chave, nome)} className={"min-h-11 max-w-full break-words rounded-lg border px-3 py-1 text-left text-sm " +
                    (selecionados.has(chave) ? "border-[#d4a017] bg-[#d4a017]/15 text-[#f3d078]" : "border-white/20 text-white/85 hover:bg-white/10")}>{nome}</button>
              ))}
            </div>
            {jogosSalvos.length > 8 && <button type="button" aria-expanded={mostrarMaisJogos} onClick={() => setMostrarMaisJogos(v => !v)}
              className="min-h-11 text-sm text-[#f3d078] underline">{mostrarMaisJogos ? "Mostrar menos jogos" : "Ver todos os jogos salvos"}</button>}
          </div>}
        </fieldset>
        {falha && <p className="text-sm text-red-300" role="alert">{falha}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={botao} disabled={salvando} onClick={onFechar}>Cancelar</button>
          <button disabled={salvando} className={acao}>{salvando ? "Salvando..." : receita ? "Salvar alterações" : tituloNovo}</button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function DetalhesReceita({ receita, onFechar, onEditar }: { receita: ReceitaManual; onFechar: () => void; onEditar: () => void }) {
  const blogueiros = receita.origem === "blogueiros";
  const valor = Number(receita.valor);
  const composicao = receita.composicao;
  return <Dialog open onOpenChange={aberto => { if (!aberto) onFechar(); }}>
    <DialogContent className={modal}>
      <DialogHeader>
        <DialogTitle>{blogueiros ? "Detalhes do lançamento" : "Detalhes da receita"}</DialogTitle>
        <DialogDescription className="text-white/70">{blogueiros ? "Blogueiros / Bônus" : "Lançamento manual"} · {dataDaReceita(receita.data)}.</DialogDescription>
      </DialogHeader>
      <p data-saldo={sinalSaldo(valor)} className={"text-2xl font-black " + (valor < 0 ? "text-red-300" : valor > 0 ? "text-emerald-300" : "text-slate-200")}>{formatarLancamentoManual(valor)}</p>
      <dl className="space-y-3">
        {[
          ...(composicao ? [
            ["Depositado", moeda.format(Number(composicao.deposito))],
            ["Sacado", moeda.format(Number(composicao.saque))],
            ["Pagamento do blogueiro", moeda.format(Number(composicao.pagamento))],
          ] : []),
          ["Casa", receita.casaNome || "Sem casa vinculada"],
          [blogueiros ? "Tipo de lançamento" : "Tipo de receita", receita.tipoReceita ? tiposReceitaManual[receita.tipoReceita] : "Sem tipo"],
          ...(receita.blogueiro ? [["Blogueiro ou campanha", receita.blogueiro]] : []),
          ...(receita.quantidadeDeps != null ? [["Quantidade de DEPs", receita.quantidadeDeps.toLocaleString("pt-BR")]] : []),
          ...(receita.montanteAlvo != null ? [["Montante de referência", moeda.format(Number(receita.montanteAlvo))]] : []),
          ...(visualPrime && (receita as ReferenciaPrime).valorDep ? [["Valor do DEP", moeda.format(Number((receita as ReferenciaPrime).valorDep))]] : []),
          ...(visualPrime && (receita as ReferenciaPrime).multiplicador ? [["Multiplicador", (receita as ReferenciaPrime).multiplicador + "×"]] : []),
          ["Descrição", receita.descricao || "Sem descrição"],
          ["Jogos", receita.jogos || "Nenhum jogo anotado"],
          ...(receita.proximaNota ? [["Próxima observação", receita.proximaNota]] : []),
        ].map(([titulo, valor]) => <div key={titulo} className="min-w-0 rounded-xl bg-white/5 p-3">
          <dt className="text-sm font-bold text-[#f3d078]">{titulo}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-white/85">{valor}</dd>
        </div>)}
      </dl>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={botao} onClick={onFechar}>Fechar</button>
        <button type="button" className={acao} onClick={onEditar}>{blogueiros ? "Editar lançamento" : "Editar receita"}</button>
      </div>
    </DialogContent>
  </Dialog>;
}
