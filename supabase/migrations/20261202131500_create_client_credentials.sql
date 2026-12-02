-- =========================================================================================
-- CLIENT CREDENTIALS & PER-CLIENT ACCESS CONTROL
-- Additive migration: creates client_credentials and client_credential_access tables
-- with strict multi-tenant organization isolation and per-client user access RLS.
-- =========================================================================================

BEGIN;

-- -----------------------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.client_credentials (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    service_name TEXT NOT NULL,
    url TEXT,
    username TEXT,
    password TEXT,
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
-- 2. Indexes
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
-- 3. Trigger for updated_at
-- -----------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_client_credentials_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_client_credentials_updated_at ON public.client_credentials;
CREATE TRIGGER tr_client_credentials_updated_at
    BEFORE UPDATE ON public.client_credentials
    FOR EACH ROW
    EXECUTE FUNCTION public.set_client_credentials_updated_at();

-- -----------------------------------------------------------------------------------------
-- 4. Permission Helper Functions (SECURITY DEFINER to avoid RLS recursion)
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
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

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
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- -----------------------------------------------------------------------------------------
-- 5. Row Level Security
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
            WHERE c.id = client_id
              AND c.organization_id = public.get_my_org_id()
        )
        AND EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = user_id
              AND u.organization_id = public.get_my_org_id()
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
            WHERE c.id = client_id
              AND c.organization_id = public.get_my_org_id()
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
            WHERE c.id = client_id
              AND c.organization_id = public.get_my_org_id()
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
-- 6. PostgREST Grants
-- -----------------------------------------------------------------------------------------

GRANT ALL PRIVILEGES ON TABLE public.client_credentials TO authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.client_credential_access TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_client_credentials() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_client_credential_access(UUID) TO authenticated, service_role;

COMMIT;
