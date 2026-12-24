-- Private schema is never added to PostgREST's exposed schemas.
create schema life;
create role life_member nologin;
grant life_member to postgres;
revoke all on schema life from public;
grant usage on schema life to life_member;
create table life.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 settings jsonb not null default '{}', next_check double precision,
 requests bigint not null default 0, checks bigint not null default 0
);
create index due_profiles on life.profiles(next_check) where next_check is not null;
create table life.devices (
 user_id uuid references life.profiles on delete cascade, device_id text not null,
 primary key(user_id,device_id)
);
create table life.events (
 user_id uuid references life.profiles on delete cascade, id uuid not null, device text not null,
 kind text not null, at double precision not null, app text, value int, label text,
 primary key(user_id,id), foreign key(user_id,device) references life.devices
);
create index recent_events on life.events(user_id,at desc,id);
create index recent_signals on life.events(user_id,kind,at desc,id desc);
create index device_edges on life.events(user_id,device,at,id) where kind in ('app_open','app_close');
create table life.sessions (
 user_id uuid not null, id uuid not null, device text not null, app text not null,
 start_at double precision not null, end_at double precision, quality text not null,
 primary key(user_id,id), foreign key(user_id,id) references life.events on delete cascade
);
create index recent_sessions on life.sessions(user_id,start_at desc);
-- Sleep and self reports share the immutable event's timestamp and deduplication key.
create view life.sleep_records with (security_invoker=true) as
 select user_id,id,at,value as minutes from life.events where kind='sleep';
create view life.checkins with (security_invoker=true) as
 select user_id,id,at,kind,value from life.events where kind in ('energy','mood');
create table life.alerts (
 user_id uuid references life.profiles on delete cascade, id uuid not null,
 rule text not null, incident text not null, ordinal int not null, at double precision not null,
 context jsonb not null, primary key(user_id,id), unique(user_id,rule,incident,ordinal)
);
create index recent_alerts on life.alerts(user_id,at desc);
create table life.feedback (
 user_id uuid not null, id uuid not null, alert_id uuid not null, at double precision not null,
 choice text not null, primary key(user_id,id), foreign key(user_id,alert_id) references life.alerts on delete cascade
);
create index recent_feedback on life.feedback(user_id,at desc);
create table life.messages (
 user_id uuid references life.profiles on delete cascade, id uuid not null, at double precision not null,
 role text not null, body text not null, alert_id uuid, primary key(user_id,id),
 foreign key(user_id,alert_id) references life.alerts
);
create index recent_messages on life.messages(user_id,at desc);
create table life.tokens (
 user_id uuid references life.profiles on delete cascade, id uuid not null, hash text unique not null,
 scope text not null, at double precision not null, primary key(user_id,id)
);
create table life.outbox (
 user_id uuid not null, id uuid not null, channel text not null, status text not null default 'pending',
 attempts int not null default 0, due double precision not null, error_code text,
 primary key(user_id,id,channel), foreign key(user_id,id) references life.alerts on delete cascade
);
create index pending_delivery on life.outbox(due) where status='pending';
create table life.job_totals (singleton boolean primary key default true check(singleton), runs bigint not null default 0);
insert into life.job_totals default values;
alter table life.job_totals enable row level security;
do $$
declare t text;
begin
 foreach t in array array['profiles','devices','events','sessions','alerts','feedback','messages','tokens','outbox'] loop
  execute format('alter table life.%I enable row level security',t);
  execute format('create policy owner on life.%I to life_member using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',t);
  execute format('grant select,insert,update,delete on life.%I to life_member',t);
 end loop;
end $$;
grant usage on schema auth to life_member;
grant execute on function auth.uid() to life_member;
grant select on life.sleep_records,life.checkins to life_member;

