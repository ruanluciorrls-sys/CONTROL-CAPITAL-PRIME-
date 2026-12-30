import { useMemo, useState } from "react";
import {
  centavosFinanceiros as centavos,
  diaDoRelatorioFinanceiro,
  resultadoDoRelatorioCentavos,
  type TotaisFinanceiros,
} from "@shared/faturamento-diario";
import { dataFinanceira } from "@shared/meta-faturamento";
import { valorRecebidoDoReembolso } from "@shared/reembolso";
import { sinalSaldo } from "@/lib/sinalSaldo";
import type { CasaData, RelatorioData } from "@/lib/types";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";
import type { ReceitaManual } from "./FaturamentoReceitas";

type Props = {
  meta?: React.ReactNode;
  titulo: string;
  inicio: string;
  fim: string;
  totais: TotaisFinanceiros | null;
  relatorios: RelatorioData[];
  casas: ReadonlyMap<string, CasaData>;
  receitas: ReceitaManual[];
  despesas: {
    id: string;
    data: string | Date;
    criadoEm?: Date | string | null;
    valor: string | number;
    descricao?: string | null;
  }[];
  abrirReceita: (receita: ReceitaManual) => void;
  aviso: string;
  tentarNovamente?: () => void;
};

type Linha = {
  chave: string;
  instante: number | null;
  dia: string;
  nome: string;
  tipo: string;
  valor: number;
  partes: [string, number][];
  receita?: ReceitaManual;
  nota?: string;
};

const reais = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const moeda = (valor: number) => reais.format(valor / 100);
const dataCurta = (dia: string) => dia.slice(8) + "/" + dia.slice(5, 7);

type DadosExtrato = Pick<
  Props,
  "relatorios" | "casas" | "receitas" | "despesas" | "inicio" | "fim"
>;

const horario = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

// A data contábil tem prioridade. Uma inclusão retroativa não ocorreu à meia-noite.
function instanteDoDia(dia: string, ...datas: (string | Date | null | undefined)[]) {
  for (const data of datas) {
    if (!data || dataFinanceira(data) !== dia) continue;
    if (typeof data === "string" && !/[T ]\d{2}:\d{2}/.test(data)) continue;
    const instante = new Date(data).getTime();
    if (Number.isFinite(instante)) return instante;
  }
  return null;
}

function montarExtrato({
  relatorios,
  casas,
  receitas,
  despesas,
  inicio,
  fim,
}: DadosExtrato) {
  const linhas: Linha[] = [];
  for (const rel of relatorios) {
    const dia = diaDoRelatorioFinanceiro(rel);
    if (rel.status !== "finalizado" || !dia || dia < inicio || dia > fim)
      continue;
    const casa = casas.get(rel.casaId)?.nome || "Sem casa";
    const soma = (campo: "saque" | "deposito" | "redeposito" | "bau") =>
      (rel.rows ?? []).reduce(
        (total, ciclo) => total + centavos(ciclo[campo]),
        0
      );
    const partes: Linha["partes"] = [
      ["Saques", soma("saque")],
      ["Depósitos", -soma("deposito")],
    ];
    const redepositos = soma("redeposito");
    const bau = soma("bau");
    const reembolso = centavos(valorRecebidoDoReembolso(rel));
    if (redepositos) partes.push(["Redepósitos", -redepositos]);
    if (bau) partes.push(["Baú", bau]);
    partes.push(["Cooperação", centavos(rel.cooperacao)]);
    if (reembolso) partes.push(["Reembolso recebido", reembolso]);
    // O resultado gravado de cada ciclo é a referência, inclusive em relatórios antigos.
    const valor = resultadoDoRelatorioCentavos(rel);
    const diferenca =
      valor - partes.reduce((total, [, parcela]) => total + parcela, 0);
    if (diferenca) partes.push(["Diferença nos ciclos registrados", diferenca]);
    linhas.push({
      chave: "rel:" + rel.id,
      instante: instanteDoDia(dia, rel.finalizadoEm ?? rel.atualizadoEm ?? rel.criadoEm),
      dia,
      nome: rel.agente ? casa + " · " + rel.agente : casa,
      tipo: "Relatório finalizado",
      valor,
      partes,
    });
  }
  for (const receita of receitas) {
    const dia = dataFinanceira(receita.data);
    if (!dia || dia < inicio || dia > fim) continue;
    const tipo =
      receita.origem === "blogueiros" ? "Blogueiros / Bônus" : "Receita manual";
    const c = receita.composicao;
    linhas.push({
      chave: "rec:" + receita.id,
      instante: instanteDoDia(dia, receita.criadoEm, receita.data),
      dia,
      tipo,
      receita,
      nome: receita.casaNome || receita.blogueiro || receita.descricao || tipo,
      valor: centavos(receita.valor),
      partes: c
        ? [
            ["Sacado", centavos(c.saque)],
            ["Depositado", -centavos(c.deposito)],
            ["Pagamento", centavos(c.pagamento)],
          ]
        : [],
    });
  }
  for (const despesa of despesas) {
    const dia = dataFinanceira(despesa.data);
    if (!dia || dia < inicio || dia > fim) continue;
    const descricao = despesa.descricao || "";
    const separador = descricao.indexOf(":::");
    const nome = separador < 0 ? "Proxy" : descricao.slice(0, separador);
    linhas.push({
      chave: "desp:" + despesa.id,
      instante: instanteDoDia(dia, despesa.criadoEm, despesa.data),
      dia,
      tipo: "Despesa",
      nome: nome || "Outros",
      nota: descricao.slice(separador < 0 ? 0 : separador + 3),
      valor: -centavos(despesa.valor),
      partes: [],
    });
  }
  return linhas.sort((a, b) => b.dia.localeCompare(a.dia) || (b.instante ?? Number.MIN_SAFE_INTEGER) - (a.instante ?? Number.MIN_SAFE_INTEGER));
}

