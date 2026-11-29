ALTER TABLE cash_sales ADD COLUMN e_invoice jsonb;
CREATE UNIQUE INDEX cash_sales_irn ON cash_sales ((e_invoice->>'irn')) WHERE e_invoice IS NOT NULL;
