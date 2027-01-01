// Ajusta o dia apenas no mês de destino, sem alterar a data original.
export function somarMeses(data: Date, meses: number): Date {
  const fim = new Date(data);
  fim.setUTCMonth(fim.getUTCMonth() + meses + 1, 0);
  fim.setUTCDate(Math.min(data.getUTCDate(), fim.getUTCDate()));
  return fim;
}
