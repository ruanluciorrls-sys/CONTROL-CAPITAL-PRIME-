import PainelMensal, { LinkDivulgacao } from "@/components/PainelMensal";
import { somarMeses } from "@shared/prazos";
import AfiliadosAdmin from "@/components/AfiliadosAdmin";
import CaktoAdmin from "@/components/CaktoAdmin";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useVisibilidadeOperadores } from "@/contexts/AppContext";
import { toast } from "sonner";
import { Shield, Plus, Key, UserCheck, UserX, Crown, Clock, XCircle, CheckCircle, Users, X, Trash2, Search } from "lucide-react";

type SubscriptionStatus = "active" | "inactive" | "trial";

const inputClass = "w-full px-4 py-2.5 rounded-xl bg-transparent border border-white/15 text-white text-sm focus:outline-none focus:ring-1 focus:ring-[#d4a017] placeholder:text-white/20";
const selectClass = "w-full px-4 py-2.5 rounded-xl bg-[#0a1428] border border-white/15 text-white text-sm focus:outline-none focus:ring-1 focus:ring-[#d4a017]";

const SUB_CONFIG: Record<SubscriptionStatus, { label: string; color: string; bg: string }> = {
  active:   { label: "Ativo",   color: "#4ade80", bg: "rgba(74,222,128,0.1)"  },
  trial:    { label: "Teste",   color: "#f59e0b", bg: "rgba(245,158,11,0.1)"  },
  inactive: { label: "Inativo", color: "#f87171", bg: "rgba(248,113,113,0.1)" },
};

