-- Modelo de certificado por curso (estilo, temas, assinatura). Nulo = certificado padrão.
alter table public.academy_cursos add column if not exists certificado_modelo jsonb;
