create extension if not exists vector with schema extensions;

create table if not exists public.relay_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object')
);
alter table public.relay_workspaces enable row level security;
drop policy if exists relay_owner on public.relay_workspaces;
create policy relay_owner on public.relay_workspaces for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.relay_workspaces from anon;
grant select, insert, update on public.relay_workspaces to authenticated;

create table if not exists public.eversure_policy_embeddings (
  policy_id text primary key,
  tier text not null check (tier in ('All', 'Pro', 'Starter')),
  embedding extensions.vector(1536) not null
);
alter table public.eversure_policy_embeddings enable row level security;
revoke all on public.eversure_policy_embeddings from anon, authenticated;
grant select, insert, update on public.eversure_policy_embeddings to service_role;

create or replace function public.eversure_match_policies(query_embedding extensions.vector(1536), customer_tier text)
returns table (policy_id text, score double precision)
language sql stable set search_path = public, extensions as $$
  select policy_id, 1 - (embedding <=> query_embedding) as score
  from public.eversure_policy_embeddings
  where tier in ('All', customer_tier)
  order by embedding <=> query_embedding, policy_id
  limit 2
$$;
revoke execute on function public.eversure_match_policies(extensions.vector, text) from public, anon, authenticated;
grant execute on function public.eversure_match_policies(extensions.vector, text) to service_role;
