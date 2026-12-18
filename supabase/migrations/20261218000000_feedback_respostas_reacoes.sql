-- Respostas e reações (emoji) em feedbacks. Reage e vê quem enviou ou recebeu; só quem recebeu responde.

-- Confere se quem está logado é autor ou destinatário do feedback. Lê public.feedbacks sem depender
-- das regras de acesso dela, para a regra valer igual para as duas pontas.
create or replace function public.feedback_participante(p_feedback_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.feedbacks f
    where f.id = p_feedback_id
      and (f.autor_id = auth.uid() or lower(f.destinatario_email) = lower(auth.jwt() ->> 'email'))
  );
$$;

revoke all on function public.feedback_participante(uuid) from public;
grant execute on function public.feedback_participante(uuid) to authenticated;

-- Só quem recebeu o feedback pode respondê-lo.
create or replace function public.feedback_destinatario(p_feedback_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.feedbacks f
    where f.id = p_feedback_id
      and lower(f.destinatario_email) = lower(auth.jwt() ->> 'email')
  );
$$;

revoke all on function public.feedback_destinatario(uuid) from public;
grant execute on function public.feedback_destinatario(uuid) to authenticated;

create table if not exists public.feedback_respostas (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.feedbacks(id) on delete cascade,
  autor_id uuid not null default auth.uid(),
  autor_email text not null,
  mensagem text not null check (char_length(btrim(mensagem)) between 1 and 5000),
  criado_em timestamptz not null default now()
);
create index if not exists feedback_respostas_feedback_idx on public.feedback_respostas (feedback_id, criado_em);

create table if not exists public.feedback_reacoes (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.feedbacks(id) on delete cascade,
  autor_id uuid not null default auth.uid(),
  emoji text not null check (char_length(emoji) between 1 and 16),
  criado_em timestamptz not null default now(),
  unique (feedback_id, autor_id, emoji)
);
create index if not exists feedback_reacoes_feedback_idx on public.feedback_reacoes (feedback_id);

alter table public.feedback_respostas enable row level security;
alter table public.feedback_reacoes enable row level security;

drop policy if exists "feedback respostas: ver" on public.feedback_respostas;
create policy "feedback respostas: ver" on public.feedback_respostas for select to authenticated
  using (public.feedback_participante(feedback_id));
drop policy if exists "feedback respostas: responder" on public.feedback_respostas;
create policy "feedback respostas: responder" on public.feedback_respostas for insert to authenticated
  with check (
    autor_id = auth.uid()
    and lower(autor_email) = lower(auth.jwt() ->> 'email')
    and public.feedback_destinatario(feedback_id)
  );

drop policy if exists "feedback reacoes: ver" on public.feedback_reacoes;
create policy "feedback reacoes: ver" on public.feedback_reacoes for select to authenticated
  using (public.feedback_participante(feedback_id));
drop policy if exists "feedback reacoes: reagir" on public.feedback_reacoes;
create policy "feedback reacoes: reagir" on public.feedback_reacoes for insert to authenticated
  with check (autor_id = auth.uid() and public.feedback_participante(feedback_id));
drop policy if exists "feedback reacoes: remover" on public.feedback_reacoes;
create policy "feedback reacoes: remover" on public.feedback_reacoes for delete to authenticated
  using (autor_id = auth.uid());

grant select, insert on public.feedback_respostas to authenticated;
grant select, insert, delete on public.feedback_reacoes to authenticated;
