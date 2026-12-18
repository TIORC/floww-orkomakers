-- Orcoma Academy: cursos com aulas em vídeo do YouTube (só o link é guardado), progresso e certificados.
-- Quem cadastra: RH (nível Administrador), Social Media (departamento) e Desenvolvedor do Sistema.

create or replace function public.pode_gerir_academy()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.colaboradores_importados c
    where lower(c.email) = lower(auth.jwt() ->> 'email')
      and (
        c.acesso_master
        or c.nivel_acesso in ('administrador', 'desenvolvedor')
        or c.departamento ilike '%social media%'
        or c.departamento ilike '%recursos humanos%'
      )
  );
$$;
revoke all on function public.pode_gerir_academy() from public;
grant execute on function public.pode_gerir_academy() to authenticated;

create table if not exists public.academy_cursos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  descricao text not null default '',
  categoria text not null default '',
  instrutor text not null default '',
  carga_horaria_min integer not null default 0 check (carga_horaria_min >= 0),
  -- Só cursos publicados aparecem para os colaboradores.
  publicado boolean not null default false,
  criado_por text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  criado_em timestamptz not null default now()
);

create table if not exists public.academy_aulas (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.academy_cursos(id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  descricao text not null default '',
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  duracao_min integer not null default 0 check (duracao_min >= 0),
  ordem integer not null default 0
);
create index if not exists academy_aulas_curso_idx on public.academy_aulas (curso_id, ordem);

create table if not exists public.academy_progresso (
  aula_id uuid not null references public.academy_aulas(id) on delete cascade,
  colaborador_email text not null,
  concluida_em timestamptz not null default now(),
  primary key (aula_id, colaborador_email)
);

create table if not exists public.academy_certificados (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.academy_cursos(id) on delete cascade,
  colaborador_email text not null,
  nome text not null,
  curso_titulo text not null,
  carga_horaria_min integer not null default 0,
  -- Código para conferir a autenticidade do certificado.
  codigo text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  emitido_em timestamptz not null default now(),
  unique (curso_id, colaborador_email)
);

alter table public.academy_cursos enable row level security;
alter table public.academy_aulas enable row level security;
alter table public.academy_progresso enable row level security;
alter table public.academy_certificados enable row level security;

-- Cursos e aulas: todos leem os publicados; quem gere lê e altera tudo.
drop policy if exists "academy cursos: ver" on public.academy_cursos;
create policy "academy cursos: ver" on public.academy_cursos for select to authenticated
  using (publicado or public.pode_gerir_academy());
drop policy if exists "academy cursos: gerir" on public.academy_cursos;
create policy "academy cursos: gerir" on public.academy_cursos for all to authenticated
  using (public.pode_gerir_academy()) with check (public.pode_gerir_academy());

drop policy if exists "academy aulas: ver" on public.academy_aulas;
create policy "academy aulas: ver" on public.academy_aulas for select to authenticated
  using (
    public.pode_gerir_academy()
    or exists (select 1 from public.academy_cursos c where c.id = curso_id and c.publicado)
  );
drop policy if exists "academy aulas: gerir" on public.academy_aulas;
create policy "academy aulas: gerir" on public.academy_aulas for all to authenticated
  using (public.pode_gerir_academy()) with check (public.pode_gerir_academy());

-- Progresso: cada pessoa vê e marca só o próprio.
drop policy if exists "academy progresso: proprio" on public.academy_progresso;
create policy "academy progresso: proprio" on public.academy_progresso for all to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email'))
  with check (lower(colaborador_email) = lower(auth.jwt() ->> 'email'));

-- Certificados: cada pessoa lê os próprios. Só a função emitir_certificado_academy cria.
drop policy if exists "academy certificados: ver o proprio" on public.academy_certificados;
create policy "academy certificados: ver o proprio" on public.academy_certificados for select to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email') or public.pode_gerir_academy());

-- Emite o certificado se a pessoa concluiu todas as aulas do curso. Repetir devolve o mesmo certificado.
create or replace function public.emitir_certificado_academy(p_curso_id uuid)
returns public.academy_certificados
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_curso public.academy_cursos;
  v_nome text;
  v_total integer;
  v_feitas integer;
  v_cert public.academy_certificados;
begin
  if v_email = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;

  select * into v_curso from public.academy_cursos where id = p_curso_id and publicado;
  if not found then raise exception 'Curso não encontrado.' using errcode = 'P0002'; end if;

  select * into v_cert from public.academy_certificados where curso_id = p_curso_id and colaborador_email = v_email;
  if found then return v_cert; end if;

  select count(*) into v_total from public.academy_aulas where curso_id = p_curso_id;
  select count(*) into v_feitas
  from public.academy_progresso p
  join public.academy_aulas a on a.id = p.aula_id
  where a.curso_id = p_curso_id and lower(p.colaborador_email) = v_email;
  if v_total = 0 or v_feitas < v_total then
    raise exception 'Conclua todas as aulas para receber o certificado.' using errcode = '22023';
  end if;

  select coalesce(nullif(nome_completo, ''), nome) into v_nome
  from public.colaboradores_importados where lower(email) = v_email;

  insert into public.academy_certificados (curso_id, colaborador_email, nome, curso_titulo, carga_horaria_min)
  values (p_curso_id, v_email, coalesce(v_nome, v_email), v_curso.titulo,
          coalesce(nullif(v_curso.carga_horaria_min, 0), (select coalesce(sum(duracao_min), 0) from public.academy_aulas where curso_id = p_curso_id)))
  returning * into v_cert;
  return v_cert;
end;
$$;
revoke all on function public.emitir_certificado_academy(uuid) from public;
grant execute on function public.emitir_certificado_academy(uuid) to authenticated;

grant select, insert, update, delete on public.academy_cursos, public.academy_aulas to authenticated;
grant select, insert, update, delete on public.academy_progresso to authenticated;
grant select on public.academy_certificados to authenticated;
