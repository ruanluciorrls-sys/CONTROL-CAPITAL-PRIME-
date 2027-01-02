import { formatarDia } from "@/lib/prazo";
import { useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/contexts/AppContext";
import { usePrimeFlip } from "@/hooks/usePrimeFlip";
import ConfirmDialog from "@/components/ConfirmDialog";
import { validations } from "@/lib/validations";
import { toast } from "sonner";
import { Plus, Trash2, Eye, EyeOff, X, Copy, Check, Clock } from "lucide-react";
import { trpc } from "@/lib/trpc";
import RedesDropdown from "@/components/RedesDropdown";
import AvisoRede from "@/components/AvisoRede";
import { calcularPrazo, calcCountdown } from "@/lib/prazo";
import type { CasaData } from "@/lib/types";
import CamposMetaCasa, { BotaoRecarga } from "@/components/CamposMetaCasa";
import { metaRecargaValida, salarioRecargaValido } from "@shared/recarga";
import { visualPrime } from "@/previa/modo";

if (visualPrime) void import("@/previa/metas.css");

const CASA_FORM_VAZIO = {
  nome: "", login: "", senha: "", meta: 0, media: 0, metaRecarga: null as number | null, salarioRecarga: "",
  prazo: "", linkCasa: "", linkContaFilha: "",
};
const moedaRecarga = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const lerSalario = (form: typeof CASA_FORM_VAZIO) =>
  form.metaRecarga === null || !form.salarioRecarga.trim() ? null : Number(form.salarioRecarga.trim().replace(",", "."));

export default function GerenciarCasas() {
  const { state, addCasa, updateCasa, deleteCasa, finalizarCasa, restaurarCasa, esvaziarLixeiraCasas, deletePermanentementeCasa } = useApp();
  const [activeTab, setActiveTab] = useState<"ativa" | "lixeira" | "reembolso" | "reembolso-hist">("ativa");
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorsMultiple, setErrorsMultiple] = useState<Record<string, Record<string, string>>>({});
  const [selectedCasas, setSelectedCasas] = useState<string[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    type: "delete" | "finalize" | "deleteSelected" | null;
    casaId: string | null;
  }>({ isOpen: false, type: null, casaId: null });
  const [copiedField, setCopiedField] = useState<string | null>(null);
  
  const handleCopy = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
    toast.success("Copiado para a area de transferencia!");
  };
  
  // Estado para múltiplos formulários
  const [formDataList, setFormDataList] = useState<Array<typeof CASA_FORM_VAZIO & {
    id: string;
    redeNome?: string;
    redeDia?: string;
    redeDiasPrazo?: number;
  }>>([]);
  const sequenciaForm = useRef(0);
  const gradeCasas = useRef<HTMLDivElement>(null);
  const animarGrade = usePrimeFlip(gradeCasas);
  const duasColunas = !editingId && formDataList.length >= 3;
  
  const [formData, setFormData] = useState(CASA_FORM_VAZIO);

  // Rede selecionada no formulário de EDIÇÃO (separado do formData pra não mexer no resto)
  const [editRede, setEditRede] = useState<{ nome: string; dia: string; diasPrazo: number }>({ nome: "", dia: "", diasPrazo: 0 });

  const casasAtivas = state.casas.filter((c) => c.status === "ativa" && !c.reembolso);
  const casasLixeira = state.casas.filter((c) => c.status === "lixeira");
  const casasReembolso = state.casas.filter((c) => c.status === "ativa" && c.reembolso === "pendente");
  const casasReembolsoHist = state.casas.filter((c) => c.reembolso === "concluido");

  // Plataformas GLOBAIS (calendário) — para o seletor de Rede
  const { data: plataformasRede = [] } = trpc.plataformas.list.useQuery();
  const [filtroTag, setFiltroTag] = useState<string>(""); // filtro por tag principal da casa ("" = todas)

  // ── Memória de jogos por REDE (VOY, EK...) ──
  const getNomeInicial = (nome: string) => (nome || "").trim().split(/\s+/)[0].toUpperCase();
  const redeDaCasa = (casaId: string) => {
    const c = state.casas.find((x) => x.id === casaId);
    return ((c?.redeNome || "").trim().toUpperCase()) || getNomeInicial(c?.nome || "");
  };
  const jogosUltimaVezRede = (rede?: string): string => {
    const key = (rede || "").trim().toUpperCase();
    if (!key) return "";
    const lista = state.relatorios
      .filter((r: any) => r.status === "finalizado" && r.jogos && redeDaCasa(r.casaId) === key)
      .sort((a: any, b: any) => new Date(b.finalizadoEm || b.criadoEm).getTime() - new Date(a.finalizadoEm || a.criadoEm).getTime());
    return lista[0]?.jogos || "";
  };

  // ── Agrupamento das casas ativas pela TAG principal (FP, OKOK, MANGA...) ──
  const tagsAtivas = (() => {
    const map = new Map<string, number>();
    casasAtivas.forEach((c) => { const t = getNomeInicial(c.nome); if (t) map.set(t, (map.get(t) || 0) + 1); });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  })();
  const casasAtivasFiltradas = filtroTag ? casasAtivas.filter((c) => getNomeInicial(c.nome) === filtroTag) : casasAtivas;

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!validations.isValidText(formData.nome, 1, 100)) {
      newErrors.nome = "Nome é obrigatório e deve ter até 100 caracteres";
    }

    if (formData.metaRecarga !== null && !metaRecargaValida(formData.metaRecarga)) {
      newErrors.metaRecarga = "Informe uma meta de recarga maior que zero, com até duas casas decimais.";
    }
    if (formData.metaRecarga !== null && formData.salarioRecarga.trim() && !salarioRecargaValido(formData.salarioRecarga)) {
      newErrors.salarioRecarga = "Informe um salário sem sinal e com até duas casas decimais.";
    }
    if (formData.metaRecarga === null && formData.meta && !validations.isValidCurrency(formData.meta)) {
      newErrors.meta = "Meta deve ser um valor monetário válido";
    }

    if (formData.metaRecarga === null && formData.media && !validations.isValidCurrency(formData.media)) {
      newErrors.media = "Média deve ser um valor monetário válido";
    }

    if (formData.linkCasa && !validations.isValidUrl(formData.linkCasa)) {
      newErrors.linkCasa = "Link da Casa deve ser uma URL válida";
    }

    if (formData.linkContaFilha && !validations.isValidUrl(formData.linkContaFilha)) {
      newErrors.linkContaFilha = "Link da Conta-Filha deve ser uma URL válida";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleAddForm = () => {
    animarGrade();
    const newId = String(++sequenciaForm.current);
    setFormDataList(prev => [...prev, {
      id: newId,
      ...CASA_FORM_VAZIO,
    }]);
  };

  const handleRemoveForm = (id: string) => {
    animarGrade();
    setFormDataList(prev => prev.filter(f => f.id !== id));
  };

  const handleFormChange = (id: string, field: string, value: any) => {
    setFormDataList(prev => prev.map(f =>
      f.id === id ? { ...f, [field]: value } : f
    ));
    setErrorsMultiple({ ...errorsMultiple, [id]: { ...errorsMultiple[id], [field]: "" } });
  };

  const validateFormMultiple = (form: typeof CASA_FORM_VAZIO): Record<string, string> => {
    const newErrors: Record<string, string> = {};

    if (!validations.isValidText(form.nome, 1, 100)) {
      newErrors.nome = "Nome é obrigatório";
    }

    if (form.metaRecarga !== null && !metaRecargaValida(form.metaRecarga)) {
      newErrors.metaRecarga = "Informe uma meta de recarga maior que zero, com até duas casas decimais.";
    }
    if (form.metaRecarga !== null && form.salarioRecarga.trim() && !salarioRecargaValido(form.salarioRecarga)) {
      newErrors.salarioRecarga = "Informe um salário sem sinal e com até duas casas decimais.";
    }
    if (form.metaRecarga === null && form.meta && !validations.isValidCurrency(form.meta)) {
      newErrors.meta = "Meta inválida";
    }

    if (form.metaRecarga === null && form.media && !validations.isValidCurrency(form.media)) {
      newErrors.media = "Média inválida";
    }

    if (form.linkCasa && !validations.isValidUrl(form.linkCasa)) {
      newErrors.linkCasa = "URL inválida";
    }

    if (form.linkContaFilha && !validations.isValidUrl(form.linkContaFilha)) {
      newErrors.linkContaFilha = "URL inválida";
    }

    return newErrors;
  };

  const handleSubmitMultiple = async (e: React.FormEvent) => {
    e.preventDefault();

    // Proteção contra clique duplo / envio duplicado
    if (isSaving || !formDataList.length) return;

    const newErrors: Record<string, Record<string, string>> = {};
    let hasErrors = false;

    for (const form of formDataList) {
      const formErrors = validateFormMultiple(form);
      if (Object.keys(formErrors).length > 0) {
        newErrors[form.id] = formErrors;
        hasErrors = true;
      }
    }

    if (hasErrors) {
      setErrorsMultiple(newErrors);
      toast.error("Por favor, corrija os erros nos formulários");
      return;
    }

    setIsSaving(true);
    try {
      const falharam: typeof formDataList = [];
      for (const form of formDataList) {
        const salvou = await addCasa({
          nome: form.nome,
          login: form.login,
          senha: form.senha,
          redeNome: form.redeNome,
          meta: form.metaRecarga === null ? form.meta : 0,
          media: form.metaRecarga === null ? form.media : 0,
          metaRecarga: form.metaRecarga,
          salarioRecarga: lerSalario(form),
          prazo: form.prazo,
          linkCasa: form.linkCasa,
          linkContaFilha: form.linkContaFilha,
          status: "ativa",
        });
        if (!salvou) falharam.push(form);
      }
      setFormDataList(falharam);
      const salvas = formDataList.length - falharam.length;
      if (salvas) toast.success(`${salvas} casa(s) adicionada(s) com sucesso!`);
      if (falharam.length) toast.error("Não foi possível salvar as casas que ficaram no formulário.");
      else setShowModal(false);
    } catch (error) {
      toast.error("Erro ao adicionar casas");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || isSaving) return;

    if (!validateForm()) {
      toast.error("Por favor, corrija os erros no formulário");
      return;
    }

    setIsSaving(true);
    try {
      const { meta, media, ...dados } = formData;
      const salvou = await updateCasa(editingId, {
        ...dados, salarioRecarga: lerSalario(formData), redeNome: editRede.nome,
        ...(dados.metaRecarga === null ? { meta, media } : {}),
      });
      if (!salvou) {
        toast.error("Erro ao salvar casa");
        return;
      }
      toast.success("Casa atualizada com sucesso!");
      setFormData(CASA_FORM_VAZIO);
      setEditingId(null);
      setErrors({});
      setShowModal(false); // fecha o modal após salvar (evita o "Adicionar Casas" vazio)
    } catch (error) {
      toast.error("Erro ao salvar casa");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (casa: CasaData) => {
    setErrors({});
    setFormData({
      nome: casa.nome,
      login: casa.login,
      senha: casa.senha,
      meta: casa.meta,
      media: casa.media,
      metaRecarga: casa.metaRecarga ?? null,
      salarioRecarga: String(casa.salarioRecarga ?? "").replace(".", ","),
      prazo: casa.prazo,
      linkCasa: casa.linkCasa,
      linkContaFilha: casa.linkContaFilha,
    });
    setEditRede({ nome: casa.redeNome || "", dia: "", diasPrazo: 0 });
    setEditingId(casa.id);
    setShowModal(true);
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copiado!`);
  };

  const colors = [
    "bg-blue-500/10 border-blue-500/20 text-blue-400 hover:border-blue-500/50",
    "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:border-emerald-500/50",
    "bg-purple-500/10 border-purple-500/20 text-purple-400 hover:border-purple-500/50",
    "bg-pink-500/10 border-pink-500/20 text-pink-400 hover:border-pink-500/50",
    "bg-amber-500/10 border-amber-500/20 text-amber-400 hover:border-amber-500/50",
    "bg-indigo-500/10 border-indigo-500/20 text-indigo-400 hover:border-indigo-500/50",
    "bg-rose-500/10 border-rose-500/20 text-rose-400 hover:border-rose-500/50",
    "bg-cyan-500/10 border-cyan-500/20 text-cyan-400 hover:border-cyan-500/50",
    "bg-orange-500/10 border-orange-500/20 text-orange-400 hover:border-orange-500/50",
  ];

  return (
    <div className="cp-metas space-y-6">
      {/* Abas de Navegação */}
      <div className="metas-abas flex gap-1 p-1 rounded-xl border border-white/10 w-fit"
        style={{ background: "rgba(255,255,255,0.03)" }}
      >
        {[
          { id: "ativa", label: `Casas Ativas (${casasAtivas.length})` },
          { id: "reembolso", label: `💸 Reembolso (${casasReembolso.length})` },
          { id: "reembolso-hist", label: `Hist. Reembolso (${casasReembolsoHist.length})` },
          { id: "lixeira", label: `Lixeira (${casasLixeira.length})` },
        ].map((tab) => (
          <button key={tab.id} aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id as any)}
            className="px-5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap"
            style={activeTab === tab.id ? {
              background: "linear-gradient(135deg, #d4a017, #f59e0b)",
              color: "#050b18",
            } : { color: "rgba(255,255,255,0.4)" }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "ativa" && (
        <>
          {/* Botões do Topo */}
          <div className="metas-acoes flex flex-col sm:flex-row items-center gap-4">
            <button
              onClick={() => {
                setEditingId(null);
                setFormData(CASA_FORM_VAZIO);
                setErrors({});
                setErrorsMultiple({});
                setFormDataList([{
                  id: String(++sequenciaForm.current),
                  ...CASA_FORM_VAZIO,
                }]);
                setShowModal(true);
              }}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold w-full sm:w-auto justify-center text-[#050b18] transition-all hover:scale-[1.02]"
              style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
            >
              <Plus size={20} />
              Adicionar Nova Casa
            </button>

            {casasAtivas.length > 0 && (
              <div className="flex items-center gap-4 bg-card border border-border p-2 px-4 rounded-lg w-full sm:w-auto h-full min-h-[48px]">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                    checked={selectedCasas.length === casasAtivas.length && casasAtivas.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedCasas(casasAtivas.map(c => c.id));
                      } else {
                        setSelectedCasas([]);
                      }
                    }}
                  />
                  <span className="text-sm font-medium text-foreground">Selecionar Todas</span>
                </label>

                {selectedCasas.length > 0 && (
                  <button
                    onClick={() => setConfirmDialog({ isOpen: true, type: "deleteSelected", casaId: null })}
                    className="flex items-center gap-1.5 px-3 py-1 bg-red-500/10 text-red-600 hover:bg-red-500/20 rounded-md text-sm font-bold transition-colors ml-auto sm:ml-0"
                  >
                    <Trash2 size={16} /> Apagar Selecionadas ({selectedCasas.length})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Filtro por TAG principal (FP, OKOK, MANGA...) — só organiza a visualização */}
          {tagsAtivas.length > 1 && (
            <div className="metas-filtros rounded-2xl p-3 border border-white/8 mb-4" style={{ background: "rgba(255,255,255,0.03)" }}>
              <p className="text-[10px] font-black uppercase tracking-widest text-white/35 mb-2">Filtrar por tag</p>
              <div className="flex flex-wrap gap-2">
                <button
                  aria-pressed={filtroTag === ""}
                  onClick={() => setFiltroTag("")}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                  style={filtroTag === "" ? { background: "linear-gradient(135deg, #d4a017, #f59e0b)", color: "#050b18" } : { background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.55)", border: "1px solid rgba(255,255,255,0.1)" }}
                >Todas ({casasAtivas.length})</button>
                {tagsAtivas.map(([tag, qtd]) => (
                  <button
                    key={tag}
                    aria-pressed={filtroTag === tag}
                    onClick={() => setFiltroTag(tag)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                    style={filtroTag === tag ? { background: "linear-gradient(135deg, #d4a017, #f59e0b)", color: "#050b18" } : { background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.55)", border: "1px solid rgba(255,255,255,0.1)" }}
                  >{tag} ({qtd})</button>
                ))}
              </div>
            </div>
          )}

          {/* Grid de Casas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {casasAtivasFiltradas.map((casa, index) => (
              <div
                key={casa.id}
                className={`metas-card ${colors[index % colors.length]} rounded-2xl p-4 border-2 cursor-pointer transition-all duration-300 min-h-[280px] flex flex-col backdrop-blur-sm hover:-translate-y-1 hover:shadow-2xl ${selectedCasas.includes(casa.id) ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}
                style={{ boxShadow: "0 6px 24px rgba(0,0,0,0.28)" }}
              >
                <div className="flex justify-between items-start mb-3">
                  <div className="flex-1 flex gap-3 items-start">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${casa.nome}`}
                      className="w-4 h-4 mt-1 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer shrink-0"
                      checked={selectedCasas.includes(casa.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCasas([...selectedCasas, casa.id]);
                        } else {
                          setSelectedCasas(selectedCasas.filter(id => id !== casa.id));
                        }
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm md:text-base text-foreground truncate">{casa.nome}</h3>
                        {state.relatorios.some((r) => r.casaId === casa.id && r.status === "finalizado") && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0"
                            style={{
                              background: "rgba(74,222,128,0.15)",
                              color: "#4ade80",
                              border: "1px solid rgba(74,222,128,0.35)",
                              boxShadow: "0 0 10px rgba(74,222,128,0.15)",
                            }}
                          >
                            ✓ Finalizado
                          </span>
                        )}
                      </div>
                      {casa.prazo && <p className="text-xs text-muted-foreground">Prazo: {formatarDia(casa.prazo) || casa.prazo}</p>}
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirmDialog({ isOpen: true, type: "delete", casaId: casa.id })}
                    aria-label={`Excluir ${casa.nome}`}
                    className="text-red-500 hover:text-red-700 transition-colors ml-2"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                {casa.login && (
                  <div className="mb-2 text-xs flex items-center justify-between bg-background/50 p-2 rounded">
                    <div>
                      <p className="text-muted-foreground text-xs">Login</p>
                      <p className="font-mono text-foreground font-semibold">{casa.login}</p>
                    </div>
                    <button
                      onClick={() => handleCopy(casa.login, `login-${casa.id}`)}
                      className="text-primary hover:text-primary/70 transition-colors"
                      title="Copiar login"
                    >
                      {copiedField === `login-${casa.id}` ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                )}

                {casa.senha && (
                  <div className="mb-2 text-xs flex items-center justify-between bg-background/50 p-2 rounded">
                    <div>
                      <p className="text-muted-foreground text-xs">Senha</p>
                      <p className="font-mono text-foreground font-semibold">{showPassword[casa.id] ? casa.senha : '\u2022'.repeat(casa.senha.length)}</p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setShowPassword({ ...showPassword, [casa.id]: !showPassword[casa.id] })}
                        className="text-primary hover:text-primary/70 transition-colors"
                        title={showPassword[casa.id] ? "Ocultar" : "Mostrar"}
                      >
                        {showPassword[casa.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                      <button
                        onClick={() => handleCopy(casa.senha, `senha-${casa.id}`)}
                        className="text-primary hover:text-primary/70 transition-colors"
                        title="Copiar senha"
                      >
                        {copiedField === `senha-${casa.id}` ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                )}

                {casa.linkContaFilha && (
                  <div className="mb-2 text-xs flex items-start justify-between bg-background/50 p-2 rounded gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-muted-foreground text-xs">Link ID</p>
                      <p className="font-mono text-foreground font-semibold text-xs break-all">{casa.linkContaFilha}</p>
                    </div>
                    <button
                      onClick={() => handleCopy(casa.linkContaFilha, `link-${casa.id}`)}
                      className="text-primary hover:text-primary/70 transition-colors"
                      title="Copiar link"
                    >
                      {copiedField === `link-${casa.id}` ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                )}

                {casa.metaRecarga != null ? (
                  <div className="metas-valores mb-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-center">
                    <p className="mb-0.5 text-[8px] font-black uppercase tracking-[0.15em] text-emerald-400/80">Meta - Recarga</p>
                    <p className="text-sm font-black leading-none text-foreground">{moedaRecarga.format(casa.metaRecarga)}</p>
                    {casa.salarioRecarga != null && <p className="mt-1.5 text-xs text-emerald-300">Salário: {moedaRecarga.format(casa.salarioRecarga)}</p>}
                  </div>
                ) : (casa.meta > 0 || casa.media > 0) && (
                  <div className="metas-valores mb-2 flex gap-2">
                    {casa.meta > 0 && (
                      <div className="flex-1 rounded-xl px-3 py-2 text-center"
                        style={{ background: "rgba(212,160,23,0.12)", border: "1px solid rgba(212,160,23,0.28)" }}
                      >
                        <p className="text-[8px] font-black uppercase tracking-[0.15em] text-[#d4a017]/80 mb-0.5">{visualPrime ? "Meta CPA" : "Meta"}</p>
                        <p className="text-sm font-black text-foreground leading-none">{casa.meta}</p>
                      </div>
                    )}
                    {casa.media > 0 && (
                      <div className="flex-1 rounded-xl px-3 py-2 text-center"
                        style={{ background: "rgba(74,222,128,0.10)", border: "1px solid rgba(74,222,128,0.24)" }}
                      >
                        <p className="text-[8px] font-black uppercase tracking-[0.15em] text-emerald-400/80 mb-0.5">Média</p>
                        <p className="text-sm font-black text-foreground leading-none">{casa.media}</p>
                      </div>
                    )}
                  </div>
                )}

                <div className="metas-rodape flex gap-2 mt-auto pt-3">
                  <button
                    onClick={() => handleEdit(casa)}
                    className="flex-1 px-3 py-2.5 bg-primary/15 text-primary rounded-xl text-xs font-bold hover:bg-primary/30 hover:scale-[1.02] transition-all border border-primary/20"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => { updateCasa(casa.id, { reembolso: "pendente" }); toast.success("Movido pra Reembolso 💸"); }}
                    title="Mover para Reembolso"
                    className="px-3 py-2.5 rounded-xl text-xs font-bold border transition-all hover:scale-[1.02]"
                    style={{ background: "rgba(251,146,60,0.12)", color: "#fb923c", borderColor: "rgba(251,146,60,0.35)" }}
                  >
                    💸
                  </button>
                  <button
                    onClick={() => setConfirmDialog({ isOpen: true, type: "finalize", casaId: casa.id })}
                    className="flex-1 px-3 py-2.5 rounded-xl text-xs font-bold text-[#050b18] hover:scale-[1.02] transition-all"
                    style={{ background: "linear-gradient(135deg, #4ade80, #22c55e)", boxShadow: "0 4px 14px rgba(34,197,94,0.3)" }}
                  >
                    Finalizar
                  </button>
                </div>
              </div>
            ))}
          </div>

          {casasAtivas.length === 0 && (
            <div className="bg-card backdrop-blur-sm border border-border/50 shadow-lg rounded-xl p-8 text-center mt-6">
              <p className="text-muted-foreground text-lg">Nenhuma casa adicionada. Clique em "Adicionar Nova Casa" para começar.</p>
            </div>
          )}
        </>
      )}

      {activeTab === "reembolso" && (
        <div className="space-y-4">
          <div className="rounded-2xl p-4 border border-orange-400/20" style={{ background: "rgba(251,146,60,0.06)" }}>
            <p className="text-[10px] font-black uppercase tracking-widest text-orange-300/60">Reembolsos pendentes</p>
            <p className="text-2xl font-black text-orange-300">{casasReembolso.length} casa(s)</p>
          </div>
          {casasReembolso.length === 0 ? (
            <div className="bg-card border border-border/50 rounded-2xl p-8 text-center">
              <p className="text-muted-foreground">Nenhuma casa em reembolso. Mova uma casa pelo botão 💸.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {casasReembolso.map((casa) => (
                <div key={casa.id} className="rounded-2xl p-4 border border-orange-400/25 flex flex-col" style={{ background: "rgba(251,146,60,0.05)" }}>
                  <p className="text-[10px] font-black uppercase tracking-wider text-orange-300/70">💸 Reembolso pendente</p>
                  <h4 className="text-lg font-black text-white mt-1 truncate">{casa.nome}</h4>
                  {casa.login && <p className="text-xs text-white/40 mt-0.5 truncate">Login: {casa.login}</p>}
                  {casa.meta > 0 && <p className="text-xs text-white/40 mt-0.5">Meta: {casa.meta}</p>}
                  <div className="flex gap-2 mt-4">
                    <button onClick={() => { updateCasa(casa.id, { reembolso: null }); toast.success("Voltou pra ativo ↩️"); }}
                      className="flex-1 px-3 py-2 rounded-xl text-xs font-bold border border-white/12 text-white/70 hover:bg-white/5 transition-colors"
                    >↩️ Voltar</button>
                    <button onClick={() => { updateCasa(casa.id, { reembolso: "concluido", reembolsadoEm: new Date().toISOString() }); toast.success("Reembolso concluído! ✅"); }}
                      className="flex-1 px-3 py-2 rounded-xl text-xs font-black text-[#050b18] transition-all hover:scale-[1.02]"
                      style={{ background: "linear-gradient(135deg, #4ade80, #22c55e)" }}
                    >✅ Concluir</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "reembolso-hist" && (
        <div className="space-y-4">
          {casasReembolsoHist.length === 0 ? (
            <div className="bg-card border border-border/50 rounded-2xl p-8 text-center">
              <p className="text-muted-foreground">Nenhum reembolso concluído ainda.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {casasReembolsoHist
                .slice()
                .sort((a, b) => new Date(b.reembolsadoEm || 0).getTime() - new Date(a.reembolsadoEm || 0).getTime())
                .map((casa) => (
                <div key={casa.id} className="rounded-2xl p-4 border border-emerald-400/20 flex flex-col" style={{ background: "rgba(74,222,128,0.05)" }}>
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-300/70">✅ Reembolso concluído</p>
                  <h4 className="text-lg font-black text-white mt-1 truncate">{casa.nome}</h4>
                  {casa.reembolsadoEm && <p className="text-xs text-white/40 mt-0.5">em {new Date(casa.reembolsadoEm).toLocaleDateString("pt-BR")}</p>}
                  <button onClick={() => { updateCasa(casa.id, { reembolso: null, reembolsadoEm: null }); toast.success("Reaberto ↩️"); }}
                    className="mt-4 px-3 py-2 rounded-xl text-xs font-bold border border-white/12 text-white/70 hover:bg-white/5 transition-colors"
                  >↩️ Reabrir (voltar pra ativo)</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "lixeira" && (
        <>
          {casasLixeira.length > 0 && (
            <button
              onClick={() => setConfirmDialog({ isOpen: true, type: "finalize", casaId: null })}
              className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors text-sm"
            >
              Esvaziar Lixeira
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {casasLixeira.map((casa, index) => (
              <div
                key={casa.id}
                className={`metas-card ${colors[index % colors.length]} rounded-lg p-4 border-2 opacity-60`}
              >
                <div className="flex justify-between items-start mb-3">
                  <div className="flex-1">
                    <h3 className="font-bold text-sm md:text-base text-foreground truncate">{casa.nome}</h3>
                  </div>
                  <button
                    onClick={() => restaurarCasa(casa.id)}
                    className="text-green-500 hover:text-green-700 transition-colors ml-2 text-xs"
                  >
                    Restaurar
                  </button>
                </div>
              </div>
            ))}
          </div>

          {casasLixeira.length === 0 && (
            <div className="text-center py-12">
              <p className="text-muted-foreground">Lixeira vazia</p>
            </div>
          )}
        </>
      )}

      {/* Modal Pop-up */}
      {showModal && createPortal(
        <div className="metas-modal operacoes-legiveis fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4"
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-cadastro-casas"
            className={`prime-forms-entry relative flex max-h-[90dvh] w-full min-w-0 flex-col overflow-hidden rounded-2xl shadow-2xl ${duasColunas ? "max-w-2xl lg:max-w-5xl" : "max-w-2xl"}`}
            style={{
              background: "linear-gradient(145deg, #070e20, #0f1e45)",
              border: "1px solid rgba(212,160,23,0.25)",
              boxShadow: "0 30px 80px rgba(0,0,0,0.5)",
            }}
          >
            <div className="absolute top-0 left-0 w-full h-[1px]"
              style={{ background: "linear-gradient(to right, transparent, rgba(212,160,23,0.6), transparent)" }}
            />
            <div className="shrink-0 rounded-t-2xl p-4 flex justify-between items-center border-b border-white/8"
              style={{ background: "rgba(7,14,32,0.95)", backdropFilter: "blur(12px)" }}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[#050b18]"
                  style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
                >
                  <Plus size={16} />
                </div>
                <div className="min-w-0">
                  <h2 id="titulo-cadastro-casas" className="text-lg font-black text-white">
                    {editingId ? "Editar Casa" : "Adicionar Casas"}
                  </h2>
                  {!editingId && <p aria-live="polite" className="text-xs text-slate-300">
                    {formDataList.length === 1 ? "1 casa no cadastro" : `${formDataList.length} casas no cadastro`}
                  </p>}
                </div>
                {editingId && <BotaoRecarga ativa={formData.metaRecarga !== null}
                  onToggle={() => setFormData(prev => ({ ...prev, metaRecarga: prev.metaRecarga === null ? 0 : null }))} />}
              </div>
              <button
                type="button"
                aria-label="Fechar cadastro"
                disabled={isSaving}
                onClick={() => { setShowModal(false); setFormDataList([]); setEditingId(null); }}
                className="grid size-10 shrink-0 place-items-center rounded-lg text-slate-300 hover:bg-white/10 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={editingId ? handleSubmit : handleSubmitMultiple} className="flex min-h-0 flex-col">
              <div className="min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5">
              {editingId ? (
                // Formulário de edição única — mesmo visual da criação (com rótulos)
                <div className="metas-edicao rounded-xl p-4 border border-white/10 space-y-3" style={{ background: "rgba(255,255,255,0.03)" }}>
                  {/* Nome da Casa */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Nome da Casa *</label>
                    <input
                      type="text"
                      placeholder="Ex: Casa 1, VOY, W1"
                      value={formData.nome}
                      onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                      className={`w-full px-3 py-2.5 border rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] ${
                        errors.nome ? "border-red-500" : "border-white/15"
                      }`}
                      required
                    />
                    {errors.nome && <p className="text-red-400 text-xs mt-1">{errors.nome}</p>}
                  </div>

                  {/* Rede (calendário) */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Rede (calendário)</label>
                    <RedesDropdown
                      plataformas={plataformasRede}
                      value={editRede.nome ? { nome: editRede.nome, dia: editRede.dia, diasPrazo: editRede.diasPrazo } : null}
                      onSelect={(dia, diasPrazo, nome) => {
                        setEditRede({ nome, dia, diasPrazo });
                        const prazo = calcularPrazo(dia, diasPrazo);
                        setFormData((f) => ({ ...f, prazo }));
                      }}
                    />
                    {(() => { const jg = jogosUltimaVezRede(editRede.nome); return jg ? (
                      <div className="mt-2 rounded-lg px-3 py-2 border border-emerald-500/20" style={{ background: "rgba(74,222,128,0.06)" }}>
                        <p className="text-[9px] font-black uppercase tracking-wider text-emerald-400/70 mb-1">🎰 Jogos da última {editRede.nome}</p>
                        <p className="text-[11px] font-semibold text-emerald-200/80">{jg}</p>
                      </div>
                    ) : null; })()}
                    {editRede.nome && <div className="mt-2"><AvisoRede rede={editRede.nome} /></div>}
                  </div>

                  {/* Login | Senha */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Login da Casa</label>
                      <input
                        type="text"
                        placeholder="Login da casa"
                        value={formData.login}
                        name="login-casa-edit"
                        autoComplete="off"
                        data-lpignore="true"
                        onChange={(e) => setFormData({ ...formData, login: e.target.value })}
                        className="w-full px-3 py-2.5 border border-white/15 rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Senha da Casa</label>
                      <div className="relative">
                        <input
                          type={showPassword["single"] ? "text" : "password"}
                          placeholder="Senha da casa"
                          value={formData.senha}
                          name="senha-casa-edit"
                          autoComplete="new-password"
                          data-lpignore="true"
                          onChange={(e) => setFormData({ ...formData, senha: e.target.value })}
                          className="w-full px-3 py-2.5 border border-white/15 rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] pr-8"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword({ ...showPassword, single: !showPassword["single"] })}
                          aria-label="Mostrar ou ocultar senha"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60"
                        >
                          {showPassword["single"] ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <CamposMetaCasa meta={formData.meta} media={formData.media} metaRecarga={formData.metaRecarga}
                    salarioRecarga={formData.salarioRecarga} erroRecarga={errors.metaRecarga} erroSalario={errors.salarioRecarga}
                    onSalarioChange={salarioRecarga => { setFormData(prev => ({ ...prev, salarioRecarga })); setErrors(prev => ({ ...prev, salarioRecarga: "" })); }}
                    onChange={(campo, valor) => setFormData(prev => ({ ...prev, [campo]: valor }))} />

                  {/* Prazo */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Prazo</label>
                    <input
                      type="text"
                      placeholder="AAAA-MM-DD"
                      value={formData.prazo}
                      onChange={(e) => setFormData({ ...formData, prazo: e.target.value })}
                      className="w-full px-3 py-2.5 border border-white/15 rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017]"
                    />
                  </div>

                  {/* Link da Casa */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Link da Casa</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={formData.linkCasa}
                      onChange={(e) => setFormData({ ...formData, linkCasa: e.target.value })}
                      className={`w-full px-3 py-2.5 border rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] ${
                        errors.linkCasa ? "border-red-500" : "border-white/15"
                      }`}
                    />
                    {errors.linkCasa && <p className="text-red-400 text-xs mt-1">{errors.linkCasa}</p>}
                  </div>

                  {/* Link da Conta-Filha */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Link da Conta-Filha</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={formData.linkContaFilha}
                      onChange={(e) => setFormData({ ...formData, linkContaFilha: e.target.value })}
                      className={`w-full px-3 py-2.5 border rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] ${
                        errors.linkContaFilha ? "border-red-500" : "border-white/15"
                      }`}
                    />
                    {errors.linkContaFilha && <p className="text-red-400 text-xs mt-1">{errors.linkContaFilha}</p>}
                  </div>
                </div>
              ) : (
                // Múltiplos formulários (elegante)
                <div ref={gradeCasas} aria-label="Formulários de novas casas" className={`grid min-w-0 items-start gap-3 ${duasColunas ? "lg:grid-cols-2" : ""}`}>
                  {formDataList.map((form, index) => (
                    <div key={form.id} data-flip-id={form.id} role="group" aria-label={`Nova Casa ${index + 1}`}
                      className={`min-w-0 rounded-xl p-3 sm:p-4 border space-y-3 ${form.metaRecarga !== null ? "border-emerald-400/30" : "border-white/12"} ${duasColunas ? "lg:[grid-column:var(--coluna-casa)] lg:[grid-row:var(--linha-casa)]" : ""}`}
                      style={{
                        background: "rgba(255,255,255,0.03)",
                        "--coluna-casa": Math.floor(index % 4 / 2) + 1,
                        "--linha-casa": Math.floor(index / 4) * 2 + index % 2 + 1,
                      } as CSSProperties}
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black text-[#050b18]"
                            style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
                          >
                            {index + 1}
                          </div>
                          <h4 className="font-bold text-sm text-foreground">{visualPrime && form.metaRecarga === null ? "Casa CPA" : "Nova Casa"}</h4>
                          <BotaoRecarga ativa={form.metaRecarga !== null}
                            onToggle={() => handleFormChange(form.id, "metaRecarga", form.metaRecarga === null ? 0 : null)} />
                        </div>
                        <button type="button" aria-label={`Remover casa ${index + 1}`} onClick={() => handleRemoveForm(form.id)}
                          className="grid min-h-11 min-w-8 shrink-0 place-items-center text-red-400/60 hover:text-red-400 transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      {/* 1. Nome da Casa | Rede */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Nome da Casa *</label>
                          <input
                            type="text"
                            placeholder="Ex: Casa 1, VOY, W1"
                            value={form.nome}
                            onChange={(e) => handleFormChange(form.id, "nome", e.target.value)}
                            className={`w-full px-3 py-2.5 border rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] ${
                              errorsMultiple[form.id]?.nome ? "border-red-500" : "border-white/15"
                            }`}
                            required
                          />
                          {errorsMultiple[form.id]?.nome && <p className="text-red-400 text-xs mt-1">{errorsMultiple[form.id].nome}</p>}
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Rede (calendário)</label>
                          <RedesDropdown
                            plataformas={plataformasRede}
                            value={form.redeNome ? { nome: form.redeNome, dia: form.redeDia || "", diasPrazo: form.redeDiasPrazo || 0 } : null}
                            onSelect={(dia, diasPrazo, nome) => {
                              const prazo = calcularPrazo(dia, diasPrazo);
                              setFormDataList((prev) => prev.map((f) =>
                                f.id === form.id ? { ...f, redeNome: nome, redeDia: dia, redeDiasPrazo: diasPrazo, prazo } : f
                              ));
                            }}
                          />
                        </div>
                      </div>

                      {/* Prazo calculado da rede */}
                      {form.prazo && (
                        <div className="rounded-lg px-3 py-2 border border-[#d4a017]/20 flex items-center gap-2"
                          style={{ background: "rgba(212,160,23,0.06)" }}
                        >
                          <Clock size={13} className="text-[#d4a017] shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#d4a017]/60">Prazo: </span>
                            <span className="text-xs font-black text-[#d4a017]">
                              {new Date(form.prazo + "T00:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}
                            </span>
                            <span className="text-[10px] text-white/40 ml-2">{calcCountdown(form.prazo)}</span>
                          </div>
                        </div>
                      )}

                      {/* Lembrete: jogos usados na última vez nesta rede */}
                      {(() => { const jg = jogosUltimaVezRede(form.redeNome); return jg ? (
                        <div className="rounded-lg px-3 py-2 border border-emerald-500/20" style={{ background: "rgba(74,222,128,0.06)" }}>
                          <p className="text-[9px] font-black uppercase tracking-wider text-emerald-400/70 mb-1">🎰 Jogos da última {form.redeNome}</p>
                          <p className="text-[11px] font-semibold text-emerald-200/80">{jg}</p>
                        </div>
                      ) : null; })()}

                      {/* Aviso compartilhado da rede */}
                      {form.redeNome && <AvisoRede rede={form.redeNome} />}

                      {/* 2. Login da Casa | Senha da Casa */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Login da Casa</label>
                          <input type="text" placeholder="Login da casa" value={form.login}
                            name={`login-casa-${form.id}`}
                            autoComplete="off"
                            data-lpignore="true"
                            onChange={(e) => handleFormChange(form.id, "login", e.target.value)}
                            className="w-full px-3 py-2.5 border border-white/15 rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Senha da Casa</label>
                          <div className="relative">
                            <input
                              type={showPassword[form.id] ? "text" : "password"}
                              placeholder="Senha da casa" value={form.senha}
                              name={`senha-casa-${form.id}`}
                              autoComplete="new-password"
                              data-lpignore="true"
                              onChange={(e) => handleFormChange(form.id, "senha", e.target.value)}
                              className="w-full px-3 py-2.5 border border-white/15 rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] pr-8"
                            />
                            <button type="button"
                              onClick={() => setShowPassword({ ...showPassword, [form.id]: !showPassword[form.id] })}
                              aria-label="Mostrar ou ocultar senha"
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60"
                            >
                              {showPassword[form.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <CamposMetaCasa meta={form.meta} media={form.media} metaRecarga={form.metaRecarga}
                        salarioRecarga={form.salarioRecarga} erroRecarga={errorsMultiple[form.id]?.metaRecarga}
                        erroSalario={errorsMultiple[form.id]?.salarioRecarga}
                        onSalarioChange={valor => handleFormChange(form.id, "salarioRecarga", valor)}
                        onChange={(campo, valor) => handleFormChange(form.id, campo, valor)} />

                      {/* 4. Link da Conta-Filha */}
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">Link da Conta-Filha</label>
                        <input type="url" placeholder="https://..." value={form.linkContaFilha}
                          onChange={(e) => handleFormChange(form.id, "linkContaFilha", e.target.value)}
                          className={`w-full px-3 py-2.5 border rounded-lg text-sm bg-transparent text-foreground focus:outline-none focus:ring-1 focus:ring-[#d4a017] ${
                            errorsMultiple[form.id]?.linkContaFilha ? "border-red-500" : "border-white/15"
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              </div>
              <div className="metas-salvar flex shrink-0 flex-wrap gap-2 border-t border-white/10 p-3 sm:p-5">
                {!editingId && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleAddForm}
                    className="min-h-11 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 font-semibold text-sm text-white hover:bg-white/10 transition-colors"
                  >
                    + Adicionar Outro
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setShowModal(false);
                    setFormDataList([]);
                    setEditingId(null);
                  }}
                  className="min-h-11 flex-1 rounded-lg px-3 py-2 font-medium text-sm text-slate-300 hover:bg-white/5 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving || (!editingId && !formDataList.length)}
                  className="min-h-11 flex-1 rounded-lg bg-[#d4a017] px-3 py-2 text-sm font-bold text-[#050b18] hover:bg-[#e9b430] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving ? "Salvando..." : editingId ? "Salvar" : `Salvar ${formDataList.length} Casa${formDataList.length !== 1 ? "s" : ""}`}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.type === "delete" ? "Deletar Casa" : confirmDialog.type === "deleteSelected" ? "Deletar Selecionadas" : confirmDialog.type === "finalize" ? "Finalizar Casa" : "Esvaziar Lixeira"}
        description={confirmDialog.type === "delete" ? "Tem certeza que deseja deletar esta casa? Ela irá para a lixeira." : confirmDialog.type === "deleteSelected" ? `Tem certeza que deseja mover as ${selectedCasas.length} casas selecionadas para a lixeira?` : confirmDialog.type === "finalize" ? "Tem certeza que deseja finalizar esta casa? Ela será movida para Casas Finalizadas." : "Tem certeza que deseja esvaziar a lixeira? Esta ação não pode ser desfeita."}
        onConfirm={() => {
          if (confirmDialog.type === "delete" && confirmDialog.casaId) {
            deleteCasa(confirmDialog.casaId);
            toast.success("Casa movida para lixeira");
          } else if (confirmDialog.type === "deleteSelected") {
            selectedCasas.forEach(id => deleteCasa(id));
            toast.success(`${selectedCasas.length} casas movidas para lixeira`);
            setSelectedCasas([]);
          } else if (confirmDialog.type === "finalize" && confirmDialog.casaId) {
            finalizarCasa(confirmDialog.casaId);
            toast.success("Casa finalizada com sucesso!");
          } else if (confirmDialog.type === null) {
            esvaziarLixeiraCasas();
            toast.success("Lixeira esvaziada");
          }
          setConfirmDialog({ isOpen: false, type: null, casaId: null });
        }}
        onCancel={() => setConfirmDialog({ isOpen: false, type: null, casaId: null })}
      />
    </div>
  );
}
