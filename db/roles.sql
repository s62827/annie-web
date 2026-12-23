-- 建立兩個角色。在 Neon 主控台的 SQL Editor 執行，可以重複執行。
--
--   web_owner  擁有資料表。只在自己的電腦執行 db:setup 和 db:seed 時使用。
--   web_build  唯讀，只看得到已發布的內容。部署平台建置網站時使用。
--
-- 一定要用 SQL 建立。在 Neon 主控台按鈕建立的角色會自動加入 neon_superuser，權限太大。
-- 執行順序：這個檔案 → 設定密碼（最下面）→ npm run db:setup。

do $$
begin
  if not exists (select from pg_roles where rolname = 'web_owner') then
    create role web_owner nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'web_build') then
    create role web_build nologin;
  end if;
end
$$;

-- 讓目前登入的 Neon 預設角色可以在表格編輯器修改 web_owner 的資料表
grant web_owner to current_user;

do $$
begin
  execute format('grant connect on database %I to web_owner, web_build', current_database());
end
$$;

grant usage, create on schema public to web_owner;
grant usage on schema public to web_build;

-- web_build 能讀哪些東西由 schema.sql 決定（只有 published_ 開頭的檢視表），這裡再加一層限制
alter role web_build set default_transaction_read_only = on;
alter role web_build set statement_timeout = '15s';
alter role web_build connection limit 5;

-- 設定密碼。把引號裡換成兩組不同的隨機密碼，去掉行首的 -- 再執行。
-- 密碼不要存回這個檔案。產生密碼：
--   node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
--
-- alter role web_owner login password '換成第一組密碼';
-- alter role web_build login password '換成第二組密碼';
