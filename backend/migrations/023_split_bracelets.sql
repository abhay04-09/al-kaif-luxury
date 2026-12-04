-- 023: Split "Bangles & Bracelets" into two sub-categories, and fold
-- "Mangalsutra Earring" into "Mangalsutra".
--
-- Data only: no tables or columns change. Run once in the Supabase SQL editor.
-- Safe to run again.

begin;

insert into categories (id, name, parent_id, sort)
values ('bracelets', 'Bracelets', 'jewellery', 3)
on conflict (id) do nothing;

update categories set name = 'Bangles' where id = 'bangles';

-- 39 bracelets move out of bangles.
update products set subcategory = 'bracelets'
where subcategory = 'bangles'
  and sku in (
    'DSS01SM26', 'DSSB01SM26', 'DSSB02SM26', 'DSSB03SM26', 'DSSB04SM26',
    'DSSB05SM26', 'DSSB06SM26', 'DSSB07SM26', 'DSSB08SM26', 'DSSB09SM26',
    'DSSB10SM26', 'DSSB11SM26', 'DSSB13SM26', 'DSSB14SM26', 'DSSB15SM26',
    'DSSB16SM26', 'DSSB17SM26', 'DSSB18SM26', 'DSSB19SM26', 'DSSB20SM26',
    'DSSB21SM26', 'DSSB22SM26', 'DSSB24SM26', 'DSSB25SM26', 'DSSB26SM26',
    'DSSB27SM26', 'DSSB28SM26', 'DSSB29SM26', 'DSSB30SM26', 'DSSB33SM26',
    'DSSB34SM26', 'DSSB35SM26', 'DSSB37SM26', 'DSSB38SM26', 'DSSB39SM26',
    'DSSB40SM26', 'DSSB41SM26', 'DSSB42SM26', 'DSSB43SM26'
  );

update products set subcategory = 'mangalsutra'
where subcategory = 'mangalsutra-earring';

delete from categories where id = 'mangalsutra-earring';

commit;

-- Check: expect bracelets 39, bangles 3, and no mangalsutra-earring row.
select subcategory, count(*)
from products
where subcategory in ('bangles', 'bracelets', 'mangalsutra', 'mangalsutra-earring')
group by subcategory
order by subcategory;