/* ──────────────────────── MODAL BASE ──────────────────────── */
function Modal({ title, icon, onClose, children }: {
  title: string; icon: React.ReactNode; onClose: () => void; children: React.ReactNode;
}) {
  const [mouseDownOnBackdrop, setMouseDownOnBackdrop] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          setMouseDownOnBackdrop(true);
        }
      }}
      onMouseUp={(e) => {
        if (e.target === e.currentTarget && mouseDownOnBackdrop) {
          onClose();
        }
        setMouseDownOnBackdrop(false);
      }}
    >
      <div className="max-h-[92dvh] overflow-y-auto rounded-2xl p-6 max-w-md w-full space-y-5 relative"
        style={{
          background: "linear-gradient(145deg, #070e20, #0f1e45)",
          border: "1px solid rgba(212,160,23,0.25)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 left-0 w-full h-[1px]"
          style={{ background: "linear-gradient(to right, transparent, rgba(212,160,23,0.5), transparent)" }}
        />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[#050b18]"
              style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
            >
              {icon}
            </div>
            <h3 className="text-sm font-black text-white/90">{title}</h3>
          </div>
          <button aria-label="Fechar" onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white/30 hover:text-white/60 hover:bg-white/8 transition-colors"
          >
            <X size={14} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ──────────────────────── CRIAR USUÁRIO ──────────────────────── */
type Meses = 1 | 2 | 3;
const dataBR = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

function fimDoDia(dia: string) {
  const data = new Date(dia + "T23:59:59.999-03:00");
  return Number.isFinite(+data) && diaLocal(data) === dia ? data : null;
}

function PlanoManual({ meses, dia, selecionar, escolherDia }: {
  meses: Meses | null; dia: string; selecionar: (n: Meses) => void; escolherDia: (dia: string) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-bold text-white">Plano manual</legend>
      <div className="grid grid-cols-3 gap-2">
        {([1, 2, 3] as const).map(n => (
          <button key={n} type="button" aria-pressed={meses === n} onClick={() => selecionar(n)}
            className={`rounded-xl border py-2.5 text-sm font-bold focus-visible:ring-2 focus-visible:ring-white ${meses === n ? "border-amber-300 bg-amber-400 text-black" : "border-white/20 bg-white/5 text-white/80"}`}>
            {meses === n && <span aria-hidden="true">✓ </span>}{n} {n === 1 ? "mês" : "meses"}
          </button>
        ))}
      </div>
      <label className="block text-xs text-white/75">Ou escolha o último dia de acesso (Brasília)
        <input type="date" className={inputClass + " mt-1 [color-scheme:dark]"} min={diaLocal(new Date())}
          required={!meses} value={dia} onChange={e => escolherDia(e.target.value)} />
      </label>
    </fieldset>
  );
}

function CreateUserModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [role, setRole] = useState<"user" | "admin">("user");
  const [meses, setMeses] = useState<Meses | null>(1);
  const [dia, setDia] = useState("");
  const prazo = meses ? somarMeses(new Date(), meses) : fimDoDia(dia);
  const createUser = trpc.admin.users.create.useMutation({
    onSuccess: () => { onSuccess(); onClose(); toast.success("Usuário criado."); },
  });

  return (
    <Modal title="Novo usuário" icon={<Plus size={16} />} onClose={onClose}>
      <form className="space-y-4 text-sm text-white/80" onSubmit={e => {
        e.preventDefault();
        if (createUser.isPending) return;
        const dados = new FormData(e.currentTarget);
        const name = String(dados.get("name")).trim();
        const email = String(dados.get("email")).trim();
        const password = String(dados.get("password"));
        if (!name) return toast.error("Informe o nome completo.");
        if (role === "admin") return createUser.mutate({ name, email, password, role });
        if (!prazo || +prazo <= Date.now()) return toast.error("Escolha uma validade futura.");
        createUser.mutate({ name, email, password, role, ...(meses ? { meses } : { subscriptionExpiresAt: prazo.toISOString() }) });
      }}>
        <label className="block">Nome completo
          <input required name="name" autoComplete="name" className={inputClass + " mt-1"} />
        </label>
        <label className="block">E-mail
          <input required type="email" name="email" autoComplete="email" className={inputClass + " mt-1"} />
        </label>
        <label className="block">Senha (mínimo de 6 caracteres)
          <input required type="password" minLength={6} name="password" autoComplete="new-password" className={inputClass + " mt-1"} />
        </label>
        <label className="block">Perfil
          <select className={selectClass + " mt-1"} value={role} onChange={e => setRole(e.target.value === "admin" ? "admin" : "user")}>
            <option value="user">Usuário</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
        {role === "user" && <div className="rounded-xl border border-[#d4a017]/25 bg-[#d4a017]/5 p-3">
          <PlanoManual meses={meses} dia={dia} selecionar={n => { setMeses(n); setDia(""); }} escolherDia={valor => { setMeses(null); setDia(valor); }} />
          {prazo && <p className="mt-2 text-xs text-[#f3d078]">{meses ? (meses === 1 ? "1 mês selecionado" : meses + " meses selecionados") + " · " : ""}Vencimento{meses ? " previsto" : ""}: {dataBR.format(prazo)} (Brasília)</p>}
        </div>}
        {createUser.error && <p role="alert" className="text-red-300">{createUser.error.message}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-white/15 py-3">Cancelar</button>
          <button disabled={createUser.isPending} className="flex-1 rounded-xl bg-gradient-to-r from-[#d4a017] to-[#f59e0b] py-3 font-bold text-[#050b18] disabled:opacity-50">
            {createUser.isPending ? "Criando..." : "Criar usuário"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ExcluirModal({ userId, email, onClose, onSuccess }: {
  userId: number; email: string; onClose: () => void; onSuccess: () => void;
}) {
  const [confirmacao, setConfirmacao] = useState("");
  const excluir = trpc.admin.users.excluir.useMutation({
    onSuccess: () => { onSuccess(); onClose(); toast.success("Acesso removido. Histórico preservado."); },
  });
  const confirmado = !!email && confirmacao.trim() === email;
  return (
    <Modal title="Excluir usuário" icon={<Trash2 size={16} />} onClose={onClose}>
      <div className="space-y-4 text-sm text-white/80">
        <p>Excluir retira o acesso e libera o e-mail para um novo cadastro. A nova conta começa sem os dados e o histórico da anterior. <strong className="text-amber-300">Ela não cancela a assinatura nem as cobranças na Cakto.</strong></p>
        <label className="block">Para confirmar, digite o e-mail <strong className="block break-all text-white">{email}</strong>
          <input type="email" autoComplete="off" className={inputClass + " mt-2"} value={confirmacao} onChange={e => setConfirmacao(e.target.value)} />
        </label>
        {excluir.error && <p role="alert" className="text-red-300">{excluir.error.message}</p>}
        <div className="flex gap-2">
          <button className="flex-1 rounded-xl border border-white/15 py-3" onClick={onClose}>Cancelar</button>
          <button disabled={!confirmado || excluir.isPending} onClick={() => excluir.mutate({ userId, email })}
            className="flex-1 rounded-xl bg-red-600 py-3 font-bold text-white disabled:opacity-40">
            {excluir.isPending ? "Excluindo..." : "Confirmar exclusão"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ userId, userName, onClose }: { userId: number; userName: string; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const resetPwd = trpc.admin.users.resetPassword.useMutation({
    onSuccess: () => setSuccess(true),
    onError: (e) => setError(e.message),
  });

  const handleSubmit = () => {
    if (password.length < 6) return setError("Senha mínima de 6 caracteres");
    if (password !== confirm) return setError("Senhas não coincidem");
    setError("");
    resetPwd.mutate({ userId, newPassword: password });
  };

  return (
    <Modal title={`Resetar Senha — ${userName}`} icon={<Key size={16} />} onClose={onClose}>
      {success ? (
        <div className="flex flex-col items-center gap-4 py-4">
          <CheckCircle size={36} className="text-emerald-400" />
          <p className="text-white/70 text-sm">Senha alterada com sucesso!</p>
          <button onClick={onClose}
            className="px-6 py-2.5 rounded-xl font-bold text-sm text-[#050b18]"
            style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
          >Fechar</button>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {[
              { label: "Nova senha", val: password, set: setPassword },
              { label: "Confirmar senha", val: confirm, set: setConfirm },
            ].map(({ label, val, set }) => (
              <div key={label}>
                <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-1">{label}</label>
                <input type="password" placeholder="••••••••" className={inputClass} value={val} onChange={(e) => set(e.target.value)} />
              </div>
            ))}
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose}
              className="flex-1 py-2.5 rounded-xl font-medium text-sm text-white/40 border border-white/12 hover:bg-white/5 transition-colors"
            >Cancelar</button>
            <button onClick={handleSubmit} disabled={resetPwd.isPending}
              className="flex-1 py-2.5 rounded-xl font-bold text-sm text-[#050b18] disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
            >
              {resetPwd.isPending ? "Salvando..." : "Salvar Senha"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ──────────────────────── ASSINATURA ──────────────────────── */
function diaLocal(d:Date) {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
}
function SubscriptionModal({ userId, userName, currentStatus, atual, automatica, onClose, onSuccess }: {
  atual: Date|null; automatica:boolean;
  userId: number; userName: string; currentStatus: SubscriptionStatus;
  onClose: () => void; onSuccess: () => void;
}) {
  const [status, setStatus] = useState<SubscriptionStatus>(currentStatus);
  const [meses, setMeses] = useState<Meses | null>(null);
  const [expiresAt, setExpiresAt] = useState(atual ? diaLocal(atual) : "");
  const estender = currentStatus === "active" && atual !== null && +atual > Date.now();
  const base = estender ? atual : new Date();
  const prazo = meses ? somarMeses(base, meses) : atual && expiresAt === diaLocal(atual) ? atual : fimDoDia(expiresAt);
  const vencido = !automatica && status === "active" && (!prazo || +prazo <= Date.now());
  const updateSub = trpc.admin.users.updateSubscription.useMutation({
    onSuccess: () => { onSuccess(); onClose(); },
  });

  return (
    <Modal title={`Assinatura — ${userName}`} icon={<Crown size={16} />} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-white/40 block mb-2">Status</label>
          <div className="grid grid-cols-3 gap-2">
            {(["active", "trial", "inactive"] as SubscriptionStatus[]).map((s) => (
              <button key={s} onClick={() => { setStatus(s); if(s!=="active")setMeses(null); }}
                className="py-2 rounded-xl text-xs font-bold transition-all"
                style={status === s ? {
                  background: SUB_CONFIG[s].bg,
                  color: SUB_CONFIG[s].color,
                  border: `1px solid ${SUB_CONFIG[s].color}40`,
                  boxShadow: `0 0 12px ${SUB_CONFIG[s].color}20`,
                } : {
                  background: "rgba(255,255,255,0.04)",
                  color: "rgba(255,255,255,0.3)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                {SUB_CONFIG[s].label}
              </button>
            ))}
          </div>
        </div>
        <div>
          {automatica ? (
            <p className="text-sm text-white/75">Renovação automática pela Cakto. O pagamento define o prazo.</p>
          ) : (
            <PlanoManual meses={meses} dia={meses ? "" : expiresAt}
              selecionar={n => { setStatus("active"); setMeses(n); }}
              escolherDia={dia => { setMeses(null); setExpiresAt(dia); if (dia) setStatus("active"); }} />
          )}
          {prazo && <p className="mt-2 text-xs text-[#f3d078]">
            {meses && (estender ? "Extensão a partir de " : "Ativação a partir de ") + dataBR.format(base) + " · "}
            Vence em {dataBR.format(prazo)} (Brasília)
          </p>}
          {vencido && <p role="alert" className="mt-2 text-sm text-red-300">Escolha uma validade futura para ativar.</p>}
            {updateSub.isError && <p role="alert" className="mt-2 text-sm text-red-300">{updateSub.error.message}</p>}
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <button onClick={onClose}
          className="flex-1 py-2.5 rounded-xl font-medium text-sm text-white/40 border border-white/12 hover:bg-white/5 transition-colors"
        >Cancelar</button>
        <button
          onClick={() => updateSub.mutate({
            userId, subscriptionStatus: status,
            ...(automatica ? {} : meses ? { meses } : { subscriptionExpiresAt: prazo?.toISOString() }),
          })}
          disabled={updateSub.isPending || vencido}
          className="flex-1 py-2.5 rounded-xl font-bold text-sm text-[#050b18] disabled:opacity-50"
          style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
        >
          {updateSub.isPending ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </Modal>
  );
}

/* ──────────────────────── PAINEL PRINCIPAL ──────────────────────── */
const situacoes = [
  { label: "Ativo", icon: CheckCircle, color: "#4ade80" },
  { label: "Vencido", icon: Clock, color: "#fbbf24" },
  { label: "Bloqueado", icon: UserX, color: "#fb7185" },
  { label: "Inativo", icon: XCircle, color: "#b3bfd2" },
] as const;

function situacao(u: {
  isActive: number; role: string; subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: Date | string | null; loginMethod: string | null;
}, agora: number) {
  if (!u.isActive) return "Bloqueado";
  if (u.role === "admin") return "Ativo";
  if (u.subscriptionExpiresAt && +new Date(u.subscriptionExpiresAt) <= agora) return "Vencido";
  if (u.subscriptionStatus === "inactive" || (u.loginMethod === "cakto" &&
    (u.subscriptionStatus !== "active" || !u.subscriptionExpiresAt))) return "Inativo";
  return "Ativo";
}

function normalizar(valor: string) {
  return valor.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export default function AdminPanel() {
  const { user } = useAuth();
  const canUseAdmin = user?.isPrimaryAdmin ?? user?.role === "admin";
  const afiliadosUtils = trpc.useUtils();
  const usersQuery = trpc.admin.users.list.useQuery(undefined, { enabled: canUseAdmin });
  function atualizarUsuarios() {
    void usersQuery.refetch();
    void afiliadosUtils.afiliados.admin.invalidate();
  }
  const toggleActive = trpc.admin.users.toggleActive.useMutation({
    onSuccess: atualizarUsuarios,
    onError: error => toast.error(error.message),
  });
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("");
  const [excluirId, setExcluirId] = useState<number | null>(null);
  const visibilidade = useVisibilidadeOperadores();

  const [showCreate, setShowCreate] = useState(false);
  const [resetUser, setResetUser] = useState<{ id: number; name: string } | null>(null);
  const [subUser, setSubUser] = useState<{ id: number; name: string; status: SubscriptionStatus; atual:Date|null; automatica:boolean } | null>(null);

  if (!user || !canUseAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <Shield size={48} className="text-white/20" />
        <h2 className="text-lg font-black text-white/40">Acesso restrito</h2>
        <p className="text-xs text-white/20">Apenas o administrador principal pode acessar esta página.</p>
      </div>
    );
  }

  const users = usersQuery.data ?? [];

  const agora = Date.now();
  const termo = normalizar(busca);
  const registros = users.map(u => ({ u, status: situacao(u, agora) }));
  const filtrados = registros.filter(({ u, status }) =>
    (!filtro || status === filtro) && normalizar([u.name, u.email, u.id].join(" ")).includes(termo)
  );
  const alvo = users.find(u => u.id === excluirId && u.role === "user" && u.id !== user.id);
  const stats = [
    { label: "Todos", value: users.length, icon: Users, color: "#f3d078" },
    ...situacoes.map(item => ({ ...item, value: registros.filter(r => r.status === item.label).length })),
  ];

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-[#050b18]"
            style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
          >
            <Shield size={20} />
          </div>
          <div>
            <h1 className="text-xl font-black text-white/90">Painel de Administração</h1>
            <p className="text-[10px] text-white/30 uppercase tracking-widest">Gerencie usuários e assinaturas do Capital Prime Control</p>
          </div>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm text-[#050b18] transition-all hover:scale-[1.02]"
          style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
        >
          <Plus size={16} /> Novo Usuário
        </button>
      </div>

      {user.isPrimaryAdmin && <section aria-label="Visibilidade do painel" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d4a017]/25 bg-[#0c1524] p-4 text-white">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-bold"><Users size={18} className="text-[#f3d078]" aria-hidden="true" /> Operadores</h2>
          <p id="ajuda-visual-operadores" className="mt-1 text-sm text-white/70">Mostra ou oculta o menu e o resumo do Dashboard, sem alterar metas, vínculos ou o acesso dos operadores.</p>
        </div>
        <label className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-3 text-sm font-semibold">
          <input type="checkbox" className="size-4 accent-[#d4a017]" checked={user.operadoresVisiveis !== false}
            aria-describedby="ajuda-visual-operadores" disabled={visibilidade.isPending} onChange={async e => {
              const visivel = e.target.checked;
              try {
                await visibilidade.mutateAsync({ visivel });
                toast.success(visivel ? "Operadores visível no painel." : "Operadores oculto no painel.");
              } catch { toast.error("Não foi possível salvar a preferência. Tente novamente."); }
            }} />
          Mostrar Operadores
        </label>
      </section>}

      {user.isPrimaryAdmin && <><LinkDivulgacao /><PainelMensal /><AfiliadosAdmin /><CaktoAdmin /></>}

      <section aria-label="Usuários cadastrados" className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {stats.map(({ label, value, color, icon: Icon }) => {
            const valor = label === "Todos" ? "" : label;
            return (
              <button key={label} aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}
                className="rounded-xl border bg-[#0c1524] p-3 text-left transition hover:bg-white/10 first:col-span-2 sm:first:col-span-1"
                style={{ borderColor: filtro === valor ? color : "#ffffff18" }}>
                <span className="flex items-center justify-between text-xs font-semibold text-white/80">
                  {label}<Icon size={16} color={color} />
                </span>
                <span className="mt-1 block text-2xl font-black tabular-nums" style={{ color }}>{value}</span>
              </button>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#070e20] to-[#0c1524]">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 p-4">
            <div className="mr-auto">
              <h2 className="text-base font-bold text-white">Usuários cadastrados</h2>
              <p aria-live="polite" className="text-xs text-white/65">{filtrados.length} de {users.length} · Datas em horário de Brasília</p>
            </div>
            <label className="relative w-full sm:max-w-xs">
              <Search size={16} className="absolute left-3 top-3 text-white/60" />
              <input type="search" aria-label="Buscar por nome, e-mail ou ID" placeholder="Buscar por nome, e-mail ou ID"
                className={inputClass + " pl-10 placeholder:text-white/50"} value={busca} onChange={e => setBusca(e.target.value)} />
            </label>
            {(filtro || busca) && <button className="text-xs text-[#f3d078]" onClick={() => { setBusca(""); setFiltro(""); }}>Limpar filtros</button>}
          </div>
          {usersQuery.isLoading ? <p className="p-8 text-center text-white/70">Carregando usuários...</p>
            : usersQuery.isError ? <p role="alert" className="p-8 text-center text-red-300">Erro ao carregar usuários. <button onClick={atualizarUsuarios} className="underline">Tentar novamente</button></p>
            : !filtrados.length ? <p className="p-8 text-center text-white/70">{users.length ? "Nenhum usuário corresponde à busca e aos filtros." : "Nenhum usuário cadastrado."}</p>
            : <ul className="divide-y divide-white/10">
              {filtrados.map(({ u, status }) => {
                const cor = situacoes.find(item => item.label === status)!.color;
                const admin = u.role === "admin";
                const automatica = u.loginMethod === "cakto";
                const nome = u.name || u.email || "Usuário #" + u.id;
                const proprio = u.id === user.id;
                const acao = "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-40";
                return (
                  <li key={u.id} className="grid items-center gap-4 p-4 text-sm text-white/85 hover:bg-white/[0.02] lg:grid-cols-[minmax(0,1fr)_10rem_17rem]">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#d4a017]/10 font-black text-[#f3d078]">
                        {nome[0].toUpperCase()}
                      </span>
                      <div className="min-w-0 break-words">
                        <p className="font-bold text-white">{nome}</p>
                        <p className="text-xs text-white/70">{u.email}</p>
                        <p className="mt-1 text-xs text-white/60">#{u.id} · {admin ? "Administrador" : "Usuário"}{proprio && " (você)"}</p>
                      </div>
                    </div>
                    <div>
                      <span className="inline-flex rounded-lg px-2.5 py-1 text-xs font-bold" style={{ color: cor, background: cor + "18" }}>{status}</span>
                      {!admin && <p className="mt-1 text-xs text-white/70">
                        {automatica ? "Cakto · Automático" : "Manual"} · {SUB_CONFIG[u.subscriptionStatus].label}
                      </p>}
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs tabular-nums">
                      <dt className="text-white/60">Cadastro</dt><dd>{dataBR.format(new Date(u.createdAt))}</dd>
                      <dt className="text-white/60">Vencimento</dt>
                      <dd>{admin ? "Não se aplica" : u.subscriptionExpiresAt ? dataBR.format(new Date(u.subscriptionExpiresAt)) : "Sem data"}</dd>
                    </dl>
                    <div className="flex flex-wrap gap-2 lg:col-span-3 lg:justify-end">
                      <button className={acao + " text-[#f3d078]"} onClick={() => setSubUser({
                        id: u.id, name: nome, status: u.subscriptionStatus,
                        atual: u.subscriptionExpiresAt ? new Date(u.subscriptionExpiresAt) : null, automatica,
                      })}><Crown size={14} /> Assinatura</button>
                      <button className={acao} onClick={() => setResetUser({ id: u.id, name: nome })}><Key size={14} /> Redefinir senha</button>
                      <button className={acao} disabled={proprio || toggleActive.isPending}
                        onClick={() => toggleActive.mutate({ userId: u.id, isActive: !u.isActive })}>
                        {u.isActive ? <><UserX size={14} /> Bloquear</> : <><UserCheck size={14} /> Desbloquear</>}
                      </button>
                      {u.role === "user" && !proprio && <button className={acao + " text-red-300"} disabled={!u.email}
                        title={!u.email ? "Sem e-mail para confirmação" : undefined} onClick={() => setExcluirId(u.id)}>
                        <Trash2 size={14} /> Excluir
                      </button>}
                    </div>
                  </li>
                );
              })}
            </ul>}
        </div>
      </section>

      {alvo?.email && <ExcluirModal key={alvo.id} userId={alvo.id} email={alvo.email} onClose={() => setExcluirId(null)} onSuccess={atualizarUsuarios} />}
      {showCreate && <CreateUserModal onClose={() => setShowCreate(false)} onSuccess={atualizarUsuarios} />}
      {resetUser && <ResetPasswordModal userId={resetUser.id} userName={resetUser.name} onClose={() => setResetUser(null)} />}
      {subUser && (
        <SubscriptionModal
          userId={subUser.id} userName={subUser.name} currentStatus={subUser.status} atual={subUser.atual} automatica={subUser.automatica}
          onClose={() => setSubUser(null)} onSuccess={atualizarUsuarios}
        />
      )}
    </div>
  );
}
