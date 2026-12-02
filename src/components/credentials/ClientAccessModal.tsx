import { useEffect, useMemo, useState } from 'react';
import type { OrgUserOption } from '../../services/credential.service';

interface ClientAccessModalProps {
    isOpen: boolean;
    clientName: string;
    users: OrgUserOption[];
    initialUserIds: string[];
    onClose: () => void;
    onSave: (selectedUserIds: string[]) => Promise<boolean>;
}

const SUPER_ADMIN_EMAILS = new Set([
    'neto@mktnow.com.br',
    'duqueneto@gmail.com',
    'duqueneto@gmail.com.br',
    'mauricio@mktnow.com.br',
]);

function isAlwaysManager(user: OrgUserOption): boolean {
    return (
        user.is_super_admin === true ||
        SUPER_ADMIN_EMAILS.has(user.email) ||
        user.role === 'ADMIN' ||
        user.role === 'MANAGER'
    );
}

function formatRoleLabel(user: OrgUserOption): string {
    if (user.is_super_admin || SUPER_ADMIN_EMAILS.has(user.email)) return 'Super Admin';
    switch (user.role) {
        case 'ADMIN':
            return 'Admin';
        case 'MANAGER':
            return 'Manager';
        case 'MEMBER':
            return 'Membro';
        case 'CLIENT':
            return 'Cliente';
        default:
            return user.role;
    }
}

export default function ClientAccessModal({
    isOpen,
    clientName,
    users,
    initialUserIds,
    onClose,
    onSave,
}: ClientAccessModalProps) {
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setSelectedIds(new Set(initialUserIds));
        setSearch('');
        setSaving(false);
    }, [isOpen, initialUserIds]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, saving, onClose]);

    const { regularUsers, managerUsers } = useMemo(() => {
        const query = search.trim().toLocaleLowerCase('pt-BR');
        const filtered = users.filter(user => {
            if (!query) return true;
            return (
                (user.full_name || '').toLocaleLowerCase('pt-BR').includes(query) ||
                user.email.toLocaleLowerCase('pt-BR').includes(query)
            );
        });

        const regulars: OrgUserOption[] = [];
        const managers: OrgUserOption[] = [];

        filtered.forEach(user => {
            if (isAlwaysManager(user)) {
                managers.push(user);
            } else {
                regulars.push(user);
            }
        });

        return { regularUsers: regulars, managerUsers: managers };
    }, [users, search]);

    if (!isOpen) return null;

    const toggleUser = (userId: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(userId)) {
                next.delete(userId);
            } else {
                next.add(userId);
            }
            return next;
        });
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const ok = await onSave(Array.from(selectedIds));
            if (ok) {
                onClose();
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => !saving && onClose()}
        >
            <div
                className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-white/10 bg-surface-dark shadow-2xl"
                onClick={event => event.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-start justify-between gap-3 border-b border-white/10 px-6 py-4">
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold text-white">
                            Acessos — {clientName}
                        </h2>
                        <p className="mt-0.5 text-xs text-text-muted">
                            Marque quais usuários podem visualizar, criar, editar e excluir credenciais deste cliente.
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-white/5 hover:text-white"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                {/* Search */}
                <div className="border-b border-white/5 px-6 py-3">
                    <div className="relative">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg text-text-muted">
                            search
                        </span>
                        <input
                            type="text"
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder="Buscar usuário por nome ou e-mail..."
                            className="w-full rounded-lg border border-white/10 bg-background-dark py-2 pl-10 pr-3 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                        />
                    </div>
                </div>

                {/* Users list */}
                <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
                    {/* Regular users selectable */}
                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                                Usuários da equipe ({selectedIds.size} liberado{selectedIds.size === 1 ? '' : 's'})
                            </span>
                        </div>

                        {regularUsers.length === 0 ? (
                            <p className="rounded-lg border border-white/5 bg-background-dark/40 px-4 py-3 text-xs text-text-muted">
                                Nenhum usuário encontrado.
                            </p>
                        ) : (
                            <div className="space-y-1.5">
                                {regularUsers.map(user => {
                                    const checked = selectedIds.has(user.id);
                                    return (
                                        <label
                                            key={user.id}
                                            className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${checked
                                                ? 'border-primary/40 bg-primary/10'
                                                : 'border-white/5 bg-background-dark/50 hover:border-white/15'
                                                }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-3">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleUser(user.id)}
                                                    className="size-4 accent-primary"
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-medium text-white">
                                                        {user.full_name || user.email}
                                                    </p>
                                                    <p className="truncate text-xs text-text-muted">{user.email}</p>
                                                </div>
                                            </div>
                                            <span className="shrink-0 rounded bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase text-text-secondary">
                                                {formatRoleLabel(user)}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Managers (automatic access) */}
                    {managerUsers.length > 0 && (
                        <div>
                            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                                Acesso automático (Super Admin / Admin / Manager)
                            </span>
                            <div className="space-y-1.5 opacity-80">
                                {managerUsers.map(user => (
                                    <div
                                        key={user.id}
                                        className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-background-dark/40 p-3"
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="material-symbols-outlined text-[18px] text-primary">
                                                verified_user
                                            </span>
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-white">
                                                    {user.full_name || user.email}
                                                </p>
                                                <p className="truncate text-xs text-text-muted">{user.email}</p>
                                            </div>
                                        </div>
                                        <span className="shrink-0 rounded bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                                            {formatRoleLabel(user)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-background-dark/40 px-6 py-4">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                        {saving ? 'Salvando...' : 'Salvar acessos'}
                    </button>
                </div>
            </div>
        </div>
    );
}
