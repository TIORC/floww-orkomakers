-- Etapa e acompanhamento do processo seletivo passam a ser gravados no banco.
-- Só o servidor (service role) escreve nessas colunas, pelas funções de src/lib/contratacao.functions.ts.

alter table public.candidaturas
  add column if not exists etapa text not null default 'Novos';

alter table public.candidaturas drop constraint if exists candidaturas_etapa_valida;
alter table public.candidaturas
  add constraint candidaturas_etapa_valida
  check (etapa in ('Novos', 'Triagem', 'Entrevista', 'Proposta', 'Reprovado', 'Contratado'));

alter table public.candidaturas
  add column if not exists acompanhamento jsonb not null default '{}'::jsonb;

-- Perfil criado automaticamente ao contratar. Fica marcado para poder ser desfeito depois.
alter table public.colaboradores_importados
  add column if not exists origem_candidatura_id uuid references public.candidaturas (id) on delete set null;

alter table public.colaboradores_importados
  add column if not exists conta_criada_por_contratacao boolean not null default false;
