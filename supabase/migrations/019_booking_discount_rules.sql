begin;

alter table public.hotel_settings
  add column if not exists discount_settings jsonb
  not null
  default '{"rules":[]}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'hotel_settings_discount_settings_object'
      and conrelid = 'public.hotel_settings'::regclass
  ) then
    alter table public.hotel_settings
      add constraint hotel_settings_discount_settings_object
      check (
        jsonb_typeof(discount_settings) = 'object'
        and jsonb_typeof(discount_settings->'rules') = 'array'
      );
  end if;
end
$$;

commit;
