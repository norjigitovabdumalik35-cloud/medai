-- ============================================================================
-- MedQR AI 2.0 — Supabase / PostgreSQL Database Migration
-- Ikki mustaqil AI rejimi:
--   A. MedQR Virtual Bemor (vp_sessions, vp_messages, vp_examinations, vp_evaluations)
--   B. MedQR AI Yordamchi (assistant_conversations, assistant_messages)
--   C. API Monitoring (api_usage_logs)
-- Har bir jadvalda qat'iy RLS (Row-Level Security) siyosatlari sozlangan.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Avtomatik updated_at trigger funksiyasi
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- A. MEDQR VIRTUAL BEMOR JADVALLARI
-- ============================================================================

create table if not exists public.vp_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  case_id text not null,
  disease_name text not null,
  category_id text not null,
  category_name text not null,
  selection_mode text not null default 'manual' check (selection_mode in ('random', 'manual')),
  language text not null default 'uz' check (language in ('uz', 'ru', 'en')),
  patient_profile jsonb not null default '{}'::jsonb,
  student_diagnosis text,
  true_diagnosis text not null,
  total_score integer not null default 0 check (total_score between 0 and 100),
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_vp_sessions_user_created
  on public.vp_sessions (user_id, created_at desc);

create trigger trg_vp_sessions_updated_at
  before update on public.vp_sessions
  for each row execute function public.set_updated_at();

create table if not exists public.vp_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.vp_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('doctor', 'patient', 'system')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_vp_messages_session_created
  on public.vp_messages (session_id, created_at asc);

create table if not exists public.vp_examinations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.vp_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_type text not null,
  exam_name text not null,
  language text not null default 'uz' check (language in ('uz', 'ru', 'en')),
  report_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_vp_examinations_session
  on public.vp_examinations (session_id, created_at asc);

create table if not exists public.vp_evaluations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.vp_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_final boolean not null default false,
  total_score integer not null default 0 check (total_score between 0 and 100),
  criteria_scores jsonb not null default '{}'::jsonb,
  correct_tasks jsonb not null default '[]'::jsonb,
  missed_stages jsonb not null default '[]'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  safety_alert text,
  last_comment text,
  created_at timestamptz not null default now()
);

create index if not exists idx_vp_evaluations_session
  on public.vp_evaluations (session_id, created_at desc);

-- ============================================================================
-- B. MEDQR AI YORDAMCHI JADVALLARI (VIRTUAL BEMORDAN MUTLAQO ALOHIDA)
-- ============================================================================

create table if not exists public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Yangi tibbiy suhbat',
  language text not null default 'uz' check (language in ('uz', 'ru', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assistant_conversations_user_updated
  on public.assistant_conversations (user_id, updated_at desc);

create trigger trg_assistant_conversations_updated_at
  before update on public.assistant_conversations
  for each row execute function public.set_updated_at();

create table if not exists public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.assistant_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_assistant_messages_conv_created
  on public.assistant_messages (conversation_id, created_at asc);

-- ============================================================================
-- C. API SARFI VA MONITORING JADVALI (REJIMLAR BO'YICHA ALOHIDA)
-- ============================================================================

create table if not exists public.api_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  mode text not null check (mode in ('virtual_patient', 'ai_assistant')),
  operation text not null,
  language text not null default 'uz',
  status_code integer not null default 200,
  latency_ms integer not null default 0,
  prompt_chars integer not null default 0,
  response_chars integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_usage_mode_created
  on public.api_usage_logs (mode, created_at desc);

-- ============================================================================
-- D. ROW-LEVEL SECURITY (RLS) SIYOSATLARI
-- Har bir foydalanuvchi FAQAT o'z ma'lumotlarini ko'rishi va boshqarishi mumkin
-- ============================================================================

alter table public.vp_sessions enable row level security;
alter table public.vp_messages enable row level security;
alter table public.vp_examinations enable row level security;
alter table public.vp_evaluations enable row level security;
alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.api_usage_logs enable row level security;

-- Virtual Bemor RLS
create policy "vp_sessions_owner_all" on public.vp_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "vp_messages_owner_all" on public.vp_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "vp_examinations_owner_all" on public.vp_examinations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "vp_evaluations_owner_all" on public.vp_evaluations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- AI Yordamchi RLS
create policy "assistant_conversations_owner_all" on public.assistant_conversations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "assistant_messages_owner_all" on public.assistant_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Monitoring RLS (foydalanuvchi faqat o'z loglarini o'qiy oladi)
create policy "api_usage_owner_select" on public.api_usage_logs
  for select using (auth.uid() = user_id);
