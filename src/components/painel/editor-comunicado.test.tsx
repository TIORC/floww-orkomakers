import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Editor } from "@tiptap/react";

import { EditorComunicado } from "@/components/painel/editor-comunicado";
import { sanitizarComunicadoHtml } from "@/lib/sanitizar-comunicado";

// O ProseMirror precisa de medidas de layout que o jsdom não tem.
if (!Range.prototype.getClientRects) {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
}

function renderizar() {
  let editorRef: Editor | null = null;
  render(<EditorComunicado onChange={() => {}} onEditor={(e) => (editorRef = e)} />);
  return () => editorRef as Editor | null;
}

async function esperarEditor(obterEditor: () => Editor | null) {
  await waitFor(() => {
    expect(obterEditor()).not.toBeNull();
  });
  return obterEditor() as Editor;
}

describe("sanitizarComunicadoHtml", () => {
  it("remove script, eventos e links javascript:", () => {
    const sujo = '<p onclick="x()">oi<script>alert(1)</script></p><a href="javascript:alert(1)">clique</a>';
    const limpo = sanitizarComunicadoHtml(sujo);
    expect(limpo).not.toContain("script");
    expect(limpo).not.toContain("onclick");
    expect(limpo).not.toContain("javascript:");
    expect(limpo).toContain("oi");
  });

  it("mantém negrito, itálico, listas e alinhamento permitidos", () => {
    const html = '<p style="text-align: center"><strong>forte</strong> <em>itálico</em></p><ul><li>item</li></ul>';
    const limpo = sanitizarComunicadoHtml(html);
    expect(limpo).toContain("<strong>forte</strong>");
    expect(limpo).toContain("<em>itálico</em>");
    expect(limpo).toContain("<ul>");
    expect(limpo).toContain('style="text-align: center"');
  });

  it("descarta estilos que não são alinhamento", () => {
    const limpo = sanitizarComunicadoHtml('<p style="color:red;position:fixed">x</p>');
    expect(limpo).not.toContain("style=");
  });
});

describe("EditorComunicado — atalhos de teclado", () => {
  it("Ctrl+B e Ctrl+I aplicam negrito e itálico pelo teclado", async () => {
    const obter = renderizar();
    const editor = await esperarEditor(obter);
    act(() => {
      editor.commands.focus("end");
      editor.commands.insertContent("abc");
      editor.commands.selectAll();
    });
    await act(async () => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true }));
    });
    await act(async () => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "i", ctrlKey: true, bubbles: true }));
    });
    const html = editor.getHTML();
    expect(html).toContain("<strong>");
    expect(html).toContain("<em>");
  });

  it("Ctrl+U aplica sublinhado", async () => {
    const obter = renderizar();
    const editor = await esperarEditor(obter);
    act(() => {
      editor.commands.focus("end");
      editor.commands.insertContent("abc");
      editor.commands.selectAll();
    });
    await act(async () => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "u", ctrlKey: true, bubbles: true }));
    });
    expect(editor.getHTML()).toContain("<u>");
  });

  it("botões da barra existem com rótulo de atalho", async () => {
    renderizar();
    await screen.findByRole("toolbar", { name: "Formatação do texto" });
    expect(screen.getByRole("button", { name: /Negrito \(Ctrl\+B\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Itálico \(Ctrl\+I\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Sublinhado \(Ctrl\+U\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Desfazer/ })).toBeTruthy();
  });
});
