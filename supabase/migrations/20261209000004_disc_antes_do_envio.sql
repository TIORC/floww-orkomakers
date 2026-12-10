-- Novo fluxo: o candidato faz o teste DISC dentro do formulário, antes de enviar a candidatura.
-- A candidatura só é criada no envio, já com o resultado do DISC. Quem já fez o teste não refaz.

-- As funções da versão anterior (teste depois do envio) deixam de ser usadas.
drop function if exists public.reaproveitar_resultado_disc(uuid, text, date, text, text);
drop function if exists public.consultar_resultado_disc(uuid);

-- Código do DISC de uma pessoa que já concluiu o teste (ignora a inscrição p_excluir, se informada).
-- Pessoa = mesmo e-mail, mesmo telefone (só dígitos) ou mesmo nome com a mesma data de nascimento.
create or replace function public.buscar_codigo_disc_anterior(
  p_excluir uuid,
  p_nome text,
  p_data_nascimento date,
  p_email text,
  p_telefone text
)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select c.disc_codigo
  from public.candidaturas c
  where c.disc_concluido_em is not null
    and c.disc_codigo is not null
    and (p_excluir is null or c.id <> p_excluir)
    and (
      (coalesce(p_email, '') <> '' and lower(c.email) = lower(p_email))
      or (
        regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g') <> ''
        and regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g') = regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')
      )
      or (
        lower(btrim(c.nome)) = lower(btrim(p_nome))
        and c.data_nascimento = p_data_nascimento
      )
    )
  order by c.disc_concluido_em desc
  limit 1;
$$;

revoke all on function public.buscar_codigo_disc_anterior(uuid, text, date, text, text) from public;
grant execute on function public.buscar_codigo_disc_anterior(uuid, text, date, text, text) to anon, authenticated;
