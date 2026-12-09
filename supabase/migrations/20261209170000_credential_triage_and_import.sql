-- =========================================================================================
-- CLIENT CREDENTIALS TRIAGE & PASSWORK IMPORT SUPPORT
-- Additive migration:
--   1. Allows client_id to be NULL on public.client_credentials for ADMIN-only triage items.
--   2. Adds import_source_vault TEXT to group imported credentials alphabetically by source vault.
--   3. Restricts NULL client_id rows strictly to ADMIN / super_admin via RLS and SECURITY DEFINER RPCs.
--   4. Updates create_client_credential, update_client_credential, and get_client_credential_password
--      to handle NULL client_id safely (using IF NOT FOUND instead of client_id IS NULL).
--   5. Adds assign_credentials_to_client(UUID[], UUID) for atomic batch linking.
-- =========================================================================================

BEGIN;

-- 1. Schema updates
ALTER TABLE public.client_credentials
    ALTER COLUMN client_id DROP NOT NULL;

ALTER TABLE public.client_credentials
    ADD COLUMN IF NOT EXISTS import_source_vault TEXT;

CREATE INDEX IF NOT EXISTS idx_client_credentials_org_triage
    ON public.client_credentials (organization_id, import_source_vault)
    WHERE client_id IS NULL;

-- 2. Triage admin helper (ADMIN or Super Admin only)
CREATE OR REPLACE FUNCTION public.is_credential_triage_admin()
RETURNS BOOLEAN AS $$
BEGIN
    IF public.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = auth.uid()
          AND role = 'ADMIN'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- 3. Update access helper so NULL client_id is strictly limited to triage admins
CREATE OR REPLACE FUNCTION public.has_client_credential_access(target_client_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    IF target_client_id IS NULL THEN
        RETURN public.is_credential_triage_admin();
    END IF;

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

-- 4. Update audit & integrity trigger to allow client_id IS NULL for triage admins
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
        NEW.organization_id := OLD.organization_id;
        NEW.created_by := OLD.created_by;
        NEW.created_at := OLD.created_at;
        IF v_uid IS NOT NULL THEN
            NEW.updated_by := v_uid;
        END IF;
        NEW.updated_at := timezone('utc'::text, now());
    END IF;

    IF NEW.client_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.clients c
            WHERE c.id = NEW.client_id
              AND c.organization_id = NEW.organization_id
        ) THEN
            RAISE EXCEPTION 'client_id does not belong to organization_id';
        END IF;
    ELSIF v_uid IS NOT NULL AND NOT public.is_credential_triage_admin() THEN
        RAISE EXCEPTION 'Only ADMIN can manage unlinked triage credentials';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 5. Update RPCs to support triage (client_id IS NULL) + import_source_vault
DROP FUNCTION IF EXISTS public.create_client_credential(UUID, TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.create_client_credential(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.create_client_credential(
    p_client_id UUID,
    p_service_name TEXT,
    p_url TEXT DEFAULT NULL,
    p_username TEXT DEFAULT NULL,
    p_password TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_import_source_vault TEXT DEFAULT NULL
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
    import_source_vault TEXT,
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

    IF p_client_id IS NULL THEN
        IF NOT public.is_credential_triage_admin() THEN
            RAISE EXCEPTION 'Only ADMIN can create unlinked triage credentials';
        END IF;
    ELSE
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
        notes,
        import_source_vault
    )
    VALUES (
        v_org_id,
        p_client_id,
        v_service_name,
        NULLIF(btrim(p_url), ''),
        NULLIF(btrim(p_username), ''),
        v_encrypted,
        NULLIF(btrim(p_notes), ''),
        NULLIF(btrim(p_import_source_vault), '')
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
        public.client_credentials.import_source_vault,
        public.client_credentials.created_by,
        public.client_credentials.updated_by,
        public.client_credentials.created_at,
        public.client_credentials.updated_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, private, extensions, pg_temp;

DROP FUNCTION IF EXISTS public.update_client_credential(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT);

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
    import_source_vault TEXT,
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

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Credential not found';
    END IF;

    IF NOT public.has_client_credential_access(v_existing_client_id)
       OR NOT public.has_client_credential_access(p_client_id) THEN
        RAISE EXCEPTION 'Access denied for this client';
    END IF;

    IF p_client_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.clients c
            WHERE c.id = p_client_id
              AND c.organization_id = v_org_id
        ) THEN
            RAISE EXCEPTION 'client_id does not belong to organization_id';
        END IF;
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
        notes = NULLIF(btrim(p_notes), ''),
        import_source_vault = CASE
            WHEN p_client_id IS NOT NULL THEN NULL
            ELSE cc.import_source_vault
        END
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
        cc.import_source_vault,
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

    IF NOT FOUND THEN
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

-- 6. Batch assignment RPC for Triage -> Client linking
CREATE OR REPLACE FUNCTION public.assign_credentials_to_client(
    p_credential_ids UUID[],
    p_client_id UUID
)
RETURNS INTEGER AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_org_id UUID;
    v_updated INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF NOT public.is_credential_triage_admin() THEN
        RAISE EXCEPTION 'Only ADMIN can assign triage credentials';
    END IF;

    v_org_id := public.get_my_org_id();
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'User has no organization';
    END IF;

    IF p_client_id IS NULL THEN
        RAISE EXCEPTION 'Target client_id is required';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.clients c
        WHERE c.id = p_client_id
          AND c.organization_id = v_org_id
    ) THEN
        RAISE EXCEPTION 'client_id does not belong to organization_id';
    END IF;

    IF p_credential_ids IS NULL OR array_length(p_credential_ids, 1) IS NULL THEN
        RETURN 0;
    END IF;

    UPDATE public.client_credentials cc
    SET
        client_id = p_client_id,
        import_source_vault = NULL
    WHERE cc.organization_id = v_org_id
      AND cc.id = ANY(p_credential_ids);

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 7. Update RLS policies on client_credentials to support NULL client_id for triage admins
DROP POLICY IF EXISTS "Client credentials insert" ON public.client_credentials;
CREATE POLICY "Client credentials insert" ON public.client_credentials
    FOR INSERT
    TO authenticated
    WITH CHECK (
        organization_id = public.get_my_org_id()
        AND public.has_client_credential_access(client_id)
        AND (
            (client_id IS NULL AND public.is_credential_triage_admin())
            OR EXISTS (
                SELECT 1
                FROM public.clients c
                WHERE c.id = client_credentials.client_id
                  AND c.organization_id = client_credentials.organization_id
            )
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
        AND (
            (client_id IS NULL AND public.is_credential_triage_admin())
            OR EXISTS (
                SELECT 1
                FROM public.clients c
                WHERE c.id = client_credentials.client_id
                  AND c.organization_id = client_credentials.organization_id
            )
        )
    );

-- 8. Explicit least-privilege grants
GRANT SELECT (import_source_vault) ON TABLE public.client_credentials TO authenticated;

REVOKE ALL ON FUNCTION public.is_credential_triage_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_client_credential(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_client_credential(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_client_credential_password(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assign_credentials_to_client(UUID[], UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_credential_triage_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_client_credential(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_client_credential(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_client_credential_password(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.assign_credentials_to_client(UUID[], UUID) TO authenticated, service_role;

COMMIT;
