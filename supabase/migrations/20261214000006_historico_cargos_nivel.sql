-- Complemento de 20261214000005_historico_cargos: grava o nível de acesso em cada período da carreira,
-- para destacar o cartão de quem era gestor. A versão anterior já foi aplicada em produção sem esta coluna.

alter table public.colaborador_historico_cargos
  add column if not exists nivel_acesso text not null default '';

-- Gatilho passa a gravar o nível e a registrar mudança de nível (ex.: virou gestor).
create or replace function public.registrar_historico_cargo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.cargo, '') = '' and coalesce(new.cargo_visivel, '') = '' then
    return null;
  end if;

  if tg_op = 'INSERT' then
    insert into public.colaborador_historico_cargos
      (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, inicio, origem)
    values (
      new.email,
      coalesce(new.cargo, ''),
      coalesce(new.cargo_visivel, ''),
      coalesce(new.departamento, ''),
      coalesce(new.nivel_acesso, ''),
      coalesce(public.data_br_para_data(new.data_admissao), current_date),
      'inicial'
    );
  else
    insert into public.colaborador_historico_cargos
      (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, inicio, origem)
    values (
      new.email,
      coalesce(new.cargo, ''),
      coalesce(new.cargo_visivel, ''),
      coalesce(new.departamento, ''),
      coalesce(new.nivel_acesso, ''),
      current_date,
      'alteracao'
    );
  end if;
  return null;
end;
$$;

drop trigger if exists historico_cargo_alteracao on public.colaboradores_importados;
create trigger historico_cargo_alteracao
  after update on public.colaboradores_importados
  for each row
  when (
    old.cargo is distinct from new.cargo
    or old.cargo_visivel is distinct from new.cargo_visivel
    or old.departamento is distinct from new.departamento
    or old.nivel_acesso is distinct from new.nivel_acesso
  )
  execute function public.registrar_historico_cargo();

-- Registros que já existem não sabem o nível da época. Preenche só o período atual de cada pessoa
-- com o nível de hoje, para o cartão atual refletir o papel atual. Os anteriores ficam sem nível.
update public.colaborador_historico_cargos h
set nivel_acesso = c.nivel_acesso
from public.colaboradores_importados c
where h.id in (
    select distinct on (lower(colaborador_email)) id
    from public.colaborador_historico_cargos
    order by lower(colaborador_email), inicio desc, registrado_em desc
  )
  and lower(c.email) = lower(h.colaborador_email)
  and h.nivel_acesso = '';
