-- Stock: balances, the movement ledger, and per-product reorder levels.
create table stock_balance (
  product_id bigint not null references product(id),
  branch_id  bigint not null references branch(id),
  quantity   bigint not null check (quantity >= 0),
  -- Weighted average cost per unit (PHP); updated atomically with the quantity.
  avg_unit_cost numeric(14,4) not null default 0 check (avg_unit_cost >= 0),
  primary key (product_id, branch_id)
);

create table stock_movement (
  id             bigint generated always as identity primary key,
  product_id     bigint not null references product(id),
  branch_id      bigint not null references branch(id),
  type           varchar(20) not null,
  quantity_delta bigint not null check (quantity_delta <> 0),
  -- Cost per unit: purchase price on the way in, average cost at that moment on the way out.
  unit_cost      numeric(14,4) check (unit_cost >= 0),
  reason         varchar(255),          -- free text; for chickens, record the age (e.g. "6 weeks old") here
  occurred_on    date not null,
  source_type    varchar(20),
  source_id      bigint,
  reverses_id    bigint unique references stock_movement(id),
  created_by     bigint not null references app_user(id),
  created_at     timestamptz not null,
  constraint ck_movement_sign check (
       (type in ('OPENING','PURCHASE','DONATION','DELIVERY_REVERSAL') and quantity_delta > 0)
    or (type in ('USAGE','DELIVERY_OUT')                              and quantity_delta < 0)
    or  type = 'ADJUSTMENT'),
  constraint ck_movement_reason check (type not in ('ADJUSTMENT','USAGE') or reason is not null)
);
create index ix_movement_pb_date on stock_movement (product_id, branch_id, occurred_on desc, id desc);
create index ix_movement_source  on stock_movement (source_type, source_id);

-- Per-product reorder level for low-stock flags.
-- One optional row per product. A branch is "low" for that product when its quantity is at or below the level.
-- The level is business configuration, not a ledger: it is overwritten in place and only the latest value is kept.
create table stock_reorder_level (
  -- The product the level belongs to; a product has at most one level, so it is also the key.
  product_id    bigint      primary key references product(id),
  -- Units at or below which a branch counts as low on this product; 0 means "flag only when it is empty".
  reorder_level bigint      not null check (reorder_level >= 0),
  -- Who last set it and when (audit of the last change only).
  updated_by    bigint      not null references app_user(id),
  updated_at    timestamptz not null
);
