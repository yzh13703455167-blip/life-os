-- Only the Functions backend may log in as this role. Set its password outside migrations.
create role life_runtime nologin noinherit;
grant life_runtime to postgres;
grant life_member to life_runtime;
grant usage on schema life to life_runtime;
grant select (hash,user_id,scope) on life.tokens to life_runtime;
grant select (user_id,next_check), update(next_check) on life.profiles to life_runtime;
grant select (user_id,status,due) on life.outbox to life_runtime;
grant select,update(runs) on life.job_totals to life_runtime;
create policy credential_lookup on life.tokens for select to life_runtime using(true);
create policy due_accounts on life.profiles for select to life_runtime using(true);
create policy lock_due_accounts on life.profiles for update to life_runtime using(true) with check(false);
create policy due_messages on life.outbox for select to life_runtime using(true);
create policy read_job_counter on life.job_totals for select to life_runtime using(true);
create policy increment_job_counter on life.job_totals for update to life_runtime using(true) with check(singleton);
