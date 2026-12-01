begin;

-- Allow admins to permanently delete unordered products (and their variants / inventory logs) from the catalog.
create or replace function public.admin_delete_product(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id text := trim(coalesce(p_id, ''));
  product_row public.products;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized';
  end if;
  if length(target_id) = 0 then
    raise exception 'Choose a product to remove';
  end if;

  select * into product_row from public.products where id = target_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  if exists(
    select 1
      from public.order_items oi
      join public.product_variants pv on pv.id = oi.product_variant_id
     where pv.product_id = target_id
  ) then
    raise exception 'This item already has pre-orders, so it cannot be deleted permanently. Hide it instead.';
  end if;

  delete from public.inventory_movements
   where product_variant_id in (
     select id from public.product_variants where product_id = target_id
   );

  delete from public.product_variants where product_id = target_id;
  delete from public.products where id = target_id;

  insert into public.audit_events(actor_user_id, entity_type, entity_id, action)
  values (auth.uid(), 'catalog', gen_random_uuid(), 'product_deleted:' || target_id);
end $$;

revoke all on function public.admin_delete_product(text) from public, anon, authenticated;
grant execute on function public.admin_delete_product(text) to authenticated;

commit;
notify pgrst, 'reload schema';
