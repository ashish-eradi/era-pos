ALTER TABLE platform_operators
  ADD COLUMN extra_roles text[] NOT NULL DEFAULT '{}' CHECK (extra_roles <@ ARRAY['admin','finance','support']),
  ADD COLUMN enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN provider_domain text,
  ADD COLUMN provider_subject text,
  ADD UNIQUE (provider_domain, provider_subject);
