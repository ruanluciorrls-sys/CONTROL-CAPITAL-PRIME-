import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ResultadoEquipeDashboard from "../ResultadoEquipeDashboard";
import { navigateToTab } from "@/lib/navigate";

vi.mock("@/lib/trpc", () => ({
  trpc: { operadores: { resumoEquipe: { useQuery: () => ({ data: { resultado: -12550, participacao: 3000, finalizadas: 2 } }) } } },
}));
vi.mock("@/lib/navigate", () => ({ navigateToTab: vi.fn() }));

it("mostra prejuízo da equipe separado do pessoal e abre Operadores", () => {
  render(<ResultadoEquipeDashboard />);
  const card = within(screen.getByRole("region", { name: "Resultado dos operadores" }));
  expect(card.getByText(/-R\$\s*125,50/)).toBeInTheDocument();
  expect(card.getByText("Acumulado de 2 metas finalizadas. Separado do lucro pessoal.")).toBeInTheDocument();
  fireEvent.click(card.getByRole("button", { name: "Ver Operadores" }));
  expect(navigateToTab).toHaveBeenCalledWith("operadores");
});
