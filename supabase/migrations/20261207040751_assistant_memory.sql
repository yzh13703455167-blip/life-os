alter table life.profiles add column memory_summary text check (length(memory_summary)<=4000);
create index if not exists recent_signals on life.events(user_id,kind,at desc,id desc);

