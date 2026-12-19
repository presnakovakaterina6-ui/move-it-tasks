/**
 * Структура базы. Команды безопасно запускать повторно: create … if not exists.
 */

export const SCHEMA_SQL = `
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  code text,
  title text not null,
  status text not null default 'Не начато',
  type text not null default 'Сделать',
  block text,
  assignee text,
  due date,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  deleted_at timestamptz,
  constraint tasks_status_check check (status in ('Не начато', 'В работе', 'Проверить', 'Готово')),
  constraint tasks_type_check check (type in ('Сделать', 'Решить'))
);
create unique index if not exists tasks_code_unique on tasks (code) where deleted_at is null and code is not null;
create index if not exists tasks_assignee_idx on tasks (assignee) where deleted_at is null;

create table if not exists task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks (id) on delete cascade,
  author text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists task_comments_task_idx on task_comments (task_id, created_at);

create table if not exists metric_weeks (
  week_start date primary key,
  leads integer,
  booked integer,
  arrived integer,
  bought integer,
  revenue integer,
  ad_spend integer,
  reach integer,
  entered_by text not null default '',
  comment text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  date_from date not null,
  date_to date not null,
  arrived_goal integer,
  bought_goal integer,
  revenue_goal integer,
  cost_ceiling integer,
  constraint goals_range check (date_to >= date_from)
);

create table if not exists app_meta (
  key text primary key,
  value text not null
);
`;

/** Цель января 2027 из мастер-промпта. Заполняется один раз, дальше цели правят в дашборде. */
export function seedSql(): string {
  return `
insert into goals (title, date_from, date_to, arrived_goal, bought_goal, revenue_goal, cost_ceiling)
values ('Январь 2027 (11–31.01)', '2027-01-11', '2027-01-31', 40, 10, 3000, 75);
`;
}
