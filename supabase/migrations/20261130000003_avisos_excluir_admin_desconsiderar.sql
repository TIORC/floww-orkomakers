-- Minhas Solicitações (Horas Extras e Horas Faltas):
-- - Excluir a própria solicitação: só Administradores e Desenvolvedor do Sistema.
--   Usa o papel protegido de user_roles (seguranca_administracao), não o nivel_acesso editável.
-- - Desconsiderar a própria solicitação: só Gestores (líderes). Não apaga o aviso: ele só some da
--   lista do próprio líder. Quem decide no fluxo de aprovação continua vendo o aviso normalmente.

drop policy if exists "avisos: excluir proprio desenvolvedor" on public.avisos;
drop policy if exists "avisos: excluir proprio administracao" on public.avisos;
create policy "avisos: excluir proprio administracao"
  on public.avisos for delete
  to authenticated
  using (
    lower(solicitante_email) = lower(auth.jwt() ->> 'email')
    and public.seguranca_administracao()
  );

create table if not exists public.avisos_desconsiderados (
  aviso_id uuid not null references public.avisos (id) on delete cascade,
  colaborador_email text not null,
  criado_em timestamptz not null default now(),
  primary key (aviso_id, colaborador_email)
);

alter table public.avisos_desconsiderados enable row level security;

grant select, insert on public.avisos_desconsiderados to authenticated;
grant all on public.avisos_desconsiderados to service_role;

-- Cada pessoa só lê as próprias marcações.
drop policy if exists "avisos desconsiderados: ler proprios" on public.avisos_desconsiderados;
create policy "avisos desconsiderados: ler proprios"
  on public.avisos_desconsiderados for select
  to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email'));

-- Só Gestores desconsideram, e só solicitações que eles mesmos enviaram.
drop policy if exists "avisos desconsiderados: gestor desconsidera proprio" on public.avisos_desconsiderados;
create policy "avisos desconsiderados: gestor desconsidera proprio"
  on public.avisos_desconsiderados for insert
  to authenticated
  with check (
    lower(colaborador_email) = lower(auth.jwt() ->> 'email')
    and public.seguranca_tem_papel(array['gestor'])
    and exists (
      select 1
      from public.avisos a
      where a.id = aviso_id
        and lower(a.solicitante_email) = lower(colaborador_email)
    )
  );
