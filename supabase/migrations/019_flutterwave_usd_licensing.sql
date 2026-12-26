
begin;

alter table public.hotels
  add column if not exists license_currency text
  not null default 'USD';

alter table public.hotels
  alter column license_amount_ngn drop not null;

alter table public.hotels
  drop constraint if exists hotels_license_amount_ngn_check;

alter table public.hotels
  add column if not exists license_amount_usd numeric(12,2)
  not null default 100;

alter table public.hotels
  add constraint hotels_license_usd_check
  check (license_amount_usd = 100 and license_currency = 'USD');

alter table public.hotel_license_payments
  add column if not exists amount_usd numeric(12,2);

alter table public.hotel_license_payments
  add column if not exists transaction_id text;

alter table public.hotel_license_payments
  add column if not exists transaction_reference text;

alter table public.hotel_license_payments
  add column if not exists gateway_response jsonb;

alter table public.hotel_license_payments
  add column if not exists checkout_url text;

alter table public.hotel_license_payments
  add column if not exists currency_new text;

alter table public.hotel_license_payments
  drop constraint if exists hotel_license_payments_amount_ngn_check;

alter table public.hotel_license_payments
  drop constraint if exists hotel_license_payments_currency_check;

alter table public.hotel_license_payments
  drop constraint if exists hotel_license_payments_gateway_check;

alter table public.hotel_license_payments
  add constraint hotel_license_payment_usd_amount_check
  check (
    (gateway = 'flutterwave' and amount_usd = 100)
    or
    (gateway = 'manual_bank_transfer' and amount_ngn = 100000)
  );

alter table public.hotel_license_payments
  add constraint hotel_license_payment_currency_check
  check (
    (gateway = 'flutterwave' and currency = 'USD')
    or
    (gateway = 'manual_bank_transfer' and currency = 'NGN')
  );

alter table public.hotel_license_payments
  add constraint hotel_license_payment_gateway_check
  check (gateway in ('manual_bank_transfer', 'flutterwave'));

commit;
