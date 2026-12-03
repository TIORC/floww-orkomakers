-- Perfil DISC de cada colaborador (Analista, Planejador, Comunicador ou Executor). Nulo = ainda não mapeado.
alter table public.colaboradores_importados add column if not exists perfil_disc text;
alter table public.colaboradores_importados drop constraint if exists colaboradores_perfil_disc_valido;
alter table public.colaboradores_importados
  add constraint colaboradores_perfil_disc_valido
  check (perfil_disc is null or perfil_disc in ('Analista', 'Planejador', 'Comunicador', 'Executor'));
