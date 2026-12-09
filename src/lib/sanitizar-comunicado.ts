import DOMPurify from "dompurify";

// Só estas marcações e atributos chegam à tela. Qualquer outra coisa (script, iframe, onclick...) é removida.
const TAGS_PERMITIDAS = [
  "p", "br", "strong", "em", "u", "s", "h1", "h2", "h3",
  "ul", "ol", "li", "blockquote", "a", "hr", "span",
];
const ATRIBUTOS_PERMITIDOS = ["href", "target", "rel", "style"];
const ESTILO_PERMITIDO = /^text-align:\s*(left|center|right|justify);?$/;

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.hasAttribute("style") && !ESTILO_PERMITIDO.test(node.getAttribute("style") ?? "")) {
    node.removeAttribute("style");
  }
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

// Limpa o HTML do comunicado antes de exibir. Usar sempre que o conteúdo vier do banco.
export function sanitizarComunicadoHtml(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: TAGS_PERMITIDAS,
    ALLOWED_ATTR: ATRIBUTOS_PERMITIDOS,
  });
}
