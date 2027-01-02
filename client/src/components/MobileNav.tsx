import { Menu, X } from "lucide-react";
import { useState, useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import InstallButton from "@/components/InstallButton";
import { PrimeNavigation, type PrimeTab } from "@/components/PrimeNavigation";
import { useIsMobile } from "@/hooks/useMobile";

/** Atalhos fixos no rodapé; as demais páginas ficam no menu. */
const ATALHOS: [string, string][] = [
  ["dashboard", "Início"],
  ["gerenciar-casas", "Operações"],
  ["faturamento", "Faturamento"],
  ["gasto-proxy", "Despesas"],
];

interface MobileNavProps {
  tabs: PrimeTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  ambientControl?: ReactNode;
}

/**
 * MobileNav - Componente de navegação otimizado para mobile
 * Fornece menu hamburger com overlay completo
 * Otimizado para toque com botões de 44x44px mínimo
 */
export default function MobileNav({
  tabs,
  activeTab,
  onTabChange,
  ambientControl,
}: MobileNavProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const isMobile = useIsMobile();
  const atalhos = ATALHOS.flatMap(([id, nome]) => {
    const tab = tabs.find(t => t.id === id);
    return tab ? [{ id, nome, icon: tab.icon }] : [];
  });

  function fechar() {
    setIsMobileOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  // Fechar menu ao mudar de aba
  useEffect(() => {
    setIsMobileOpen(false);
  }, [activeTab]);

  // Fechar menu ao clicar fora
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        fechar();
      }
    };

    if (isMobileOpen) {
      closeButton.current?.focus({ preventScroll: true });
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [isMobileOpen]);

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        ref={trigger}
        type="button"
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        className="md:hidden p-2 rounded-xl transition-all min-h-[42px] min-w-[42px] flex items-center justify-center hover:scale-105 active:scale-95"
        style={{ color: "#d4a017", background: "rgba(212,160,23,0.08)", border: "1px solid rgba(212,160,23,0.2)" }}
        aria-label={isMobileOpen ? "Fechar menu" : "Abrir menu"}
        aria-expanded={isMobileOpen}
        aria-controls={isMobileOpen ? menuId : undefined}
      >
        {isMobileOpen ? <X size={22} /> : <Menu size={22} />}
      </button>

      {isMobile && atalhos.length > 0 && createPortal(
        <nav aria-label="Atalhos" className="barra-celular md:hidden">
          {atalhos.map(({ id, nome, icon }) => (
            <button key={id} type="button" aria-current={activeTab === id ? "page" : undefined}
              onClick={() => onTabChange(id)}>
              <span aria-hidden="true">{icon}</span>{nome}
            </button>
          ))}
          <button type="button" aria-expanded={isMobileOpen} aria-current={atalhos.some(a => a.id === activeTab) ? undefined : "page"}
            onClick={() => setIsMobileOpen(true)}>
            <span aria-hidden="true"><Menu size={20} /></span>Mais
          </button>
        </nav>, document.body,
      )}

      {/* Mobile Menu Overlay */}
      {isMobileOpen && createPortal(
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-50 md:hidden"
            style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}
            onClick={fechar}
            aria-hidden="true"
          />

          {/* Menu Panel */}
          <div id={menuId} className="prime-mobile-panel prime-mobile-drawer fixed right-0 top-0 z-[51] overflow-y-auto md:hidden"
            style={{
              background: "linear-gradient(180deg, #070e20, #0a1628)",
              borderBottom: "2px solid rgba(212,160,23,0.35)",
              boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
            }}
          >
            {/* Header do menu */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/8"
              style={{ background: "rgba(212,160,23,0.05)" }}
            >
              <span className="text-sm font-black tracking-widest uppercase"
                style={{ background: "linear-gradient(135deg, #ffffff, #f3d078)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}
              >Menu</span>
              <button ref={closeButton} type="button" onClick={fechar} aria-label="Fechar navegação"
                className="size-11 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Instalar app (celular) */}
            <div className="px-3 pt-3">
              <InstallButton />
            </div>

            <nav aria-label="Navegação móvel" className="prime-side-nav">
              <PrimeNavigation tabs={tabs} activeTab={activeTab} onSelect={(id) => {
                fechar();
                onTabChange(id);
              }} />
            </nav>
            {ambientControl && <div className="px-4 pb-4">{ambientControl}</div>}
          </div>
        </>, document.body
      )}
    </>
  );
}
