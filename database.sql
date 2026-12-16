begin;

create schema if not exists task_manager_extended;

create table if not exists task_manager_extended.categories (
    id bigint generated always as identity primary key,
    name text not null unique check (btrim(name) <> '')
);

create table if not exists task_manager_extended.tasks (
    id bigint generated always as identity primary key,
    title text not null check (btrim(title) <> ''),
    description text,
    completed boolean not null default false,
    category_id bigint not null references task_manager_extended.categories(id)
);

alter table task_manager_extended.tasks
    add column if not exists color text check (color in ('blue', 'green', 'red', 'yellow'));

create index if not exists tasks_category_id_idx
    on task_manager_extended.tasks (category_id);

alter table task_manager_extended.categories enable row level security;
alter table task_manager_extended.tasks enable row level security;

grant usage on schema task_manager_extended to anon;
grant select, insert (name) on task_manager_extended.categories to anon;
grant select, delete, insert (title, description, completed, category_id, color),
    update (title, description, completed, category_id, color)
    on task_manager_extended.tasks to anon;

do $$
begin
    if not exists (select 1 from pg_policies where schemaname = 'task_manager_extended'
                   and tablename = 'categories' and policyname = 'read_categories') then
        create policy read_categories on task_manager_extended.categories
            for select to anon using (true);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'task_manager_extended'
                   and tablename = 'categories' and policyname = 'add_categories') then
        create policy add_categories on task_manager_extended.categories
            for insert to anon with check (true);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'task_manager_extended'
                   and tablename = 'tasks' and policyname = 'manage_tasks') then
        create policy manage_tasks on task_manager_extended.tasks
            for all to anon using (true) with check (true);
    end if;
end;
$$;

insert into task_manager_extended.categories (name)
values ('University'), ('Work'), ('Personal')
on conflict (name) do nothing;

notify pgrst, 'reload schema';
commit;
