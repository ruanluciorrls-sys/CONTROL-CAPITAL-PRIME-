import { sinalSaldo } from "../lib/sinalSaldo";
import { CalendarDays } from "lucide-react";
import type { TotaisFinanceiros } from "@shared/faturamento-diario";
import type { ProgressoMeta } from "./FaturamentoMeta";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const valor = (centavos: number) => moeda.format(centavos / 100);
const cor = (centavos: number) => centavos > 0 ? "text-emerald-300" : centavos < 0 ? "text-red-300" : "text-slate-100";

export default function FaturamentoDiario({ hoje, ontem, meta, consultaPendente, erro }: {
  hoje: { dia: string; totais: TotaisFinanceiros };
  ontem: { dia: string; totais: TotaisFinanceiros };
  meta: ProgressoMeta | null;
  consultaPendente: boolean;
  erro: boolean;
}) {
  return <section data-prime-entrada="rolagem" aria-label="Fechamento por dia"
    className="min-w-0 space-y-4 rounded-3xl border border-[#d4a017]/25 bg-gradient-to-br from-[#101b32] to-[#080e1b] p-4 sm:p-5">
    <div>
      <h3 className="flex items-center gap-2 text-lg font-black"><CalendarDays size={19} aria-hidden="true" className="text-[#f3d078]" /> Fechamento por dia</h3>
      <p className="mt-1 text-sm text-white/65">Os dias viram à meia-noite, no horário de Brasília. Cada relatório finalizado entra pelo resultado de todas as suas linhas, com cooperação e reembolso recebido. Operações abertas não entram.</p>
    </div>
    {erro && <p role="status" className="text-sm text-amber-300">Não foi possível conferir todos os dados. Os valores exibidos podem estar desatualizados.</p>}
    {consultaPendente ? <p role="status" className="text-sm text-white/65">Conferindo operações, bônus e despesas...</p>
      : <div className="grid gap-3 sm:grid-cols-2">
        {[{ ...hoje, titulo: "Hoje" }, { ...ontem, titulo: "Ontem" }].map(({ dia, titulo, totais }) =>
          <section key={titulo} aria-label={`Fechamento de ${titulo.toLowerCase()}`}
            className="min-w-0 rounded-2xl border border-white/10 bg-black/20 p-3 sm:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <h4 className="font-bold text-[#f3d078]">{titulo}</h4>
              <time className="text-sm text-white/65" dateTime={dia}>{dia.split("-").reverse().join("/")}</time>
            </div>
            <p className="mt-2 text-xs text-white/65">Lucro confirmado antes das despesas</p>
            <p data-saldo={sinalSaldo(totais.lucro)} className={`break-words text-2xl font-black tabular-nums ${cor(totais.lucro)}`}>{valor(totais.lucro)}</p>
            <dl className="mt-3 space-y-1 border-t border-white/10 pt-2 text-sm">
              {[
                ["Lucro de operações finalizadas", totais.ganhosOperacoes],
                ["Prejuízo de operações finalizadas", totais.perdasOperacoes],
                ["Bônus de blogueiros", totais.bonus],
                ["Prejuízos de blogueiros", totais.perdasBlogueiros],
                ["Outras receitas manuais", totais.outrasReceitas],
                ["Despesas", totais.despesas ? -totais.despesas : 0],
                ["Resultado após despesas", totais.liquido],
              ].map(([nome, total]) => <div key={nome} className="flex flex-wrap justify-between gap-x-2">
                <dt className="text-white/75">{nome}</dt>
                <dd data-saldo={sinalSaldo(Number(total))} className={`font-bold tabular-nums ${cor(Number(total))}`}>{valor(Number(total))}</dd>
              </div>)}
            </dl>
            {titulo === "Hoje" && meta && !erro && <p className="mt-3 rounded-lg border border-[#d4a017]/25 px-2.5 py-2 text-sm text-[#f3d078]">
              {meta.atingida ? "Meta diária atingida." : `Faltam ${moeda.format(meta.falta)} para a meta diária.`}
            </p>}
          </section>)}
      </div>}
  </section>;
}
