-- Enforce the current provider list for new writes while preserving saved chats.
alter table public.chats
  drop constraint if exists chats_provider_check,
  add constraint chats_provider_check
    check (provider in ('gemini', 'groq')) not valid;
