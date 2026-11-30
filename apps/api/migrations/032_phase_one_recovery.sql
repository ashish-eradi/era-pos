ALTER TABLE sale_returns DROP CONSTRAINT sale_returns_status_check;
ALTER TABLE sale_returns ADD CONSTRAINT sale_returns_status_check
    CHECK (status IN ('requested','pending_refund','complete','failed','cancelled','declined'));

ALTER TABLE cash_sales ADD COLUMN invoice_submission jsonb;
