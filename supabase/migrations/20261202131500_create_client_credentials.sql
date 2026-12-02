-- =========================================================================================
-- CLIENT CREDENTIALS & PER-CLIENT ACCESS CONTROL (SECURITY HARDENED)
-- Additive migration:
--   1. Creates client_credentials (storing AES-256 encrypted passwords in BYTEA) and
--      client_credential_access with strict multi-tenant isolation & per-client RLS.
--   2. Stores the encryption key outside PostgREST-exposed schemas (Supabase Vault primary,
--      non-exposed `private` schema fallback, or `app.client_credentials_key` setting).
--   3. Populates created_by, updated_by, and granted_by on the server via auth.uid().
--   4. Revalidates client_id and user_id against organization_id on BOTH INSERT and UPDATE.
--   5. Uses explicit least-privilege grants (SELECT, INSERT, UPDATE, DELETE; NO TRUNCATE,
--      NO anon access, and password_encrypted is never directly readable by authenticated).
-- =========================================================================================

BEGIN;

-- Ensure pgcrypto is available (installed in extensions schema on Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- -----------------------------------------------------------------------------------------
-- 1. Private Schema & Encryption Key (outside PostgREST-exposed schemas)
-- -----------------------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.encryption_keys (
    key_name TEXT PRIMARY KEY,
    key_value TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

REVOKE ALL PRIVILEGES ON TABLE private.encryption_keys FROM PUBLIC, anon, authenticated;

-- Provision a random 256-bit key once at migration time if none exists yet.
-- Prefers Supabase Vault (`vault.secrets`) when available, falling back to `private.encryption_keys`.
-- Production operators may also pre-create the Vault secret 'client_credentials_encryption_key'
-- or configure `app.client_credentials_key` prior to running this migration.
DO $$
DECLARE
    v_existing TEXT;
    v_generated TEXT;
    v_pgcrypto_schema TEXT;
BEGIN
    SELECT n.nspname
    INTO v_pgcrypto_schema
    FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pgcrypto'
    LIMIT 1;

    IF v_pgcrypto_schema IS NULL THEN
        RAISE EXCEPTION 'pgcrypto extension is required';
    END IF;

    -- 1. Check Vault if installed
    IF to_regclass('vault.decrypted_secrets') IS NOT NULL THEN
        EXECUTE $q$
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'client_credentials_encryption_key'
            LIMIT 1
        $q$ INTO v_existing;

        IF v_existing IS NOT NULL AND v_existing <> '' THEN
            RETURN;
        END IF;

        EXECUTE format('SELECT encode(%I.gen_random_bytes(32), ''hex'')', v_pgcrypto_schema)
        INTO v_generated;

        BEGIN
            EXECUTE $q$
                SELECT vault.create_secret(
                    $1,
                    'client_credentials_encryption_key',
                    'AES-256 key for public.client_credentials password encryption'
                )
            $q$ USING v_generated;
            RETURN;
        EXCEPTION
            WHEN OTHERS THEN
                -- Fallback to private.encryption_keys below if Vault cannot be written by current role
                NULL;
        END;
    END IF;

    -- 2. Fallback: store in non-exposed `private.encryption_keys`
    IF NOT EXISTS (
        SELECT 1
        FROM private.encryption_keys
        WHERE key_name = 'client_credentials_encryption_key'
    ) THEN
        IF v_generated IS NULL THEN
            EXECUTE format('SELECT encode(%I.gen_random_bytes(32), ''hex'')', v_pgcrypto_schema)
            INTO v_generated;
        END IF;

        INSERT INTO private.encryption_keys (key_name, key_value)
        VALUES ('client_credentials_encryption_key', v_generated)
        ON CONFLICT (key_name) DO NOTHING;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.get_client_credentials_encryption_key()
RETURNS TEXT AS $$
DECLARE
    v_key TEXT;
BEGIN
    -- 1. Optional runtime GUC override (e.g. ALTER DATABASE ... SET app.client_credentials_key = '...')
    v_key := NULLIF(current_setting('app.client_credentials_key', true), '');
    IF v_key IS NOT NULL THEN
        RETURN v_key;
    END IF;

    -- 2. Supabase Vault (preferred in both Supabase local Docker and self-hosted production)
    IF to_regclass('vault.decrypted_secrets') IS NOT NULL THEN
        EXECUTE $q$
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'client_credentials_encryption_key'
            LIMIT 1
        $q$ INTO v_key;

        IF v_key IS NOT NULL AND v_key <> '' THEN
            RETURN v_key;
        END IF;
    END IF;

    -- 3. Private schema fallback (not exposed to PostgREST)
    SELECT key_value
    INTO v_key
    FROM private.encryption_keys
    WHERE key_name = 'client_credentials_encryption_key'
    LIMIT 1;

    IF v_key IS NULL OR v_key = '' THEN
        RAISE EXCEPTION 'Client credentials encryption key is not configured';
    END IF;

    RETURN v_key;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = private, extensions, pg_temp;

REVOKE ALL ON FUNCTION private.get_client_credentials_encryption_key() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------------------
-- 2. Tables (no plaintext password column)
-- -----------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.client_credentials (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    service_name TEXT NOT NULL,
    url TEXT,
    username TEXT,
    password_encrypted BYTEA,
    has_password BOOLEAN GENERATED ALWAYS AS (password_encrypted IS NOT NULL) STORED,
    notes TEXT,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.client_credential_access (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    granted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT client_credential_access_client_user_unique UNIQUE (client_id, user_id)
);

-- -----------------------------------------------------------------------------------------
-- 3. Indexes
-- -----------------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_client_credentials_org_id
    ON public.client_credentials (organization_id);

CREATE INDEX IF NOT EXISTS idx_client_credentials_client_id
    ON public.client_credentials (client_id);

CREATE INDEX IF NOT EXISTS idx_client_credentials_org_client
    ON public.client_credentials (organization_id, client_id);

CREATE INDEX IF NOT EXISTS idx_client_credential_access_org_id
    ON public.client_credential_access (organization_id);

CREATE INDEX IF NOT EXISTS idx_client_credential_access_client_id
    ON public.client_credential_access (client_id);

CREATE INDEX IF NOT EXISTS idx_client_credential_access_user_id
    ON public.client_credential_access (user_id);

-- -----------------------------------------------------------------------------------------
-- 4. Server-side Audit & Integrity Triggers (auth.uid() + org cross-checks on INSERT & UPDATE)
-- -----------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_client_credentials_audit_and_org()
RETURNS TRIGGER AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_org_id UUID;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF v_uid IS NOT NULL THEN
            v_org_id := public.get_my_org_id();
            IF v_org_id IS NULL THEN
                RAISE EXCEPTION 'User has no organization';
            END IF;
            NEW.organization_id := v_org_id;
            NEW.created_by := v_uid;
            NEW.updated_by := v_uid;
        END IF;
        NEW.created_at := timezone('utc'::text, now());
        NEW.updated_at := timezone('utc'::text, now());
    ELSIF TG_OP = 'UPDATE' THEN
        -- Prevent cross-organization migration and tampering with immutable audit fields
        NEW.organization_id := OLD.organization_id;
        NEW.created_by := OLD.created_by;
        NEW.created_at := OLD.created_at;
        IF v_uid IS NOT NULL THEN
            NEW.updated_by := v_uid;
        END IF;
        NEW.updated_at := timezone('utc'::text, now());
    END IF;

    -- Revalidate client_id belongs to organization_id on BOTH INSERT and UPDATE
    IF NOT EXISTS (
        SELECT 1
        FROM public.clients c
        WHERE c.id = NEW.client_id
          AND c.organization_id = NEW.organization_id
    ) THEN
        RAISE EXCEPTION 'client_id does not belong to organization_id';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS tr_client_credentials_updated_at ON public.client_credentials;
DROP TRIGGER IF EXISTS tr_client_credentials_audit_and_org ON public.client_credentials;
CREATE TRIGGER tr_client_credentials_audit_and_org
    BEFORE INSERT OR UPDATE ON public.client_credentials
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_client_credentials_audit_and_org();

CREATE OR REPLACE FUNCTION public.enforce_client_credential_access_audit_and_org()
RETURNS TRIGGER AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_org_id UUID;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF v_uid IS NOT NULL THEN
            v_org_id := public.get_my_org_id();
            IF v_org_id IS NULL THEN
                RAISE EXCEPTION 'User has no organization';
            END IF;
            NEW.organization_id := v_org_id;
            NEW.granted_by := v_uid;
        END IF;
        NEW.created_at := timezone('utc'::text, now());
    ELSIF TG_OP = 'UPDATE' THEN
        NEW.organization_id := OLD.organization_id;
        NEW.granted_by := OLD.granted_by;
        NEW.created_at := OLD.created_at;
    END IF;

    -- Revalidate BOTH client_id and user_id belong to organization_id on INSERT and UPDATE
    IF NOT EXISTS (
        SELECT 1
        FROM public.clients c
        WHERE c.id = NEW.client_id
          AND c.organization_id = NEW.organization_id
    ) THEN
        RAISE EXCEPTION 'client_id does not belong to organization_id';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = NEW.user_id
          AND u.organization_id = NEW.organization_id
    ) THEN
        RAISE EXCEPTION 'user_id does not belong to organization_id';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS tr_client_credential_access_audit_and_org ON public.client_credential_access;
CREATE TRIGGER tr_client_credential_access_audit_and_org
    BEFORE INSERT OR UPDATE ON public.client_credential_access
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_client_credential_access_audit_and_org();

-- -----------------------------------------------------------------------------------------
-- 5. Permission Helper Functions (SECURITY DEFINER to avoid RLS recursion)
-- -----------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_manage_client_credentials()
RETURNS BOOLEAN AS $$
BEGIN
    IF public.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = auth.uid()
          AND role IN ('ADMIN', 'MANAGER')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.has_client_credential_access(target_client_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    IF public.can_manage_client_credentials() THEN
        RETURN TRUE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.client_credential_access cca
        WHERE cca.client_id = target_client_id
          AND cca.user_id = auth.uid()
          AND cca.organization_id = public.get_my_org_id()
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- -----------------------------------------------------------------------------------------
-- 6. Server-side Encrypted Credential RPCs
-- -----------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_client_credential(
    p_client_id UUID,
    p_service_name TEXT,
    p_url TEXT DEFAULT NULL,
    p_username TEXT DEFAULT NULL,
    p_password TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    organization_id UUID,
    client_id UUID,
    service_name TEXT,
    url TEXT,
    username TEXT,
    has_password BOOLEAN,
    notes TEXT,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_org_id UUID;
    v_key TEXT;
    v_encrypted BYTEA;
    v_service_name TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    v_org_id := public.get_my_org_id();
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'User has no organization';
    END IF;

    v_service_name := NULLIF(btrim(p_service_name), '');
    IF v_service_name IS NULL THEN
        RAISE EXCEPTION 'service_name is required';
    END IF;

    IF NOT public.has_client_credential_access(p_client_id) THEN
        RAISE EXCEPTION 'Access denied for this client';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.clients c
        WHERE c.id = p_client_id
          AND c.organization_id = v_org_id
    ) THEN
        RAISE EXCEPTION 'client_id does not belong to organization_id';
    END IF;

    IF p_password IS NOT NULL AND p_password <> '' THEN
        v_key := private.get_client_credentials_encryption_key();
        v_encrypted := pgp_sym_encrypt(p_password, v_key, 'cipher-algo=aes256');
    ELSE
        v_encrypted := NULL;
    END IF;

    RETURN QUERY
    INSERT INTO public.client_credentials (
        organization_id,
        client_id,
        service_name,
        url,
        username,
        password_encrypted,
        notes
    )
    VALUES (
        v_org_id,
        p_client_id,
        v_service_name,
        NULLIF(btrim(p_url), ''),
        NULLIF(btrim(p_username), ''),
        v_encrypted,
        NULLIF(btrim(p_notes), '')
    )
    RETURNING
        public.client_credentials.id,
        public.client_credentials.organization_id,
        public.client_credentials.client_id,
        public.client_credentials.service_name,
        public.client_credentials.url,
        public.client_credentials.username,
        public.client_credentials.has_password,
        public.client_credentials.notes,
        public.client_credentials.created_by,
        public.client_credentials.updated_by,
        public.client_credentials.created_at,
        public.client_credentials.updated_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private, extensions, pg_temp;

CREATE OR REPLACE FUNCTION public.update_client_credential(
    p_id UUID,
    p_client_id UUID,
    p_service_name TEXT,
    p_url TEXT DEFAULT NULL,
    p_username TEXT DEFAULT NULL,
    p_password TEXT DEFAULT NULL,
    p_update_password BOOLEAN DEFAULT FALSE,
    p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    organization_id UUID,
    client_id UUID,
    service_name TEXT,
    url TEXT,
    username TEXT,
    has_password BOOLEAN,
    notes TEXT,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_org_id UUID;
    v_existing_client_id UUID;
    v_key TEXT;
    v_encrypted BYTEA;
    v_service_name TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    v_org_id := public.get_my_org_id();
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'User has no organization';
    END IF;

    v_service_name := NULLIF(btrim(p_service_name), '');
    IF v_service_name IS NULL THEN
        RAISE EXCEPTION 'service_name is required';
    END IF;

    SELECT cc.client_id
    INTO v_existing_client_id
    FROM public.client_credentials cc
    WHERE cc.id = p_id
      AND cc.organization_id = v_org_id;

    IF v_existing_client_id IS NULL THEN
        RAISE EXCEPTION 'Credential not found';
    END IF;

    -- User must have access to both the existing client and the target client
    IF NOT public.has_client_credential_access(v_existing_client_id)
       OR NOT public.has_client_credential_access(p_client_id) THEN
        RAISE EXCEPTION 'Access denied for this client';
    END IF;

    -- Revalidate target client_id belongs to organization_id on UPDATE
    IF NOT EXISTS (
        SELECT 1
        FROM public.clients c
        WHERE c.id = p_client_id
          AND c.organization_id = v_org_id
    ) THEN
        RAISE EXCEPTION 'client_id does not belong to organization_id';
    END IF;

    IF p_update_password THEN
        IF p_password IS NOT NULL AND p_password <> '' THEN
            v_key := private.get_client_credentials_encryption_key();
            v_encrypted := pgp_sym_encrypt(p_password, v_key, 'cipher-algo=aes256');
        ELSE
            v_encrypted := NULL;
        END IF;
    END IF;

    RETURN QUERY
    UPDATE public.client_credentials cc
    SET
        client_id = p_client_id,
        service_name = v_service_name,
        url = NULLIF(btrim(p_url), ''),
        username = NULLIF(btrim(p_username), ''),
        password_encrypted = CASE
            WHEN p_update_password THEN v_encrypted
            ELSE cc.password_encrypted
        END,
        notes = NULLIF(btrim(p_notes), '')
    WHERE cc.id = p_id
      AND cc.organization_id = v_org_id
    RETURNING
        cc.id,
        cc.organization_id,
        cc.client_id,
        cc.service_name,
        cc.url,
        cc.username,
        cc.has_password,
        cc.notes,
        cc.created_by,
        cc.updated_by,
        cc.created_at,
        cc.updated_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private, extensions, pg_temp;

CREATE OR REPLACE FUNCTION public.get_client_credential_password(p_id UUID)
RETURNS TEXT AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_org_id UUID;
    v_client_id UUID;
    v_encrypted BYTEA;
    v_key TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    v_org_id := public.get_my_org_id();
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'User has no organization';
    END IF;

    SELECT cc.client_id, cc.password_encrypted
    INTO v_client_id, v_encrypted
    FROM public.client_credentials cc
    WHERE cc.id = p_id
      AND cc.organization_id = v_org_id;

    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Credential not found';
    END IF;

    IF NOT public.has_client_credential_access(v_client_id) THEN
        RAISE EXCEPTION 'Access denied for this client';
    END IF;

    IF v_encrypted IS NULL THEN
        RETURN NULL;
    END IF;

    v_key := private.get_client_credentials_encryption_key();
    RETURN pgp_sym_decrypt(v_encrypted, v_key);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, private, extensions, pg_temp;

-- -----------------------------------------------------------------------------------------
-- 7. Row Level Security
-- -----------------------------------------------------------------------------------------

ALTER TABLE public.client_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_credential_access ENABLE ROW LEVEL SECURITY;

-- Policies for client_credential_access
DROP POLICY IF EXISTS "Credential access select" ON public.client_credential_access;
CREATE POLICY "Credential access select" ON public.client_credential_access
    FOR SELECT
    TO authenticated
    USING (
        organization_id = public.get_my_org_id()
        AND (
            public.can_manage_client_credentials()
            OR user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Credential access insert" ON public.client_credential_access;
CREATE POLICY "Credential access insert" ON public.client_credential_access
    FOR INSERT
    TO authenticated
    WITH CHECK (
        organization_id = public.get_my_org_id()
        AND public.can_manage_client_credentials()
        AND EXISTS (
            SELECT 1
            FROM public.clients c
            WHERE c.id = client_credential_access.client_id
              AND c.organization_id = client_credential_access.organization_id
        )
        AND EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = client_credential_access.user_id
              AND u.organization_id = client_credential_access.organization_id
        )
    );

DROP POLICY IF EXISTS "Credential access update" ON public.client_credential_access;
CREATE POLICY "Credential access update" ON public.client_credential_access
    FOR UPDATE
    TO authenticated
    USING (
        organization_id = public.get_my_org_id()
        AND public.can_manage_client_credentials()
    )
    WITH CHECK (
        organization_id = public.get_my_org_id()
        AND public.can_manage_client_credentials()
        AND EXISTS (
            SELECT 1
            FROM public.clients c
            WHERE c.id = client_credential_access.client_id
              AND c.organization_id = client_credential_access.organization_id
        )
        AND EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = client_credential_access.user_id
              AND u.organization_id = client_credential_access.organization_id
        )
    );

DROP POLICY IF EXISTS "Credential access delete" ON public.client_credential_access;
CREATE POLICY "Credential access delete" ON public.client_credential_access
    FOR DELETE
    TO authenticated
    USING (
        organization_id = public.get_my_org_id()
        AND public.can_manage_client_credentials()
    );

-- Policies for client_credentials
DROP POLICY IF EXISTS "Client credentials select" ON public.client_credentials;
CREATE POLICY "Client credentials select" ON public.client_credentials
    FOR SELECT
    TO authenticated
    USING (
        organization_id = public.get_my_org_id()
        AND public.has_client_credential_access(client_id)
    );

DROP POLICY IF EXISTS "Client credentials insert" ON public.client_credentials;
CREATE POLICY "Client credentials insert" ON public.client_credentials
    FOR INSERT
    TO authenticated
    WITH CHECK (
        organization_id = public.get_my_org_id()
        AND public.has_client_credential_access(client_id)
        AND EXISTS (
            SELECT 1
            FROM public.clients c
            WHERE c.id = client_credentials.client_id
              AND c.organization_id = client_credentials.organization_id
        )
    );

DROP POLICY IF EXISTS "Client credentials update" ON public.client_credentials;
CREATE POLICY "Client credentials update" ON public.client_credentials
    FOR UPDATE
    TO authenticated
    USING (
        organization_id = public.get_my_org_id()
        AND public.has_client_credential_access(client_id)
    )
    WITH CHECK (
        organization_id = public.get_my_org_id()
        AND public.has_client_credential_access(client_id)
        AND EXISTS (
            SELECT 1
            FROM public.clients c
            WHERE c.id = client_credentials.client_id
              AND c.organization_id = client_credentials.organization_id
        )
    );

DROP POLICY IF EXISTS "Client credentials delete" ON public.client_credentials;
CREATE POLICY "Client credentials delete" ON public.client_credentials
    FOR DELETE
    TO authenticated
    USING (
        organization_id = public.get_my_org_id()
        AND public.has_client_credential_access(client_id)
    );

-- -----------------------------------------------------------------------------------------
-- 8. Explicit Least-Privilege Grants (NO GRANT ALL, NO TRUNCATE, NO anon)
-- -----------------------------------------------------------------------------------------

-- Revoke inherited defaults (including TRUNCATE and anon grants from earlier default privileges)
REVOKE ALL PRIVILEGES ON TABLE public.client_credentials FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON TABLE public.client_credential_access FROM PUBLIC, anon, authenticated, service_role;

-- service_role: explicit CRUD without TRUNCATE
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.client_credentials TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.client_credential_access TO service_role;

-- authenticated:
--   * client_credential_access: explicit CRUD without TRUNCATE
--   * client_credentials: SELECT only non-secret columns + DELETE without TRUNCATE
--     (INSERT/UPDATE go exclusively through create_client_credential / update_client_credential
--     RPCs so passwords are always encrypted server-side and password_encrypted is never exposed).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.client_credential_access TO authenticated;
GRANT SELECT (
    id,
    organization_id,
    client_id,
    service_name,
    url,
    username,
    has_password,
    notes,
    created_by,
    updated_by,
    created_at,
    updated_at
), DELETE ON TABLE public.client_credentials TO authenticated;

-- Explicit function execute grants (NO PUBLIC / NO anon)
REVOKE ALL ON FUNCTION public.enforce_client_credentials_audit_and_org() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_client_credential_access_audit_and_org() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.can_manage_client_credentials() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_client_credential_access(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_client_credential(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_client_credential(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_client_credential_password(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.can_manage_client_credentials() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_client_credential_access(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_client_credential(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_client_credential(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_client_credential_password(UUID) TO authenticated, service_role;

COMMIT;
