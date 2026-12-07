-- The owner re-priced Package Commercial (2026-12-07): 410,000 PHP instead of the 480,000 seeded by V5. Only the seeded
-- price is replaced, so a database where the owner already changed it through the catalog API is left as it is.
-- Past deliveries keep the price they were sold at (their lines snapshot it).
update sales_package set price = 410000.00
 where sku = 'PKG-RTL-COM' and price = 480000.00;
