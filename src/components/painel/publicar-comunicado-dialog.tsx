import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EditorComunicado } from "@/components/painel/editor-comunicado";
import { listarSetores } from "@/lib/cargos";
import { publicarComunicado } from "@/lib/emails.functions";

const CAMPO = "h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-foreground";
type Tipo = "todos" | "departamento" | "unidade";

export function PublicarComunicadoDialog({
  aberto,
  onFechar,
  titulo: tituloDialogo = "Publicar comunicado",
  modo = "geral",
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo?: string;
  // "geral": público escolhido (todos, departamento, unidade). "time": só os liderados do gestor.
  modo?: "geral" | "time";
}) {
  const publicar = useServerFn(publicarComunicado);
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState("");
  // mensagem: texto puro (e-mails e busca). mensagemHtml: formatação do editor (negrito, listas...).
  const [mensagem, setMensagem] = useState("");
  const [mensagemHtml, setMensagemHtml] = useState("");
  const [tipo, setTipo] = useState<Tipo>("todos");
  const [valores, setValores] = useState<string[]>([]);
  const [unidades, setUnidades] = useState("");
  const [destaque, setDestaque] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const { data: setores = [] } = useQuery({ queryKey: ["setores"], queryFn: listarSetores, enabled: aberto });

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const publicoValores =
      tipo === "departamento" ? valores : tipo === "unidade" ? unidades.split(",").map((u) => u.trim()).filter(Boolean) : [];
    if (modo === "geral" && tipo !== "todos" && publicoValores.length === 0) {
      toast.error("Escolha ao menos um público.");
      return;
    }
    if (!mensagem.trim()) {
      toast.error("Escreva a mensagem do comunicado.");
      return;
    }
    setSalvando(true);
    try {
      const r = await publicar({
        data:
          modo === "time"
            ? { titulo, mensagem, mensagemHtml, publicoTipo: "time", publicoValores: [], destaque: false }
            : { titulo, mensagem, mensagemHtml, publicoTipo: tipo, publicoValores, destaque },
      });
      toast.success(`Comunicado publicado. E-mails enviados: ${r.enviados} · pulados: ${r.pulados} · falhas: ${r.erros}.`);
      await queryClient.invalidateQueries({ queryKey: ["comunicados"] });
      setTitulo("");
      setMensagem("");
      setMensagemHtml("");
      setValores([]);
      setUnidades("");
      onFechar();
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível publicar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 overflow-hidden border-panel-active bg-panel p-0">
        <DialogHeader className="border-b border-panel-active px-6 py-5">
          <DialogTitle className="text-left text-xl text-foreground">{tituloDialogo}</DialogTitle>
        </DialogHeader>

        <form id="form-comunicado" className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5" onSubmit={salvar}>
          <Input
            required
            maxLength={200}
            placeholder="Título do comunicado"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            className="h-12 text-base font-semibold"
            aria-label="Título"
          />
          <EditorComunicado
            onChange={(editor) => {
              setMensagem(editor.getText({ blockSeparator: "\n" }));
              setMensagemHtml(editor.getHTML());
            }}
          />

          {modo === "time" ? (
            <p className="border-t border-panel-active pt-5 text-sm text-white/80">
              O comunicado será enviado por e-mail a todos os seus liderados diretos.
            </p>
          ) : null}
          {modo === "geral" ? (
          <div className="grid gap-4 border-t border-panel-active pt-5 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              Público
              <select value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)} className={CAMPO}>
                <option value="todos">Todos os colaboradores</option>
                <option value="departamento">Por departamento</option>
                <option value="unidade">Por unidade</option>
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2.5 text-sm text-foreground">
              <input type="checkbox" checked={destaque} onChange={(e) => setDestaque(e.target.checked)} /> Em destaque
            </label>
          </div>
          ) : null}

          {modo === "geral" && tipo === "departamento" ? (
            <div className="grid max-h-40 gap-1 overflow-y-auto text-sm text-foreground">
              {setores.map((s) => (
                <label key={s} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={valores.includes(s)}
                    onChange={(e) => setValores((v) => (e.target.checked ? [...v, s] : v.filter((x) => x !== s)))}
                  />
                  {s}
                </label>
              ))}
            </div>
          ) : null}
          {modo === "geral" && tipo === "unidade" ? (
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              Unidades (separe por vírgula)
              <Input value={unidades} onChange={(e) => setUnidades(e.target.value)} placeholder="Ex.: Matriz, Filial SP" />
            </label>
          ) : null}
        </form>

        <div className="flex justify-end gap-3 border-t border-panel-active px-6 py-4">
          <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-comunicado" disabled={salvando} className="bg-brand text-slate-900 hover:bg-brand/90">
            {salvando ? "Publicando..." : "Publicar e enviar e-mails"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
