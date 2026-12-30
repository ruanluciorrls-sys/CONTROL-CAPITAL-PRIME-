import { emPrevia } from "./modo";
import { lerReferencia, registrarReferencia } from "@/lib/referenciaPrime";
import { sinalSaldo } from "../lib/sinalSaldo";
import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";
import { diaEmBrasilia } from "@shared/meta-faturamento";
import { calcularComposicaoReceita, composicaoReceitaInput, normalizarValorDaOperacao, receitaManualInput,
  valorAbsolutoReceita, type ComposicaoReceita } from "@shared/receitas-manuais";
import type { DadosReceitaManual, MovimentoBlogueiros, ReceitaManual } from "@/pages/FaturamentoReceitas";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { PRIME_REDUCED_MOTION } from "@/lib/primeMotion";

export type ReferenciaPrime = { valorDep?: string | null; multiplicador?: number | null };
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dias = ["DOMINGO", "SEGUNDA-FEIRA", "TERÇA-FEIRA", "QUARTA-FEIRA", "QUINTA-FEIRA", "SEXTA-FEIRA", "SÁBADO"];
const chave = (texto: string) => normalizarBuscaRelatorio(texto).replace(/\s+/g, " ");
const separar = (texto: string) => texto.split(/[\n,;]+/).map(v => v.trim()).filter(Boolean);
const campos = [["deposito", "Depositei"], ["saque", "Saquei"], ["pagamento", "Recebi"]] as const;

type Props = {
  receita: (ReceitaManual & ReferenciaPrime) | null;
  receitasSalvas: ReceitaManual[];
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (dados: DadosReceitaManual) => Promise<void>;
  movimentoInicial?: MovimentoBlogueiros;
};

function BuscaCasa({ nome, mudar, confirmar, pendente }: {
  nome: string; mudar: (texto: string) => void; confirmar: (nova: boolean) => void; pendente: boolean;
}) {
  const id = useId();
  const lista = trpc.plataformas.list.useQuery(undefined, { staleTime: 60_000 });
  const [aberta, abrir] = useState(false);
  const [indice, apontar] = useState(-1);
  const busca = chave(nome);
  const opcoes = useMemo(() => {
    const unicas = new Map<string, string>();
    for (const p of lista.data ?? []) if (!unicas.has(chave(p.nome))) unicas.set(chave(p.nome), p.nome);
    return [...unicas].filter(([k]) => k.includes(busca))
      .sort(([a],[b]) => Number(b.startsWith(busca)) - Number(a.startsWith(busca)) || a.localeCompare(b, "pt-BR"));
  }, [lista.data, busca]);
  const visiveis = opcoes.slice(0, 8);
  const escolher = (valor: string) => { mudar(valor); abrir(false); apontar(-1); };
  return <div className="cp-busca" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) abrir(false); }}>
    <label htmlFor={id}>Plataforma <small>Opcional</small></label>
    <div className="cp-busca-campo">
      <Search size={17} aria-hidden="true" />
      <input id={id} type="text" role="combobox" autoComplete="off" aria-expanded={aberta}
        aria-autocomplete="list" aria-controls={aberta ? id + "-opcoes" : undefined}
        aria-activedescendant={aberta && visiveis[indice] ? id + "-" + indice : undefined}
        value={nome} placeholder="Buscar no calendário" maxLength={150} onFocus={() => abrir(true)}
        onChange={e => { mudar(e.target.value); apontar(-1); abrir(true); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && aberta) { e.preventDefault(); e.stopPropagation(); abrir(false); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault(); abrir(true);
            const pos = Math.max(0, Math.min(visiveis.length - 1, indice + (e.key === "ArrowDown" ? 1 : -1)));
            apontar(pos);
            document.getElementById(id + "-" + pos)?.scrollIntoView({ block: "nearest" });
          }
          if (e.key === "Enter") {
            e.preventDefault();
            if (!aberta) return;
            const item = visiveis[indice] ?? visiveis[0];
            if (item) escolher(item[1]); else abrir(false);
          }
        }} />
      <button aria-label={nome ? "Limpar casa" : "Listar plataformas"} type="button" onClick={() => {
        if (nome) mudar(""); abrir(!aberta || !!nome); document.getElementById(id)?.focus();
      }}>{nome ? <X size={16} /> : <ChevronDown size={16} />}</button>
    </div>
    {aberta && (visiveis.length > 0 || !lista.isSuccess) && <div className="cp-lista" role="listbox" aria-label="Casas do calendário" id={id + "-opcoes"}>
      {visiveis.map(([k,n],i) => <button type="button" tabIndex={-1} key={k} id={id + "-" + i}
        role="option" aria-selected={indice === i || (indice === -1 && k === busca)}
        onMouseDown={e => e.preventDefault()} onClick={() => escolher(n)}>{n}{k === busca && <Check size={16}/>}</button>)}
      {!visiveis.length && <p>{lista.isPending ? "Carregando..." : lista.isError ? "Calendário indisponível." : "Nenhuma casa encontrada."}</p>}
    </div>}
    {lista.isError && <button type="button" onClick={() => void lista.refetch()}>Recarregar catálogo</button>}
    {busca && lista.isSuccess && !opcoes.some(([k]) => k === busca) && <div className="cp-cadastro">
      <p>Casa nova. Cadastrar “{nome.trim()}” no calendário{emPrevia ? " de teste" : ""}?</p>
      <button type="button" aria-pressed={pendente} onClick={() => { confirmar(true); abrir(false); }}>
        <Plus size={16} /> Cadastrar ao salvar</button>
      <button type="button" aria-pressed={!pendente} onClick={() => { confirmar(false); abrir(false); }}>Só neste lançamento</button>
      {pendente && <div className="cp-dupla">
        <label>Dia da semana<select name="dia" defaultValue={dias[new Date(diaEmBrasilia() + "T12:00:00Z").getUTCDay()]}>
          {dias.map(dia => <option key={dia}>{dia}</option>)}</select></label>
        <label>Prazo em dias<input name="prazo" type="number" min="0" max="3650" defaultValue="3" required /></label>
      </div>}
    </div>}
  </div>;
}

