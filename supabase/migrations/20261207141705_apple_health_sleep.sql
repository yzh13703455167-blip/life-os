create table life.health_sleep_samples (
 user_id uuid not null references life.profiles on delete cascade,
 sample_key text not null,
 start_at double precision not null,
 end_at double precision not null check (end_at > start_at),
 stage text not null check (stage in ('in_bed','asleep','awake','core','deep','rem')),
 source text,
 primary key(user_id,sample_key)
);

create table life.health_sleep_nights (
 user_id uuid not null references life.profiles on delete cascade,
 wake_day date not null,
 event_id uuid not null,
 summary jsonb not null,
 primary key(user_id,wake_day),
 foreign key(user_id,event_id) references life.events on delete cascade
);

alter table life.profiles add column health_sleep_synced_at double precision;
alter table life.health_sleep_samples enable row level security;
alter table life.health_sleep_nights enable row level security;
create policy owner on life.health_sleep_samples to life_member
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy owner on life.health_sleep_nights to life_member
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
grant select,insert,update,delete on life.health_sleep_samples,life.health_sleep_nights to life_member;

create table life.health_sleep_ids (
 user_id uuid not null,
 sample_uuid uuid not null,
 sample_key text not null,
 primary key(user_id,sample_uuid),
 foreign key(user_id,sample_key) references life.health_sleep_samples on delete cascade
);
alter table life.health_sleep_ids enable row level security;
create policy owner on life.health_sleep_ids to life_member
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
grant select,insert,delete on life.health_sleep_ids to life_member;
