-- E-mail de quem publicou o comunicado, para exibir o nome e a foto do autor na lista.
-- Comunicados antigos ficam com autor_email nulo e não mostram autor.

alter table public.comunicados
  add column if not exists autor_email text;
