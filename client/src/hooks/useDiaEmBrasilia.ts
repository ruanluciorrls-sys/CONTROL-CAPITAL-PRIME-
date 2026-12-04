import { useEffect, useState } from "react";
import { diaEmBrasilia } from "@shared/meta-faturamento";

export function useDiaEmBrasilia() {
  const [dia, setDia] = useState(() => diaEmBrasilia());
  useEffect(() => {
    const atualizar = () => setDia(diaEmBrasilia());
    const relogio = window.setInterval(atualizar, 1000);
    window.addEventListener("focus", atualizar);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener("focus", atualizar);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, []);
  return dia;
}
