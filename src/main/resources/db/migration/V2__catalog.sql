-- Catalog: branches and products, with the starting data.
create table branch (
  id     bigint generated always as identity primary key,
  name   varchar(80) not null unique,
  active boolean not null default true
);

create table product (
  id            bigint generated always as identity primary key,
  name          varchar(120) not null unique,
  unit          varchar(20)  not null,
  -- PHP; optional suggested price. Selling is done by package, so the seeded products have none.
  default_price numeric(12,2) check (default_price >= 0),
  active        boolean not null default true
);

-- The two branches; the owner can rename them via PATCH /api/branches/{id}.
insert into branch (name) values ('Aklan Branch'), ('Antique Branch');

-- Feed is counted in bags.
insert into product (name, unit) values
  ('Cage',      'pc'),
  ('Chicken',   'head'),
  ('Nipple',    'pc'),
  ('Water jug', 'pc'),
  ('Feeders',   'pc'),
  ('Feed',      'bag');
