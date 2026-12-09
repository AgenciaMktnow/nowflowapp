export interface PassworkCustomField {
    name?: string;
    value?: string;
    type?: string;
}

export interface PassworkRawItem {
    id?: string;
    vaultName?: string;
    vaultId?: string;
    folderName?: string;
    folderId?: string;
    path?: { name?: string }[];
    fields?: {
        name?: string;
        login?: string;
        password?: string;
        url?: string;
        note?: string;
        custom?: PassworkCustomField[];
    };
}

export interface PassworkExportPayload {
    passwords?: PassworkRawItem[];
    vaults?: { id?: string; name?: string }[];
}

export interface ParsedPassworkCredential {
    sourceId: string;
    vaultName: string;
    service_name: string;
    url: string | null;
    username: string | null;
    password: string | null;
    notes: string | null;
}

export interface PassworkVaultSummary {
    vaultName: string;
    count: number;
    items: ParsedPassworkCredential[];
}

function normalizeUrl(raw?: string | null): string | null {
    const trimmed = raw?.trim();
    if (!trimmed) return null;

    // Ignore plain IP addresses or hostnames without protocol if they look like SSH/FTP servers
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(trimmed)) {
        return trimmed;
    }

    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }

    // Domain-like values (e.g. github.com, app.shoptarget.com.br, www.site.com.br/cpanel)
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed)) {
        return `https://${trimmed}`;
    }

    return trimmed;
}

export function parsePassworkJson(rawJson: string): {
    items: ParsedPassworkCredential[];
    vaults: PassworkVaultSummary[];
    rawCount: number;
    splitExtraCount: number;
} {
    let parsed: PassworkExportPayload;
    try {
        parsed = JSON.parse(rawJson) as PassworkExportPayload;
    } catch {
        throw new Error('Arquivo JSON inválido. Verifique se o arquivo foi exportado corretamente do Passwork.');
    }

    if (!parsed || !Array.isArray(parsed.passwords)) {
        throw new Error('Formato não reconhecido. O JSON do Passwork precisa conter a lista "passwords".');
    }

    const items: ParsedPassworkCredential[] = [];
    let splitExtraCount = 0;

    parsed.passwords.forEach((entry, idx) => {
        const fields = entry.fields || {};
        const vaultName = entry.vaultName?.trim() || 'Sem Cofre';
        const folderName =
            entry.folderName?.trim() ||
            entry.path?.map((p) => p.name?.trim()).filter(Boolean).join(' / ') ||
            '';

        const baseName = fields.name?.trim() || `Acesso ${idx + 1}`;
        const serviceName = folderName ? `[${folderName}] ${baseName}` : baseName;
        const normalizedUrl = normalizeUrl(fields.url);
        const primaryLogin = fields.login?.trim() || null;
        const primaryPassword = fields.password ?? null;

        const customFields = Array.isArray(fields.custom) ? fields.custom : [];
        const noteLines: string[] = [];

        if (fields.note?.trim()) {
            noteLines.push(fields.note.trim());
        }
        if (folderName) {
            noteLines.push(`Pasta original: ${folderName}`);
        }

        // Group numbered "Additional login N" / "Additional password N" pairs
        const additionalLogins = new Map<string, string>();
        const additionalPasswords = new Map<string, string>();
        const standalonePasswordCustoms: { name: string; value: string }[] = [];

        customFields.forEach((cf) => {
            const cfName = cf.name?.trim() || '';
            const cfValue = cf.value?.trim() || '';
            const cfType = (cf.type || 'text').toLowerCase();
            if (!cfValue) return;

            const addLoginMatch = cfName.match(/^Additional login\s*(\d+)$/i);
            if (addLoginMatch) {
                additionalLogins.set(addLoginMatch[1], cfValue);
                return;
            }

            const addPassMatch = cfName.match(/^Additional password\s*(\d+)$/i);
            if (addPassMatch) {
                additionalPasswords.set(addPassMatch[1], cfValue);
                return;
            }

            if (cfType === 'password') {
                standalonePasswordCustoms.push({ name: cfName || 'Segredo', value: cfValue });
            } else {
                noteLines.push(`${cfName || 'Campo'}: ${cfValue}`);
            }
        });

        const baseSourceId = entry.id || `pw-${idx}`;

        // 1. Primary credential
        items.push({
            sourceId: baseSourceId,
            vaultName,
            service_name: serviceName,
            url: normalizedUrl,
            username: primaryLogin,
            password: primaryPassword,
            notes: noteLines.length > 0 ? noteLines.join('\n') : null,
        });

        // 2. Additional login/password pairs as their own AES-256 encrypted credentials
        const extraKeys = Array.from(
            new Set([...additionalLogins.keys(), ...additionalPasswords.keys()])
        ).sort((a, b) => Number(a) - Number(b));

        extraKeys.forEach((key, extraIdx) => {
            const extraLogin = additionalLogins.get(key) || primaryLogin;
            const extraPassword = additionalPasswords.get(key) || null;
            if (!extraLogin && !extraPassword) return;

            splitExtraCount++;
            items.push({
                sourceId: `${baseSourceId}-extra-${key}`,
                vaultName,
                service_name: `${serviceName} (Acesso ${extraIdx + 2})`,
                url: normalizedUrl,
                username: extraLogin,
                password: extraPassword,
                notes: `Acesso adicional importado de "${baseName}"`,
            });
        });

        // 3. Standalone secret custom fields (e.g., API Key, ID Canal) as encrypted credentials
        standalonePasswordCustoms.forEach((secret, sIdx) => {
            splitExtraCount++;
            items.push({
                sourceId: `${baseSourceId}-secret-${sIdx}`,
                vaultName,
                service_name: `${serviceName} — ${secret.name}`,
                url: normalizedUrl,
                username: primaryLogin,
                password: secret.value,
                notes: `Campo secreto "${secret.name}" importado de "${baseName}"`,
            });
        });
    });

    // Group alphabetically by vaultName (A-Z) and sort items A-Z within each vault
    const byVault = new Map<string, ParsedPassworkCredential[]>();
    items.forEach((item) => {
        const list = byVault.get(item.vaultName) || [];
        list.push(item);
        byVault.set(item.vaultName, list);
    });

    const vaults: PassworkVaultSummary[] = Array.from(byVault.entries())
        .sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }))
        .map(([vaultName, vaultItems]) => ({
            vaultName,
            count: vaultItems.length,
            items: vaultItems.sort((a, b) =>
                a.service_name.localeCompare(b.service_name, 'pt-BR', { sensitivity: 'base' })
            ),
        }));

    return {
        items,
        vaults,
        rawCount: parsed.passwords.length,
        splitExtraCount,
    };
}