export default function ExtratoAberto(props: Props) {
  const [busca, setBusca] = useState("");
  const [chave, selecionar] = useState("");
  const {
    totais,
    titulo,
    abrirReceita,
    relatorios,
    casas,
    receitas,
    despesas,
    inicio,
    fim,
  } = props;
  const movimentos = useMemo(
    () =>
      totais
        ? montarExtrato({ relatorios, casas, receitas, despesas, inicio, fim })
        : [],
    [totais, relatorios, casas, receitas, despesas, inicio, fim]
  );
  const termo = normalizarBuscaRelatorio(busca);
  const linhas = useMemo(
    () =>
      termo
        ? movimentos.filter(linha =>
            normalizarBuscaRelatorio(
              [
                linha.nome,
                linha.tipo,
                linha.nota,
                linha.receita?.descricao,
              ].join(" ")
            ).includes(termo)
          )
        : movimentos,
    [movimentos, termo]
  );
  if (!totais)
    return (
      <div className="fat-extrato" role="status">
        {props.aviso}{" "}
        {props.tentarNovamente && (
          <button onClick={props.tentarNovamente}>Tentar novamente</button>
        )}
      </div>
    );

  const atual = linhas.find(linha => linha.chave === chave) ?? linhas[0];
  const receita = atual?.receita;

  return (
    <section className="fat-extrato" aria-label="Extrato de faturamento">
      <dl className="fat-totais">
        <div>
          <dt>Antes das despesas</dt>
          <dd>{moeda(totais.lucro)}</dd>
        </div>
        <div>
          <dt>Despesas</dt>
          <dd data-saldo={sinalSaldo(-totais.despesas)}>
            {moeda(-totais.despesas)}
          </dd>
        </div>
        <div>
          <dt>Saldo líquido</dt>
          <dd data-saldo={sinalSaldo(totais.liquido)}>
            {moeda(totais.liquido)}
          </dd>
        </div>
      </dl>
      {props.meta}
      <div className="fat-conferencia">
        <div>
          <header>
            <h2>{titulo}</h2>
            <input
              type="search"
              placeholder="Buscar por casa"
              aria-label="Buscar por casa ou lançamento"
              value={busca}
              onChange={e => {
                setBusca(e.target.value);
                selecionar("");
              }}
            />
          </header>
          <div className="fat-lista">
            {linhas.map(linha => (
              <button
                type="button"
                key={linha.chave}
                aria-pressed={linha === atual}
                aria-controls="fat-composicao"
                onClick={() => selecionar(linha.chave)}
              >
                <time
                  dateTime={linha.instante == null ? linha.dia : new Date(linha.instante).toISOString()}
                  title={linha.dia.split("-").reverse().join("/")}
                >
                  {dataCurta(linha.dia)}{linha.instante != null && <small className="fat-hora">{horario.format(linha.instante)}</small>}
                </time>
                <span>{linha.nome}</span>
                <strong data-saldo={sinalSaldo(linha.valor)}>
                  {moeda(linha.valor)}
                </strong>
              </button>
            ))}
            {!atual && (
              <p role="status">
                {termo
                  ? "Nenhum lançamento encontrado."
                  : "Nenhum movimento neste período."}
              </p>
            )}
          </div>
        </div>
        {atual && (
          <aside
            id="fat-composicao"
            aria-live="polite"
            aria-label="Composição do movimento"
          >
            <p>
              {atual.dia.split("-").reverse().join("/")}{atual.instante != null && " às " + horario.format(atual.instante) + " (Brasília)"} · {atual.tipo}
            </p>
            <h3>{atual.nome}</h3>
            {atual.nota && <div>{atual.nota}</div>}
            <dl>
              {atual.partes.map(([nome, valor]) => (
                <div key={nome}>
                  <dt>{nome}</dt>
                  <dd data-saldo={valor < 0 ? sinalSaldo(valor) : undefined}>
                    {moeda(valor)}
                  </dd>
                </div>
              ))}
              <div className="fat-resultado">
                <dt>Resultado</dt>
                <dd data-saldo={sinalSaldo(atual.valor)}>
                  {moeda(atual.valor)}
                </dd>
              </div>
            </dl>
            {receita && (
              <button type="button" onClick={() => abrirReceita(receita)}>
                Ver detalhes do lançamento
              </button>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
