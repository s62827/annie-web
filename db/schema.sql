-- 網站內容的資料表。由 npm run db:setup 以 web_owner 執行，可以重複執行，不會刪除資料。

-- ---------------------------------------------------------------- 共用

do $$
begin
  if not exists (
    select from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'content_status' and n.nspname = 'public'
  ) then
    create type public.content_status as enum ('draft', 'published');
  end if;
end
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- 發布時沒填時間，就用現在
create or replace function public.fill_published_at() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end
$$;

-- 檢查 jsonb 欄位：必須是陣列，每一筆只能有列出的欄位，值都是文字，required 不能空白
create or replace function public.is_item_list(items jsonb, required text[], optional text[] default '{}')
returns boolean language sql immutable parallel safe set search_path = pg_catalog as $$
  select jsonb_typeof(items) = 'array' and not exists (
    select from jsonb_array_elements(case jsonb_typeof(items) when 'array' then items else '[]' end) as item
    where jsonb_typeof(item) <> 'object'
      or exists (select from unnest(required) as k where btrim(coalesce(item ->> k, '')) = '')
      or exists (
        select from jsonb_each(case jsonb_typeof(item) when 'object' then item else '{}' end) as f
        where f.key <> all (required || optional) or jsonb_typeof(f.value) <> 'string'
      )
  )
$$;

-- 檢查文字陣列：沒有空白或 null 的項目
create or replace function public.is_text_list(items text[])
returns boolean language sql immutable parallel safe set search_path = pg_catalog as $$
  select not exists (select from unnest(items) as x where btrim(coalesce(x, '')) = '')
$$;

-- 聯絡方式的 href 只能留空，或以 https:// 或 mailto: 開頭
create or replace function public.has_safe_links(items jsonb)
returns boolean language sql immutable parallel safe set search_path = pg_catalog as $$
  select not exists (
    select from jsonb_array_elements(case jsonb_typeof(items) when 'array' then items else '[]' end) as item
    where coalesce(item ->> 'href', '') !~ '^((https://|mailto:)[^[:space:]]+)?$'
  )
$$;

-- ---------------------------------------------------------------- 專案

create table if not exists public.projects (
  id          bigint generated always as identity primary key,
  slug        text not null unique,
  status      public.content_status not null default 'draft',
  sort_order  integer not null default 100,
  title       text not null,
  title_lines text[] not null default '{}',
  summary     text not null default '',
  role        text not null default '',
  period      text not null default '',
  stack       text[] not null default '{}',
  scale       jsonb not null default '[]',
  work        jsonb not null default '[]',
  challenges  jsonb not null default '[]',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint projects_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  constraint projects_title_length check (length(btrim(title)) between 1 and 120),
  constraint projects_title_lines_format check (public.is_text_list(title_lines)),
  constraint projects_stack_format check (public.is_text_list(stack)),
  constraint projects_scale_format check (public.is_item_list(scale, '{value,label}')),
  constraint projects_work_format check (public.is_item_list(work, '{title,body}', '{status}')),
  constraint projects_challenges_format check (public.is_item_list(challenges, '{title,problem,approach}')),
  constraint projects_ready_to_publish check (
    status = 'draft' or (btrim(summary) <> '' and btrim(role) <> '' and btrim(period) <> '' and cardinality(stack) > 0)
  )
);

-- 後來加上的欄位。已經建立過的資料表也會補上
alter table public.projects
  add column if not exists repo text not null default ''
    constraint projects_repo_link check (repo ~ '^(https://[^[:space:]]+)?$'),
  add column if not exists demo text not null default ''
    constraint projects_demo_link check (demo ~ '^(https://[^[:space:]]+)?$');

comment on column public.projects.repo is '程式碼網址，可留空。和 GitHub 帶入的專案相同時，以這一列為準';
comment on column public.projects.demo is '成品網址，可留空';
comment on column public.projects.slug is '網址用的名稱，小寫英文、數字和連字號，例如 medical-exam-bank';
comment on column public.projects.status is 'draft 不會出現在網站，published 會';
comment on column public.projects.sort_order is '數字小的排前面，第一個是主要專案';
comment on column public.projects.title_lines is '大標題的斷行，可留空';
comment on column public.projects.scale is '[{"value":"14 萬多","label":"道題目"}]';
comment on column public.projects.work is '[{"title":"…","body":"…","status":"可省略"}]';
comment on column public.projects.challenges is '[{"title":"…","problem":"…","approach":"…"}]';

create index if not exists projects_published_order on public.projects (sort_order, id) where status = 'published';

-- ---------------------------------------------------------------- 文章

