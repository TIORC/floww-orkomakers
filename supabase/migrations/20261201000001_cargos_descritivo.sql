-- Cargos e salários: campo "Descritivo" (descrição das atividades e responsabilidades do cargo). Opcional.
alter table public.cargos
  add column if not exists descritivo text not null default '';

alter table public.cargos
  drop constraint if exists cargos_descritivo_tamanho;
alter table public.cargos
  add constraint cargos_descritivo_tamanho check (char_length(descritivo) <= 2000);
