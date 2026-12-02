export type TipoCarinha = "neutra" | "festa" | "preocupada" | "timida";

// Rosto claro para contrastar com o fundo colorido do card.
const CORES: Record<TipoCarinha, string> = {
  neutra: "#f1f5f9",
  festa: "#fef9c3",
  preocupada: "#fee2e2",
  timida: "#fef3c7",
};

// Carinhas desenhadas em SVG, para não depender de emoji do sistema.
export function CarinhaSvg({ tipo, className }: { tipo: TipoCarinha; className?: string }) {
  const traco = { stroke: "#0f172a", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <circle cx="24" cy="24" r="21" fill={CORES[tipo]} />
      {tipo === "neutra" && (
        <>
          <circle cx="17" cy="21" r="2.4" fill="#0f172a" />
          <circle cx="31" cy="21" r="2.4" fill="#0f172a" />
          <path d="M17 32h14" {...traco} />
        </>
      )}
      {tipo === "festa" && (
        <>
          <path d="M13 22q4-6 8 0M27 22q4-6 8 0" {...traco} />
          <path d="M14 29q10 11 20 0z" fill="#0f172a" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="6" cy="9" r="2" fill="#fbbf24" />
          <circle cx="42" cy="8" r="2" fill="#60a5fa" />
          <circle cx="40" cy="40" r="1.8" fill="#f472b6" />
        </>
      )}
      {tipo === "preocupada" && (
        <>
          <path d="M12 16l8 3M36 16l-8 3" {...traco} />
          <circle cx="17" cy="24" r="2.4" fill="#0f172a" />
          <circle cx="31" cy="24" r="2.4" fill="#0f172a" />
          <path d="M17 35q7-6 14 0" {...traco} />
          <path d="M39 12q3 4 0 6-3-2 0-6z" fill="#60a5fa" />
        </>
      )}
      {tipo === "timida" && (
        <>
          <path d="M17 33q7 5 14 0" {...traco} />
          <rect x="10" y="16" width="12" height="9" rx="4.5" fill="#fde68a" stroke="#0f172a" strokeWidth="2" />
          <rect x="26" y="16" width="12" height="9" rx="4.5" fill="#fde68a" stroke="#0f172a" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}
