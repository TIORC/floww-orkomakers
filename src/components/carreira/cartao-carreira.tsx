// Crachá corporativo da Orcoma: foto no centro, nome completo e cargo daquele período.
// Azul para o padrão; branco com detalhes amarelos para o período em que a pessoa era gestora.
export function CartaoCarreira({
  nome,
  foto,
  cargo,
  departamento,
  desde,
  atual,
  gestor = false,
}: {
  nome: string;
  foto: string | null;
  cargo: string;
  departamento: string;
  desde: string;
  atual: boolean;
  gestor?: boolean;
}) {
  const iniciais = nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("")
    .toUpperCase();

  const azul = !gestor;

  return (
    <article
      className={`relative h-[30rem] w-[19rem] shrink-0 overflow-hidden rounded-2xl shadow-xl shadow-black/40 ${
        azul ? "text-white" : "bg-white text-slate-900"
      }`}
      style={azul ? { background: "linear-gradient(to bottom, #0924a7 0%, #0924a7 55%, #102eb0 100%)" } : undefined}
      aria-label={`Crachá: ${cargo}, desde ${desde}${gestor ? ", gestor" : ""}`}
    >
      {/* Formas decorativas: no azul, tons claros; no branco, amarelo. */}
      {azul ? (
        <>
          <div className="absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-sky-400/25" aria-hidden />
          <div className="absolute -right-8 top-16 h-24 w-24 rotate-12 rounded-3xl bg-white/10" aria-hidden />
        </>
      ) : (
        <>
          <div className="absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-amber-400" aria-hidden />
          <div className="absolute -left-6 top-24 h-24 w-24 -rotate-12 rounded-3xl bg-amber-300/70" aria-hidden />
          <div className="absolute -right-8 top-16 h-24 w-24 rotate-12 rounded-3xl bg-amber-400/60" aria-hidden />
        </>
      )}

      {/* Fenda para o cordão, no topo central, como nos crachás de plástico. */}
      <div
        className="absolute left-1/2 top-2.5 z-10 h-2.5 w-16 -translate-x-1/2 rounded-full bg-slate-950 shadow-inner ring-1 ring-black/30"
        aria-hidden
      />

      <header className="relative flex justify-center px-4 pt-4">
        {/* No azul, a versão de letras brancas; no branco, a versão azul-marinho. Ambas sem fundo. */}
        <img
          src={
            azul
              ? "/images/logo-orcoma-branca-sem-fundo.png"
              : "/images/logo-orcoma-contabilidade-publica-sem-fundo.png"
          }
          alt="Orcoma Contabilidade Pública"
          className="h-14 w-auto object-contain"
        />
      </header>

      <div
        className={`relative mx-auto mt-6 flex size-[10.8rem] items-center justify-center overflow-hidden rounded-full border-4 shadow-md ${
          azul ? "border-white/80 bg-white/15" : "border-amber-400 bg-slate-100"
        }`}
      >
        {foto ? (
          <img src={foto} alt="" className="size-full object-cover" />
        ) : (
          <span className={`text-3xl font-bold ${azul ? "text-white" : "text-slate-500"}`}>{iniciais || "?"}</span>
        )}
      </div>

      <div className="relative mt-4 px-4 text-center">
        <p className="text-lg font-bold leading-tight">{nome}</p>
        <p className={`mt-1.5 text-base font-semibold ${azul ? "text-white" : "text-slate-700"}`}>{cargo || "—"}</p>
        {departamento && (
          <p className={`mt-1 text-sm ${azul ? "text-white/75" : "text-slate-500"}`}>{departamento}</p>
        )}
      </div>

      <footer
        className={`absolute inset-x-0 bottom-3 flex items-center justify-between px-4 text-[0.65rem] ${
          azul ? "text-white/85" : "text-slate-700"
        }`}
      >
        <span>Desde {desde}</span>
        {atual && (
          <span className="rounded-full bg-amber-400 px-2 py-0.5 font-semibold uppercase tracking-wide text-slate-900">
            Atual
          </span>
        )}
      </footer>
    </article>
  );
}
