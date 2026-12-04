create table public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  provider text not null check (provider in ('gemini', 'groq')),
  messages jsonb not null check (jsonb_typeof(messages) = 'array'),
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);

create index chats_user_updated_idx on public.chats (user_id, updated_at desc);
alter table public.chats enable row level security;
revoke all on public.chats from anon, authenticated;
grant select, insert, update, delete on public.chats to authenticated;
create policy "Users manage their own chats" on public.chats
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
