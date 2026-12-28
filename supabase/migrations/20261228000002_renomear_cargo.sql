-- Renomear cargo (tela Descritivo de Cargos). Só Desenvolvedor do Sistema e Administradores, pela mesma regra das
-- policies de cargos (seguranca_administracao).
-- O nome do cargo é a chave que liga cada colaborador ao descritivo (cargo do cadastro). Por isso, os colaboradores
-- do mesmo setor que tinham o nome antigo passam para o novo; sem isso perderiam o acesso ao descritivo.
-- Só o mesmo setor é atualizado: o mesmo nome pode existir em setores diferentes.

create or replace function public.renomear_cargo(p_cargo_id uuid, p_nome text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_antigo text;
  v_setor text;
  v_novo text := btrim(coalesce(p_nome, ''));
begin
  if not public.seguranca_administracao() then
    raise exception 'Só o Desenvolvedor do Sistema e os Administradores podem renomear cargos.' using errcode = '42501';
  end if;
  if char_length(v_novo) < 2 then
    raise exception 'Informe o nome do cargo.' using errcode = '22023';
  end if;
  if char_length(v_novo) > 120 then
    raise exception 'O nome do cargo pode ter no máximo 120 caracteres.' using errcode = '22023';
  end if;

  select c.nome, c.setor into v_antigo, v_setor from public.cargos c where c.id = p_cargo_id;
  if not found then
    raise exception 'Cargo não encontrado.' using errcode = 'P0002';
  end if;

  if exists (
    select 1
    from public.cargos c
    where c.id <> p_cargo_id
      and lower(c.nome) = lower(v_novo)
      and c.setor = v_setor
  ) then
    raise exception 'Já existe um cargo com esse nome neste setor.' using errcode = '23505';
  end if;

  update public.cargos set nome = v_novo, atualizado_em = now() where id = p_cargo_id;

  if v_antigo <> v_novo then
    update public.colaboradores_importados c
    set cargo = case when c.cargo = v_antigo then v_novo else c.cargo end,
        cargo_visivel = case when c.cargo_visivel = v_antigo then v_novo else c.cargo_visivel end
    where (c.cargo = v_antigo or c.cargo_visivel = v_antigo)
      and lower(btrim(c.departamento)) = lower(btrim(v_setor));
  end if;
end;
$$;

revoke all on function public.renomear_cargo(uuid, text) from public, anon;
grant execute on function public.renomear_cargo(uuid, text) to authenticated;
