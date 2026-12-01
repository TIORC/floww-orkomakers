-- Formulário de inscrição: nome, data de nascimento, foto (obrigatória, exibida em 80x80) e currículo opcional.
-- E-mail e telefone saíram do formulário, então o e-mail passa a ser opcional.

alter table public.candidaturas add column if not exists data_nascimento date;
alter table public.candidaturas add column if not exists foto_caminho text;
alter table public.candidaturas alter column email drop not null;

-- "not valid": a regra vale para as inscrições novas, sem reprocessar linhas antigas.
-- O drop antes do add deixa a migração segura para rodar de novo.
alter table public.candidaturas drop constraint if exists candidaturas_foto_obrigatoria;
alter table public.candidaturas
  add constraint candidaturas_foto_obrigatoria check (foto_caminho is not null) not valid;
alter table public.candidaturas drop constraint if exists candidaturas_nascimento_obrigatorio;
alter table public.candidaturas
  add constraint candidaturas_nascimento_obrigatorio check (data_nascimento is not null) not valid;

-- Fotos dos candidatos: bucket privado, como os currículos. Só o servidor grava, e os links são temporários.
insert into storage.buckets (id, name, public)
values ('fotos-candidatos', 'fotos-candidatos', false)
on conflict (id) do nothing;
