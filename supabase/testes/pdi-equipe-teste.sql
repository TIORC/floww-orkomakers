-- Dados de TESTE para a tela Gestão dos Planos de Desenvolvimento.
-- Cria 5 colaboradores fictícios (@teste.local) liderados por TI Maracas, no setor TI, sem nenhum PDI (para você criar os planos pela tela).
-- Rode no SQL Editor do Supabase. Para apagar tudo, rode o bloco de limpeza no fim (está comentado).

-- 1) TI Maracas no setor TI (ajuste o e-mail se precisar).
update public.colaboradores_importados
set departamento = 'TI'
where lower(email) = lower('timaracas@orcoma.com.br');

-- 2) Colaboradores fictícios liderados por TI Maracas.
insert into public.colaboradores_importados
  (id_planilha, nome, nome_completo, email, cargo, cargo_visivel, departamento,
   gestor_direto, gestor_direto_email, situacao, papel)
values
  ('TESTE-PDI-01', 'Ana Teste',   'Ana Teste PDI',   'ana.teste@teste.local',   'Analista',  'Analista de TI',    'TI', 'TI Maracas', 'timaracas@orcoma.com.br', 'Ativo', 'colaborador'),
  ('TESTE-PDI-02', 'Bruno Teste', 'Bruno Teste PDI', 'bruno.teste@teste.local', 'Dev Jr',    'Desenvolvedor Jr',  'TI', 'TI Maracas', 'timaracas@orcoma.com.br', 'Ativo', 'colaborador'),
  ('TESTE-PDI-03', 'Carla Teste', 'Carla Teste PDI', 'carla.teste@teste.local', 'Dev Pleno', 'Desenvolvedora Pleno', 'TI', 'TI Maracas', 'timaracas@orcoma.com.br', 'Ativo', 'colaborador'),
  ('TESTE-PDI-04', 'Diego Teste', 'Diego Teste PDI', 'diego.teste@teste.local', 'Suporte',   'Suporte de TI',     'TI', 'TI Maracas', 'timaracas@orcoma.com.br', 'Ativo', 'colaborador'),
  ('TESTE-PDI-05', 'Elisa Teste', 'Elisa Teste PDI', 'elisa.teste@teste.local', 'Analista',  'Analista de TI',    'TI', 'TI Maracas', 'timaracas@orcoma.com.br', 'Ativo', 'colaborador')
on conflict (email) do nothing;

-- 3) Sem PDIs: remove planos de teste que já existirem, para os cinco começarem sem PDI.
delete from public.planos_desenvolvimento where colaborador_email like '%@teste.local';

-- LIMPEZA (apague o comentário para rodar):
-- delete from public.planos_desenvolvimento where colaborador_email like '%@teste.local';
-- delete from public.colaboradores_importados where email like '%@teste.local';
