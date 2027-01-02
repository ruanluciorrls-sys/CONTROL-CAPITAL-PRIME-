import { useState } from "react";
import Relatorios from "./Relatorios";
import RelatoriosFinalizados from "./RelatoriosFinalizados";
import CasasFinalizadas from "./CasasFinalizadas";
import GerenciarCasas from "./GerenciarCasas";
import BlocoNotas from "./BlocoNotas";
import { FileText, CheckCircle, Home, List, NotebookPen } from "lucide-react";
import { usePageTransition } from "@/hooks/usePageTransition";
import "./MinhasOperacoes.css";

export default function MinhasOperacoes() {
  const [activeSubTab, setActiveSubTab] = useState<string>("operacao-cpa");
  const { isVisible, renderedValue: renderedSubTab } = usePageTransition(activeSubTab);

  const subTabs = [
    { id: "operacao-cpa", label: "Operação CPA", icon: <FileText size={16} /> },
    { id: "gerenciar-casas", label: "Criação Meta", icon: <Home size={16} /> },
    { id: "casas-finalizadas", label: "Casas Finalizadas", curto: "Casas feitas", icon: <CheckCircle size={16} /> },
    { id: "relatorios-finalizados", label: "Relatórios Finalizados", curto: "Relatórios feitos", icon: <List size={16} /> },
    { id: "bloco-notas", label: "Bloco de notas", icon: <NotebookPen size={16} /> },
  ];

  return (
    <div className="operacoes-legiveis flex flex-col h-full min-w-0 space-y-4">
      <header className="prime-operations-head">
        <p className="prime-section-kicker">Área de trabalho</p>
        <h1>Minhas Operações</h1>
      </header>
      {/* Abas Superiores */}
      <div className="operacoes-abas flex gap-2 overflow-x-auto pb-2 border-b border-border hide-scrollbar">
        {subTabs.map((tab) => (
          <button
            key={tab.id}
            data-ativa={activeSubTab === tab.id}
            aria-pressed={activeSubTab === tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-xs uppercase tracking-wider transition-all whitespace-nowrap shrink-0 ${
              activeSubTab === tab.id
                ? "bg-[#d4a017] text-[#050b18] shadow-md shadow-[#d4a017]/20"
                : "bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
            }`}
          >
            {tab.icon}
            {tab.curto ? <><span className="max-md:hidden">{tab.label}</span><span className="md:hidden">{tab.curto}</span></> : tab.label}
          </button>
        ))}
      </div>

      {/* Conteúdo da Aba Ativa */}
      <div className={`flex-1 overflow-y-auto transition-opacity duration-300 ${
        isVisible ? "page-transition-enter" : "page-transition-exit"
      }`}>
        {renderedSubTab === "operacao-cpa" && <Relatorios />}
        {renderedSubTab === "gerenciar-casas" && <GerenciarCasas />}
        {renderedSubTab === "casas-finalizadas" && <CasasFinalizadas />}
        {renderedSubTab === "relatorios-finalizados" && <RelatoriosFinalizados />}
        {renderedSubTab === "bloco-notas" && <BlocoNotas />}
      </div>
    </div>
  );
}
