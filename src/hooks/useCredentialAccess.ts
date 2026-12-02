import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

type AccessCacheEntry = {
    userId: string;
    orgId: string;
    clientIds: Set<string>;
    fetchedAt: number;
};

const CACHE_TTL_MS = 30_000;
let accessCache: AccessCacheEntry | null = null;
let inflightRequest: Promise<Set<string>> | null = null;
let inflightKey: string | null = null;

async function fetchAllowedClientIds(userId: string, orgId: string): Promise<Set<string>> {
    const now = Date.now();
    if (
        accessCache &&
        accessCache.userId === userId &&
        accessCache.orgId === orgId &&
        now - accessCache.fetchedAt < CACHE_TTL_MS
    ) {
        return accessCache.clientIds;
    }

    const requestKey = `${userId}:${orgId}`;
    if (inflightRequest && inflightKey === requestKey) {
        return inflightRequest;
    }

    inflightKey = requestKey;
    inflightRequest = (async () => {
        const { data, error } = await supabase
            .from('client_credential_access')
            .select('client_id')
            .eq('user_id', userId);

        if (error) {
            return new Set<string>();
        }

        const ids = new Set<string>(
            (data || [])
                .map((row: { client_id: string | null }) => row.client_id)
                .filter((id): id is string => Boolean(id))
        );

        accessCache = {
            userId,
            orgId,
            clientIds: ids,
            fetchedAt: Date.now(),
        };

        return ids;
    })();

    try {
        return await inflightRequest;
    } finally {
        if (inflightKey === requestKey) {
            inflightRequest = null;
            inflightKey = null;
        }
    }
}

export function invalidateCredentialAccessCache() {
    accessCache = null;
}

export function useCredentialAccess() {
    const { user, userProfile, isSuperAdmin } = useAuth();

    const isManager = Boolean(
        isSuperAdmin ||
        userProfile?.role === 'ADMIN' ||
        userProfile?.role === 'MANAGER'
    );

    const userId = user?.id;
    const orgId = userProfile?.organization_id;

    const [allowedClientIds, setAllowedClientIds] = useState<Set<string>>(() => {
        if (
            userId &&
            orgId &&
            accessCache &&
            accessCache.userId === userId &&
            accessCache.orgId === orgId
        ) {
            return accessCache.clientIds;
        }
        return new Set<string>();
    });

    useEffect(() => {
        if (isManager || !userId || !orgId) return;

        let cancelled = false;
        fetchAllowedClientIds(userId, orgId).then(ids => {
            if (!cancelled) {
                setAllowedClientIds(ids);
            }
        });

        return () => {
            cancelled = true;
        };
    }, [isManager, orgId, userId]);

    const canAccessClientCredentials = (clientId?: string | null): boolean => {
        if (!clientId) return false;
        if (isManager) return true;
        return allowedClientIds.has(clientId);
    };

    return {
        isManager,
        canAccessClientCredentials,
    };
}
