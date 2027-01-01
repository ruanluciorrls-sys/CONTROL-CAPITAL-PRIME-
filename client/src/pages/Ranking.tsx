import { CarregandoPrime } from "@/components/PrimeAtmosphere";
import { useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, CalendarDays, Crown, Layers3, LockKeyhole, Medal, Trophy, UsersRound } from "lucide-react";
import PrimeEntrada from "@/components/PrimeEntrada";
import { usePrimeFlip } from "@/hooks/usePrimeFlip";
import { trpc } from "@/lib/trpc";
import "./Ranking.css";

const periodos = { mes: "Este mês", hoje: "Hoje", "7dias": "Últimos 7 dias", "30dias": "Últimos 30 dias" } as const;
type Periodo = keyof typeof periodos;
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dataCurta = (data: string) => data.split("-").reverse().join("/");
const reais = (centavos: number) => moeda.format(centavos / 100);
const corSaldo = (centavos: number) => centavos < 0 ? "text-rose-300" : centavos > 0 ? "text-emerald-300" : "text-slate-200";
const botao = "ranking-control";

function Posicao({ numero }: { numero: number }) {
  return <span aria-label={`Posição ${numero}`} className="ranking-position" data-place={numero <= 3 ? numero : undefined}>
    {String(numero).padStart(2, "0")}
  </span>;
}

function Quadro({ id, titulo, detalhe, children }: { id: string; titulo: string; detalhe: string; children: ReactNode }) {
  return <section aria-labelledby={id} data-prime-entrada="rolagem" className="ranking-panel">
    <header className="ranking-panel-head">
      <h2 id={id}>{titulo}</h2>
      <p>{detalhe}</p>
    </header>
    {children}
  </section>;
}

function Podio({ destaques }: { destaques: { id: number; nome: string; saldo: number; fechados: number }[] }) {
  if (!destaques.length) return null;
  return <section aria-labelledby="ranking-podio" className="ranking-arena" data-prime-entrada>
    <div>
      <p className="ranking-kicker"><Trophy size={15} aria-hidden="true" /> Destaques do período</p>
      <h2 id="ranking-podio" className="mt-1 text-xl font-bold">Pódio de usuários</h2>
    </div>
    <ol className="ranking-podium" data-places={destaques.length}>
      {destaques.map((item, i) => {
        const Icone = i === 0 ? Crown : Medal;
        return <li key={item.id} className="ranking-medal" data-place={i + 1}>
          <div className="ranking-medal-top">
            <span className="ranking-medal-icon"><Icone size={i === 0 ? 25 : 20} aria-hidden="true" /></span>
            <span className="ranking-medal-order">{i + 1}º</span>
          </div>
          <div className="min-w-0 space-y-1">
            <p className="ranking-medal-name">{item.nome}</p>
            <strong className="ranking-medal-value">{reais(item.saldo)}</strong>
            <p className="text-xs text-slate-300">{item.fechados} {item.fechados === 1 ? "relatório encerrado" : "relatórios encerrados"}</p>
          </div>
        </li>;
      })}
    </ol>
  </section>;
}

