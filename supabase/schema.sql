-- DZ MobilisCare Experience - proposed Supabase (PostgreSQL) schema
-- Run in the Supabase SQL editor. No real keys belong in this file.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text unique not null,
  full_name text not null,
  email text,
  role text not null default 'customer' check (role in ('customer','admin')),
  status text not null default 'active' check (status in ('active','suspended')),
  balance_da numeric(12,2) not null default 0,
  sim_type text not null default 'eSIM',
  account_type text not null default 'prepaid' check (account_type in ('prepaid','postpaid')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.packages (
  id bigint generated always as identity primary key,
  slug text unique not null,
  category text not null check (category in ('internet','daily','weekly','monthly','calls','sms','combined')),
  name_ar text not null, name_fr text not null, name_en text not null,
  description_ar text default '', description_fr text default '', description_en text default '',
  price_da numeric(12,2) not null,
  data_gb numeric(10,2) not null default 0,
  call_minutes int not null default 0,       -- -1 = unlimited
  sms_count int not null default 0,          -- -1 = unlimited
  validity_days int not null,
  published boolean not null default true,
  popular boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  package_id bigint references public.packages (id),
  data_total_gb numeric(10,2) not null default 0,
  data_used_gb numeric(10,2) not null default 0,
  call_total_minutes int not null default 0,
  call_used_minutes int not null default 0,
  sms_total int not null default 0,
  sms_used int not null default 0,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active','expired','replaced')),
  created_at timestamptz not null default now()
);
create index subscriptions_user_status_idx on public.subscriptions (user_id, status);

create table public.transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('recharge','activation','invoice_payment','adjustment')),
  amount_da numeric(12,2) not null,
  method text not null default 'demo_card',
  status text not null default 'completed' check (status in ('completed','pending','failed')),
  reference text unique not null,
  target_phone text default '',
  created_at timestamptz not null default now()
);
create index transactions_user_created_idx on public.transactions (user_id, created_at desc);

create table public.invoices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  number text unique not null,
  period_label text not null,
  amount_da numeric(12,2) not null,
  status text not null default 'unpaid' check (status in ('paid','unpaid','overdue')),
  issued_at timestamptz not null default now(),
  due_at timestamptz not null,
  paid_at timestamptz,
  details jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table public.complaints (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reference text unique not null,
  category text not null,
  subject text not null,
  details text not null,
  status text not null default 'submitted'
    check (status in ('submitted','under_review','in_progress','resolved','closed')),
  attachment_path text,  -- Supabase Storage object path
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.complaint_replies (
  id bigint generated always as identity primary key,
  complaint_id bigint not null references public.complaints (id) on delete cascade,
  author_id uuid references public.profiles (id),
  author_role text not null check (author_role in ('customer','support')),
  body text not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null default 'announcement',
  title_ar text not null, title_fr text default '', title_en text default '',
  body_ar text default '', body_fr text default '', body_en text default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_read_idx on public.notifications (user_id, read);

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  language text not null default 'ar' check (language in ('ar','fr','en')),
  theme text not null default 'system' check (theme in ('light','dark','system')),
  push_enabled boolean not null default true
);

create table public.agencies (
  id bigint generated always as identity primary key,
  place_id text unique not null,
  name text not null,
  address text default '', locality text default '', region text default '',
  lat double precision not null, lng double precision not null,
  phone text default '',
  hours jsonb not null default '[]'
);

create table public.admin_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- Row Level Security ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.packages enable row level security;
alter table public.subscriptions enable row level security;
alter table public.transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_replies enable row level security;
alter table public.notifications enable row level security;
alter table public.user_settings enable row level security;
alter table public.agencies enable row level security;
alter table public.admin_roles enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles where user_id = auth.uid());
$$;

-- Users see and edit only their own rows; admins see everything.
create policy "own profile" on public.profiles
  for all using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy "public packages" on public.packages
  for select using (published or public.is_admin());
create policy "admin packages" on public.packages
  for all using (public.is_admin()) with check (public.is_admin());
create policy "own subscriptions" on public.subscriptions
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "own transactions" on public.transactions
  for select using (user_id = auth.uid() or public.is_admin());
create policy "own invoices" on public.invoices
  for select using (user_id = auth.uid() or public.is_admin());
create policy "own complaints" on public.complaints
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "complaint replies" on public.complaint_replies
  for all using (
    public.is_admin() or exists (
      select 1 from public.complaints c
      where c.id = complaint_id and c.user_id = auth.uid()))
  with check (
    public.is_admin() or exists (
      select 1 from public.complaints c
      where c.id = complaint_id and c.user_id = auth.uid()));
create policy "own notifications" on public.notifications
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "own settings" on public.user_settings
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "public agencies" on public.agencies for select using (true);
create policy "admin roles" on public.admin_roles
  for all using (public.is_admin()) with check (public.is_admin());

-- Balance changes, activations and payments must run in Edge Functions with
-- the service-role key on the server only. Never expose that key to clients.
