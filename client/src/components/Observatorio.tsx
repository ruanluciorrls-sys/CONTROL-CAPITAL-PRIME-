import { memo, useId, useMemo, useState } from "react";
import { useMetaFaturamento } from "@/contexts/AppContext";
import { navigateToTab } from "@/lib/navigate";
import { sinalSaldo } from "@/lib/sinalSaldo";
import {
  saldoAposDespesasEmCentavos,
  type apurarMovimentosPorDia,
} from "@shared/faturamento-diario";
import { progressoDaMeta } from "@shared/meta-faturamento";

type Movimento = ReturnType<typeof apurarMovimentosPorDia>;
const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function serieMensal(movimento: Movimento, hoje: string) {
  let acumulado = 0;
  return Array.from({ length: Number(hoje.slice(8)) }, (_, i) => {
    const data = hoje.slice(0, 8) + String(i + 1).padStart(2, "0");
    const movimentoDia = movimento.get(data);
    const valor = movimentoDia ? saldoAposDespesasEmCentavos(movimentoDia) : 0;
    acumulado += valor;
    return { data, valor: valor / 100, saldo: acumulado / 100 };
  });
}

export default memo(function Observatorio({
  movimento,
  hoje,
  mes,
}: {
  movimento: Movimento;
  hoje: string;
  mes: string;
}) {
  const { consulta } = useMetaFaturamento();
  const dias = useMemo(() => serieMensal(movimento, hoje), [movimento, hoje]);
  const meta = consulta.data;
  const alvo =
    meta?.tipo === "mes" && meta.data?.slice(0, 7) === hoje.slice(0, 7)
      ? progressoDaMeta(meta, dias, hoje)
      : null;
  const [foco, setFoco] = useState<number | null>(null);
  const id = useId();
  const fim = dias.length - 1;
  const indice = Math.min(foco ?? fim, fim);
  const item = dias[indice];
  const saldos = dias.map(d => d.saldo);
  const max = Math.max(0, ...saldos, alvo?.alvo ?? 0);
  const min = Math.min(0, ...saldos);
  const x = (i: number) => (fim ? (i * 1000) / fim : 500);
  const y = (v: number) =>
    max === min ? 92 : 12 + (160 * (max - v)) / (max - min);
  const linha = dias.map((d, i) => x(i) + "," + y(d.saldo)).join(" ");
  return (
    <>
      <button
        type="button"
        className="cpa-meta"
        onClick={() => navigateToTab("faturamento")}
      >
        {alvo ? (
          <>
            <span>
              Meta mensal{" "}
              <b>
                {alvo.percentual.toLocaleString("pt-BR", {
                  maximumFractionDigits: 1,
                })}
                %
              </b>
            </span>
            <progress
              value={Math.min(100, alvo.percentual)}
              max={100}
              aria-label="Progresso da meta mensal"
            />
            <small>
              {alvo.atingida
                ? "Meta atingida"
                : "Faltam " + moeda.format(alvo.falta)}{" "}
              · Alvo {moeda.format(alvo.alvo)}
            </small>
          </>
        ) : (
          <>
            <span>
              Meta de Faturamento <b>→</b>
            </span>
            <small>
              {consulta.isPending
                ? "Consultando…"
                : consulta.isError
                  ? "Consultar no Faturamento"
                  : meta
                    ? "Ver meta " +
                      {
                        hoje: "diária",
                        "7dias": "de 7 dias",
                        acumulada: "acumulada",
                        mes: "de outro mês",
                      }[meta.tipo]
                    : "Configurar meta"}
            </small>
          </>
        )}
      </button>
      <div
        className="cpa-serie"
        role="group"
        aria-label="Saldo acumulado após despesas"
      >
        <div className="cpa-titulo">
          <h2>Saldo acumulado</h2>
          <span>
            {fim ? "1 a " + dias.length : "1"} de {mes}
          </span>
        </div>
        <div className="cpa-legenda">
          {alvo && <span>Meta {moeda.format(alvo.alvo)}</span>}
          <output aria-live="polite">
            Dia {item.data.slice(8)} ·{" "}
            <b data-saldo={sinalSaldo(item.saldo)}>
              {moeda.format(item.saldo)}
            </b>
          </output>
        </div>
        <div className="cpa-curva">
          <svg
            viewBox="0 0 1000 184"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#ff244d" stopOpacity=".42" />
                <stop offset="1" stopColor="#ff244d" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {[1, 2, 3, 4].map(i => (
              <path
                key={i}
                d={"M0 " + (12 + i * 32) + "h1000"}
                stroke="#ffffff26"
                strokeDasharray="3 6"
              />
            ))}
            <path d={"M0 " + y(0) + "h1000"} stroke="#ffffff55" />
            {alvo && (
              <path
                d={"M0 " + y(alvo.alvo) + "h1000"}
                stroke="#ffffffa0"
                strokeDasharray="10 6"
              />
            )}
            {fim > 0 && (
              <>
                <polygon
                  points={"0," + y(0) + " " + linha + " 1000," + y(0)}
                  fill={"url(#" + id + ")"}
                />
                <polyline
                  points={linha}
                  stroke="#ff365b"
                  strokeWidth="3.5"
                  strokeLinejoin="round"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
          </svg>
          {dias.map((d, i) => (
            <i
              key={d.data}
              className={i === indice ? "ativo" : ""}
              style={{
                left: x(i) / 10 + "%",
                top: (y(d.saldo) / 184) * 100 + "%",
              }}
            />
          ))}
          {fim > 0 && (
            <input
              type="range"
              min={1}
              max={dias.length}
              value={indice + 1}
              aria-label="Consultar saldo acumulado por dia"
              aria-valuetext={
                "Dia " + (indice + 1) + ": " + moeda.format(item.saldo)
              }
              onChange={e => setFoco(e.currentTarget.valueAsNumber - 1)}
              onPointerMove={e => {
                const r = e.currentTarget.getBoundingClientRect();
                setFoco(
                  Math.max(
                    0,
                    Math.min(
                      fim,
                      Math.round(((e.clientX - r.left) / r.width) * fim)
                    )
                  )
                );
              }}
              onPointerLeave={e => {
                if (
                  e.pointerType === "mouse" &&
                  !e.currentTarget.matches(":focus-visible")
                )
                  setFoco(null);
              }}
              onBlur={() => setFoco(null)}
            />
          )}
        </div>
        <div className="cpa-eixo" aria-hidden="true">
          {dias.map(
            (d, i) =>
              (i === fim ||
                (fim - i >= Math.max(1, Math.ceil(fim / 9)) &&
                  i % Math.ceil(dias.length / 7) === 0)) && (
                <span key={d.data} style={{ left: x(i) / 10 + "%" }}>
                  {i + 1}
                </span>
              )
          )}
        </div>
      </div>
    </>
  );
});
