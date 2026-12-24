-- Gestão por setor: uma pessoa pode ser gestora de um ou mais setores. O gestor de um setor passa a ver e
-- gerir os PDIs de todos os colaboradores desse setor, além dos seus liderados diretos (gestor_direto_email).
-- Cada colaborador continua com um único gestor direto; o vínculo por setor é uma tabela à parte.

create table if not exists public.setor_gestores (
  setor_nome text not null references public.setores (nome) on update cascade on delete cascade,
  gestor_email text not null,
  criado_em timestamptz not null default now(),
  primary key (setor_nome, gestor_email)
);

create index if not exists setor_gestores_email_idx on public.setor_gestores (lower(gestor_email));

alter table public.setor_gestores enable row level security;

-- Quem é administrador (ou acesso master / desenvolvedor) pode cadastrar e remover gestores de setor.
create or replace function public.pode_administrar_setores()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.colaboradores_importados c
    where lower(c.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and coalesce(auth.jwt() ->> 'email', '') <> ''
      and (c.acesso_master or c.nivel_acesso in ('administrador', 'desenvolvedor'))
  );
$$;

revoke all on function public.pode_administrar_setores() from public, anon;
grant execute on function public.pode_administrar_setores() to authenticated;

-- Leitura: qualquer usuário autenticado (a lista de gestores de setor é informação da organização).
drop policy if exists "setor gestores: autenticados leem" on public.setor_gestores;
create policy "setor gestores: autenticados leem"
  on public.setor_gestores
  for select
  to authenticated
  using (true);

drop policy if exists "setor gestores: administradores incluem" on public.setor_gestores;
create policy "setor gestores: administradores incluem"
  on public.setor_gestores
  for insert
  to authenticated
  with check (public.pode_administrar_setores());

drop policy if exists "setor gestores: administradores removem" on public.setor_gestores;
create policy "setor gestores: administradores removem"
  on public.setor_gestores
  for delete
  to authenticated
  using (public.pode_administrar_setores());

grant select, insert, delete on public.setor_gestores to authenticated;

-- O caller pode gerir o PDI desta pessoa? Sim se for o gestor direto dela ou gestor do setor dela.
create or replace function public.pode_gerir_liderado(p_colaborador_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.colaboradores_importados c
    where lower(c.email) = lower(coalesce(p_colaborador_email, ''))
      and coalesce(auth.jwt() ->> 'email', '') <> ''
      and (
        lower(coalesce(c.gestor_direto_email, '')) = lower(auth.jwt() ->> 'email')
        or exists (
          select 1
          from public.setor_gestores sg
          where lower(sg.gestor_email) = lower(auth.jwt() ->> 'email')
            and sg.setor_nome = c.departamento
        )
      )
  );
$$;

revoke all on function public.pode_gerir_liderado(text) from public, anon;
grant execute on function public.pode_gerir_liderado(text) to authenticated;

-- Exclusões de PDI: o colaborador, o gestor direto e os gestores do setor leem o histórico.
drop policy if exists "pdi exclusoes: colaborador e gestor leem" on public.pdi_exclusoes;
create policy "pdi exclusoes: colaborador e gestor leem"
  on public.pdi_exclusoes
  for select
  to authenticated
  using (
    lower(colaborador_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.pode_gerir_liderado(colaborador_email)
  );

-- Situação da equipe: liderados diretos e membros dos setores que o caller gerencia.
-- O drop é necessário: em bancos com versão antiga da função, o tipo de retorno não pode ser trocado só com replace.
drop function if exists public.pdi_situacao_equipe();
create function public.pdi_situacao_equipe()
returns table (colaborador_email text, departamento text, categoria text, situacao text, quantidade integer)
language sql
stable
security definer
set search_path = public
as $$
  with equipe as (
    select distinct on (lower(c.email)) lower(c.email) as email, coalesce(c.departamento, '') as departamento
    from public.colaboradores_importados c
    where coalesce(c.email, '') <> ''
      and public.pode_gerir_liderado(c.email)
    order by lower(c.email)
  ),
  planos as (
    select e.email, e.departamento, p.categoria,
      case
        when p.finalizado_em is not null then 'concluido'
        when p.prazo is not null and p.prazo < current_date then 'pendencia'
        else 'em_desenvolvimento'
      end as situacao
    from public.planos_desenvolvimento p
    join equipe e on e.email = lower(p.colaborador_email)
  )
  select email, departamento, categoria, situacao, count(*)::integer
  from planos
  group by email, departamento, categoria, situacao;
$$;

revoke all on function public.pdi_situacao_equipe() from public, anon;
grant execute on function public.pdi_situacao_equipe() to authenticated;

-- O gestor (direto ou de setor) lê os PDIs de quem gerencia.
create or replace function public.pdi_planos_liderado(p_colaborador_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_resultado jsonb;
begin
  if coalesce(auth.jwt() ->> 'email', '') = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if not public.pode_gerir_liderado(p_colaborador_email) then
    raise exception 'Este colaborador não está na sua equipe.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(x.plano order by x.criado_em desc), '[]'::jsonb) into v_resultado
  from (
    select p.criado_em, jsonb_build_object(
      'id', p.id,
      'titulo', p.titulo,
      'tipo', p.tipo,
      'categoria', p.categoria,
      'prazo', p.prazo,
      'data_inicio', p.data_inicio,
      'tempo_quantidade', p.tempo_quantidade,
      'tempo_unidade', p.tempo_unidade,
      'finalizado', p.finalizado_em is not null,
      'objetivos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', o.id,
          'descricao', o.descricao,
          'bloco', o.bloco,
          'bloco_descricao', o.bloco_descricao,
          'tipo_tarefa', o.tipo_tarefa,
          'detalhe', o.detalhe,
          'concluido', o.concluido
        ) order by o.criado_em)
        from public.pdi_objetivos o where o.plano_id = p.id
      ), '[]'::jsonb)
    ) as plano
    from public.planos_desenvolvimento p
    where lower(p.colaborador_email) = lower(p_colaborador_email)
  ) x;

  return v_resultado;
