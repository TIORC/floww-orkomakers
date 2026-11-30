-- Inscrições de candidatos nas vagas (página pública /inscricao/<id da vaga>).
-- O envio e a leitura pública passam pelo servidor (service role): o candidato, sem login, nunca toca nas tabelas.
-- Usuários logados só leem as inscrições quando são gestão (papel protegido em user_roles).

create table if not exists public.candidaturas (
  id uuid primary key default gen_random_uuid(),
  vaga_id uuid not null references public.vagas (id) on delete cascade,
  nome text not null,
  email text not null,
  telefone text not null default '',
  -- Caminho do currículo no bucket privado (null quando não foi enviado).
  curriculo_caminho text,
  consentimento_lgpd boolean not null,
  criado_em timestamptz not null default now(),
  constraint candidaturas_nome_nao_vazio check (char_length(btrim(nome)) > 0),
  constraint candidaturas_consentimento check (consentimento_lgpd = true)
);

create index if not exists candidaturas_vaga_idx on public.candidaturas (vaga_id);
-- Uma inscrição por e-mail em cada vaga (também evita duplicidade por clique repetido).
create unique index if not exists candidaturas_vaga_email_key on public.candidaturas (vaga_id, lower(email));

alter table public.candidaturas enable row level security;

grant select on public.candidaturas to authenticated;
grant all on public.candidaturas to service_role;

drop policy if exists "candidaturas: gestao le" on public.candidaturas;
create policy "candidaturas: gestao le"
  on public.candidaturas for select
  to authenticated
  using (public.seguranca_tem_papel(array['desenvolvedor', 'administrador', 'gestor']));

-- Currículos: bucket privado, sem policy. Só o servidor grava, e os links são temporários.
insert into storage.buckets (id, name, public)
values ('curriculos-candidatos', 'curriculos-candidatos', false)
on conflict (id) do nothing;
