import { useCompraCakto } from "@/contexts/AppContext";
import { emPrevia } from "@/previa/modo";
import { useLayoutEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { PrimeAtmosphere, PrimeEmblem } from "@/components/PrimeAtmosphere";
import { ArrowLeft, ArrowUpRight, Eye, EyeOff, MessageCircle } from "lucide-react";
import "./Entrada.css";

function Compra() {
  const {oferta}=useCompraCakto();
  const {checkout,convite}=oferta.data ?? {};
  const seguro=(u?:string|null)=>!!u && /^https:\/\/[^/\s]/i.test(u);
  return <div className="cp-plano">
    {seguro(checkout) ? <>
      <div className="cp-plano-topo"><span>Plano mensal</span><span className="cp-desconto">−20% no 1º mês</span></div>
      <div className="cp-preco"><strong>R$ 24,99</strong><span>hoje · depois R$ 30,99/mês</span></div>
      <a className="cp-assinar" href={checkout!} target="_blank" rel="noopener noreferrer">Assinar agora <ArrowUpRight size={17}/></a>
      <details><summary>Desconto, taxas e acesso</summary>
        <div>O cupom PRIME20 já está aplicado. São R$ 24,00 no primeiro mês e R$ 30,00 nas renovações. Os totais acima já incluem a taxa de R$ 0,99 da Cakto por cobrança. Após o pagamento, a equipe libera o acesso pelo e-mail da compra.</div>
      </details>
    </> : <span role="status">{oferta.isLoading ? "Consultando plano…" : "Assinatura indisponível no momento. Fale com o suporte."}</span>}
    {seguro(convite) && <a href={convite!} target="_blank" rel="noopener noreferrer">Ser afiliado</a>}
  </div>;
}

function Recuperar({email,token,voltar}: {email:string;token:string;voltar:(aviso?:string)=>void}) {
  const pedir=trpc.auth.pedirSenha.useMutation({retry:false,gcTime:0});
  const redefinir=trpc.auth.novaSenha.useMutation({retry:false,gcTime:0});
  const [erro,alertar]=useState("");
  const [enviou,confirmar]=useState(false);
  const esperando=pedir.isPending||redefinir.isPending;
  async function enviar(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(esperando)return;
    const form=new FormData(e.currentTarget);
    alertar("");
    try{
      if(!token){
        await pedir.mutateAsync({email:String(form.get("email")).trim()});
        confirmar(true);
        return;
      }
      const senha=String(form.get("senha"));
      if(senha.trim().length===0 || senha.length<10 || new TextEncoder().encode(senha).length>72)return alertar("Use ao menos 10 caracteres e no máximo 72 bytes.");
      if(senha!==form.get("repetir"))return alertar("As senhas não coincidem.");
      await redefinir.mutateAsync({codigo:token,senha});
      voltar("Senha atualizada! Entre com a nova senha.");
    }catch{
      alertar(!token ? "O envio por e-mail está indisponível no momento. Fale com o suporte pelo WhatsApp." : "Link inválido, vencido ou já usado. Peça um novo link.");
    }
  }
  return <>
    <h2 className="cp-recovery-title">{token?"Crie uma nova senha":enviou?"Confira seu e-mail":"Recuperar senha"}</h2>
    {enviou?<div role="status" className="cp-instrucao">Se esse e-mail estiver cadastrado e a conta estiver habilitada, você receberá um link de uso único válido por 20 minutos. Confira também o spam.</div>:
      <form className="login-form" onSubmit={enviar} aria-busy={esperando}>
        {!token?<><div className="cp-instrucao">Informe o e-mail que você usa para entrar no painel. Vamos enviar um link para trocar sua senha.</div>
          <label className="login-field"><span className="login-label">E-mail cadastrado</span>
            <input name="email" required type="email" maxLength={320} defaultValue={email} placeholder="seu@email.com" autoComplete="email" className="login-input" />
          </label></>:<>
          <div className="cp-instrucao">Use pelo menos 10 caracteres. Sua conta e seu plano continuam os mesmos.</div>
          <label className="login-field"><span className="login-label">Nova senha</span>
            <input name="senha" required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="login-input" />
          </label>
          <label className="login-field"><span className="login-label">Confirmar nova senha</span>
            <input name="repetir" required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="login-input" />
          </label>
        </>}
        {erro && <div className="login-error" role="alert">{erro}</div>}
        <button className="login-btn" type="submit" disabled={esperando}>{esperando?"Aguarde…":token?"Salvar nova senha":"Enviar link por e-mail"}</button>
      </form>}
    <button type="button" className="cp-voltar" disabled={esperando} onClick={()=>voltar()}><ArrowLeft size={15}/> Voltar para o login</button>
  </>;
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
  const [recuperar,setRecuperar]=useState(false);
  const [tokenSenha,setTokenSenha]=useState("");
  const [mostrar,ver]=useState(false);
  const [codigo, setCodigo] = useState("");
  const [aviso, setAviso] = useState("");

  useLayoutEffect(() => {
    const { hash, pathname, search } = window.location;
    if (hash.startsWith("#redefinir=")) {
      window.history.replaceState(window.history.state, "", pathname + search);
      const match = /^#redefinir=([A-Za-z0-9_-]{43})$/.exec(hash);
      if (match && !emPrevia) {setTokenSenha(match[1]);setRecuperar(true);}
      else setAviso("Link inválido. Solicite um novo link de recuperação.");
      return;
    }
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
    loginMutation.mutate({ email: email.trim().toLowerCase(), password });
  };

  return (
    <div className="login-page cp-entrada">
      <PrimeAtmosphere forceMotion />

      <div className="login-card">
        {/* Logo / Brand */}
        <div className="login-brand">
          <PrimeEmblem giro="calmo" />
          <div>
            <h1 className="login-title">CAPITAL PRIME</h1>
            <p className="login-subtitle">Painel de controle</p>
          </div>
        </div>

        {recuperar ? <Recuperar email={email} token={tokenSenha} voltar={msg=>{
          setRecuperar(false); setTokenSenha(""); setAviso(msg ?? ""); setPassword(""); ver(false); setError("");
        }} /> : codigo ? (
          <Ativacao codigo={codigo} concluir={concluir} />
        ) : (
          <>
            <p className="login-desc" role={aviso ? "status" : undefined}>{aviso || "Acesse sua conta"}</p>

            <form onSubmit={handleSubmit} className="login-form" aria-busy={loading}>
              <div className="login-field">
                <label htmlFor="login-email" className="login-label">E-mail</label>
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
                <div className="cp-senha-topo">
                  <label htmlFor="login-password" className="login-label">Senha</label>
                  {!emPrevia && <button type="button" className="cp-esqueci" onClick={()=>{setRecuperar(true);ver(false);setPassword("");}}>Esqueci minha senha</button>}
                </div>
                <div className="cp-senha-input">
                <input
                  id="login-password"
                  type={mostrar ? "text" : "password"}
                  className="login-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
                <button type="button" className="cp-ver" aria-label={mostrar?"Ocultar senha":"Mostrar senha"} onClick={()=>ver(!mostrar)}>{mostrar?<EyeOff size={18}/>:<Eye size={18}/>}</button>
                </div>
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
            {!emPrevia && <Compra />}
          </>
        )}

        <a className="cp-ajuda" href="https://wa.me/5521985720912?text=Ol%C3%A1%21%20Preciso%20de%20ajuda%20com%20o%20acesso%20ao%20Capital%20Prime." target="_blank" rel="noopener noreferrer" aria-label="Falar com o suporte no WhatsApp, (21) 98572-0912">
          <MessageCircle size={19}/><span>Falar com o suporte</span><ArrowUpRight size={15}/>
        </a>
        <p className="login-footer">
          Capital Prime © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
