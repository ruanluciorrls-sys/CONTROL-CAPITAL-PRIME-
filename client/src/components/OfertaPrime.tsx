import { mensalidade as plano, reaisPlano } from "@shared/mensalidade";
export default function OfertaPrime() {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#100f13] text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-r from-[#53091c] to-transparent p-4">
        <h3 className="inline-flex items-center gap-2 font-black"><img src="/icon.svg?v=05a" alt="" width={26} height={26} />Capital Prime · Mensal</h3>
        <span className="text-xs font-semibold uppercase text-rose-200">
          {plano.desconto}% na primeira ativação
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4">
        {[
          [plano.primeira, "Primeira cobrança"],
          [plano.mensal, "Renovação mensal"],
        ].map(([valor, titulo]) => (
          <div key={titulo} className="rounded-xl bg-white/5 p-3">
            <p className="text-sm text-white/75">{titulo}</p>
            <strong className="block pt-2 text-xl font-black">
              {reaisPlano(Number(valor))}
            </strong>
          </div>
        ))}
      </div>
      <p className="px-4 pb-4 text-xs leading-relaxed text-white/70">
        Economia de {reaisPlano(plano.mensal - plano.primeira)} na entrada.
        Cupom PRIME20 na primeira cobrança. Com a taxa da Cakto de R$ 0,99, o comprador paga R$ 24,99 na entrada e R$ 30,99 por mês depois.
      </p>
    </section>
  );
}
