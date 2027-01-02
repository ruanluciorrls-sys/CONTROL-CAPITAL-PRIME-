import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import MobileNav from '../MobileNav';

describe('MobileNav Component', () => {
  const mockTabs = [
    { id: 'dashboard', label: 'Dashboard', icon: <span>📊</span> },
    { id: 'reports', label: 'Relatórios', icon: <span>📄</span> },
    { id: 'settings', label: 'Configurações', icon: <span>⚙️</span> },
  ];

  it('should render menu button', () => {
    const mockOnTabChange = vi.fn();
    render(
      <MobileNav 
        tabs={mockTabs} 
        activeTab="dashboard" 
        onTabChange={mockOnTabChange}
      />
    );
    
    const menuButton = screen.getByRole('button', { name: /abrir menu/i });
    expect(menuButton).toBeDefined();
  });

  it('should toggle menu visibility', () => {
    const mockOnTabChange = vi.fn();
    render(
      <MobileNav 
        tabs={mockTabs} 
        activeTab="dashboard" 
        onTabChange={mockOnTabChange}
      />
    );
    
    const menuButton = screen.getByRole('button', { name: /abrir menu/i });
    
    // Menu should not be visible initially
    expect(screen.queryByText('Relatórios')).toBeNull();
    
    // Click to open
    fireEvent.click(menuButton);
    expect(screen.getByText('Relatórios')).toBeDefined();
  });

  it('should call onTabChange when tab is clicked', () => {
    const mockOnTabChange = vi.fn();
    render(
      <MobileNav 
        tabs={mockTabs} 
        activeTab="dashboard" 
        onTabChange={mockOnTabChange}
      />
    );
    
    const menuButton = screen.getByRole('button', { name: /abrir menu/i });
    fireEvent.click(menuButton);
    
    const reportsButton = screen.getByRole('button', { name: /relatórios/i });
    fireEvent.click(reportsButton);
    
    expect(mockOnTabChange).toHaveBeenCalledWith('reports');
  });

  it('should have proper ARIA attributes', () => {
    const mockOnTabChange = vi.fn();
    render(
      <MobileNav 
        tabs={mockTabs} 
        activeTab="dashboard" 
        onTabChange={mockOnTabChange}
      />
    );
    
    const menuButton = screen.getByRole('button', { name: /abrir menu/i });
    expect(menuButton.getAttribute('aria-label')).toBeDefined();
    expect(menuButton.getAttribute('aria-expanded')).toBeDefined();
  });

  it("mantem os grupos, marca a pagina e devolve o foco ao fechar", () => {
    render(<MobileNav tabs={[
      { ...mockTabs[0], group: "Visão geral" },
      { ...mockTabs[1], group: "Operações" },
    ]} activeTab="dashboard" onTabChange={vi.fn()} />);
    const trigger = screen.getByRole("button", { name: "Abrir menu" });
    fireEvent.click(trigger);
    const nav = within(screen.getByRole("navigation", { name: "Navegação móvel" }));
    expect(within(nav.getByRole("group", { name: "Visão geral" })).getByRole("button", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Fechar navegação" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("navigation", { name: "Navegação móvel" })).toBeNull();
  });

  it('should render all tabs in menu', () => {
    const mockOnTabChange = vi.fn();
    render(
      <MobileNav 
        tabs={mockTabs} 
        activeTab="dashboard" 
        onTabChange={mockOnTabChange}
      />
    );
    
    const menuButton = screen.getByRole('button', { name: /abrir menu/i });
    fireEvent.click(menuButton);
    
    expect(screen.getByText('Dashboard')).toBeDefined();
    expect(screen.getByText('Relatórios')).toBeDefined();
    expect(screen.getByText('Configurações')).toBeDefined();
  });

  it("no celular mostra os atalhos no rodapé e abre o menu em Mais", () => {
    const largura = window.innerWidth;
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 375 });
    try {
      const mudar = vi.fn();
      render(<MobileNav tabs={[mockTabs[0], { id: "gasto-proxy", label: "Gastos / Despesas", icon: null }]} activeTab="dashboard" onTabChange={mudar} />);
      const barra = within(screen.getByRole("navigation", { name: "Atalhos" }));
      expect(barra.getByRole("button", { name: "Início" })).toHaveAttribute("aria-current", "page");
      expect(barra.queryByRole("button", { name: "Faturamento" })).toBeNull();
      fireEvent.click(barra.getByRole("button", { name: "Despesas" }));
      expect(mudar).toHaveBeenCalledWith("gasto-proxy");
      fireEvent.click(barra.getByRole("button", { name: "Mais" }));
      expect(screen.getByRole("navigation", { name: "Navegação móvel" })).toBeDefined();
    } finally {
      vi.unstubAllGlobals();
      Object.defineProperty(window, "innerWidth", { configurable: true, value: largura });
    }
  });
});
