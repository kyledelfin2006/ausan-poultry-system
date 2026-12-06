-- Sales: packages (with the starting packages), deliveries and their idempotency keys.
create table sales_package (
  id     bigint generated always as identity primary key,
  sku    varchar(40)   not null unique,
  name   varchar(120)  not null unique,
  price  numeric(14,2) not null check (price > 0),     -- PHP
  active boolean       not null default true
);

create table package_item (
  package_id bigint not null references sales_package(id),
  product_id bigint not null references product(id),
  quantity   bigint not null check (quantity > 0),
  primary key (package_id, product_id)
);

-- List prices in PHP: Small 55,000, Medium 120,000, Commercial 480,000. Edited in place (not a later migration)
-- because the baseline is still pre-deployment; once a database is live, change prices through the catalog API.
insert into sales_package (sku, name, price) values
  ('PKG-RTL-SML', 'Package Small',       55000.00),
  ('PKG-RTL-MED', 'Package Medium',     120000.00),
  ('PKG-RTL-COM', 'Package Commercial', 480000.00);

insert into package_item (package_id, product_id, quantity)
select p.id, pr.id, v.qty
  from (values
    ('PKG-RTL-SML', 'Chicken',  24), ('PKG-RTL-SML', 'Cage',  2), ('PKG-RTL-SML', 'Nipple',   8), ('PKG-RTL-SML', 'Feeders',  4), ('PKG-RTL-SML', 'Feed',  6),
    ('PKG-RTL-MED', 'Chicken',  96), ('PKG-RTL-MED', 'Cage',  4), ('PKG-RTL-MED', 'Nipple',  24), ('PKG-RTL-MED', 'Feeders',  8), ('PKG-RTL-MED', 'Feed', 16),
    ('PKG-RTL-COM', 'Chicken', 480), ('PKG-RTL-COM', 'Cage', 10), ('PKG-RTL-COM', 'Nipple', 120), ('PKG-RTL-COM', 'Feeders', 40), ('PKG-RTL-COM', 'Feed', 80)
  ) as v(sku, product_name, qty)
  join sales_package p on p.sku = v.sku
  join product pr on pr.name = v.product_name;

create sequence delivery_code_seq;

create table delivery (
  id             bigint generated always as identity primary key,
  code           varchar(20)   not null unique,
  status         varchar(12)   not null check (status in ('ACTIVE','DONE','CANCELLED','RETURNED')),
  customer_name  varchar(120)  not null,
  driver_name    varchar(120)  not null,
  from_branch_id bigint        not null references branch(id),
  destination    varchar(255)  not null,
  started_at     timestamptz   not null,
  completed_at   timestamptz,
  total          numeric(14,2) not null check (total > 0),
  payment_method varchar(20)   not null,
  cancel_reason  varchar(255),
  cancelled_at   timestamptz,
  -- A DONE delivery can come back as a whole (DONE -> RETURNED); it keeps its completion time.
  return_reason  varchar(255),
  returned_at    timestamptz,
  created_by     bigint        not null references app_user(id),
  created_at     timestamptz   not null,
  constraint ck_delivery_done      check ((status in ('DONE','RETURNED')) = (completed_at is not null)),
  constraint ck_delivery_cancelled check ((status = 'CANCELLED') = (cancel_reason is not null and cancelled_at is not null)),
  constraint ck_delivery_returned  check ((status = 'RETURNED') = (return_reason is not null and returned_at is not null))
);
create index ix_delivery_status_started on delivery (status, started_at desc);
-- Serve the default list order (newest first, no status filter) and the branch filter.
create index ix_delivery_started_id on delivery (started_at desc, id desc);
create index ix_delivery_branch_started on delivery (from_branch_id, started_at desc);

-- Snapshot of what was sold: later package edits never change a past delivery.
create table delivery_line (
  delivery_id  bigint        not null references delivery(id),
  package_id   bigint        not null references sales_package(id),
  package_name varchar(120)  not null,
  quantity     bigint        not null check (quantity > 0),
  unit_price   numeric(14,2) not null check (unit_price > 0),
  line_total   numeric(14,2) not null check (line_total > 0),
  primary key (delivery_id, package_id)
);

-- Idempotency keys for delivery creation.
-- A client sends an Idempotency-Key header when creating a delivery; this table remembers which delivery that key
-- produced, so a double submit (retry, double click) returns the original delivery instead of creating a second one.
-- The row is inserted in the same transaction as the delivery, so a key never exists without its delivery.
create table delivery_idempotency (
  -- Client-chosen key, 1-100 characters (length is also validated by the API).
  idempotency_key varchar(100) not null,
  -- The user who sent it. Keys are scoped per user, so two users can never see or collide with each other's keys.
  user_id         bigint       not null references app_user(id),
  -- The delivery the first request created; returned again for repeats.
  delivery_id     bigint       not null references delivery(id),
  -- When the key was first used (UTC instant).
  created_at      timestamptz  not null,
  -- Uniqueness of (key, user) is what guarantees at most one delivery per key even under concurrent requests.
  primary key (idempotency_key, user_id)
);

-- Supports looking up (and cleaning up) keys by delivery; the primary key already covers lookups by key and user.
create index delivery_idempotency_delivery_idx on delivery_idempotency (delivery_id);
