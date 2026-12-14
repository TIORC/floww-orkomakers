-- Complemento do histórico de cargos: guarda a foto da pessoa no início de cada período.
-- O cartão atual mostra a foto de agora; os anteriores mostram a foto de quando a pessoa entrou naquele cargo.
-- Trocar só a foto (sem mudar cargo, departamento ou nível) não cria período novo.

alter table public.colaborador_historico_cargos
  add column if not exists foto_url text not null default '';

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
      (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, foto_url, inicio, origem)
    values (
      new.email,
      coalesce(new.cargo, ''),
      coalesce(new.cargo_visivel, ''),
      coalesce(new.departamento, ''),
      coalesce(new.nivel_acesso, ''),
      coalesce(new.foto_url, ''),
      coalesce(public.data_br_para_data(new.data_admissao), current_date),
      'inicial'
    );
  else
    insert into public.colaborador_historico_cargos
      (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, foto_url, inicio, origem)
    values (
      new.email,
      coalesce(new.cargo, ''),
      coalesce(new.cargo_visivel, ''),
      coalesce(new.departamento, ''),
      coalesce(new.nivel_acesso, ''),
      coalesce(new.foto_url, ''),
      current_date,
      'alteracao'
    );
  end if;
  return null;
end;
$$;

-- Registros que já existem recebem a foto atual da pessoa (não há foto anterior guardada).
update public.colaborador_historico_cargos h
set foto_url = c.foto_url
from public.colaboradores_importados c
where lower(c.email) = lower(h.colaborador_email)
  and h.foto_url = ''
  and coalesce(c.foto_url, '') <> '';