create table if not exists public.posts (
  id           bigint generated always as identity primary key,
  slug         text not null unique,
  status       public.content_status not null default 'draft',
  title        text not null,
  summary      text not null default '',
  body         text not null default '',
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint posts_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  constraint posts_title_length check (length(btrim(title)) between 1 and 120),
  constraint posts_summary_length check (length(summary) <= 300),
  constraint posts_body_length check (length(body) <= 200000),
  constraint posts_ready_to_publish check (
    status = 'draft' or (btrim(summary) <> '' and btrim(body) <> '' and published_at is not null)
  )
);

comment on column public.posts.slug is '網址用的名稱，小寫英文、數字和連字號';
comment on column public.posts.summary is '列表和分享預覽用的簡介，300 字以內';
comment on column public.posts.body is 'Markdown。HTML 會原樣顯示成文字';
comment on column public.posts.published_at is '發布時留空會自動填入現在。填未來時間，要等時間到之後的下一次建置才會出現';

create index if not exists posts_published_time on public.posts (published_at desc, id) where status = 'published';

-- ---------------------------------------------------------------- 個人資料（只有一列）

create table if not exists public.profile (
  id         smallint primary key default 1,
  about      text not null default '',
  education  jsonb not null default '[]',
  experience jsonb not null default '[]',
  about_me   text[] not null default '{}',
  contacts   jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  constraint profile_single_row check (id = 1),
  constraint profile_about_me_format check (public.is_text_list(about_me)),
  constraint profile_contacts_format check (public.is_item_list(contacts, '{label}', '{href}')),
  constraint profile_contacts_links check (public.has_safe_links(contacts))
);

-- 還沒確定的欄位可以留空，頁面會略過
alter table public.profile
  drop constraint if exists profile_education_format,
  drop constraint if exists profile_experience_format,
  add constraint profile_education_format check (public.is_item_list(education, '{school}', '{degree,period}')),
  add constraint profile_experience_format check (public.is_item_list(experience, '{period}', '{company,title,body}'));

comment on table public.profile is '公開的個人資料。填在這裡的內容都會出現在網站上';
comment on column public.profile.education is '[{"school":"…","degree":"可留空","period":"可留空"}]';
comment on column public.profile.experience is '[{"period":"…","company":"可留空","title":"可留空","body":"可留空"}]';
comment on column public.profile.about_me is '興趣、個性等小事，一項一句';
comment on column public.profile.contacts is '[{"label":"GitHub","href":"https://…"}]，href 留空只顯示文字';

-- ---------------------------------------------------------------- 居民的補充問答

create table if not exists public.resident_topics (
  id         bigint generated always as identity primary key,
  resident   text not null,
  ask        text not null,
  answer     text[] not null default '{}',
  status     public.content_status not null default 'draft',
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint resident_topics_unique_ask unique (resident, ask),
  constraint resident_topics_resident_format check (resident ~ '^[a-z][a-z0-9-]*$'),
  constraint resident_topics_ask_length check (length(btrim(ask)) between 1 and 40),
  constraint resident_topics_answer_format check (public.is_text_list(answer)),
  constraint resident_topics_ready_to_publish check (status = 'draft' or cardinality(answer) > 0)
);

comment on column public.resident_topics.resident is '居民的 id，見 src/content/residents.ts，例如 keeper、miller';
comment on column public.resident_topics.answer is '一句一頁。ask 和原有問題相同時，會取代原本的回答';

create index if not exists resident_topics_published_order
  on public.resident_topics (resident, sort_order, id) where status = 'published';

-- ---------------------------------------------------------------- 觸發器

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'posts', 'profile', 'resident_topics'] loop
    execute format(
      'create or replace trigger touch_updated_at before update on public.%I
         for each row when (old.* is distinct from new.*) execute function public.touch_updated_at()', t);
  end loop;
end
$$;

create or replace trigger fill_published_at before insert or update on public.posts
  for each row execute function public.fill_published_at();

-- ---------------------------------------------------------------- 網站讀取的範圍
-- web_build 只能讀這些檢視表，拿到它的連線字串也看不到草稿。

drop view if exists public.published_projects, public.published_posts, public.published_profile, public.published_resident_topics;

create view public.published_projects as
  select id, slug, sort_order, title, title_lines, summary, role, period, stack, scale, work, challenges, repo, demo, updated_at
  from public.projects where status = 'published';

create view public.published_posts as
  select id, slug, title, summary, body, published_at, updated_at
  from public.posts where status = 'published' and published_at <= now();

create view public.published_profile as
  select about, education, experience, about_me, contacts, updated_at from public.profile;

create view public.published_resident_topics as
  select id, resident, ask, answer, sort_order
  from public.resident_topics where status = 'published';

do $$
begin
  if exists (select from pg_roles where rolname = 'web_build') then
    revoke all on all tables in schema public from web_build;
    grant select on public.published_projects, public.published_posts, public.published_profile,
      public.published_resident_topics to web_build;
  else
    raise warning '找不到 web_build 角色。請先執行 db/roles.sql，再執行一次 npm run db:setup。';
  end if;
end
$$;
