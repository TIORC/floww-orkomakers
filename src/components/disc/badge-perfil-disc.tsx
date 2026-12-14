import { PERFIS_DISC, type PerfilDisc } from "@/components/processos-seletivos/perfis-disc";

// Cores 3D de cada perfil: cor clara (brilho), cor principal e cor escura (sombra da borda).
export const CORES_3D_DISC: Record<PerfilDisc, { clara: string; base: string; escura: string }> = {
  Comunicador: { clara: "#fde68a", base: "#fbbf24", escura: "#b45309" },
  Executor: { clara: "#fca5a5", base: "#ef4444", escura: "#991b1b" },
  Analista: { clara: "#93c5fd", base: "#2563eb", escura: "#1e3a8a" },
  Planejador: { clara: "#6ee7b7", base: "#10b981", escura: "#065f46" },
};

// Círculo 3D com a letra do perfil (E, P, A, C) na cor do perfil.
export function BadgePerfil({
  perfil,
  rotulo,
  tamanho = "grande",
}: {
  perfil: PerfilDisc;
  rotulo?: string;
  tamanho?: "grande" | "medio";
}) {
  const letra = PERFIS_DISC.find((p) => p.valor === perfil)?.atalho ?? "";
  const cor = CORES_3D_DISC[perfil];
  const grande = tamanho === "grande";
  return (
    <div className="flex flex-col items-center gap-2">
      <span
        aria-label={perfil}
        className={`relative flex items-center justify-center overflow-hidden rounded-full ${grande ? "size-28" : "size-16"}`}
        style={{
          background: `radial-gradient(circle at 32% 26%, ${cor.clara} 0%, ${cor.base} 45%, ${cor.escura} 100%)`,
          boxShadow:
            "inset 0 -8px 14px rgba(0,0,0,0.35), inset 0 6px 10px rgba(255,255,255,0.35), 0 12px 24px rgba(0,0,0,0.55), 0 0 0 5px rgba(255,255,255,0.12)",
        }}
      >
        {/* Brilho de vidro no topo */}
        <span
          aria-hidden
          className="pointer-events-none absolute left-[14%] top-[8%] h-[38%] w-[60%] rounded-full"
          style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.7), rgba(255,255,255,0))" }}
        />
        <span
          className={`relative font-black text-white ${grande ? "text-5xl" : "text-2xl"}`}
          style={{ textShadow: "0 3px 0 rgba(0,0,0,0.25), 0 6px 12px rgba(0,0,0,0.45)" }}
        >
          {letra}
        </span>
      </span>
      {rotulo ? (
        <span className="text-xs font-semibold uppercase tracking-wide text-white/70">{rotulo}</span>
      ) : null}
    </div>
  );
}
