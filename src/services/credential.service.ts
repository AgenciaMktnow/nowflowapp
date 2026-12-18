import { supabase } from '../lib/supabase';

export interface ClientCredential {
    id: string;
    organization_id: string;
    client_id: string | null;
    service_name: string;
    url: string | null;
    username: string | null;
    has_password: boolean;
    notes: string | null;
    import_source_vault?: string | null;
    created_by: string | null;
    updated_by: string | null;
    created_at: string;
    updated_at: string;
}

export interface CredentialClient {
    id: string;
    name: string;
    company_name?: string | null;
    email?: string | null;
    phone?: string | null;
    status: 'ACTIVE' | 'INACTIVE' | 'PENDING';
    default_board_id?: string | null;
}

export interface CredentialBoardOption {
    id: string;
    name: string;
    color?: string | null;
}

export interface OrgUserOption {
    id: string;
    full_name: string | null;
    email: string;
    avatar_url: string | null;
    role: 'ADMIN' | 'MANAGER' | 'MEMBER' | 'CLIENT';
    is_super_admin?: boolean | null;
}

export interface ClientCredentialAccess {
    id: string;
    organization_id: string;
    client_id: string;
    user_id: string;
    granted_by: string | null;
    created_at: string;
}

export interface CredentialPayload {
    client_id: string | null;
    service_name: string;
    url?: string | null;
    username?: string | null;
    password?: string | null;
    update_password?: boolean;
    notes?: string | null;
    import_source_vault?: string | null;
}

const CREDENTIAL_PUBLIC_COLUMNS =
    'id, organization_id, client_id, service_name, url, username, has_password, notes, import_source_vault, created_by, updated_by, created_at, updated_at';

const CREDENTIAL_LEGACY_COLUMNS =
    'id, organization_id, client_id, service_name, url, username, has_password, notes, created_by, updated_by, created_at, updated_at';

function normalizeOptional(value?: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
}

function unwrapSingleRow<T>(data: unknown): T | null {
    if (!data) return null;
    if (Array.isArray(data)) {
        return (data[0] as T | undefined) ?? null;
    }
    return data as T;
}

