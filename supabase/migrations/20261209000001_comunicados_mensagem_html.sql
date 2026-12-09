-- Comunicados com formatação (negrito, itálico, listas, títulos...).
-- A coluna "mensagem" continua guardando o texto puro (e-mails e busca); "mensagem_html" guarda a formatação.
-- Comunicados antigos ficam com mensagem_html nulo e são exibidos como texto simples.

alter table public.comunicados
  add column if not exists mensagem_html text;

alter table public.comunicados
  drop constraint if exists comunicados_mensagem_html_tamanho;
alter table public.comunicados
  add constraint comunicados_mensagem_html_tamanho
  check (mensagem_html is null or char_length(mensagem_html) <= 60000);
