import { motion } from "framer-motion";
import { UserRound, UsersRound } from "lucide-react";

export type VisaoPainel = "colaborador" | "gestor";

const OPCOES: { valor: VisaoPainel; rotulo: string; Icone: typeof UserRound }[] = [
  { valor: "colaborador", rotulo: "Visão Colaborador", Icone: UserRound },
  { valor: "gestor", rotulo: "Visão Gestor", Icone: UsersRound },
];

// Alternador grande entre a visão de colaborador e a de gestor da tela inicial.
export function AlternadorVisao({
  visao,
  onChange,
}: {
  visao: VisaoPainel;
  onChange: (visao: VisaoPainel) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Alternar visão do painel"
      className="inline-flex shrink-0 rounded-full border border-panel-active bg-panel p-1.5 shadow-lg"
    >
      {OPCOES.map(({ valor, rotulo, Icone }) => {
        const ativo = visao === valor;
        return (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={ativo}
            onClick={() => onChange(valor)}
            className="relative inline-flex min-w-56 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-10 py-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {ativo ? (
              // Pílula amarela que desliza de uma opção para a outra.
              <motion.span
                layoutId="alternador-visao-ativo"
                className="absolute inset-0 rounded-full bg-brand shadow"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            ) : null}
            <motion.span
              className="relative z-10 inline-flex items-center gap-2"
              animate={{ color: ativo ? "#0f172a" : "rgba(255,255,255,0.7)" }}
              whileHover={{ color: ativo ? "#0f172a" : "#ffffff" }}
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.2 }}
            >
              <Icone className="size-5 shrink-0" aria-hidden />
              {rotulo}
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}
