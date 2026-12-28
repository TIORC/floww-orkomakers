-- Banco de Horas para o líder de setor (setor_gestores). O líder vê as horas (e o dia a dia) dos colaboradores dos setores
-- que ele lidera, inclusive quando lidera mais de um setor.
-- A tabela banco_horas_espelhos NÃO ganha policy para líder: a leitura só acontece pelas funções abaixo, que conferem
-- o vínculo em setor_gestores pelo e-mail da sessão. Quem não é gestor de setor recebe erro, sem dados.
-- A ligação com o setor é pelo nome: o nome do espelho é comparado com o nome e o nome completo do cadastro (como
-- faz o banco de horas por região), e o setor vem do cadastro (colaboradores_importados.departamento), exato, como no PDI.

-- Espelhos de colaboradores dos setores que o caller lidera. O departamento devolvido é o do cadastro, o mesmo que
-- define o setor do colaborador na tela.
create or replace function public.get_banco_horas_do_setor()
returns table (
  id uuid,
  colaborador_nome text,
  colaborador_cargo text,
  colaborador_departamento text,
  periodo_inicio date,
  periodo_fim date,
  mes_referencia date,
  horas_extras_min integer,
  horas_faltas_min integer,
  horas_trabalhadas_min integer,
  saldo_anterior_min integer,
  horas_pagar_desc_min integer,
  horas_compensar_min integer,
  observacao text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gestor text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if v_gestor = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if not exists (select 1 from public.setor_gestores sg where lower(sg.gestor_email) = v_gestor) then
    raise exception 'Só gestores de setor consultam o banco de horas dos setores.' using errcode = '42501';
  end if;

  return query
  select e.id,
    e.colaborador_nome,
    e.colaborador_cargo,
    s.departamento,
    e.periodo_inicio,
    e.periodo_fim,
    e.mes_referencia,
    e.horas_extras_min,
    e.horas_faltas_min,
    e.horas_trabalhadas_min,
    e.saldo_anterior_min,
    e.horas_pagar_desc_min,
    e.horas_compensar_min,
    e.observacao
  from public.banco_horas_espelhos e
  join lateral (
    select c.departamento
    from public.colaboradores_importados c
    where public.normalizar_nome_banco(e.colaborador_nome) in (
        public.normalizar_nome_banco(c.nome),
        public.normalizar_nome_banco(c.nome_completo)
      )
      and c.departamento in (
        select sg.setor_nome from public.setor_gestores sg where lower(sg.gestor_email) = v_gestor
      )
    limit 1
  ) s on true;
end;
$$;

-- Dias (dia a dia) de um espelho de colaborador dos setores que o caller lidera. Outro espelho recebe erro.
create or replace function public.get_banco_horas_dias_do_setor(p_espelho_id uuid)
returns setof public.banco_horas_dias
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gestor text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if v_gestor = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if not exists (select 1 from public.setor_gestores sg where lower(sg.gestor_email) = v_gestor) then
    raise exception 'Só gestores de setor consultam o banco de horas dos setores.' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.banco_horas_espelhos e
    where e.id = p_espelho_id
      and exists (
        select 1
        from public.colaboradores_importados c
        where public.normalizar_nome_banco(e.colaborador_nome) in (
            public.normalizar_nome_banco(c.nome),
            public.normalizar_nome_banco(c.nome_completo)
          )
          and c.departamento in (
            select sg.setor_nome from public.setor_gestores sg where lower(sg.gestor_email) = v_gestor
          )
      )
  ) then
    raise exception 'Este colaborador não está nos seus setores.' using errcode = '42501';
  end if;

  return query
  select d.* from public.banco_horas_dias d where d.espelho_id = p_espelho_id order by d.data;
end;
$$;

revoke all on function public.get_banco_horas_do_setor() from public, anon;
grant execute on function public.get_banco_horas_do_setor() to authenticated;

revoke all on function public.get_banco_horas_dias_do_setor(uuid) from public, anon;
grant execute on function public.get_banco_horas_dias_do_setor(uuid) to authenticated;
