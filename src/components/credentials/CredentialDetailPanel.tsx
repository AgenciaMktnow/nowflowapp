import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    credentialService,
    type ClientCredential,
    type CredentialClient,
    type CredentialPayload,
} from '../../services/credential.service';

interface CredentialDetailPanelProps {
    credential: ClientCredential;
    clientName: string;
    clients: CredentialClient[];
    updatedBy?: { full_name: string | null; email: string } | null;
    onClose: () => void;
    onUpdate: (id: string, payload: CredentialPayload) => Promise<boolean>;
    onDelete: (credential: ClientCredential) => Promise<void>;
}

function toSafeHref(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    return `https://${trimmed}`;
}

export default function CredentialDetailPanel({
    credential,
    clientName,
    clients,
    updatedBy,
    onClose,
    onUpdate,
    onDelete,
}: CredentialDetailPanelProps) {
    // Cache key includes updated_at so edited passwords are always re-fetched fresh
    const versionKey = `${credential.id}:${credential.updated_at}`;

    // View mode password reveal state
    const [revealedState, setRevealedState] = useState<{
        versionKey: string;
        visible: boolean;
        value: string | null;
    }>({
        versionKey: '',
        visible: false,
        value: null,
    });
    const [loadingPassword, setLoadingPassword] = useState(false);

    // Delete confirmation state (scoped to credential id)
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Inline edit state (scoped to credential id so switching credentials exits edit cleanly)
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editClientId, setEditClientId] = useState(credential.client_id);
    const [editServiceName, setEditServiceName] = useState(credential.service_name);
    const [editUrl, setEditUrl] = useState(credential.url || '');
    const [editUsername, setEditUsername] = useState(credential.username || '');
    const [editPassword, setEditPassword] = useState('');
    const [editPasswordDirty, setEditPasswordDirty] = useState(false);
    const [editShowPassword, setEditShowPassword] = useState(false);
    const [loadingEditPassword, setLoadingEditPassword] = useState(false);
    const [editNotes, setEditNotes] = useState(credential.notes || '');
    const [saving, setSaving] = useState(false);

    const isEditing = editingId === credential.id;
    const isSameVersion = revealedState.versionKey === versionKey;
    const showPassword = isSameVersion && revealedState.visible;
    const cachedPassword = isSameVersion ? revealedState.value : null;
    const confirmDelete = confirmDeleteId === credential.id;

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (isEditing) {
                if (!saving) {
                    setEditingId(null);
                }
            } else {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isEditing, saving, onClose]);

    const fetchPassword = async (): Promise<string | null> => {
        if (isSameVersion && revealedState.value !== null) {
            return revealedState.value;
        }
        setLoadingPassword(true);
        try {
            const { data, error } = await credentialService.getCredentialPassword(credential.id);
            if (error) {
                toast.error(`Erro ao carregar senha: ${error.message}`);
                return null;
            }
            return data;
        } finally {
            setLoadingPassword(false);
        }
    };

    const handleTogglePassword = async () => {
        if (showPassword) {
            setRevealedState(prev => ({ ...prev, versionKey, visible: false }));
            return;
        }

        const secret = await fetchPassword();
        if (secret !== null) {
            setRevealedState({ versionKey, visible: true, value: secret });
        }
    };

    const handleCopy = async (value: string | null, label: string) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            toast.success(`${label} copiado!`);
        } catch {
            toast.error(`Não foi possível copiar ${label.toLowerCase()}.`);
        }
    };

    const handleCopyPassword = async () => {
        const secret = await fetchPassword();
        if (secret === null) return;
        setRevealedState(prev => ({
            versionKey,
            visible: prev.versionKey === versionKey ? prev.visible : false,
            value: secret,
        }));
        await handleCopy(secret, 'Senha');
    };

    const handleStartEdit = () => {
        setConfirmDeleteId(null);
        setEditClientId(credential.client_id);
        setEditServiceName(credential.service_name);
        setEditUrl(credential.url || '');
        setEditUsername(credential.username || '');
        setEditPassword('');
        setEditPasswordDirty(false);
        setEditShowPassword(false);
        setEditNotes(credential.notes || '');
        setEditingId(credential.id);
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setSaving(false);
    };

    const handleLoadCurrentPasswordForEdit = async () => {
        setLoadingEditPassword(true);
        try {
            const { data, error } = await credentialService.getCredentialPassword(credential.id);
            if (error) {
                toast.error(`Erro ao carregar senha atual: ${error.message}`);
                return;
            }
            setEditPassword(data || '');
            setEditPasswordDirty(true);
            setEditShowPassword(true);
        } finally {
            setLoadingEditPassword(false);
        }
    };

    const handleSubmitEdit = async (event: React.FormEvent) => {
        event.preventDefault();

        if (!editClientId) {
            toast.error('Selecione um cliente.');
            return;
        }
        if (!editServiceName.trim()) {
            toast.error('Informe o nome do serviço/acesso.');
            return;
        }

        setSaving(true);
        try {
            const ok = await onUpdate(credential.id, {
                client_id: editClientId,
                service_name: editServiceName.trim(),
                url: editUrl.trim() || null,
                username: editUsername.trim() || null,
                password: editPasswordDirty ? (editPassword || null) : null,
                update_password: editPasswordDirty,
                notes: editNotes.trim() || null,
            });

            if (ok) {
                setEditingId(null);
                setRevealedState({ versionKey: '', visible: false, value: null });
            }
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        setDeleting(true);
        try {
            await onDelete(credential);
        } finally {
            setDeleting(false);
        }
    };

    const formattedUpdatedAt = new Date(credential.updated_at).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    const updatedByName = updatedBy?.full_name?.trim() || '';
    const updatedByEmail = updatedBy?.email?.trim() || '';
    const updatedByLabel =
        updatedByName && updatedByEmail && updatedByName.toLowerCase() !== updatedByEmail.toLowerCase()
            ? `${updatedByName} (${updatedByEmail})`
            : updatedByEmail || updatedByName || null;

    if (isEditing) {
        return (
            <div className="overflow-hidden rounded-xl border border-primary/30 bg-surface-dark shadow-lg">
                {/* Edit Header */}
                <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                            <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>
                                edit
                            </span>
                        </div>
                        <div className="min-w-0">
                            <h2 className="truncate text-lg font-bold text-white">
                                Editando: {credential.service_name}
                            </h2>
                            <p className="truncate text-xs text-text-muted">
                                Altere os campos abaixo e salve para atualizar
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleCancelEdit}
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-white/5 hover:text-white"
                        title="Cancelar edição"
                    >
                        <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>
                            close
                        </span>
                    </button>
                </div>

                {/* Inline Edit Form */}
                <form onSubmit={handleSubmitEdit} className="space-y-4 px-6 py-5">
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            Cliente *
                        </label>
                        <select
                            value={editClientId}
                            onChange={event => setEditClientId(event.target.value)}
                            required
                            className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-primary/60"
                        >
                            {clients.map(client => (
                                <option key={client.id} value={client.id}>
                                    {client.name}
                                    {client.status === 'INACTIVE' ? ' (Inativo)' : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            Nome do Acesso / Serviço *
                        </label>
                        <input
                            type="text"
                            value={editServiceName}
                            onChange={event => setEditServiceName(event.target.value)}
                            placeholder="Ex.: Hostgator, Google Workspace, Instagram..."
                            required
                            className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            URL / Portal do Cliente
                        </label>
                        <input
                            type="text"
                            value={editUrl}
                            onChange={event => setEditUrl(event.target.value)}
                            placeholder="https://portal.exemplo.com.br"
                            className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                Usuário / E-mail
                            </label>
                            <input
                                type="text"
                                value={editUsername}
                                onChange={event => setEditUsername(event.target.value)}
                                placeholder="usuario@empresa.com.br"
                                autoComplete="off"
                                className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                            />
                        </div>

                        <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                    Senha
                                </label>
                                {credential.has_password && !editPasswordDirty && (
                                    <button
                                        type="button"
                                        disabled={loadingEditPassword}
                                        onClick={handleLoadCurrentPasswordForEdit}
                                        className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                                    >
                                        {loadingEditPassword ? 'Carregando...' : 'Ver/editar atual'}
                                    </button>
                                )}
                            </div>
                            <div className="relative">
                                <input
                                    type={editShowPassword ? 'text' : 'password'}
                                    value={editPassword}
                                    onChange={event => {
                                        setEditPassword(event.target.value);
                                        setEditPasswordDirty(true);
                                    }}
                                    placeholder={
                                        credential.has_password && !editPasswordDirty
                                            ? 'Manter senha atual (digite para alterar)'
                                            : '••••••••'
                                    }
                                    autoComplete="new-password"
                                    className="w-full rounded-lg border border-white/10 bg-background-dark py-2.5 pl-3.5 pr-10 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                                />
                                <button
                                    type="button"
                                    onClick={() => setEditShowPassword(prev => !prev)}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted transition-colors hover:text-white"
                                    title={editShowPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                >
                                    <span className="material-symbols-outlined leading-none" style={{ fontSize: '18px' }}>
                                        {editShowPassword ? 'visibility_off' : 'visibility'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            Observações
                        </label>
                        <textarea
                            rows={3}
                            value={editNotes}
                            onChange={event => setEditNotes(event.target.value)}
                            placeholder="Ex.: Autenticação em 2 fatores, e-mail de recuperação, instruções..."
                            className="w-full resize-none rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={handleCancelEdit}
                            className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                            {saving ? 'Salvando...' : 'Salvar alterações'}
                        </button>
                    </div>
                </form>
            </div>
        );
    }

    return (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-surface-dark shadow-lg">
            {/* View Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
                <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                        <span className="material-symbols-outlined leading-none" style={{ fontSize: '22px' }}>
                            vpn_key
                        </span>
                    </div>
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold text-white">
                            {credential.service_name}
                        </h2>
                        <p className="truncate text-xs text-text-muted">
                            Cliente: <span className="font-medium text-text-secondary">{clientName}</span>
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-white/5 hover:text-white"
                    title="Fechar detalhes (Esc)"
                >
                    <span className="material-symbols-outlined leading-none" style={{ fontSize: '20px' }}>
                        close
                    </span>
                </button>
            </div>

            {/* Body */}
            <div className="space-y-4 px-6 py-5">
                {/* URL */}
                <div className="rounded-lg border border-white/5 bg-background-dark/70 p-3.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                            URL
                        </span>
                        {credential.url && (
                            <div className="flex items-center gap-1">
                                <a
                                    href={toSafeHref(credential.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                                >
                                    <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                        open_in_new
                                    </span>
                                    Abrir
                                </a>
                                <button
                                    type="button"
                                    onClick={() => handleCopy(credential.url, 'URL')}
                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                                >
                                    <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                        content_copy
                                    </span>
                                    Copiar
                                </button>
                            </div>
                        )}
                    </div>
                    {credential.url ? (
                        <p className="break-all text-sm text-white">{credential.url}</p>
                    ) : (
                        <p className="text-sm italic text-text-muted">Não informada</p>
                    )}
                </div>

                {/* Usuário */}
                <div className="rounded-lg border border-white/5 bg-background-dark/70 p-3.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                            Usuário / E-mail
                        </span>
                        {credential.username && (
                            <button
                                type="button"
                                onClick={() => handleCopy(credential.username, 'Usuário')}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                            >
                                <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                    content_copy
                                </span>
                                Copiar
                            </button>
                        )}
                    </div>
                    {credential.username ? (
                        <p className="break-all font-mono text-sm text-white">{credential.username}</p>
                    ) : (
                        <p className="text-sm italic text-text-muted">Não informado</p>
                    )}
                </div>

                {/* Senha (descriptografada sob demanda no servidor) */}
                <div className="rounded-lg border border-white/5 bg-background-dark/70 p-3.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                            Senha
                        </span>
                        {credential.has_password && (
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    disabled={loadingPassword}
                                    onClick={handleTogglePassword}
                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50"
                                >
                                    <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                        {showPassword ? 'visibility_off' : 'visibility'}
                                    </span>
                                    {loadingPassword ? 'Carregando...' : showPassword ? 'Ocultar' : 'Mostrar'}
                                </button>
                                <button
                                    type="button"
                                    disabled={loadingPassword}
                                    onClick={handleCopyPassword}
                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"
                                >
                                    <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                        content_copy
                                    </span>
                                    Copiar
                                </button>
                            </div>
                        )}
                    </div>
                    {credential.has_password ? (
                        <p className="break-all font-mono text-sm text-white">
                            {showPassword && cachedPassword !== null ? cachedPassword : '••••••••••••'}
                        </p>
                    ) : (
                        <p className="text-sm italic text-text-muted">Não informada</p>
                    )}
                </div>

                {/* Observações */}
                <div className="rounded-lg border border-white/5 bg-background-dark/70 p-3.5">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                        Observações
                    </span>
                    {credential.notes ? (
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text-secondary">
                            {credential.notes}
                        </p>
                    ) : (
                        <p className="text-sm italic text-text-muted">Sem observações cadastradas</p>
                    )}
                </div>
            </div>

            {/* Footer */}
            <div className="flex flex-col gap-3 border-t border-white/10 bg-background-dark/40 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-xs text-text-muted">
                    <p>Atualizado em {formattedUpdatedAt}</p>
                    {updatedByLabel && (
                        <p className="mt-0.5 truncate">
                            Por: <span className="text-text-secondary">{updatedByLabel}</span>
                        </p>
                    )}
                </div>

                {confirmDelete ? (
                    <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-medium text-red-400">Confirmar exclusão?</span>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={handleConfirmDelete}
                            className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                        >
                            {deleting ? 'Excluindo...' : 'Excluir'}
                        </button>
                    </div>
                ) : (
                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setConfirmDeleteId(credential.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
                        >
                            <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                delete
                            </span>
                            Excluir
                        </button>
                        <button
                            type="button"
                            onClick={handleStartEdit}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black transition-opacity hover:opacity-90"
                        >
                            <span className="material-symbols-outlined leading-none" style={{ fontSize: '15px' }}>
                                edit
                            </span>
                            Editar
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
