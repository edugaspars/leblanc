-- =====================================================================
-- App de tarefas pessoal — esquema do banco (Supabase / Postgres)
--
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo
-- inteiro e clique em "Run". Pode rodar de novo sem problema.
--
-- Segurança:
--   1. Row Level Security: cada linha pertence a um usuário e só ele a vê.
--   2. Lista de e-mails permitidos: qualquer conta que não esteja na lista
--      é recusada no momento do cadastro, mesmo que alguém descubra o
--      endereço do app. Depois de rodar este arquivo, rode também:
--        insert into private.allowed_emails (email) values ('seu-email@gmail.com');
-- =====================================================================

-- ---------------------------------------------------------------------
-- Lista de e-mails permitidos (fica num schema que a API não expõe)
-- ---------------------------------------------------------------------
create schema if not exists private;

create table if not exists private.allowed_emails (
  email text primary key
);

create or replace function private.check_allowed_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.allowed_emails a
    where lower(a.email) = lower(new.email)
  ) then
    raise exception 'Este e-mail não tem acesso a este app.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_allowed_email on auth.users;
create trigger check_allowed_email
  before insert on auth.users
  for each row execute function private.check_allowed_email();

-- ---------------------------------------------------------------------
-- Projetos
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  color text not null default '#6366f1',
  -- aparece quando o modo apresentação está ligado
  show_in_presentation boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Tarefas
-- ---------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  title text not null check (char_length(title) between 1 and 300),
  notes text not null default '',
  assignee text not null default '',
  due_date date,
  -- 1 = alta, 2 = média, 3 = baixa
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'aguardando'
    check (status in ('aguardando', 'andamento', 'aprovacao', 'concluida')),
  -- subtarefas: [{ "id": "...", "text": "...", "done": false }]
  checklist jsonb not null default '[]'::jsonb,
  -- recorrência: null ou { "freq": "daily"|"weekly"|"monthly", "interval": 1,
  --                        "weekdays": [1,3], "monthday": 10 }
  recurrence jsonb,
  completed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_user_archived_idx on public.tasks (user_id, archived_at);
create index if not exists tasks_project_idx on public.tasks (project_id);

-- updated_at automático
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_projects on public.projects;
create trigger touch_projects before update on public.projects
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_tasks on public.tasks;
create trigger touch_tasks before update on public.tasks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security: só o dono enxerga e altera as próprias linhas
-- ---------------------------------------------------------------------
alter table public.projects enable row level security;
alter table public.tasks enable row level security;

drop policy if exists "dono" on public.projects;
create policy "dono" on public.projects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "dono" on public.tasks;
create policy "dono" on public.tasks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      project_id is null
      or exists (
        select 1 from public.projects p
        where p.id = project_id and p.user_id = (select auth.uid())
      )
    )
  );

-- Visitantes sem login não têm acesso nenhum
revoke all on public.projects, public.tasks from anon;
grant select, insert, update, delete on public.projects, public.tasks to authenticated;

-- ---------------------------------------------------------------------
-- Sincronização em tempo real entre aparelhos
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and tablename = 'tasks'
    ) then
      alter publication supabase_realtime add table public.tasks;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and tablename = 'projects'
    ) then
      alter publication supabase_realtime add table public.projects;
    end if;
  end if;
end;
$$;
