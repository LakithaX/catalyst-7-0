begin;

-- Align legacy seed product variant labels with the renamed merch palette.
update public.products
   set variant_label = 'CRIMSON DUSK'
 where id = 'delegate-tee-black'
   and upper(trim(variant_label)) = 'OBSIDIAN BLACK';

update public.products
   set variant_label = 'CRIMSON DAWN'
 where id = 'delegate-tee-white'
   and upper(trim(variant_label)) = 'PURE IVORY';

update public.products
   set variant_label = 'STARLIT SAKURA',
       description = 'Commemorative Starlit Sakura silicone & woven seminar band embossed with Catalyst 7.0 & Dare Beyond Definition motifs.'
 where id = 'wristband-beige'
   and upper(trim(variant_label)) = 'SANDSTONE BEIGE';

update public.products
   set variant_label = 'MIDNIGHT SAKURA',
       description = 'Commemorative Midnight Sakura edition honoring the delegate spirit of AIESEC in SLIIT.'
 where id = 'wristband-purple'
   and upper(trim(variant_label)) = 'IMPERIAL PURPLE';

notify pgrst, 'reload schema';

commit;
