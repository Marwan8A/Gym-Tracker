create table public.workout_histories (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  history jsonb not null,
  constraint workout_history_shape check (
    jsonb_typeof(history) = 'object'
    and history ? 'nextId'
    and jsonb_typeof(history -> 'nextId') = 'number'
    and history ? 'workouts'
    and jsonb_typeof(history -> 'workouts') = 'array'
  )
);

alter table public.workout_histories enable row level security;
revoke all on table public.workout_histories from public, anon, authenticated;
grant select, insert, delete on table public.workout_histories to authenticated;
grant update (history) on table public.workout_histories to authenticated;

create policy "Read own workout history"
  on public.workout_histories for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Create own workout history"
  on public.workout_histories for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own workout history"
  on public.workout_histories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Delete own workout history"
  on public.workout_histories for delete to authenticated
  using ((select auth.uid()) = user_id);
