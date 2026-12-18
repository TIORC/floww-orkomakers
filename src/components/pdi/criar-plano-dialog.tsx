import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { criarPlanoPdi } from "@/lib/pdi";

type ObjetivoForm = { descricao: string; prazo: string };

// Cria um plano de desenvolvimento com título, prazo e uma lista de objetivos.
export function CriarPlanoDialog({
  aberto,
  email,
  onFechar,
  onCriado,
}: {
  aberto: boolean;
  email: string;
  onFechar: () => void;
  onCriado: () => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [prazo, setPrazo] = useState("");
  const [objetivos, setObjetivos] = useState<ObjetivoForm[]>([{ descricao: "", prazo: "" }]);
  const [salvando, setSalvando] = useState(false);

  function atualizar(indice: number, campo: keyof ObjetivoForm, valor: string) {
    setObjetivos((lista) => lista.map((o, i) => (i === indice ? { ...o, [campo]: valor } : o)));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const preenchidos = objetivos.filter((o) => o.descricao.trim());
    if (preenchidos.length === 0) {
      toast.error("Adicione ao menos um objetivo.");
      return;
    }
    setSalvando(true);
    try {
      await criarPlanoPdi({
        email,
        titulo: titulo.trim(),
        prazo: prazo || null,
        objetivos: preenchidos.map((o) => ({
          descricao: o.descricao.trim(),
          prazo: o.prazo || null,
        })),
      });
      toast.success("Plano criado!");
      setTitulo("");
      setPrazo("");
      setObjetivos([{ descricao: "", prazo: "" }]);
      onCriado();
      onFechar();
    } catch {
      toast.error("Não foi possível criar o plano.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-panel-active bg-panel">
        <DialogHeader>
          <DialogTitle className="text-foreground">Criar um plano</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={salvar}>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            Nome do plano
            <Input
              required
              maxLength={200}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Crescer para Analista Pleno"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            Prazo do plano (opcional)
            <Input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </label>
          <fieldset className="grid gap-3">
            <legend className="mb-1 text-sm font-semibold text-foreground">Objetivos</legend>
            {objetivos.map((objetivo, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  maxLength={300}
                  value={objetivo.descricao}
                  onChange={(e) => atualizar(i, "descricao", e.target.value)}
                  placeholder="Ex.: Concluir o curso de Excel"
                  aria-label={`Objetivo ${i + 1}`}
                />
                <Input
                  type="date"
                  className="w-40 shrink-0"
                  value={objetivo.prazo}
                  onChange={(e) => atualizar(i, "prazo", e.target.value)}
                  aria-label={`Prazo do objetivo ${i + 1}`}
                />
                {objetivos.length > 1 ? (
                  <button
                    type="button"
                    aria-label="Remover objetivo"
                    onClick={() => setObjetivos((l) => l.filter((_, j) => j !== i))}
                    className="rounded-md p-1 text-white/70 hover:bg-white/10"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                ) : null}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setObjetivos((l) => [...l, { descricao: "", prazo: "" }])}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand"
            >
              <Plus className="size-4" aria-hidden /> Adicionar objetivo
            </button>
          </fieldset>
          <Button
            type="submit"
            disabled={salvando}
            className="bg-brand text-slate-900 hover:bg-brand/90"
          >
            {salvando ? "Salvando..." : "Criar plano"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
