-- Mesma pessoa no teste DISC = mesmo nome e mesma data de nascimento.
-- E-mail e telefone deixam de identificar alguém: contas de teste e contatos compartilhados faziam
-- candidatos diferentes receberem o resultado de outra pessoa.
-- A assinatura é mantida para não quebrar quem chama a função.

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
    and lower(btrim(c.nome)) = lower(btrim(p_nome))
    and c.data_nascimento = p_data_nascimento
  order by c.disc_concluido_em desc
  limit 1;
$$;
