-- Identity: application users.
create table app_user (
  id            bigint generated always as identity primary key,
  username      varchar(50)  not null unique,
  password_hash varchar(100) not null,
  display_name  varchar(100) not null,
  role          varchar(20)  not null check (role in ('OWNER','ASSISTANT')),
  active        boolean      not null default true,
  created_at    timestamptz  not null,
  -- Every access token carries the user's token_version at login (claim "ver"). A request is refused when the claim no
  -- longer matches this column, so logout and password changes end all of that user's sessions immediately.
  token_version integer      not null default 0,
  -- The first owner and owner-reset accounts must replace temporary credentials before normal API use.
  must_change_password boolean not null default false
);

-- Usernames are unique ignoring case; the application also normalises new usernames.
create unique index ux_app_user_username_lower on app_user (lower(username));
