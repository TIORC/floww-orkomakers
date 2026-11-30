-- Abrir e fechar as inscrições de cada vaga. É separado do status da vaga: uma vaga pode estar ativa
-- com as inscrições fechadas. Começa fechada, então nenhum link fica aberto sem decisão da gestão.
-- Fica em coluna própria (e não em detalhes) porque o formulário da vaga regrava detalhes inteiro.

alter table public.vagas add column if not exists inscricoes_abertas boolean not null default false;
