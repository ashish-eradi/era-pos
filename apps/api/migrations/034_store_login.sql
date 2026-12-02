CREATE TABLE store_login_codes (
  email text PRIMARY KEY,
  code_hash text UNIQUE,
  selection_hash text UNIQUE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);
CREATE INDEX store_login_recent ON store_login_codes(sent_at);
