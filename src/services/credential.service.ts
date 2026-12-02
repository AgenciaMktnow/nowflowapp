import { supabase } from '../lib/supabase';

export interface ClientCredential {
    id: string;
    organization_id: string;
    client_id: string;
    service_name: string;
    url: string | null;
    username: string | null;
    password: string | null;
    notes: string | null;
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
    client_id: string;
    service_name: string;
    url?: string | null;
    username?: string | null;
    password?: string | null;
    notes?: string | null;
}

function normalizeOptional(value?: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
}

export const credentialService = {
    async getCredentials(): Promise<{ data: ClientCredential[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('client_credentials')
            .select('*')
            .order('service_name', { ascending: true });

        return {
            data: (data as ClientCredential[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getClients(): Promise<{ data: CredentialClient[] | null; error: Error | null }> {
        const { data, error } = await supabase
            .from('clients')
            .select('id, name, company_name, email, phone, status')
            .order('name', { ascending: true });

        return {
            data: (data as CredentialClient[] | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async getAccessList(clientId?: string): Promise<{ data: ClientCredentialAccess[] | null; error: Error | null }> {
        let query = supabase
            .from('client_credential_access')
            .select('*');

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

    async createCredential(params: {
        organizationId: string;
        userId: string;
        payload: CredentialPayload;
    }): Promise<{ data: ClientCredential | null; error: Error | null }> {
        const { organizationId, userId, payload } = params;

        const { data, error } = await supabase
            .from('client_credentials')
            .insert({
                organization_id: organizationId,
                client_id: payload.client_id,
                service_name: payload.service_name.trim(),
                url: normalizeOptional(payload.url),
                username: normalizeOptional(payload.username),
                password: payload.password ?? null,
                notes: normalizeOptional(payload.notes),
                created_by: userId,
                updated_by: userId,
            })
            .select()
            .single();

        return {
            data: (data as ClientCredential | null) ?? null,
            error: error ? new Error(error.message) : null,
        };
    },

    async updateCredential(params: {
        id: string;
        userId: string;
        payload: CredentialPayload;
    }): Promise<{ data: ClientCredential | null; error: Error | null }> {
        const { id, userId, payload } = params;

        const { data, error } = await supabase
            .from('client_credentials')
            .update({
                client_id: payload.client_id,
                service_name: payload.service_name.trim(),
                url: normalizeOptional(payload.url),
                username: normalizeOptional(payload.username),
                password: payload.password ?? null,
                notes: normalizeOptional(payload.notes),
                updated_by: userId,
            })
            .eq('id', id)
            .select()
            .single();

        return {
            data: (data as ClientCredential | null) ?? null,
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
        grantedBy: string;
    }): Promise<{ error: Error | null }> {
        const { organizationId, clientId, userIds, grantedBy } = params;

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

        const rowsToInsert = Array.from(desiredSet)
            .filter(userId => !existingMap.has(userId))
            .map(userId => ({
                organization_id: organizationId,
                client_id: clientId,
                user_id: userId,
                granted_by: grantedBy,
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
