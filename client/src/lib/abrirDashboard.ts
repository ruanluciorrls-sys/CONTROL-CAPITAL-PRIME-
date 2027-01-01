import type { trpc } from "@/lib/trpc";
type Consultas = ReturnType<typeof trpc.useUtils>;
export const carregarDashboard = () => import("@/pages/Dashboard");
export const dadosDashboard = { staleTime: 10000, retry: 1 } as const;
export function prepararDashboard(utils: Consultas) {
  // A tela e as consultas financeiras começam em paralelo. TanStack compartilha
  // requisições em curso com o componente e respeita invalidações após edição.
  void carregarDashboard().catch(() => {
    /* o lazy tenta novamente ao montar */
  });
  void utils.receitas.list.prefetch(undefined, dadosDashboard);
  void utils.gastosProxy.list.prefetch(undefined, dadosDashboard);
  void utils.notasRede.list.prefetch(undefined, dadosDashboard);
  void utils.plataformas.list.prefetch(undefined, dadosDashboard);
}
export async function atualizarDashboard(utils: Consultas) {
  const atualizacoes = await Promise.allSettled([
    utils.casas.list.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
    utils.settings.get.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
    utils.relatorios.list.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
    utils.receitas.list.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
    utils.gastosProxy.list.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
    utils.notasRede.list.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
    utils.plataformas.list.refetch(
      undefined,
      {},
      { cancelRefetch: false, throwOnError: true }
    ),
  ]);
  return atualizacoes.every(r => r.status === "fulfilled");
}