end;
$$;

-- Criação de PDI: o gestor direto ou o gestor do setor do colaborador.
create or replace function public.criar_pdi_para_liderado(
  p_colaborador_email text,
  p_tipo text,
  p_titulo text,
  p_prazo date,
  p_objetivos jsonb,
  p_categoria text default 'Individuais',
  p_data_inicio date default null,
  p_tempo_quantidade integer default null,
  p_tempo_unidade text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  o jsonb;
begin
  if coalesce(auth.jwt() ->> 'email', '') = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if not public.pode_gerir_liderado(p_colaborador_email) then
    raise exception 'Este colaborador não está na sua equipe.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_titulo, ''))) = 0 then
    raise exception 'Informe o título do plano.' using errcode = '22023';
  end if;

  insert into public.planos_desenvolvimento
    (colaborador_email, tipo, titulo, prazo, categoria, data_inicio, tempo_quantidade, tempo_unidade)
  values
    (lower(p_colaborador_email), p_tipo, btrim(p_titulo), p_prazo, p_categoria, p_data_inicio, p_tempo_quantidade, p_tempo_unidade)
  returning id into v_id;

  for o in select * from jsonb_array_elements(coalesce(p_objetivos, '[]'::jsonb)) loop
    insert into public.pdi_objetivos (plano_id, descricao, prazo, bloco, bloco_descricao, tipo_tarefa, detalhe)
    values (
      v_id,
      btrim(o ->> 'descricao'),
      nullif(o ->> 'prazo', '')::date,
      nullif(btrim(coalesce(o ->> 'bloco', '')), ''),
      nullif(btrim(coalesce(o ->> 'blocoDescricao', '')), ''),
      nullif(btrim(coalesce(o ->> 'tipo', '')), ''),
      nullif(coalesce(o ->> 'detalhe', ''), '')
    );
  end loop;

  return v_id;
end;
$$;

-- Exclusão de PDI com motivo: o gestor direto ou o gestor do setor do colaborador.
create or replace function public.excluir_pdi_liderado(p_plano_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gestor text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_plano public.planos_desenvolvimento%rowtype;
  v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if v_gestor = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if char_length(v_motivo) < 3 then
    raise exception 'Informe o motivo da exclusão para o colaborador.' using errcode = '22023';
  end if;
  if char_length(v_motivo) > 1000 then
    raise exception 'O motivo pode ter no máximo 1000 caracteres.' using errcode = '22023';
  end if;

  select * into v_plano from public.planos_desenvolvimento where id = p_plano_id;
  if not found then raise exception 'PDI não encontrado.' using errcode = 'P0002'; end if;

  if not public.pode_gerir_liderado(v_plano.colaborador_email) then
    raise exception 'Este colaborador não está na sua equipe.' using errcode = '42501';
  end if;

  insert into public.pdi_exclusoes (colaborador_email, gestor_email, plano_titulo, plano_tipo, plano_categoria, motivo)
  values (v_plano.colaborador_email, v_gestor, coalesce(v_plano.titulo, ''), v_plano.tipo, v_plano.categoria, v_motivo);

  delete from public.planos_desenvolvimento where id = p_plano_id;
end;
$$;
