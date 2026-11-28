import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import Celebracao from "../Celebracao";

it("prioriza o aviso da meta se a receita for confirmada ao mesmo tempo", () => {
  render(<Celebracao />);
  fireEvent(window, new CustomEvent("cpa-celebrar", { detail: { valor: 180, mensagem: "Meta Global atingida!", tipo: "meta" } }));
  fireEvent(window, new CustomEvent("cpa-celebrar", { detail: { valor: 20, mensagem: "Receita adicionada!" } }));
  const aviso = within(screen.getByRole("status"));
  expect(aviso.getByText("Meta Global atingida!")).toBeInTheDocument();
  expect(aviso.getByText(/^R\$\s*180,00$/)).toBeInTheDocument();
  expect(aviso.queryByText("Receita adicionada!")).not.toBeInTheDocument();
});
