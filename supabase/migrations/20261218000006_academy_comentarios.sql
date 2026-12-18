-- Comentários nas aulas da Academy. Ficam registrados enquanto a aula existir: ao apagar a aula (ou o curso),
-- os comentários dela vão junto.

create table if not exists public.academy_comentarios (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references public.academy_aulas(id) on delete cascade,
  autor_email text not null,
  mensagem text not null check (char_length(btrim(mensagem)) between 1 and 2000),
  criado_em timestamptz not null default now()
);
create index if not exists academy_comentarios_aula_idx on public.academy_comentarios (aula_id, criado_em);

alter table public.academy_comentarios enable row level security;

-- Vê quem pode ver a aula (curso publicado, ou quem gere a Academy).
drop policy if exists "academy comentarios: ver" on public.academy_comentarios;
create policy "academy comentarios: ver" on public.academy_comentarios for select to authenticated
  using (
    public.pode_gerir_academy()
    or exists (
      select 1 from public.academy_aulas a
      join public.academy_cursos c on c.id = a.curso_id
      where a.id = aula_id and c.publicado
    )
  );

-- Comenta quem vê a aula, sempre em nome próprio.
drop policy if exists "academy comentarios: comentar" on public.academy_comentarios;
create policy "academy comentarios: comentar" on public.academy_comentarios for insert to authenticated
  with check (
    lower(autor_email) = lower(auth.jwt() ->> 'email')
    and exists (
      select 1 from public.academy_aulas a
      join public.academy_cursos c on c.id = a.curso_id
      where a.id = aula_id and (c.publicado or public.pode_gerir_academy())
    )
  );

-- Apaga o próprio comentário; quem gere a Academy modera qualquer um.
drop policy if exists "academy comentarios: apagar" on public.academy_comentarios;
create policy "academy comentarios: apagar" on public.academy_comentarios for delete to authenticated
  using (lower(autor_email) = lower(auth.jwt() ->> 'email') or public.pode_gerir_academy());

grant select, insert, delete on public.academy_comentarios to authenticated;
