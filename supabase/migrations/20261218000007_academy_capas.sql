-- Imagem de capa dos cursos da Academy. O envio é feito pelo servidor (service role); o bucket é público para leitura.
alter table public.academy_cursos add column if not exists capa_url text not null default '';

insert into storage.buckets (id, name, public)
values ('academy-capas', 'academy-capas', true)
on conflict (id) do nothing;
