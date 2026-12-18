import { createFileRoute } from "@tanstack/react-router";

import { CursosAcademy } from "@/components/academy/cursos-academy";
import { PainelSidebar } from "@/components/painel/painel-sidebar";

export const Route = createFileRoute("/cursos")({
  head: () => ({ meta: [{ title: "Cursos — Orcoma Orkomakers" }] }),
  component: CursosPage,
});

function CursosPage() {
  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-12 sm:px-6 lg:px-10">
        <CursosAcademy />
      </main>
    </div>
  );
}
