CREATE INDEX cash_receipts_card_reference ON cash_receipts (register_id,json_extract(envelope,'$.payload.cardReference'))
  WHERE json_extract(envelope,'$.payload.cardReference') IS NOT NULL;
