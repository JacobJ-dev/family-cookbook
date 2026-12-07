alter table public.profiles
    add column has_chosen_name boolean not null default false;

grant update (has_chosen_name) on public.profiles to authenticated;
