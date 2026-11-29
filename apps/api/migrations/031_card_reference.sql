CREATE INDEX cash_sales_card_reference ON cash_sales (merchant_id,register_id,(receipt->>'cardReference'))
  WHERE receipt->>'cardReference' IS NOT NULL;
