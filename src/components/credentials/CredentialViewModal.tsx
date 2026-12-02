import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    credentialService,
    type ClientCredential,
} from '../../services/credential.service';

interface CredentialViewModalProps {
    credential: ClientCredential | null;
    clientName: string;
    updatedBy?: { full_name: string | null; email: string } | null;
    onClose: () => void;
    onEdit: (credential: ClientCredential) => void;
    onDelete: (credential: ClientCredential) => Promise<void>;
}

function toSafeHref(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    return `https://${trimmed}`;
}

export default function CredentialViewModal({
    credential,
    clientName,
    updatedBy,
    onClose,
    onEdit,
    onDelete,
}: CredentialViewModalProps) {
    const [revealedState, setRevealedState] = useState<{ id: string; visible: boolean; value: string | null }>({
        id: '',
        visible: false,
        value: null,
    });
    const [loadingPassword, setLoadingPassword] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (!credential) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [credential, onClose]);

    if (!credential) return null;

    const isSameCred = revealedState.id === credential.id;
    const showPassword = isSameCred && revealedState.visible;
    const cachedPassword = isSameCred ? revealedState.value : null;
    const confirmDelete = confirmDeleteId === credential.id;

    const fetchPassword = async (): Promise<string | null> => {
        if (isSameCred && revealedState.value !== null) {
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
            setRevealedState(prev => ({ ...prev, id: credential.id, visible: false }));
            return;
        }

        const secret = await fetchPassword();
        if (secret !== null) {
            setRevealedState({ id: credential.id, visible: true, value: secret });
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
            id: credential.id,
            visible: prev.id === credential.id ? prev.visible : false,
            value: secret,
        }));
        await handleCopy(secret, 'Senha');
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

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                className="w-full max-w-xl overflow-hidden rounded-xl border border-white/10 bg-surface-dark shadow-2xl"
                onClick={event => event.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
                    <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                            <span className="material-symbols-outlined text-[24px]">vpn_key</span>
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
                        title="Fechar"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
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
                                        <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                                        Abrir
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => handleCopy(credential.url, 'URL')}
                                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                                    >
                                        <span className="material-symbols-outlined text-[15px]">content_copy</span>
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
                                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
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
                                        <span className="material-symbols-outlined text-[15px]">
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
                                        <span className="material-symbols-outlined text-[15px]">content_copy</span>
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
                        <div className="flex items-center gap-2">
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
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteId(credential.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
                            >
                                <span className="material-symbols-outlined text-[16px]">delete</span>
                                Excluir
                            </button>
                            <button
                                type="button"
                                onClick={() => onEdit(credential)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black transition-opacity hover:opacity-90"
                            >
                                <span className="material-symbols-outlined text-[16px]">edit</span>
                                Editar
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