export function LancamentoPrime({ receita, receitasSalvas, salvando, onFechar, onSalvar, movimentoInicial }: Props) {
  const [modo, definirModo] = useState<"operacao" | "bonus" | "perda">(receita?.composicao ? "operacao" :
    receita ? Number(receita.valor) < 0 ? "perda" : "bonus" : movimentoInicial === "prejuizo" ? "perda" : movimentoInicial === "bonus" ? "bonus" : "operacao");
  const [valores, mudarValores] = useState<ComposicaoReceita>(receita?.composicao ?? { deposito: "", saque: "", pagamento: "" });
  const [manual, definirManual] = useState(receita?.valor.replace(/^-/, "") ?? "");
  const [nome, definirNome] = useState(receita?.casaNome ?? "");
  const [cadastrar, definirCadastro] = useState(false);
  const [tipo, definirTipo] = useState(receita?.tipoReceita ?? null);
  const nota = lerReferencia(receita?.descricao);
  const [dep, definirDep] = useState(receita?.valorDep ?? nota.dep ?? "");
  const [montante, definirMontante] = useState(receita?.montanteAlvo ?? "");
  const [vezes, definirVezes] = useState(receita?.multiplicador ?? nota.vezes);
  const [jogos, definirJogos] = useState(receita?.jogos ?? "");
  const [erro, falhar] = useState("");
  const ocupado = useRef(false);
  const utils = trpc.useUtils();
  const criar = trpc.plataformas.create.useMutation();
  const processando = salvando || criar.isPending;
  const form = useRef<HTMLFormElement>(null);
  const lista = trpc.plataformas.list.useQuery(undefined, { staleTime: 60_000 });
  const sugeridos = useMemo(() => {
    const salvos = new Map<string,string>();
    for (const r of receitasSalvas) for (const jogo of separar(r.jogos ?? "")) {
      if (!salvos.has(chave(jogo))) salvos.set(chave(jogo), jogo);
    }
    return [...salvos];
  }, [receitasSalvas]);
  const operacao = modo === "operacao";
  const validar = composicaoReceitaInput.safeParse({
    deposito: normalizarValorDaOperacao(valores.deposito), saque: normalizarValorDaOperacao(valores.saque),
    pagamento: normalizarValorDaOperacao(valores.pagamento) || "0",
  });
  const calculo = validar.success ? calcularComposicaoReceita(validar.data) : null;
  const titulo = receita ? "Editar lançamento" : modo === "perda" ? "Registrar prejuízo" : operacao ? "Adicionar receita" : "Adicionar bônus";
  const referencia = normalizarValorDaOperacao(tipo === "dep" ? dep : montante);
  const alvo = Math.round(Number(referencia) * 100) * vezes;
  const original = receita && chave(nome) === chave(receita.casaNome ?? "");
  useGSAP(() => {
    if (form.current && window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches && !window.matchMedia(PRIME_REDUCED_MOTION).matches) {
      gsap.fromTo("[data-entrada-prime]", { opacity: .78, y: 7 }, { opacity: 1, y: 0,
        duration: .22, stagger: .035, ease: "power2.out", clearProps: "opacity,transform" });
    }
  }, { scope: form, dependencies: [modo], revertOnUpdate: true });

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (processando || ocupado.current) return;
    falhar("");
    const dados = new FormData(e.currentTarget);
    const manualNormalizado = normalizarValorDaOperacao(manual);
    if (operacao && !validar.success) return falhar("Confira os valores. Use até duas casas decimais e pelo menos um valor positivo.");
    if (!operacao && (!valorAbsolutoReceita.test(manualNormalizado) || Number(manualNormalizado) <= 0))
      return falhar("Informe um valor maior que zero, sem sinal.");
    if (tipo && referencia && (!valorAbsolutoReceita.test(referencia) || Number(referencia) <= 0))
      return falhar("Confira o valor de referência.");
    if (tipo === "montante" && alvo > 9_999_999_999) return falhar("O montante ultrapassa o limite permitido.");
    const mesmoTipo = receita?.tipoReceita === tipo;
    const descricao = String(dados.get("descricao") ?? "").trim();
    const entrada = receitaManualInput.safeParse({
      ...(operacao && validar.success ? { composicao: validar.data } : { valor: (modo === "perda" ? "-" : "") + manualNormalizado }),
      data: receita?.data ?? diaEmBrasilia(), ...(!receita && { origem: "blogueiros" }),
      descricao: emPrevia ? descricao || null : registrarReferencia(descricao, tipo, referencia, vezes), jogos: jogos.trim() || null,
      tipoReceita: tipo, quantidadeDeps: mesmoTipo ? receita?.quantidadeDeps : null,
      montanteAlvo: tipo === "montante" && referencia ? referencia : null,
    });
    if (!entrada.success) return falhar("Confira os valores e o tamanho das anotações.");
    ocupado.current = true;
    try {
      let casa: DadosReceitaManual["casa"] = original ? undefined : null;
      if (nome.trim() && !original) {
        if (!lista.data) return falhar("Espere o calendário carregar ou tente novamente.");
        let p = lista.data.find(c => chave(c.nome) === chave(nome));
        if (!p && cadastrar) {
          if (!dados.has("dia")) return falhar("Confirme o cadastro da plataforma.");
          p = await criar.mutateAsync({ nome: nome.trim().toUpperCase(), diasPrazo: Number(dados.get("prazo")), dia: String(dados.get("dia")) });
          utils.plataformas.list.setData(undefined, dados => [p!, ...(dados ?? []).filter(i => i.id !== p!.id)]);
          definirCadastro(false);
        }
        casa = p ? { tipo: "plataforma", id: p.id } : { tipo: "manual", nome: nome.trim() };
      }
      if (!emPrevia) {
        await onSalvar({ ...entrada.data, casa });
        return;
      }
      await onSalvar({ ...entrada.data, casa, valorDep: tipo === "dep" && referencia ? referencia : null,
        multiplicador: tipo === "montante" && referencia ? vezes : null });
    } catch (err) { falhar(err instanceof Error ? err.message : "Falha ao salvar o lançamento."); }
    finally { ocupado.current = false; }
  }

  return <Dialog open onOpenChange={aberto => { if (!aberto && !processando) onFechar(); }}>
    <DialogContent className="cp-editor" showCloseButton={!processando}>
      <DialogHeader>
        <DialogDescription className="cp-eyebrow">Blogueiros / Bônus</DialogDescription>
        <DialogTitle>{titulo}</DialogTitle>
      </DialogHeader>
      <form ref={form} onSubmit={enviar}>
        <fieldset disabled={processando}>
          {!receita && modo !== "perda" && <div role="group" aria-label="Forma de lançamento" className="cp-switch">
            <button type="button" aria-pressed={operacao} onClick={() => { definirModo("operacao"); falhar(""); }}>Operação</button>
            <button type="button" aria-pressed={!operacao} onClick={() => { definirModo("bonus"); falhar(""); }}>Bônus</button>
          </div>}
          {receita && !operacao && <div className="cp-switch" role="group" aria-label="Movimento">
            <button type="button" aria-pressed={modo === "bonus"} onClick={() => definirModo("bonus")}>Receita</button>
            <button type="button" aria-pressed={modo === "perda"} onClick={() => definirModo("perda")}>Prejuízo</button>
          </div>}
          <section data-entrada-prime className="cp-valores" key={modo}>
            {operacao ? <>
              <div className="cp-trio">
                {campos.map(([k,rotulo],i) => <label key={k}>{rotulo}
                  <span className="cp-dinheiro"><span>R$</span><input aria-label={rotulo} required={i !== 2}
                    inputMode="decimal" enterKeyHint="next" autoComplete="off" maxLength={13} value={valores[k]} placeholder="0,00"
                    onChange={e => mudarValores({ ...valores, [k]:e.target.value })}
                    onKeyDown={e => {
                      if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      const proximo = form.current?.querySelectorAll<HTMLInputElement>(".cp-dinheiro input, [role=combobox]")[i + 1];
                      proximo?.focus(); proximo?.select();
                    }} /></span>
                </label>)}
              </div>
              <div className="cp-resultado" role="status" data-negativo={!!calculo && calculo.liquido < 0}>
                <div><b>Resultado líquido</b><small>Saque + recebido − depósito</small></div>
                <strong data-saldo={sinalSaldo(calculo?.liquido)}>{calculo ? moeda.format(calculo.liquido / 100) : "—"}</strong>
              </div>
            </> : <label>{modo === "perda" ? "Valor do prejuízo" : "Valor do bônus"}
              <span className="cp-dinheiro"><span>R$</span><input aria-label={modo === "perda" ? "Valor do prejuízo" : "Valor do bônus"}
                inputMode="decimal" enterKeyHint="next" onKeyDown={e => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  form.current?.querySelector<HTMLInputElement>("[role=combobox]")?.focus();
                }} value={manual} onChange={e => definirManual(e.target.value)} required placeholder="0,00" /></span>
            </label>}
          </section>
          <BuscaCasa nome={nome} mudar={valor => { definirNome(valor); definirCadastro(false); }} confirmar={definirCadastro} pendente={cadastrar} />
          <div className="cp-referencia" data-entrada-prime>
            <div className="cp-switch" role="group" aria-label="Referência opcional">
              {(["dep","montante"] as const).map(t => <button type="button" key={t} aria-pressed={tipo === t}
                onClick={() => definirTipo(tipo === t ? null : t)}>{t === "dep" ? "DEP" : "Montante"}</button>)}
            </div>
            {tipo === "dep" && <label>Valor do DEP (R$)<input inputMode="decimal" value={dep} onChange={e => definirDep(e.target.value)} placeholder="0,00" /></label>}
            {tipo === "montante" && <>
              <label>Montante (R$)<input inputMode="decimal" value={montante} onChange={e => definirMontante(e.target.value)} placeholder="0,00" /></label>
              <div className="cp-switch" role="group" aria-label="Multiplicador">
                {[1,2,3].map(x => <button type="button" key={x} aria-pressed={vezes === x} onClick={() => definirVezes(x)}>{x}×</button>)}
              </div>
              {referencia && valorAbsolutoReceita.test(referencia) && <p>Referência: <strong>{moeda.format(alvo / 100)}</strong> · Não altera o lucro.</p>}
            </>}
          </div>
          <div className="cp-dupla" data-entrada-prime>
            <label>Descrição<textarea name="descricao" rows={2} maxLength={1500} defaultValue={nota.texto} placeholder="Anote o que aconteceu" /></label>
            <label>Jogos<textarea name="jogos" rows={2} maxLength={1500} value={jogos} onChange={e => definirJogos(e.target.value)} placeholder="Separe por vírgula" /></label>
          </div>
          {sugeridos.length > 0 && <details className="cp-salvos">
            <summary>Jogos salvos <span>{sugeridos.length}</span><ChevronDown size={16}/></summary>
            <div>{sugeridos.map(([k,n]) => {
              const nomes = separar(jogos);
              const ativo = nomes.some(v => chave(v) === k);
              const novo = ativo ? nomes.filter(v => chave(v) !== k).join("\n") : [...nomes, n].join("\n");
              return <button type="button" key={k} aria-pressed={ativo} disabled={novo.length > 1500} onClick={() => definirJogos(novo)}>{n}</button>;
            })}</div>
          </details>}
        </fieldset>
        {erro && <p role="alert">{erro}</p>}
        <footer>
          <button type="button" disabled={processando} onClick={onFechar}>Cancelar</button>
          <button type="submit" disabled={processando}>{processando ? "Salvando…" : receita ? "Salvar alterações" : modo === "bonus" ? "Salvar bônus" : "Salvar lançamento"}</button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}
