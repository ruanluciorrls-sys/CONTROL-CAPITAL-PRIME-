import { prepararAba } from "@/lib/prepararAba";
import type { ReactNode } from "react";

const desenhos = {
  dashboard: "M3 4h18v13H3z M7 13l3-3 3 2 4-5 M9 21h6 M12 17v4",
  afiliados: "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M14 6h7m-3-3 3 3-3 3M17 14l5 5m0-5-5 5",
  ranking: "M3 20v-6h6v6 M9 20V9h6v11 M15 20v-9h6v9 M2 20h20 M12 3v3 M10.5 4.5h3",
  faturamento: "M4 19h16 M6 15v-3 M10 15V9 M14 15V6 M18 15V3 M16 5l2-2 2 2",
  diario: "M4 9h4l9-5v14l-9-4H4z M8 14l2 6H7l-2-6 M20 9l2-2 M20 13l2 2",
  despesas: "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 7h6 M9 11h6 M9 15h3",
  operacoes: "M4 5h16v14H4z M4 9h16 M9 9v10 M9 14h4 M13 14l2 2 3-4",
  contas: "M4 7l3-3h11l2 3v12H4z M20 11h-6v4h6 M16 13h.1",
  pix: "M12 3l9 9-9 9-9-9z M5.5 9.5h3l3.5 3.5 3.5-3.5h3 M6 15h3l1-1 M14 14l1 1h3",
  slots: "M7 8L12 5l5 3v8l-5 3-5-3z M7 8l5 3 5-3 M12 11v8 M4 3v4 M2 5h4 M20 17v4 M18 19h4",
  plataformas: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2",
  operadores: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 19v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1z M16 6a2.5 2.5 0 0 1 0 5 M17 14a4 4 0 0 1 4 4v1h-3",
  metas: "M4 8h16l2 7v4H2v-4z M2 15h6l2 2h4l2-2h6 M12 3v8 M9 8l3 3 3-3",
  premiacoes: "M7 4h10v5a5 5 0 0 1-10 0z M7 6H3v1a4 4 0 0 0 4 4 M17 6h4v1a4 4 0 0 1-4 4 M12 14v4 M8 21h8 M9 18h6",
  admin: "M12 3l8 3v5c0 4-3 7-8 10-5-3-8-6-8-10V6z M8 9l1 5h6l1-5-2.5 2-1.5-3-1.5 3z",
} as const;

export function PrimeIcon({ nome }: { nome: keyof typeof desenhos }) {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
    strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={desenhos[nome]} />
  </svg>;
}

export type PrimeTab = { id: string; label: string; icon: ReactNode; group?: "Visão geral" | "Operações" | "Gestão" };

export function PrimeNavigation({ tabs, activeTab, onSelect }: {
  tabs: PrimeTab[]; activeTab: string; onSelect: (id: string) => void;
}) {
  const grupos = new Map<PrimeTab["group"], PrimeTab[]>();
  for (const tab of tabs) {
    const grupo = grupos.get(tab.group) ?? [];
    grupo.push(tab);
    grupos.set(tab.group, grupo);
  }
  return <>
    {[...grupos].map(([grupo, itens]) => (
      <div key={grupo ?? "all"} className="prime-nav-group" role={grupo ? "group" : undefined} aria-label={grupo}>
        {grupo && <p aria-hidden="true" className="prime-nav-group-label">{grupo}</p>}
        {itens.map(tab => <button key={tab.id} type="button" onPointerEnter={e => { if (e.pointerType === "mouse") prepararAba(tab.id); }}
          onFocus={() => prepararAba(tab.id)} onPointerDown={() => prepararAba(tab.id)}
          onClick={() => onSelect(tab.id)}
          data-tab={tab.id} aria-current={activeTab === tab.id ? "page" : undefined} className="prime-nav-item">
          <span aria-hidden="true" className="prime-nav-rail" />
          <span aria-hidden="true" className="prime-nav-icon">{tab.icon}</span>
          <span>{tab.label}</span>
        </button>)}
      </div>
    ))}
  </>;
}
