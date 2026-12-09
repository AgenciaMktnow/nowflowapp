import { lazy, type ComponentType } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'nowflow-chunk-reload-ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
    if (!error) return false;
    const message =
        typeof error === 'string'
            ? error
            : error instanceof Error
                ? `${error.name} ${error.message}`
                : String(error);

    return (
        /Failed to fetch dynamically imported module/i.test(message) ||
        /Importing a module script failed/i.test(message) ||
        /error loading dynamically imported module/i.test(message) ||
        /ChunkLoadError/i.test(message) ||
        /Loading chunk [\w-]+ failed/i.test(message)
    );
}

export function reloadOnceForChunkError(): boolean {
    try {
        const lastReloadRaw = sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
        const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
        const now = Date.now();

        if (!Number.isFinite(lastReload) || now - lastReload > CHUNK_RELOAD_COOLDOWN_MS) {
            sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
            window.location.reload();
            return true;
        }
    } catch {
        window.location.reload();
        return true;
    }

    return false;
}

export function lazyWithRetry<T extends ComponentType<any>>(
    importer: () => Promise<{ default: T }>
) {
    return lazy(async () => {
        try {
            return await importer();
        } catch (error) {
            if (isChunkLoadError(error) && reloadOnceForChunkError()) {
                return new Promise<{ default: T }>(() => {
                    // Wait for browser reload triggered above without flashing ErrorBoundary
                });
            }
            throw error;
        }
    });
}
