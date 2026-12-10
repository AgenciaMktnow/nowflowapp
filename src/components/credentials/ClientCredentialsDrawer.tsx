import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { credentialService, type ClientCredential } from '../../services/credential.service';

interface ClientCredentialsDrawerProps {
    isOpen: boolean;
    clientId: string | null;
    clientName?: string | null;
    onClose: () => void;
}

function toSafeHref(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

function extractDomain(rawUrl?: string | null): string | null {
    if (!rawUrl) return null;
    try {
        return new URL(toSafeHref(rawUrl)).hostname.replace(/^www\./, '');
    } catch {
        return rawUrl;
    }
}

const DRAWER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function ClientCredentialsDrawer({
    isOpen,
    clientId,
    clientName,
    onClose,
}: ClientCredentialsDrawerProps) {
    const [credentials, setCredentials] = useState<ClientCredential[]>([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [selectedCredential, setSelectedCredential] = useState<ClientCredential | null>(null);

    // Keep last client info visible during close transition
    const [lastClient, setLastClient] = useState<{ id: string; name: string }>({
        id: clientId || '',
        name: clientName || 'Cliente',
    });

    // Password reveal state scoped to selected credential
    const [revealedState, setRevealedState] = useState<{
        credentialId: string;
        visible: boolean;
        value: string | null;
    }>({ credentialId: '', visible: false, value: null });
    const [loadingPassword, setLoadingPassword] = useState(false);

    // Fetch credentials for this client when drawer opens
    useEffect(() => {
        if (!isOpen || !clientId) return;
        let cancelled = false;

        setLastClient({ id: clientId, name: clientName || 'Cliente' });
        setLoading(true);
        setSearch('');
        setSelectedCredential(null);
        setRevealedState({ credentialId: '', visible: false, value: null });

        credentialService.getCredentialsByClient(clientId).then(({ data, error }) => {
            if (cancelled) return;
            if (error) {
                console.error('Error loading client credentials in drawer:', error);
                toast.error('Erro ao carregar credenciais do cliente.');
                setCredentials([]);
            } else {
                setCredentials(data || []);
            }
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [isOpen, clientId, clientName]);

    // Close on Escape and lock body scroll while open
    useEffect(() => {
        if (!isOpen) return;

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    const filteredCredentials = useMemo(() => {
        const term = search.trim().toLocaleLowerCase('pt-BR');
        if (!term) return credentials;
        return credentials.filter(
            (c) =>
                c.service_name.toLocaleLowerCase('pt-BR').includes(term) ||
                (c.username || '').toLocaleLowerCase('pt-BR').includes(term) ||
                (c.url || '').toLocaleLowerCase('pt-BR').includes(term) ||
                (c.notes || '').toLocaleLowerCase('pt-BR').includes(term)
        );
    }, [credentials, search]);

    const activeClientId = clientId || lastClient.id;
    const activeClientName = clientName || lastClient.name || 'Cliente';

    const isSameCredential = selectedCredential && revealedState.credentialId === selectedCredential.id;
    const showPassword = Boolean(isSameCredential && revealedState.visible);
    const cachedPassword = isSameCredential ? revealedState.value : null;

    const fetchPassword = async (credential: ClientCredential): Promise<string | null> => {
        if (revealedState.credentialId === credential.id && revealedState.value !== null) {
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

    const handleCopy = async (value: string | null, label: string) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            toast.success(`${label} copiado!`);
        } catch {
            toast.error('Não foi possível copiar para a área de transferência.');
        }
    };

    const handleTogglePassword = async () => {
        if (!selectedCredential) return;
        if (showPassword) {
            setRevealedState((prev) => ({ ...prev, visible: false }));
            return;
        }
        const secret = await fetchPassword(selectedCredential);
        if (secret !== null) {
            setRevealedState({ credentialId: selectedCredential.id, visible: true, value: secret });
        }
    };

    const handleCopyPassword = async () => {
        if (!selectedCredential) return;
        const secret = await fetchPassword(selectedCredential);
        if (secret === null) return;
        setRevealedState((prev) => ({
            credentialId: selectedCredential.id,
            visible: prev.credentialId === selectedCredential.id ? prev.visible : false,
            value: secret,
        }));
        await handleCopy(secret, 'Senha');
    };

    return createPortal(
        <AnimatePresence>
            {isOpen && Boolean(activeClientId) && (
                <div className="nf-cred-drawer-overlay" role="dialog" aria-modal="true" aria-label="Credenciais do cliente">
                    <motion.div
                        className="nf-cred-drawer-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        onClick={onClose}
                    />

                    <motion.aside
                        className="nf-cred-drawer-panel"
                        initial={{ x: '-100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '-100%' }}
                        transition={{ duration: 0.26, ease: DRAWER_EASE }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="nf-cred-drawer-header">
                            <AnimatePresence mode="wait" initial={false}>
                                {selectedCredential ? (
                                    <motion.div
                                        key="header-detail"
                                        className="nf-cred-drawer-header__left"
                                        initial={{ opacity: 0, x: 16 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: 16 }}
                                        transition={{ duration: 0.18, ease: DRAWER_EASE }}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => setSelectedCredential(null)}
                                            className="nf-btn nf-btn--ghost nf-btn--sm"
                                            title="Voltar para a lista"
                                        >
                                            <span className="nf-icon nf-icon--sm">arrow_back</span>
                                            Voltar
                                        </button>
                                        <div className="nf-cred-drawer-header__titles">
                                            <h2 className="nf-cred-drawer-title">{selectedCredential.service_name}</h2>
                                            <p className="nf-cred-drawer-subtitle">{activeClientName}</p>
                                        </div>
                                    </motion.div>
                                ) : (
                                    <motion.div
                                        key="header-list"
                                        className="nf-cred-drawer-header__left"
                                        initial={{ opacity: 0, x: -16 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: -16 }}
                                        transition={{ duration: 0.18, ease: DRAWER_EASE }}
                                    >
                                        <span className="nf-cred-drawer-icon">
                                            <span className="nf-icon nf-icon--md">vpn_key</span>
                                        </span>
                                        <div className="nf-cred-drawer-header__titles">
                                            <h2 className="nf-cred-drawer-title">
                                                Credenciais {!loading && `(${credentials.length})`}
                                            </h2>
                                            <p className="nf-cred-drawer-subtitle">{activeClientName}</p>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            <div className="nf-cred-drawer-header__actions">
                                <a
                                    href={`/credentials/${activeClientId}${selectedCredential ? `?credentialId=${encodeURIComponent(selectedCredential.id)}` : ''}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="nf-icon-btn"
                                    title="Abrir página completa de credenciais em nova guia"
                                    aria-label="Abrir página completa de credenciais em nova guia"
                                >
                                    <span className="nf-icon nf-icon--md">open_in_new</span>
                                </a>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="nf-icon-btn"
                                    title="Fechar (Esc)"
                                    aria-label="Fechar painel de credenciais"
                                >
                                    <span className="nf-icon nf-icon--lg">close</span>
                                </button>
                            </div>
                        </div>

                        {/* Body with smooth List <-> Detail transition */}
                        <div className="nf-cred-drawer-body">
                            {loading ? (
                                <div className="nf-empty-state">
                                    <span className="nf-icon nf-icon--xl nf-spin">progress_activity</span>
                                </div>
                            ) : (
                                <AnimatePresence mode="wait" initial={false}>
                                    {selectedCredential ? (
                                        <motion.div
                                            key={`detail-${selectedCredential.id}`}
                                            className="nf-cred-drawer-detail"
                                            initial={{ opacity: 0, x: 24 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: 24 }}
                                            transition={{ duration: 0.2, ease: DRAWER_EASE }}
                                        >
                                            {selectedCredential.url && (
                                                <div className="nf-cred-field">
                                                    <div className="nf-cred-field__top">
                                                        <span className="nf-cred-field__label">URL</span>
                                                        <div className="nf-cred-field__actions">
                                                            <a
                                                                href={toSafeHref(selectedCredential.url)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="nf-btn nf-btn--ghost nf-btn--sm"
                                                            >
                                                                <span className="nf-icon nf-icon--xs">open_in_new</span>
                                                                Abrir
                                                            </a>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleCopy(selectedCredential.url, 'URL')}
                                                                className="nf-btn nf-btn--ghost nf-btn--sm"
                                                            >
                                                                <span className="nf-icon nf-icon--xs">content_copy</span>
                                                                Copiar
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <p className="nf-cred-field__value nf-cred-field__value--break">
                                                        {selectedCredential.url}
                                                    </p>
                                                </div>
                                            )}

                                            {selectedCredential.username && (
                                                <div className="nf-cred-field">
                                                    <div className="nf-cred-field__top">
                                                        <span className="nf-cred-field__label">USUÁRIO / E-MAIL</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleCopy(selectedCredential.username, 'Usuário')}
                                                            className="nf-btn nf-btn--ghost nf-btn--sm"
                                                        >
                                                            <span className="nf-icon nf-icon--xs">content_copy</span>
                                                            Copiar
                                                        </button>
                                                    </div>
                                                    <p className="nf-cred-field__value nf-cred-field__value--mono">
                                                        {selectedCredential.username}
                                                    </p>
                                                </div>
                                            )}

                                            {selectedCredential.has_password && (
                                                <div className="nf-cred-field">
                                                    <div className="nf-cred-field__top">
                                                        <span className="nf-cred-field__label">SENHA</span>
                                                        <div className="nf-cred-field__actions">
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleTogglePassword()}
                                                                disabled={loadingPassword}
                                                                className="nf-btn nf-btn--ghost nf-btn--sm"
                                                            >
                                                                <span className="nf-icon nf-icon--xs">
                                                                    {showPassword ? 'visibility_off' : 'visibility'}
                                                                </span>
                                                                {loadingPassword ? 'Carregando...' : showPassword ? 'Ocultar' : 'Mostrar'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleCopyPassword()}
                                                                disabled={loadingPassword}
                                                                className="nf-btn nf-btn--secondary nf-btn--sm"
                                                            >
                                                                <span className="nf-icon nf-icon--xs">content_copy</span>
                                                                Copiar
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <p className="nf-cred-field__value nf-cred-field__value--mono">
                                                        {showPassword ? cachedPassword || '' : '••••••••••••'}
                                                    </p>
                                                </div>
                                            )}

                                            {selectedCredential.notes && (
                                                <div className="nf-cred-field">
                                                    <div className="nf-cred-field__top">
                                                        <span className="nf-cred-field__label">OBSERVAÇÕES</span>
                                                    </div>
                                                    <p className="nf-cred-field__value nf-cred-field__value--pre">
                                                        {selectedCredential.notes}
                                                    </p>
                                                </div>
                                            )}
                                        </motion.div>
                                    ) : (
                                        <motion.div
                                            key="list-view"
                                            className="nf-cred-drawer-list-wrap"
                                            initial={{ opacity: 0, x: -24 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: -24 }}
                                            transition={{ duration: 0.2, ease: DRAWER_EASE }}
                                        >
                                            {credentials.length > 0 && (
                                                <div className="nf-search-field">
                                                    <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                                                    <input
                                                        type="text"
                                                        value={search}
                                                        onChange={(e) => setSearch(e.target.value)}
                                                        placeholder="Buscar acesso, URL ou usuário..."
                                                        className="nf-input nf-search-field__input"
                                                        autoFocus
                                                    />
                                                    {search && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSearch('')}
                                                            className="nf-search-field__clear"
                                                            title="Limpar busca"
                                                        >
                                                            <span className="nf-icon nf-icon--xs">close</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {filteredCredentials.length > 0 ? (
                                                <div className="nf-cred-drawer-list">
                                                    {filteredCredentials.map((cred) => {
                                                        const domain = extractDomain(cred.url);
                                                        return (
                                                            <button
                                                                key={cred.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedCredential(cred);
                                                                    setRevealedState({ credentialId: '', visible: false, value: null });
                                                                }}
                                                                className="nf-cred-card"
                                                            >
                                                                <div className="nf-cred-card__left">
                                                                    <span className="nf-cred-card__icon">
                                                                        <span className="nf-icon nf-icon--md">vpn_key</span>
                                                                    </span>
                                                                    <div className="nf-cred-card__body">
                                                                        <span className="nf-cred-card__title">{cred.service_name}</span>
                                                                        {domain && <span className="nf-cred-card__meta">{domain}</span>}
                                                                        {cred.username && (
                                                                            <span className="nf-cred-card__sub">{cred.username}</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <span className="nf-icon nf-icon--md nf-cred-card__chevron">
                                                                    chevron_right
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <div className="nf-empty-state">
                                                    <span className="nf-icon nf-icon--xl" style={{ opacity: 0.45 }}>
                                                        {search ? 'search_off' : 'vpn_key_off'}
                                                    </span>
                                                    <p style={{ margin: 0, fontSize: '14px' }}>
                                                        {search
                                                            ? `Nenhuma credencial encontrada para "${search}".`
                                                            : 'Nenhuma credencial cadastrada para este cliente ainda.'}
                                                    </p>
                                                </div>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            )}
                        </div>
                    </motion.aside>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
}