export const credentialService = {
    async getCredentials(): Promise<{ data: ClientCredential[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('client_credentials')
            .select(CREDENTIAL_PUBLIC_COLUMNS)
            .order('service_name', { ascending: true });

        if (error && /import_source_vault/i.test(error.message)) {
            const fallback = await supabase
                .from('client_credentials')
                .select(CREDENTIAL_LEGACY_COLUMNS)
                .order('service_name', { ascending: true });

            return {
                data: (fallback.data as ClientCredential[] | null) ?? null,
                error: fallback.error ? new Error(fallback.error.message) : null,
            };
        }

        return {
            data: (data as ClientCredential[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getCredentialsByClient(clientId: string): Promise<{ data: ClientCredential[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('client_credentials')
            .select(CREDENTIAL_PUBLIC_COLUMNS)
            .eq('client_id', clientId)
            .order('service_name', { ascending: true });

        if (error && /import_source_vault/i.test(error.message)) {
            const fallback = await supabase
                .from('client_credentials')
                .select(CREDENTIAL_LEGACY_COLUMNS)
                .eq('client_id', clientId)
                .order('service_name', { ascending: true });

            return {
                data: (fallback.data as ClientCredential[] | null) ?? null,
                error: fallback.error ? new Error(fallback.error.message) : null,
            };
        }

        return {
            data: (data as ClientCredential[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getCredentialPassword(id: string): Promise<{ data: string | null; error: Error | null }> {
        const { data, error } = await supabase.rpc('get_client_credential_password', {
            p_id: id,
        });

        return {
            data: typeof data === 'string' ? data : null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getClients(): Promise<{ data: CredentialClient[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('clients')
            .select('id, name, company_name, email, phone, status, default_board_id')
            .order('name', { ascending: true });

        return {
            data: (data as CredentialClient[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getBoards(): Promise<{ data: CredentialBoardOption[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('boards')
            .select('id, name, color')
            .order('name', { ascending: true });

        return {
            data: (data as CredentialBoardOption[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getAccessList(clientId?: string): Promise<{ data: ClientCredentialAccess[] | null; error: Error | null }> {
        let query = supabase
            .from('client_credential_access')
            .select('id, organization_id, client_id, user_id, granted_by, created_at');

        if (clientId) {
            query = query.eq('client_id', clientId);
        }

        const { data, error } = await query;

        return {
            data: (data as ClientCredentialAccess[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getOrganizationUsers(organizationId: string): Promise<{ data: OrgUserOption[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('users')
            .select('id, full_name, email, avatar_url, role, is_super_admin')
            .eq('organization_id', organizationId)
            .order('full_name', { ascending: true });

        return {
            data: (data as OrgUserOption[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async createCredential(payload: CredentialPayload): Promise<{ data: ClientCredential | null; error: Error | null }> {
        const rpcArgs: Record<string, unknown> = {
            p_client_id: payload.client_id,
            p_service_name: payload.service_name.trim(),
            p_url: normalizeOptional(payload.url),
            p_username: normalizeOptional(payload.username),
            p_password: payload.password ?? null,
            p_notes: normalizeOptional(payload.notes),
        };

        if (payload.import_source_vault !== undefined) {
            rpcArgs.p_import_source_vault = normalizeOptional(payload.import_source_vault);
        }

        const { data, error } = await supabase.rpc('create_client_credential', rpcArgs);

        return {
            data: unwrapSingleRow<ClientCredential>(data),
            error: error ? new Error(error.message) : null,
        };
    },

    async assignCredentialsToClient(params: {
        credentialIds: string[];
        clientId: string;
    }): Promise<{ count: number; error: Error | null }> {
        const { data, error } = await supabase.rpc('assign_credentials_to_client', {
            p_credential_ids: params.credentialIds,
            p_client_id: params.clientId,
        });

        return {
            count: typeof data === 'number' ? data : 0,
            error: error ? new Error(error.message) : null,
        };
    },

    async createClientQuick(params: {
        organizationId: string;
        name: string;
        status: 'ACTIVE' | 'INACTIVE';
        defaultBoardId?: string | null;
    }): Promise<{ data: CredentialClient | null; error: Error | null }> {
        const trimmedName = params.name.trim();
        if (!trimmedName) {
            return { data: null, error: new Error('Informe o nome do cliente.') };
        }

        const { data, error } = await supabase
            .from('clients')
            .insert({
                organization_id: params.organizationId,
                name: trimmedName,
                status: params.status,
                default_board_id: params.defaultBoardId ?? null,
            })
            .select('id, name, company_name, email, phone, status, default_board_id')
            .single();

        return {
            data: (data as CredentialClient | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async updateCredential(params: {
        id: string;
        payload: CredentialPayload;
    }): Promise<{ data: ClientCredential | null; error: Error | null }> {
        const { id, payload } = params;

        const { data, error } = await supabase.rpc('update_client_credential', {
            p_id: id,
            p_client_id: payload.client_id,
            p_service_name: payload.service_name.trim(),
            p_url: normalizeOptional(payload.url),
            p_username: normalizeOptional(payload.username),
            p_password: payload.password ?? null,
            p_update_password: payload.update_password ?? false,
            p_notes: normalizeOptional(payload.notes),
        });

        return {
            data: unwrapSingleRow<ClientCredential>(data),
            error: error ? new Error(error.message) : null,
        };
    },

    async deleteCredential(id: string): Promise<{ error: Error | null }> {
        const { error } = await supabase
            .from('client_credentials')
            .delete()
            .eq('id', id);

        return {
            error: error ? new Error(error.message) : null,
        };
    },

    async syncClientAccess(params: {
        organizationId: string;
        clientId: string;
        userIds: string[];
    }): Promise<{ error: Error | null }> {
        const { organizationId, clientId, userIds } = params;

        const { data: existingRows, error: fetchError } = await supabase
            .from('client_credential_access')
            .select('id, user_id')
            .eq('client_id', clientId);

        if (fetchError) {
            return { error: new Error(fetchError.message) };
        }

        const existingMap = new Map<string, string>(
            (existingRows || []).map((row: { id: string; user_id: string }) => [row.user_id, row.id])
        );
        const desiredSet = new Set(userIds);

        const idsToDelete: string[] = [];
        existingMap.forEach((rowId, existingUserId) => {
            if (!desiredSet.has(existingUserId)) {
                idsToDelete.push(rowId);
            }
        });

        // granted_by and organization_id are enforced server-side via trigger using auth.uid() / get_my_org_id()
        const rowsToInsert = Array.from(desiredSet)
            .filter(userId => !existingMap.has(userId))
            .map(userId => ({
                organization_id: organizationId,
                client_id: clientId,
                user_id: userId,
            }));

        if (idsToDelete.length > 0) {
            const { error: deleteError } = await supabase
                .from('client_credential_access')
                .delete()
                .in('id', idsToDelete);

            if (deleteError) {
                return { error: new Error(deleteError.message) };
            }
        }

        if (rowsToInsert.length > 0) {
            const { error: insertError } = await supabase
                .from('client_credential_access')
                .insert(rowsToInsert);

            if (insertError) {
                return { error: new Error(insertError.message) };
            }
        }

        return { error: null };
    },
};
