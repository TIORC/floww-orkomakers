import { useEffect, useReducer, type ReactNode } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";

import { cn } from "@/lib/utils";

const ESTILOS = [
  { valor: "p", rotulo: "Parágrafo" },
  { valor: "h1", rotulo: "Título 1" },
  { valor: "h2", rotulo: "Título 2" },
  { valor: "h3", rotulo: "Título 3" },
] as const;

function abrirLink(editor: Editor) {
  const atual = (editor.getAttributes("link")["href"] as string | undefined) ?? "";
  const url = window.prompt("Endereço do link (deixe vazio para remover):", atual);
  if (url === null) return;
  if (url.trim() === "") {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    return;
  }
  const destino = /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  editor.chain().focus().extendMarkRange("link").setLink({ href: destino }).run();
}

function Botao({
  titulo,
  ativo,
  onClick,
  children,
  disabled,
}: {
  titulo: string;
  ativo?: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      aria-pressed={ativo}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid size-8 place-items-center rounded-md text-foreground transition hover:bg-panel-active disabled:opacity-40",
        ativo && "bg-brand/20 text-brand",
      )}
    >
      {children}
    </button>
  );
}

function Separador() {
  return <span className="mx-1 h-6 w-px bg-panel-active" aria-hidden />;
}

function Barra({ editor }: { editor: Editor }) {
  // Redesenha a barra a cada mudança no texto, para os botões refletirem a formatação do cursor.
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    editor.on("transaction", redesenhar);
    return () => {
      editor.off("transaction", redesenhar);
    };
  }, [editor]);

  const estiloAtual = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
      ? "h2"
      : editor.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  return (
    <div
      role="toolbar"
      aria-label="Formatação do texto"
      className="flex flex-wrap items-center gap-1 border-b border-panel-active px-3 py-2"
    >
      <Botao
        titulo="Desfazer (Ctrl+Z)"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
      >
        <Undo2 className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Refazer (Ctrl+Y)"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
      >
        <Redo2 className="size-4" aria-hidden />
      </Botao>
      <Separador />
      <select
        aria-label="Estilo do texto"
        value={estiloAtual}
        onChange={(e) => {
          const valor = e.target.value;
          const chain = editor.chain().focus();
          if (valor === "p") chain.setParagraph().run();
          else chain.toggleHeading({ level: Number(valor.slice(1)) as 1 | 2 | 3 }).run();
        }}
        className="h-8 rounded-md border border-panel-active bg-background px-2 text-sm text-foreground"
      >
        {ESTILOS.map((item) => (
          <option key={item.valor} value={item.valor}>
            {item.rotulo}
          </option>
        ))}
      </select>
      <Separador />
      <Botao
        titulo="Negrito (Ctrl+B)"
        ativo={editor.isActive("bold")}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Itálico (Ctrl+I)"
        ativo={editor.isActive("italic")}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Sublinhado (Ctrl+U)"
        ativo={editor.isActive("underline")}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Tachado (Ctrl+Shift+S)"
        ativo={editor.isActive("strike")}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Link (Ctrl+K)"
        ativo={editor.isActive("link")}
        onClick={() => abrirLink(editor)}
      >
        <LinkIcon className="size-4" aria-hidden />
      </Botao>
      <Separador />
      <Botao
        titulo="Alinhar à esquerda"
        ativo={editor.isActive({ textAlign: "left" })}
        onClick={() => editor.chain().focus().setTextAlign("left").run()}
      >
        <AlignLeft className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Centralizar"
        ativo={editor.isActive({ textAlign: "center" })}
        onClick={() => editor.chain().focus().setTextAlign("center").run()}
      >
        <AlignCenter className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Alinhar à direita"
        ativo={editor.isActive({ textAlign: "right" })}
        onClick={() => editor.chain().focus().setTextAlign("right").run()}
      >
        <AlignRight className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Justificar"
        ativo={editor.isActive({ textAlign: "justify" })}
        onClick={() => editor.chain().focus().setTextAlign("justify").run()}
      >
        <AlignJustify className="size-4" aria-hidden />
      </Botao>
      <Separador />
      <Botao
        titulo="Lista com marcadores (Ctrl+Shift+8)"
        ativo={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Lista numerada (Ctrl+Shift+7)"
        ativo={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Citação (Ctrl+Shift+B)"
        ativo={editor.isActive("blockquote")}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="size-4" aria-hidden />
      </Botao>
      <Botao
        titulo="Linha horizontal"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        <Minus className="size-4" aria-hidden />
      </Botao>
      <Separador />
      <Botao
        titulo="Remover formatação"
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
      >
        <RemoveFormatting className="size-4" aria-hidden />
      </Botao>
    </div>
  );
}

export function EditorComunicado({
  valorInicial,
  onChange,
  onEditor,
  placeholder = "Escreva aqui o comunicado...",
}: {
  valorInicial?: string;
  onChange: (editor: Editor) => void;
  onEditor?: (editor: Editor) => void;
  placeholder?: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder }),
    ],
    content: valorInicial ?? "",
    editorProps: {
      attributes: {
        "aria-label": "Mensagem",
        class:
          "min-h-[18rem] px-4 py-3 text-sm leading-relaxed text-foreground outline-none focus:outline-none " +
          "[&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold " +
          "[&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 " +
          "[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-2 [&_blockquote]:border-l-4 " +
          "[&_blockquote]:border-brand [&_blockquote]:pl-3 [&_blockquote]:italic [&_a]:text-brand [&_a]:underline " +
          "[&_hr]:my-3 [&_hr]:border-panel-active [&_p.is-editor-empty:first-child::before]:float-left " +
          "[&_p.is-editor-empty:first-child::before]:h-0 [&_p.is-editor-empty:first-child::before]:text-white/50 " +
          "[&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] [&_p.is-editor-empty:first-child::before]:pointer-events-none",
      },
    },
    onCreate: ({ editor: criado }) => onEditor?.(criado),
    onUpdate: ({ editor: atualizado }) => onChange(atualizado),
  });

  if (!editor) return null;

  return (
    <div
      className="overflow-hidden rounded-lg border border-panel-active bg-background"
      onKeyDown={(e) => {
        // Ctrl+K (ou Cmd+K) abre o link, como no Word.
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          abrirLink(editor);
        }
      }}
    >
      <Barra editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
