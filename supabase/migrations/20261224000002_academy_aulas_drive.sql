-- Aulas da Academy podem vir do YouTube ou do Google Drive.
-- Cada aula guarda o ID da fonte dela: youtube_id (YouTube) ou drive_id (Google Drive).

alter table public.academy_aulas drop constraint if exists academy_aulas_youtube_id_check;
alter table public.academy_aulas alter column youtube_id drop not null;

alter table public.academy_aulas
  add column if not exists fonte text not null default 'youtube' check (fonte in ('youtube', 'drive')),
  add column if not exists drive_id text;

alter table public.academy_aulas drop constraint if exists academy_aulas_video_coerente;
alter table public.academy_aulas
  add constraint academy_aulas_video_coerente check (
    (fonte = 'youtube'
      and youtube_id is not null
      and youtube_id ~ '^[A-Za-z0-9_-]{11}$'
      and drive_id is null)
    or
    (fonte = 'drive'
      and drive_id is not null
      and drive_id ~ '^[A-Za-z0-9_-]{10,128}$'
      and youtube_id is null)
  );
