-- DocLite schema (idempotent: safe to apply repeatedly).
-- Requires PostgreSQL 13+ for the built-in gen_random_uuid().

DO $$
BEGIN
  CREATE TYPE document_visibility AS ENUM ('private', 'public_view', 'public_edit');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE share_permission AS ENUM ('view', 'edit');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE import_file_type AS ENUM ('txt', 'md');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users (id),
  created_by uuid NOT NULL REFERENCES users (id),
  updated_by uuid NOT NULL REFERENCES users (id),
  title text NOT NULL,
  content jsonb NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  visibility document_visibility NOT NULL DEFAULT 'private',
  source_type import_file_type,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT documents_version_positive CHECK (version >= 1)
);

-- Existing databases: keep schema application idempotent.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE TABLE IF NOT EXISTS shared_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  shared_with_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  shared_by uuid NOT NULL REFERENCES users (id),
  permission share_permission NOT NULL DEFAULT 'edit',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shared_documents_document_id_shared_with_user_id_key
    UNIQUE (document_id, shared_with_user_id)
);

CREATE INDEX IF NOT EXISTS idx_documents_owner_id ON documents (owner_id);
CREATE INDEX IF NOT EXISTS idx_documents_visibility ON documents (visibility);
CREATE INDEX IF NOT EXISTS idx_documents_archived_at ON documents (archived_at);
CREATE INDEX IF NOT EXISTS idx_shared_documents_shared_with_user_id
  ON shared_documents (shared_with_user_id);
