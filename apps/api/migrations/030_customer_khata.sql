ALTER TABLE customers ADD COLUMN credit_limit_minor bigint NOT NULL DEFAULT 0 CHECK (credit_limit_minor >= 0),
  ADD COLUMN balance_minor bigint NOT NULL DEFAULT 0 CHECK (balance_minor <= credit_limit_minor);
CREATE TABLE customer_ledger (
  merchant_id text NOT NULL, branch_id text NOT NULL, code text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('sale','return','payment')), reference text NOT NULL,
  amount_minor bigint NOT NULL, balance_minor bigint NOT NULL, note text NOT NULL DEFAULT '',
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (merchant_id,branch_id,code,kind,reference),
  FOREIGN KEY (merchant_id,branch_id,code) REFERENCES customers(merchant_id,branch_id,code)
);
