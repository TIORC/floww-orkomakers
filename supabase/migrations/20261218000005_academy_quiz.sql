-- Academy: perguntas (múltipla escolha) por curso. A resposta certa fica numa tabela à parte, que só quem gere lê,
-- e a correção acontece no banco. Se o curso tem perguntas, o certificado exige a nota mínima.

alter table public.academy_cursos
  add column if not exists nota_minima integer not null default 70 check (nota_minima between 0 and 100);

create table if not exists public.academy_perguntas (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.academy_cursos(id) on delete cascade,
  enunciado text not null check (char_length(btrim(enunciado)) between 1 and 500),
  opcoes jsonb not null check (jsonb_typeof(opcoes) = 'array' and jsonb_array_length(opcoes) between 2 and 6),
  ordem integer not null default 0
);
create index if not exists academy_perguntas_curso_idx on public.academy_perguntas (curso_id, ordem);

create table if not exists public.academy_gabaritos (
  pergunta_id uuid primary key references public.academy_perguntas(id) on delete cascade,
  correta integer not null check (correta >= 0)
);

create table if not exists public.academy_tentativas (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.academy_cursos(id) on delete cascade,
  colaborador_email text not null,
  acertos integer not null,
  total integer not null,
  aprovado boolean not null,
  criado_em timestamptz not null default now()
);
create index if not exists academy_tentativas_idx on public.academy_tentativas (curso_id, lower(colaborador_email));

alter table public.academy_perguntas enable row level security;
alter table public.academy_gabaritos enable row level security;
alter table public.academy_tentativas enable row level security;

drop policy if exists "academy perguntas: ver" on public.academy_perguntas;
create policy "academy perguntas: ver" on public.academy_perguntas for select to authenticated
  using (
    public.pode_gerir_academy()
    or exists (select 1 from public.academy_cursos c where c.id = curso_id and c.publicado)
  );
drop policy if exists "academy perguntas: gerir" on public.academy_perguntas;
create policy "academy perguntas: gerir" on public.academy_perguntas for all to authenticated
  using (public.pode_gerir_academy()) with check (public.pode_gerir_academy());

-- Gabarito: só quem gere. Colaboradores nunca leem as respostas certas.
drop policy if exists "academy gabaritos: gerir" on public.academy_gabaritos;
create policy "academy gabaritos: gerir" on public.academy_gabaritos for all to authenticated
  using (public.pode_gerir_academy()) with check (public.pode_gerir_academy());

drop policy if exists "academy tentativas: ver as proprias" on public.academy_tentativas;
create policy "academy tentativas: ver as proprias" on public.academy_tentativas for select to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email') or public.pode_gerir_academy());

grant select, insert, update, delete on public.academy_perguntas, public.academy_gabaritos to authenticated;
grant select on public.academy_tentativas to authenticated;

-- Corrige o quiz: p_respostas é {"<id da pergunta>": <índice da opção>}. Guarda a tentativa e devolve o resultado.
create or replace function public.responder_quiz_academy(p_curso_id uuid, p_respostas jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_minima integer;
  v_total integer;
  v_acertos integer;
  v_aprovado boolean;
begin
  if v_email = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  select nota_minima into v_minima from public.academy_cursos where id = p_curso_id and publicado;
  if not found then raise exception 'Curso não encontrado.' using errcode = 'P0002'; end if;

  select count(*) into v_total from public.academy_perguntas where curso_id = p_curso_id;
  if v_total = 0 then raise exception 'Este curso não tem perguntas.' using errcode = '22023'; end if;

  select count(*) into v_acertos
  from public.academy_perguntas p
  join public.academy_gabaritos g on g.pergunta_id = p.id
  where p.curso_id = p_curso_id
    and (p_respostas ->> p.id::text) is not null
    and (p_respostas ->> p.id::text)::integer = g.correta;

  v_aprovado := (v_acertos * 100.0 / v_total) >= v_minima;
  insert into public.academy_tentativas (curso_id, colaborador_email, acertos, total, aprovado)
  values (p_curso_id, v_email, v_acertos, v_total, v_aprovado);

  return json_build_object('acertos', v_acertos, 'total', v_total, 'aprovado', v_aprovado, 'nota_minima', v_minima);
end;
$$;
revoke all on function public.responder_quiz_academy(uuid, jsonb) from public;
grant execute on function public.responder_quiz_academy(uuid, jsonb) to authenticated;

-- Certificado: além de todas as aulas, exige a nota mínima quando o curso tem perguntas.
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

  if exists (select 1 from public.academy_perguntas where curso_id = p_curso_id)
     and not exists (
       select 1 from public.academy_tentativas t
       where t.curso_id = p_curso_id and lower(t.colaborador_email) = v_email and t.aprovado
     ) then
    raise exception 'Faça o quiz e atinja a nota mínima para receber o certificado.' using errcode = '22023';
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
