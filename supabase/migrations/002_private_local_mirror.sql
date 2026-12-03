-- Anonymous localhost sessions are bound to a server-issued cookie. Their
-- owner hashes are distinct from Supabase Auth UUIDs. Never fabricate an
-- auth.users row or expose service-role authorization to the browser.
begin;

create table if not exists public.medqr_local_records (
  kind text not null check (kind in ('assistantConversations', 'virtualPatientSessions')),
  record_id text not null,
  owner_id text not null,
  revision bigint not null check (revision > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (kind, record_id)
);

create index if not exists medqr_local_owner_records
  on public.medqr_local_records (owner_id, kind, updated_at desc);
alter table public.medqr_local_records enable row level security;
revoke all on table public.medqr_local_records from public, anon, authenticated;
grant select, insert, update, delete on public.medqr_local_records to service_role;

drop trigger if exists trg_medqr_local_updated_at on public.medqr_local_records;
create trigger trg_medqr_local_updated_at
  before update on public.medqr_local_records
  for each row execute function public.set_updated_at();

-- Parent/child ownership on the original authenticated schema must match.
-- NOT VALID retains historical rows for audit. New writes are checked now.
create unique index if not exists medqr_vp_owner_pair on public.vp_sessions(id, user_id);
create unique index if not exists medqr_assistant_owner_pair on public.assistant_conversations(id, user_id);
do $$
declare
  item record;
begin
  for item in select * from (values
    ('vp_messages', 'session_id', 'vp_sessions'),
    ('vp_examinations', 'session_id', 'vp_sessions'),
    ('vp_evaluations', 'session_id', 'vp_sessions'),
    ('assistant_messages', 'conversation_id', 'assistant_conversations')
  ) as x(child, parent_id, parent_table) loop
    if not exists (select 1 from pg_constraint where conname = 'medqr_owner_' || item.child
                   and conrelid = format('public.%I', item.child)::regclass) then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I, user_id) references public.%I(id,user_id) on delete cascade not valid',
        item.child, 'medqr_owner_' || item.child, item.parent_id, item.parent_table
      );
    end if;
  end loop;
end $$;
commit;
