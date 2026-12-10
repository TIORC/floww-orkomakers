-- Cada pessoa faz o teste DISC uma única vez.
-- Pessoa já avaliada = mesmo e-mail, mesmo telefone (só dígitos) ou mesmo nome com a mesma data de nascimento.
-- Nome sozinho não identifica ninguém (há homônimos), por isso a data de nascimento entra junto.

-- 1) Resultado já registrado para a inscrição (o próprio candidato consulta pelo id, que só ele recebeu).
create or replace function public.consultar_resultado_disc(p_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select c.disc_codigo
  from public.candidaturas c
  where c.id = p_id
    and c.disc_concluido_em is not null
  limit 1;
$$;

-- 2) Nova inscrição de uma pessoa que já fez o teste: copia o resultado anterior, sem refazer.
create or replace function public.reaproveitar_resultado_disc(
  p_id uuid,
  p_nome text,
  p_data_nascimento date,
  p_email text,
  p_telefone text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
  v_telefone text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
begin
  select c.disc_codigo
    into v_codigo
  from public.candidaturas c
  where c.id <> p_id
    and c.disc_concluido_em is not null
    and c.disc_codigo is not null
    and (
      (coalesce(p_email, '') <> '' and lower(c.email) = lower(p_email))
      or (v_telefone <> '' and regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g') = v_telefone)
      or (
        lower(btrim(c.nome)) = lower(btrim(p_nome))
        and c.data_nascimento = p_data_nascimento
      )
    )
  order by c.disc_concluido_em desc
  limit 1;

  if v_codigo is null then
    return false;
  end if;

  update public.candidaturas
  set disc_codigo = v_codigo,
      disc_concluido_em = now()
  where id = p_id
    and disc_concluido_em is null;

  return found;
end;
$$;

revoke all on function public.consultar_resultado_disc(uuid) from public;
grant execute on function public.consultar_resultado_disc(uuid) to anon, authenticated;

revoke all on function public.reaproveitar_resultado_disc(uuid, text, date, text, text) from public;
grant execute on function public.reaproveitar_resultado_disc(uuid, text, date, text, text) to anon, authenticated;
