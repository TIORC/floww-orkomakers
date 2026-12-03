-- Descrição de Cargos: campos estruturados do documento (carreira, missão, responsabilidades, competências...).
-- Fica em uma coluna jsonb; o texto "descritivo" continua guardando a missão para busca e listagem.
alter table public.cargos
  add column if not exists descritivo_detalhes jsonb not null default '{}'::jsonb;

alter table public.cargos
  drop constraint if exists cargos_descritivo_detalhes_objeto;
alter table public.cargos
  add constraint cargos_descritivo_detalhes_objeto check (jsonb_typeof(descritivo_detalhes) = 'object');

alter table public.cargos
  drop constraint if exists cargos_descritivo_detalhes_tamanho;
alter table public.cargos
  add constraint cargos_descritivo_detalhes_tamanho check (pg_column_size(descritivo_detalhes) <= 20000);
