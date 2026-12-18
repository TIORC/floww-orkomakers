import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { FRASES_CARREGAMENTO } from "@/lib/frases-carregamento";

const TROCA_MS = 2200;

// Sorteia uma frase diferente da atual.
function sortear(atual: number): number {
  if (FRASES_CARREGAMENTO.length < 2) return 0;
  let proximo = atual;
  while (proximo === atual) proximo = Math.floor(Math.random() * FRASES_CARREGAMENTO.length);
  return proximo;
}

// Tela cheia exibida após o login enquanto o painel é preparado.
export function TelaCarregamento() {
  const [indice, setIndice] = useState(() => sortear(-1));

  useEffect(() => {
    const id = window.setInterval(() => setIndice((atual) => sortear(atual)), TROCA_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-background px-6"
    >
      <motion.img
        src="/images/logo-orcoma-floww.png"
        alt="Orcoma Floww"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: [1, 1.04, 1] }}
        transition={{ opacity: { duration: 0.5 }, scale: { duration: 2.4, repeat: Infinity, ease: "easeInOut" } }}
        className="w-72 object-contain sm:w-96"
      />
      <div className="h-1.5 w-64 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full w-1/3 rounded-full bg-brand"
          animate={{ x: ["-100%", "300%"] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
      <div className="flex h-16 max-w-xl items-start justify-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={indice}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.4 }}
            className="text-center text-lg font-medium text-white/90"
          >
            {FRASES_CARREGAMENTO[indice]}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
