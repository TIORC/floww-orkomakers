-- Banco de Horas por região (Maracás, Jequié, Jaguaquara).
-- A região vem do campo "unidade" do cadastro (colaboradores_importados). Quem é de uma região não lê o banco de horas
-- de quem é de outra. Só Administrador e Desenvolvedor do Sistema passam por cima disso (policies "rh gerencia ..." da
-- migração 20261026000001, que continuam valendo).
-- Gestores (nivel_acesso = 'gestor') leem os espelhos de quem está na mesma região que eles, além do próprio.
-- Os dias seguem o espelho: a policy de banco_horas_dias consulta banco_horas_espelhos, e o RLS de espelhos é aplicado ali.

-- Região a partir do texto da unidade. Aceita variações ("Maracás", "MARACAS", "Maracás - Matriz").
create or replace function public.regiao_banco_horas(unidade text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when public.normalizar_nome_banco(unidade) like '%MARACAS%' then 'Maracás'
    when public.normalizar_nome_banco(unidade) like '%JEQUIE%' then 'Jequié'
    when public.normalizar_nome_banco(unidade) like '%JAGUAQUARA%' then 'Jaguaquara'
    else null
  end;
$$;

-- Região do espelho: pelo nome do colaborador no cadastro. Roda como security definer para não depender de quem
-- lê colaboradores_importados.
-- O parâmetro tem nome próprio (p_nome): "nome" seria lido como a coluna colaboradores_importados.nome.
create or replace function public.banco_horas_regiao_do_espelho(p_nome text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select public.regiao_banco_horas(c.unidade)
  from public.colaboradores_importados c
  where public.regiao_banco_horas(c.unidade) is not null
    and public.normalizar_nome_banco(p_nome) in (
      public.normalizar_nome_banco(c.nome),
      public.normalizar_nome_banco(c.nome_completo)
    )
  limit 1;
$$;

-- Região de quem está logado, só quando é gestor. Para os demais, retorna null e a policy não libera nada extra.
create or replace function public.banco_horas_regiao_do_gestor()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select public.regiao_banco_horas(c.unidade)
  from public.colaboradores_importados c
  where lower(c.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and c.nivel_acesso = 'gestor'
  limit 1;
$$;

revoke all on function public.regiao_banco_horas(text) from public;
revoke all on function public.banco_horas_regiao_do_espelho(text) from public;
revoke all on function public.banco_horas_regiao_do_gestor() from public;
grant execute on function public.regiao_banco_horas(text) to authenticated;
grant execute on function public.banco_horas_regiao_do_espelho(text) to authenticated;
grant execute on function public.banco_horas_regiao_do_gestor() to authenticated;

drop policy if exists "gestor le espelhos da propria regiao" on public.banco_horas_espelhos;
create policy "gestor le espelhos da propria regiao"
  on public.banco_horas_espelhos
  for select
  to authenticated
  using (
    public.banco_horas_regiao_do_gestor() is not null
    and public.banco_horas_regiao_do_espelho(banco_horas_espelhos.colaborador_nome)
      = public.banco_horas_regiao_do_gestor()
  );
