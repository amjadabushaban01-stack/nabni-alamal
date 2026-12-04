create table public.hope_phone_manager_enrollments (
  phone text primary key check (phone ~ '^05[0-9]{8}$'),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  code_hash bytea,
  expires_at timestamptz,
  activated_at timestamptz
);

alter table public.hope_phone_manager_enrollments enable row level security;
revoke all on public.hope_phone_manager_enrollments from public, anon, authenticated;

create function public.hope_issue_manager_activation(manager_phone text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  code text;
begin
  if not exists(select 1 from public.hope_staff where user_id=auth.uid() and role='admin' and enabled) then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  code := encode(extensions.gen_random_bytes(16), 'hex');
  update public.hope_phone_manager_enrollments
  set code_hash=extensions.digest(code,'sha256'), expires_at=now()+interval '48 hours'
  where phone=manager_phone and activated_at is null;
  if not found then raise exception 'No pending manager account' using errcode='P0002'; end if;
  return code;
end;
$$;
revoke all on function public.hope_issue_manager_activation(text) from public, anon, authenticated;
grant execute on function public.hope_issue_manager_activation(text) to authenticated;

create function public.hope_activate_phone_manager(manager_phone text, setup_code text, new_password text, display_name text)
returns void language plpgsql security definer set search_path = ''
as $$
declare enrollment public.hope_phone_manager_enrollments%rowtype;
begin
  if manager_phone is null or manager_phone !~ '^05[0-9]{8}$'
    or setup_code is null or setup_code !~ '^[a-f0-9]{32}$'
    or new_password is null or length(new_password)<12 or octet_length(new_password)>72
    or new_password !~ '[0-9]' or new_password !~ '[^0-9]'
    or coalesce(length(trim(display_name)),0) not between 3 and 100 then
    raise exception 'Invalid activation details' using errcode='22023';
  end if;

  select * into enrollment from public.hope_phone_manager_enrollments
  where phone=manager_phone and activated_at is null and expires_at>now()
    and code_hash=extensions.digest(setup_code,'sha256')
  for update;
  if not found then raise exception 'Invalid or expired activation' using errcode='42501'; end if;

  update auth.users
  set encrypted_password=extensions.crypt(new_password,extensions.gen_salt('bf',12)),
      raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',trim(display_name)),
      updated_at=now()
  where id=enrollment.user_id and encrypted_password is null;
  if not found then raise exception 'Invalid or expired activation' using errcode='42501'; end if;

  insert into public.hope_staff(user_id,role,enabled) values(enrollment.user_id,'admin',true);
  update public.hope_phone_manager_enrollments
  set code_hash=null,expires_at=null,activated_at=now() where phone=manager_phone;
end;
$$;
revoke all on function public.hope_activate_phone_manager(text,text,text,text) from public, anon, authenticated;
grant execute on function public.hope_activate_phone_manager(text,text,text,text) to anon, authenticated;
