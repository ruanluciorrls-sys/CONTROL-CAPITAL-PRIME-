import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { AmbientControl, PrimeAtmosphere, PrimeEmblem } from "@/components/PrimeAtmosphere";
import { usePrimeAmbient } from "@/hooks/usePrimeAmbient";

export default function Login() {
  const ambient = usePrimeAmbient();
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
            <p className="login-subtitle">CONTROL</p>
          </div>
        </div>

        <p className="login-desc">Acesse sua conta para continuar</p>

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

        <div className="prime-login-ambient">
          <AmbientControl {...ambient} />
        </div>

        <p className="login-footer">
          Capital Prime Control © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