export default function Ranking() {
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [visao, setVisao] = useState<"usuarios" | "plataformas">("usuarios");
  const [ordem, setOrdem] = useState<"volume" | "resultado">("volume");
  const [verInativos, setVerInativos] = useState(false);
  const scope = useRef<HTMLDivElement>(null);
  const listaRedes = useRef<HTMLOListElement>(null);
  const moverRedes = usePrimeFlip(listaRedes);
  const consulta = trpc.ranking.useQuery({ periodo }, { gcTime: 0, staleTime: 30_000, retry: false });
  const dados = consulta.isError ? undefined : consulta.data;
  const ativos = dados?.usuarios.filter(usuario => usuario.comMovimento) ?? [];
  const inativos = dados?.usuarios.filter(usuario => !usuario.comMovimento) ?? [];
  const plataformas = [...(dados?.plataformas ?? [])].sort((a, b) =>
    (ordem === "volume" ? b.casas - a.casas || b.resultado - a.resultado
      : Number(b.fechados > 0) - Number(a.fechados > 0) || b.resultado - a.resultado || b.casas - a.casas)
    || (a.nome ?? "").localeCompare(b.nome ?? "", "pt-BR"));
  const redesComNome = plataformas.filter(rede => rede.nome);
  const liderVolume = redesComNome.reduce<(typeof plataformas)[number] | undefined>(
    (lider, rede) => !lider || rede.casas > lider.casas || (rede.casas === lider.casas && rede.resultado > lider.resultado) ? rede : lider, undefined);
  const liderResultado = redesComNome.reduce<(typeof plataformas)[number] | undefined>(
    (lider, rede) => rede.fechados > 0 && (!lider || rede.resultado > lider.resultado) ? rede : lider, undefined);
  const maxCasas = plataformas.reduce((max, rede) => Math.max(max, rede.casas), 1);

  return <div ref={scope} className="ranking-page">
    <PrimeEntrada scope={scope} fase={`${visao}:${dados ? periodo : "pendente"}`} />
    <header data-prime-entrada className="ranking-hero">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="ranking-kicker"><LockKeyhole size={14} aria-hidden="true" /> Administração · visão privada</p>
          <h1>Ranking</h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-300">Compare os resultados dos usuários e veja quais plataformas tiveram mais operações ou melhor desempenho.</p>
        </div>
        <div className="ranking-period">
          <label htmlFor="ranking-periodo" className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <CalendarDays size={16} aria-hidden="true" /> Período
          </label>
          <select id="ranking-periodo" value={periodo} onChange={e => setPeriodo(e.target.value as Periodo)}
            className={`${botao} min-w-0 w-full bg-[#0a1424] text-base`}>
            {Object.entries(periodos).map(([value, texto]) => <option key={value} value={value}>{texto}</option>)}
          </select>
          {dados && <p className="text-xs text-slate-200">{dataCurta(dados.inicio)} a {dataCurta(dados.fim)} · Brasília</p>}
        </div>
      </div>
      <div className="ranking-switch" role="group" aria-label="Visão do ranking">
        <button type="button" aria-pressed={visao === "usuarios"} onClick={() => setVisao("usuarios")}>
          <UsersRound size={17} aria-hidden="true" /> Usuários
        </button>
        <button type="button" aria-pressed={visao === "plataformas"} onClick={() => setVisao("plataformas")}>
          <Layers3 size={17} aria-hidden="true" /> Plataformas
        </button>
      </div>
    </header>
    {consulta.isPending && <CarregandoPrime texto="Carregando ranking…" />}
    {consulta.isError && <div role="alert" className="ranking-panel flex flex-wrap items-center justify-between gap-2">
      <p>Não foi possível carregar o ranking.</p>
      <button type="button" className={botao} onClick={() => void consulta.refetch()}>Tentar novamente</button>
    </div>}
    {dados && visao === "usuarios" && <>
      <Podio destaques={ativos.filter(u => u.saldo > 0).slice(0, 3)} />
      <Quadro id="ranking-usuarios" titulo="Usuários por saldo líquido" detalhe="Relatórios finalizados e receitas registradas, descontando as despesas do período.">
        {ativos.length ? <ol className="ranking-list">
          {ativos.map((usuario, i) => <li key={usuario.id} className="ranking-row">
            <Posicao numero={i + 1} />
            <span className="min-w-0 flex-1 break-words text-sm font-bold">{usuario.nome}</span>
            <strong className={`ranking-row-value ${corSaldo(usuario.saldo)}`}>{reais(usuario.saldo)}</strong>
          </li>)}
        </ol> : <p className="mt-4 text-sm text-slate-300">Nenhum usuário com movimentação financeira no período.</p>}
        {!!inativos.length && <div className="mt-4 border-t border-white/10 pt-3">
          <button type="button" aria-expanded={verInativos} onClick={() => setVerInativos(atual => !atual)} className={botao}>
            {verInativos ? "Ocultar" : "Ver"} sem movimentação ({inativos.length})
          </button>
          {verInativos && <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-sm text-slate-300">
            {inativos.map(u => <li key={u.id} className="break-words rounded-lg bg-white/5 px-3 py-2">{u.nome}</li>)}
          </ul>}
        </div>}
      </Quadro>
    </>}
    {dados && visao === "plataformas" && <>
      {(liderVolume || liderResultado) && <section aria-label="Plataformas em destaque" data-prime-entrada className="ranking-spotlights">
        {liderVolume && <div className="ranking-insight">
          <p className="ranking-kicker"><Layers3 size={15} aria-hidden="true" /> Mais operada</p>
          <strong>{liderVolume.nome}</strong>
          <p>{liderVolume.casas} {liderVolume.casas === 1 ? "casa" : "casas"} · {liderVolume.pessoas} {liderVolume.pessoas === 1 ? "usuário" : "usuários"}</p>
        </div>}
        {liderResultado && <div className="ranking-insight">
          <p className="ranking-kicker"><ArrowUpRight size={16} aria-hidden="true" /> Melhor resultado</p>
          <strong>{liderResultado.nome}</strong>
          <p className={corSaldo(liderResultado.resultado)}>{reais(liderResultado.resultado)} em relatórios encerrados</p>
        </div>}
      </section>}
      <Quadro id="ranking-plataformas" titulo="Casas por plataforma" detalhe="Casas agrupadas pela plataforma vinculada. Conta relatórios abertos ou encerrados no período; o resultado soma apenas os encerrados.">
        <div role="group" aria-label="Ordenar plataformas" className="ranking-sort">
          {([["volume", "Mais operadas"], ["resultado", "Melhor resultado"]] as const).map(([value, texto]) =>
            <button key={value} type="button" aria-pressed={ordem === value} onClick={() => {
              if (ordem !== value) { moverRedes(); setOrdem(value); }
            }} className={botao}>{texto}</button>)}
        </div>
        {plataformas.length ? <ol ref={listaRedes} className="ranking-list">
          {plataformas.map((rede, i) => <li key={rede.nome ?? ""} data-flip-id={rede.nome ? `plataforma:${rede.nome}` : "sem-plataforma"} className="ranking-row">
            <Posicao numero={i + 1} />
            <div className="min-w-0 flex-1 space-y-1 break-words">
              <p className="text-sm font-bold">{rede.nome ?? "Sem plataforma vinculada"}</p>
              <p className="text-xs text-slate-300">{rede.casas} {rede.casas === 1 ? "casa" : "casas"} · {rede.pessoas} {rede.pessoas === 1 ? "usuário" : "usuários"}</p>
              {ordem === "volume" && <div className="ranking-meter" aria-hidden="true">
                <span style={{ scale: `${rede.casas / maxCasas} 1` }} />
              </div>}
            </div>
            {rede.fechados ? <strong className={`ranking-row-value ${corSaldo(rede.resultado)}`}>{reais(rede.resultado)}</strong>
              : <span className="ranking-row-value text-xs text-slate-300">Sem fechamento</span>}
          </li>)}
        </ol> : <p className="mt-4 text-sm text-slate-300">Nenhuma casa operada no período.</p>}
      </Quadro>
    </>}
  </div>;
}
