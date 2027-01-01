import { useCompraCakto } from "@/contexts/AppContext";
import { emPrevia } from "@/previa/modo";
import { useLayoutEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { AmbientControl, PrimeAtmosphere, PrimeEmblem } from "@/components/PrimeAtmosphere";
import { usePrimeAmbient } from "@/hooks/usePrimeAmbient";

function LinksCompra() {
  const { oferta } = useCompraCakto();
  const { checkout, convite } = oferta?.data ?? {};
  const links = [
    { titulo: "Assinar · R$ 24,99 hoje e R$ 30,99/mês depois", url: checkout },
    { titulo: "Ser afiliado", url: convite },
  ].filter(({ url }) => url && /^https:\/\/[^/\s]/i.test(url));

  if (!links.length) return <p className="mt-3 text-center text-xs leading-relaxed text-white/75">Novo plano mensal · R$ 24,00 na primeira ativação (20% de desconto). Depois, R$ 30,00 por mês. Vendas ainda não liberadas.</p>;
  return (
    <nav aria-label="Cakto" className="mt-2 flex flex-wrap justify-center gap-x-5 text-sm text-[#efcf8a]">
      <p className="w-full text-center text-xs leading-relaxed text-white/80">PRIME20: 20% só na primeira mensalidade. R$ 24,00 na entrada e R$ 30,00 nas renovações, mais R$ 0,99 de taxa da Cakto por cobrança, já incluída nos totais abaixo. Após o pagamento, a equipe libera o acesso pelo e-mail da compra.</p>
      {links.map(({ titulo, url }) => (
        <a key={titulo} href={url ?? undefined} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center hover:underline">
          {titulo}
        </a>
      ))}
    </nav>
  );
}

function Ativacao({ codigo, concluir }: { codigo: string; concluir: () => void }) {
  const { ativar } = useCompraCakto();
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    const dados = new FormData(event.currentTarget);
    const nome = String(dados.get("nome") ?? "").trim();
    const senha = String(dados.get("senha") ?? "");
    if (nome.length < 2 || nome.length > 100) {
      return setErro("Informe um nome de 2 a 100 caracteres.");
    }
    if (senha.length < 10 || new TextEncoder().encode(senha).length > 72 || !senha.trim()) {
      return setErro("Use uma senha de pelo menos 10 caracteres e no máximo 72 bytes.");
    }
    if (senha !== dados.get("confirmacao")) {
      return setErro("As senhas não coincidem.");
    }

    setErro("");
    setEnviando(true);
    try {
      await ativar.mutateAsync({ codigo, senha, nome });
      concluir();
    } catch {
      setErro("Não foi possível ativar a conta. Confira se o link ainda é válido e tente novamente.");
      setEnviando(false);
    }
  }

  return (
    <>
      <p className="login-desc">Defina seu nome e sua senha para ativar a conta.</p>
      <form className="login-form" onSubmit={enviar} aria-busy={enviando}>
        <div className="login-field">
          <label className="login-label" htmlFor="ativar-nome">Nome</label>
          <input className="login-input" style={{ fontSize: 16 }} id="ativar-nome" name="nome"
            autoComplete="name" minLength={2} maxLength={100} required disabled={enviando} />
        </div>
        <div className="login-field">
          <label className="login-label" htmlFor="ativar-senha">Nova senha</label>
          <input className="login-input" style={{ fontSize: 16 }} id="ativar-senha" name="senha"
            type="password" autoComplete="new-password" minLength={10} required disabled={enviando}
            aria-describedby="senha-dica" />
          <small className="text-white/70" id="senha-dica">
            Use pelo menos 10 caracteres e no máximo 72 bytes. Acentos e emojis podem ocupar mais de um byte.
          </small>
        </div>
        <div className="login-field">
          <label className="login-label" htmlFor="ativar-confirmacao">Confirmar senha</label>
          <input className="login-input" style={{ fontSize: 16 }} id="ativar-confirmacao" name="confirmacao"
            type="password" autoComplete="new-password" minLength={10} required disabled={enviando} />
        </div>
        {erro && <div role="alert" className="login-error">{erro}</div>}
        <button type="submit" className="login-btn" disabled={enviando}>
          {enviando ? "Ativando..." : "Ativar conta"}
        </button>
      </form>
    </>
  );
}

export default function Login() {
  const ambient = usePrimeAmbient();
  const [codigo, setCodigo] = useState("");
  const [aviso, setAviso] = useState("");

  useLayoutEffect(() => {
    const { hash, pathname, search } = window.location;
    if (!hash.startsWith("#ativar=")) return;
    window.history.replaceState(window.history.state, "", pathname + search);
    if (emPrevia) return;
    const token = /^#ativar=([A-Za-z0-9_-]{43})$/.exec(hash);
    if (token) setCodigo(token[1]);
    else setAviso("Link de ativação inválido. Abra o link completo recebido após a compra.");
  }, []);

  function concluir() {
    setCodigo("");
    setAviso("Conta ativada! Entre com o e-mail da compra e a senha que você criou.");
  }
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: () => {
      window.location.href = "/";
    },
    onError: (err) => {
      setError(err.message);
      setLoading(false);
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    loginMutation.mutate({ email, password });
  };

  return (
    <div className="login-page">
      <PrimeAtmosphere paused={ambient.paused} forceMotion={ambient.forceMotion} />

      <div className="login-card">
        {/* Logo / Brand */}
        <div className="login-brand">
          <PrimeEmblem />
          <div>
            <h1 className="login-title">CAPITAL PRIME</h1>
            <p className="login-subtitle">Painel de controle</p>
          </div>
        </div>

        {codigo ? (
          <Ativacao codigo={codigo} concluir={concluir} />
        ) : (
          <>
            <p className="login-desc" role={aviso ? "status" : undefined}>{aviso || "Acesse sua conta para continuar"}</p>

            <form onSubmit={handleSubmit} className="login-form" aria-busy={loading}>
              <div className="login-field">
                <label htmlFor="login-email" className="login-label">Email</label>
                <input
                  id="login-email"
                  type="email"
                  className="login-input"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              <div className="login-field">
                <label htmlFor="login-password" className="login-label">Senha</label>
                <input
                  id="login-password"
                  type="password"
                  className="login-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>

              {error && (
                <div className="login-error" role="alert">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                  {error}
                </div>
              )}

              <button
                id="login-submit"
                type="submit"
                className="login-btn"
                disabled={loading}
              >
                {loading ? (
                  <span className="login-btn-loading">
                    <span className="login-spinner" />
                    Entrando...
                  </span>
                ) : (
                  "Entrar"
                )}
              </button>
            </form>
            {!emPrevia && <LinksCompra />}
          </>
        )}

        <div className="prime-login-ambient">
          <AmbientControl {...ambient} />
        </div>

        <p className="login-footer">
          Capital Prime © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
