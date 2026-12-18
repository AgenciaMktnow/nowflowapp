import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import Header from '../components/layout/Header/Header';
import ClientAccessModal from '../components/credentials/ClientAccessModal';
import CredentialDetailPanel from '../components/credentials/CredentialDetailPanel';
import CredentialFormModal from '../components/credentials/CredentialFormModal';
import CredentialTriageView from '../components/credentials/CredentialTriageView';
import PassworkImportModal from '../components/credentials/PassworkImportModal';
import { useAuth } from '../contexts/AuthContext';
import { invalidateCredentialAccessCache } from '../hooks/useCredentialAccess';
import {
    credentialService,
    type ClientCredential,
    type ClientCredentialAccess,
    type CredentialBoardOption,
    type CredentialClient,
    type CredentialPayload,
    type OrgUserOption,
} from '../services/credential.service';

type ClientStatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL';

function normalizeText(value?: string | null): string {
    return (value || '').trim().toLocaleLowerCase('pt-BR');
}

function credentialMatchesQuery(credential: ClientCredential, query: string): boolean {
    if (!query) return true;
    return (
        normalizeText(credential.service_name).includes(query) ||
        normalizeText(credential.url).includes(query) ||
        normalizeText(credential.username).includes(query) ||
        normalizeText(credential.notes).includes(query)
    );
}

function clientMatchesQuery(client: CredentialClient, query: string): boolean {
    if (!query) return true;
    return (
        normalizeText(client.name).includes(query) ||
        normalizeText(client.company_name).includes(query)
    );
}

function extractDomain(rawUrl?: string | null): string | null {
    if (!rawUrl) return null;
    try {
        const href = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        return new URL(href).hostname.replace(/^www\./, '');
    } catch {
        return rawUrl;
    }
}

export default function Credentials() {
    const navigate = useNavigate();
    const { clientId } = useParams<{ clientId?: string }>();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user, userProfile, isSuperAdmin } = useAuth();

    const [clients, setClients] = useState<CredentialClient[]>([]);
    const [boards, setBoards] = useState<CredentialBoardOption[]>([]);
    const [credentials, setCredentials] = useState<ClientCredential[]>([]);
    const [accessList, setAccessList] = useState<ClientCredentialAccess[]>([]);
    const [orgUsers, setOrgUsers] = useState<OrgUserOption[]>([]);

    const [loading, setLoading] = useState(true);
    const [migrationMissing, setMigrationMissing] = useState(false);
    const [searchState, setSearchState] = useState<{ scope: string; value: string }>({
        scope: '__root__',
        value: '',
    });
    const [selectedCredState, setSelectedCredState] = useState<{ scope: string; id: string | null }>({
        scope: '__root__',
        id: null,
    });

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isTriageOpen, setIsTriageOpen] = useState(false);
    const [clientStatusFilter, setClientStatusFilter] = useState<ClientStatusFilter>('ACTIVE');

    const currentScope = clientId || (isTriageOpen ? '__triage__' : '__root__');
    const search = searchState.scope === currentScope ? searchState.value : '';
    const setSearch = (value: string) => setSearchState({ scope: currentScope, value });

    const requestedCredentialId = searchParams.get('credentialId');
    const selectedCredentialId =
        selectedCredState.scope === currentScope ? selectedCredState.id : requestedCredentialId;

    const handleSelectCredential = (credId: string) => {
        setSelectedCredState({ scope: currentScope, id: credId });
        if (requestedCredentialId) {
            setSearchParams({}, { replace: true });
        }
    };

    const handleCloseDetailPanel = useCallback(() => {
        setSelectedCredState({ scope: currentScope, id: null });
        if (requestedCredentialId) {
            setSearchParams({}, { replace: true });
        }
    }, [currentScope, requestedCredentialId, setSearchParams]);

    const organizationId = userProfile?.organization_id;

    const canManageAccess = Boolean(
        isSuperAdmin ||
        userProfile?.role === 'ADMIN' ||
        userProfile?.role === 'MANAGER'
    );

    const isTriageAdmin = Boolean(isSuperAdmin || userProfile?.role === 'ADMIN');

    const fetchAllData = useCallback(async (orgId: string, requireUsers: boolean) => {
        const [clientsRes, credentialsRes, accessRes, usersRes, boardsRes] = await Promise.all([
            credentialService.getClients(),
            credentialService.getCredentials(),
            credentialService.getAccessList(),
            credentialService.getOrganizationUsers(orgId),
            credentialService.getBoards(),
        ]);

        const firstError =
            credentialsRes.error ||
            accessRes.error ||
            clientsRes.error ||
            (requireUsers ? usersRes.error : null);
        return {
            clients: clientsRes.data || [],
            boards: boardsRes.data || [],
            credentials: credentialsRes.data || [],
            accessList: accessRes.data || [],
            orgUsers: usersRes.data || [],
            error: firstError,
        };
    }, []);

    const loadData = useCallback(async () => {
        if (!organizationId) return;

        setLoading(true);
        setMigrationMissing(false);

        const result = await fetchAllData(organizationId, canManageAccess);
        if (result.error) {
            const msg = result.error.message || '';
            if (msg.includes('does not exist') || msg.includes('Could not find the table')) {
                setMigrationMissing(true);
            } else {
                console.error('Error loading credentials data:', result.error);
                toast.error('Erro ao carregar as credenciais.');
            }
            setLoading(false);
            return;
        }

        setClients(result.clients);
        setBoards(result.boards);
        setCredentials(result.credentials);
        setAccessList(result.accessList);
        setOrgUsers(result.orgUsers);
        setLoading(false);
    }, [canManageAccess, fetchAllData, organizationId]);

    useEffect(() => {
        if (!organizationId) return;
        let cancelled = false;

        fetchAllData(organizationId, canManageAccess).then(result => {
            if (cancelled) return;
            if (result.error) {
                const msg = result.error.message || '';
                if (msg.includes('does not exist') || msg.includes('Could not find the table')) {
                    setMigrationMissing(true);
                } else {
                    console.error('Error loading credentials data:', result.error);
                    toast.error('Erro ao carregar as credenciais.');
                }
                setLoading(false);
                return;
            }

            setMigrationMissing(false);
            setClients(result.clients);
            setBoards(result.boards);
            setCredentials(result.credentials);
            setAccessList(result.accessList);
            setOrgUsers(result.orgUsers);
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [canManageAccess, fetchAllData, organizationId]);

    const clientMap = useMemo(() => new Map(clients.map(client => [client.id, client])), [clients]);

    const userMap = useMemo(() => {
        const map = new Map<string, { full_name: string | null; email: string }>();
        orgUsers.forEach(orgUser => {
            map.set(orgUser.id, { full_name: orgUser.full_name, email: orgUser.email });
        });
        if (userProfile?.id && !map.has(userProfile.id)) {
            map.set(userProfile.id, {
                full_name: userProfile.full_name || null,
                email: userProfile.email,
            });
        }
        return map;
    }, [orgUsers, userProfile]);

    const myAllowedClientIds = useMemo(() => {
        if (canManageAccess) {
            return new Set(clients.map(c => c.id));
        }
        return new Set(
            accessList
                .filter(item => item.user_id === user?.id)
                .map(item => item.client_id)
        );
    }, [accessList, canManageAccess, clients, user?.id]);

    const triageCredentials = useMemo(() => {
        return credentials.filter(cred => !cred.client_id);
    }, [credentials]);

    const activeTriageCredential = useMemo(() => {
        if (!isTriageOpen || !selectedCredentialId) return null;
        return triageCredentials.find(cred => cred.id === selectedCredentialId) || null;
    }, [isTriageOpen, selectedCredentialId, triageCredentials]);

    const credentialsByClient = useMemo(() => {
        const map = new Map<string, ClientCredential[]>();
        credentials.forEach(cred => {
            if (!cred.client_id) return;
            const existing = map.get(cred.client_id) || [];
            existing.push(cred);
            map.set(cred.client_id, existing);
        });
        return map;
    }, [credentials]);

    const clientsWithCredentials = useMemo(() => {
        return clients
            .filter(client => (credentialsByClient.get(client.id)?.length || 0) > 0)
            .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }, [clients, credentialsByClient]);

    const eligibleClientsForForm = useMemo(() => {
        return clients.filter(client => {
            const isActiveOrCurrent = client.status === 'ACTIVE' || client.id === clientId;
            return isActiveOrCurrent && myAllowedClientIds.has(client.id);
        });
    }, [clients, clientId, myAllowedClientIds]);

    const normalizedQuery = normalizeText(search);

    const clientStatusCounts = useMemo(() => {
        let active = 0;
        let inactive = 0;
        clientsWithCredentials.forEach(client => {
            if (client.status === 'ACTIVE') active += 1;
            else if (client.status === 'INACTIVE') inactive += 1;
        });
        return {
            active,
            inactive,
            all: clientsWithCredentials.length,
        };
    }, [clientsWithCredentials]);

    const statusFilteredClientsPage1 = useMemo(() => {
        if (clientStatusFilter === 'ALL') return clientsWithCredentials;
        return clientsWithCredentials.filter(client => client.status === clientStatusFilter);
    }, [clientStatusFilter, clientsWithCredentials]);

    const filteredClientsPage1 = useMemo(() => {
        if (!normalizedQuery) {
            return statusFilteredClientsPage1.map(client => ({
                client,
                count: credentialsByClient.get(client.id)?.length || 0,
                matchedCredentials: [] as ClientCredential[],
            }));
        }

        return statusFilteredClientsPage1
            .map(client => {
                const clientCreds = credentialsByClient.get(client.id) || [];
                const clientMatches = clientMatchesQuery(client, normalizedQuery);
                const matchedCreds = clientCreds.filter(cred => credentialMatchesQuery(cred, normalizedQuery));

                if (!clientMatches && matchedCreds.length === 0) return null;

                return {
                    client,
                    count: clientCreds.length,
                    matchedCredentials: matchedCreds,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
    }, [credentialsByClient, normalizedQuery, statusFilteredClientsPage1]);

    const selectedClient = clientId ? clientMap.get(clientId) || null : null;
    const hasAccessToSelectedClient = Boolean(selectedClient && myAllowedClientIds.has(selectedClient.id));

    const selectedClientCredentials = useMemo(() => {
        if (!selectedClient) return [];
        return credentialsByClient.get(selectedClient.id) || [];
    }, [credentialsByClient, selectedClient]);

    const filteredClientCredentials = useMemo(() => {
        if (!normalizedQuery) return selectedClientCredentials;
        return selectedClientCredentials.filter(cred => credentialMatchesQuery(cred, normalizedQuery));
    }, [normalizedQuery, selectedClientCredentials]);

    const activeCredential = useMemo(() => {
        if (!selectedCredentialId) return null;
        return filteredClientCredentials.find(cred => cred.id === selectedCredentialId) || null;
    }, [filteredClientCredentials, selectedCredentialId]);

    const otherMatchingClients = useMemo(() => {
        if (!selectedClient || !normalizedQuery) return [];

        return clientsWithCredentials
            .filter(client => client.id !== selectedClient.id)
            .map(client => {
                const clientCreds = credentialsByClient.get(client.id) || [];
                const clientMatch = clientMatchesQuery(client, normalizedQuery);
                const matchedCreds = clientCreds.filter(cred => credentialMatchesQuery(cred, normalizedQuery));
                if (!clientMatch && matchedCreds.length === 0) return null;
                return {
                    client,
                    count: clientCreds.length,
                    matchedCredentials: matchedCreds,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
    }, [clientsWithCredentials, credentialsByClient, normalizedQuery, selectedClient]);

    const selectedClientAccessUserIds = useMemo(() => {
        if (!selectedClient) return [];
        return accessList
            .filter(item => item.client_id === selectedClient.id)
            .map(item => item.user_id);
    }, [accessList, selectedClient]);

    const handleCreateCredential = async (payload: CredentialPayload): Promise<boolean> => {
        if (!user?.id || !userProfile?.organization_id) {
            toast.error('Sessão inválida. Faça login novamente.');
            return false;
        }

        const { data, error } = await credentialService.createCredential(payload);
        if (error || !data) {
            toast.error(`Erro ao cadastrar credencial: ${error?.message || 'erro desconhecido'}`);
            return false;
        }

        toast.success('Credencial cadastrada com sucesso!');
        await loadData();

        if (clientId && data.client_id === clientId) {
            setSelectedCredState({ scope: currentScope, id: data.id });
        }
        return true;
    };

    const handleUpdateCredential = async (id: string, payload: CredentialPayload): Promise<boolean> => {
        if (!user?.id || !userProfile?.organization_id) {
            toast.error('Sessão inválida. Faça login novamente.');
            return false;
        }

        const { data, error } = await credentialService.updateCredential({ id, payload });
        if (error || !data) {
            toast.error(`Erro ao atualizar credencial: ${error?.message || 'erro desconhecido'}`);
            return false;
        }

        toast.success('Credencial atualizada com sucesso!');
        await loadData();

        if (clientId && data.client_id !== clientId) {
            navigate(`/credentials/${data.client_id}?credentialId=${encodeURIComponent(data.id)}`);
        } else {
            setSelectedCredState({ scope: currentScope, id: data.id });
        }
        return true;
    };

    const handleDeleteCredential = async (credential: ClientCredential) => {
        const { error } = await credentialService.deleteCredential(credential.id);
        if (error) {
            toast.error(`Erro ao excluir credencial: ${error.message}`);
            return;
        }
        toast.success('Credencial excluída.');
        if (selectedCredentialId === credential.id) {
            setSelectedCredState({ scope: currentScope, id: null });
        }
        await loadData();
    };

    const handleSaveClientAccess = async (selectedUserIds: string[]): Promise<boolean> => {
        if (!selectedClient || !user?.id || !userProfile?.organization_id) return false;

        const { error } = await credentialService.syncClientAccess({
            organizationId: userProfile.organization_id,
            clientId: selectedClient.id,
            userIds: selectedUserIds,
        });

        if (error) {
            toast.error(`Erro ao salvar acessos: ${error.message}`);
            return false;
        }

        invalidateCredentialAccessCache();
        toast.success('Permissões de acesso atualizadas!');
        await loadData();
        return true;
    };

    const canCreateAnyCredential = eligibleClientsForForm.length > 0;

    return (
        <div className="nf-page">
            <Header title="Credenciais" />

            <div className="nf-page__scroll">
                <div className="nf-page__container">
                    {migrationMissing ? (
                        <div className="nf-alert-banner">
                            <span className="nf-icon nf-icon--xl" style={{ color: 'var(--status-warning)' }}>warning</span>
                            <div>
                                <h2 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700 }}>
                                    Migration de Credenciais ainda não aplicada no banco de dados
                                </h2>
                                <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                                    Aplique o arquivo <code>supabase/migrations/20261202131500_create_client_credentials.sql</code> no Supabase para ativar as tabelas.
                                </p>
                                <button type="button" onClick={loadData} className="nf-btn nf-btn--sm nf-btn--primary">
                                    <span className="nf-icon nf-icon--xs">refresh</span>
                                    Tentar novamente
                                </button>
                            </div>
                        </div>
                    ) : clientId ? (
                        !loading && !hasAccessToSelectedClient ? (
                            <div className="nf-empty-state">
                                <span className="nf-icon" style={{ fontSize: '42px', opacity: 0.45 }}>lock</span>
                                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                    Cliente não encontrado ou sem acesso
                                </h2>
                                <p style={{ margin: 0, fontSize: '13px' }}>
                                    Você não tem permissão para visualizar as credenciais deste cliente.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => navigate('/credentials')}
                                    className="nf-btn nf-btn--secondary"
                                    style={{ marginTop: '8px' }}
                                >
                                    <span className="nf-icon nf-icon--md">arrow_back</span>
                                    Voltar para clientes
                                </button>
                            </div>
                        ) : selectedClient ? (
                            <>
                                {/* Page 2 Toolbar */}
                                <div className="nf-page__toolbar">
                                    <div className="nf-page__heading">
                                        <button
                                            type="button"
                                            onClick={() => navigate('/credentials')}
                                            className="nf-icon-btn nf-icon-btn--square"
                                            title="Voltar para clientes"
                                        >
                                            <span className="nf-icon nf-icon--lg">arrow_back</span>
                                        </button>
                                        <div style={{ minWidth: 0 }}>
                                            <h1 className="nf-page__title">{selectedClient.name}</h1>
                                            <p className="nf-page__subtitle">
                                                {selectedClientCredentials.length}{' '}
                                                {selectedClientCredentials.length === 1 ? 'credencial cadastrada' : 'credenciais cadastradas'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="nf-page__actions">
                                        <div className="nf-search-field nf-page__search-wrap">
                                            <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                                            <input
                                                value={search}
                                                onChange={event => setSearch(event.target.value)}
                                                placeholder="Buscar credencial ou cliente"
                                                className="nf-input nf-search-field__input"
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

                                        {canManageAccess && (
                                            <button
                                                type="button"
                                                onClick={() => setIsAccessModalOpen(true)}
                                                className="nf-btn nf-btn--secondary"
                                            >
                                                <span className="nf-icon nf-icon--md">manage_accounts</span>
                                                Acessos ({selectedClientAccessUserIds.length})
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => setIsFormOpen(true)}
                                            className="nf-btn nf-btn--primary"
                                        >
                                            <span className="nf-icon nf-icon--md">add</span>
                                            Nova Credencial
                                        </button>
                                    </div>
                                </div>

                                {/* Animated Split View */}
                                {filteredClientCredentials.length > 0 ? (
                                    <div className="nf-cred-split">
                                        <motion.div
                                            layout
                                            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                            className={`nf-cred-list ${activeCredential ? 'nf-cred-list--narrow' : 'nf-cred-list--two-col'}`}
                                        >
                                            {filteredClientCredentials.map(credential => {
                                                const domain = extractDomain(credential.url);
                                                const isSelected = activeCredential?.id === credential.id;

                                                return (
                                                    <motion.button
                                                        key={credential.id}
                                                        layout="position"
                                                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                                                        type="button"
                                                        onClick={() => handleSelectCredential(credential.id)}
                                                        className={`nf-cred-card ${isSelected ? 'nf-cred-card--selected' : ''}`}
                                                    >
                                                        {isSelected && <span className="nf-cred-card__indicator" />}

                                                        <div className="nf-cred-card__left">
                                                            <span className="nf-cred-card__icon">
                                                                <span className="nf-icon nf-icon--lg">vpn_key</span>
                                                            </span>
                                                            <div className="nf-cred-card__body">
                                                                <h2 className="nf-cred-card__title">{credential.service_name}</h2>
                                                                {domain && <p className="nf-cred-card__meta">{domain}</p>}
                                                                {credential.username && <p className="nf-cred-card__sub">{credential.username}</p>}
                                                            </div>
                                                        </div>

                                                        <span className="nf-icon nf-icon--lg nf-cred-card__chevron">chevron_right</span>
                                                    </motion.button>
                                                );
                                            })}
                                        </motion.div>

                                        <AnimatePresence mode="popLayout">
                                            {activeCredential && (
                                                <motion.div
                                                    key="credential-detail-panel"
                                                    initial={{ opacity: 0, x: 24 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    exit={{ opacity: 0, x: 24 }}
                                                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                                                    className="nf-cred-detail-col"
                                                >
                                                    <CredentialDetailPanel
                                                        credential={activeCredential}
                                                        clientName={selectedClient.name}
                                                        clients={eligibleClientsForForm}
                                                        updatedBy={
                                                            activeCredential.updated_by
                                                                ? userMap.get(activeCredential.updated_by) || null
                                                                : null
                                                        }
                                                        onClose={handleCloseDetailPanel}
                                                        onUpdate={handleUpdateCredential}
                                                        onDelete={handleDeleteCredential}
                                                    />
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                ) : (
                                    !loading && (
                                        <div className="nf-empty-state">
                                            <span className="nf-icon" style={{ fontSize: '38px', opacity: 0.45 }}>
                                                {normalizedQuery ? 'search_off' : 'vpn_key_off'}
                                            </span>
                                            <p style={{ margin: 0, fontSize: '14px' }}>
                                                {normalizedQuery
                                                    ? `Nenhuma credencial de "${selectedClient.name}" encontrada para "${search}".`
                                                    : 'Nenhuma credencial cadastrada para este cliente ainda.'}
                                            </p>
                                        </div>
                                    )
                                )}

                                {otherMatchingClients.length > 0 && (
                                    <div className="nf-cred-cross-section">
                                        <h3 className="nf-cred-cross-section__title">
                                            Outros clientes encontrados para &ldquo;{search}&rdquo;
                                        </h3>
                                        <div className="nf-cred-grid">
                                            {otherMatchingClients.map(({ client, count, matchedCredentials }) => (
                                                <div
                                                    key={client.id}
                                                    role="button"
                                                    tabIndex={0}
                                                    onClick={() => navigate(`/credentials/${client.id}`)}
                                                    onKeyDown={event => {
                                                        if (event.key === 'Enter' || event.key === ' ') {
                                                            event.preventDefault();
                                                            navigate(`/credentials/${client.id}`);
                                                        }
                                                    }}
                                                    className="nf-cred-card"
                                                >
                                                    <div className="nf-cred-card__body">
                                                        <p className="nf-cred-card__title">{client.name}</p>
                                                        <p className="nf-cred-card__meta">
                                                            {count} {count === 1 ? 'credencial' : 'credenciais'}
                                                        </p>
                                                        {matchedCredentials.length > 0 && (
                                                            <div className="nf-cred-chips">
                                                                {matchedCredentials.slice(0, 4).map(cred => (
                                                                    <button
                                                                        key={cred.id}
                                                                        type="button"
                                                                        onClick={event => {
                                                                            event.stopPropagation();
                                                                            navigate(`/credentials/${client.id}?credentialId=${encodeURIComponent(cred.id)}`);
                                                                        }}
                                                                        className="nf-cred-chip-btn"
                                                                    >
                                                                        {cred.service_name}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <span className="nf-icon nf-icon--lg nf-cred-card__chevron">chevron_right</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : null
                    ) : isTriageAdmin && isTriageOpen ? (
                        <>
                            <div className="nf-page__toolbar">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsTriageOpen(false);
                                            handleCloseDetailPanel();
                                        }}
                                        className="nf-btn nf-btn--secondary nf-btn--sm"
                                    >
                                        <span className="nf-icon nf-icon--sm">arrow_back</span>
                                        Voltar
                                    </button>
                                    <div>
                                        <h1 className="nf-page__title">
                                            Triagem de Credenciais ({triageCredentials.length})
                                        </h1>
                                        <p className="nf-page__subtitle">
                                            Organizadas por cofre em ordem alfabética. Revise, edite ou selecione 1, vários ou um grupo inteiro para vincular a um cliente.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="nf-cred-split">
                                <div className={`nf-triage-list-col ${activeTriageCredential ? 'nf-triage-list-col--narrow' : ''}`}>
                                    <CredentialTriageView
                                        credentials={triageCredentials}
                                        clients={clients}
                                        boards={boards}
                                        organizationId={organizationId || null}
                                        selectedCredentialId={activeTriageCredential?.id || null}
                                        onSelectCredential={(cred) => handleSelectCredential(cred.id)}
                                        onAssigned={() => {
                                            handleCloseDetailPanel();
                                            void loadData();
                                        }}
                                        onClientCreated={(newClient) => {
                                            setClients(prev => [...prev, newClient]);
                                        }}
                                        onOpenImport={() => setIsImportModalOpen(true)}
                                    />
                                </div>

                                <AnimatePresence mode="popLayout">
                                    {activeTriageCredential && (
                                        <motion.div
                                            key="triage-detail-panel"
                                            initial={{ opacity: 0, x: 24 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: 24 }}
                                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                                            className="nf-cred-detail-col"
                                        >
                                            <CredentialDetailPanel
                                                credential={activeTriageCredential}
                                                clientName={`Triagem · ${activeTriageCredential.import_source_vault || 'Sem pasta'}`}
                                                clients={eligibleClientsForForm}
                                                updatedBy={
                                                    activeTriageCredential.updated_by
                                                        ? userMap.get(activeTriageCredential.updated_by) || null
                                                        : null
                                                }
                                                onClose={handleCloseDetailPanel}
                                                onUpdate={handleUpdateCredential}
                                                onDelete={handleDeleteCredential}
                                            />
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Page 1 Toolbar */}
                            <div className="nf-page__toolbar">
                                <div>
                                    <h1 className="nf-page__title">Credenciais por cliente</h1>
                                    <p className="nf-page__subtitle">
                                        Selecione um cliente para visualizar e gerenciar suas credenciais de acesso.
                                    </p>
                                </div>

                                <div className="nf-page__actions">
                                    <div className="nf-search-field nf-page__search-wrap">
                                        <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                                        <input
                                            value={search}
                                            onChange={event => setSearch(event.target.value)}
                                            placeholder="Buscar por cliente ou credencial"
                                            className="nf-input nf-search-field__input"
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

                                    {isTriageAdmin && (
                                        <button
                                            type="button"
                                            onClick={() => setIsImportModalOpen(true)}
                                            className="nf-btn nf-btn--secondary"
                                        >
                                            <span className="nf-icon nf-icon--md">upload_file</span>
                                            Importar Passwork
                                        </button>
                                    )}

                                    {canCreateAnyCredential && (
                                        <button
                                            type="button"
                                            onClick={() => setIsFormOpen(true)}
                                            className="nf-btn nf-btn--primary"
                                        >
                                            <span className="nf-icon nf-icon--md">add</span>
                                            Nova Credencial
                                        </button>
                                    )}
                                </div>
                            </div>

                            {isTriageAdmin && triageCredentials.length > 0 && (
                                <div
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => setIsTriageOpen(true)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            setIsTriageOpen(true);
                                        }
                                    }}
                                    className="nf-triage-banner"
                                >
                                    <div className="nf-triage-banner__left">
                                        <span className="nf-triage-banner__icon">
                                            <span className="nf-icon nf-icon--lg">inventory_2</span>
                                        </span>
                                        <div>
                                            <div className="nf-triage-banner__title-row">
                                                <strong>Triagem de Credenciais</strong>
                                                <span className="nf-badge nf-badge--warning">
                                                    {triageCredentials.length}{' '}
                                                    {triageCredentials.length === 1 ? 'pendente' : 'pendentes'}
                                                </span>
                                            </div>
                                            <p className="nf-triage-banner__desc">
                                                Credenciais importadas aguardando revisão e vínculo manual aos clientes (visível apenas para Admin).
                                            </p>
                                        </div>
                                    </div>
                                    <span className="nf-btn nf-btn--secondary nf-btn--sm">
                                        Abrir Triagem
                                        <span className="nf-icon nf-icon--sm">arrow_forward</span>
                                    </span>
                                </div>
                            )}

                            <div className="nf-cred-filter-bar">
                                <div
                                    className="nf-cred-status-switch"
                                    role="tablist"
                                    aria-label="Filtrar clientes por status"
                                >
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={clientStatusFilter === 'ACTIVE'}
                                        onClick={() => setClientStatusFilter('ACTIVE')}
                                        className={`nf-cred-status-tab ${
                                            clientStatusFilter === 'ACTIVE' ? 'nf-cred-status-tab--active' : ''
                                        }`}
                                    >
                                        <span>Ativos</span>
                                        <span className="nf-cred-status-tab__count">{clientStatusCounts.active}</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={clientStatusFilter === 'INACTIVE'}
                                        onClick={() => setClientStatusFilter('INACTIVE')}
                                        className={`nf-cred-status-tab ${
                                            clientStatusFilter === 'INACTIVE' ? 'nf-cred-status-tab--active' : ''
                                        }`}
                                    >
                                        <span>Inativos</span>
                                        <span className="nf-cred-status-tab__count">{clientStatusCounts.inactive}</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={clientStatusFilter === 'ALL'}
                                        onClick={() => setClientStatusFilter('ALL')}
                                        className={`nf-cred-status-tab ${
                                            clientStatusFilter === 'ALL' ? 'nf-cred-status-tab--active' : ''
                                        }`}
                                    >
                                        <span>Todos os clientes</span>
                                        <span className="nf-cred-status-tab__count">{clientStatusCounts.all}</span>
                                    </button>
                                </div>
                            </div>

                            <div className="nf-cred-grid">
                                {filteredClientsPage1.map(({ client, count, matchedCredentials }) => (
                                    <div
                                        key={client.id}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => navigate(`/credentials/${client.id}`)}
                                        onKeyDown={event => {
                                            if (event.key === 'Enter' || event.key === ' ') {
                                                event.preventDefault();
                                                navigate(`/credentials/${client.id}`);
                                            }
                                        }}
                                        className="nf-cred-card"
                                    >
                                        <div className="nf-cred-card__left">
                                            <span className="nf-cred-card__icon" style={{ width: '46px', height: '46px' }}>
                                                <span className="nf-icon nf-icon--lg">vpn_key</span>
                                            </span>
                                            <div className="nf-cred-card__body">
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <span className="nf-cred-card__title" style={{ fontSize: '16px' }}>
                                                        {client.name}
                                                    </span>
                                                    {client.status === 'INACTIVE' && (
                                                        <span className="nf-badge nf-badge--danger">Inativo</span>
                                                    )}
                                                </div>
                                                <p className="nf-cred-card__meta">
                                                    {count} {count === 1 ? 'credencial cadastrada' : 'credenciais cadastradas'}
                                                </p>

                                                {normalizedQuery && matchedCredentials.length > 0 && (
                                                    <div className="nf-cred-chips">
                                                        {matchedCredentials.slice(0, 4).map(cred => (
                                                            <button
                                                                key={cred.id}
                                                                type="button"
                                                                onClick={event => {
                                                                    event.stopPropagation();
                                                                    navigate(`/credentials/${client.id}?credentialId=${encodeURIComponent(cred.id)}`);
                                                                }}
                                                                className="nf-cred-chip-btn"
                                                                title={`Abrir credencial ${cred.service_name}`}
                                                            >
                                                                {cred.service_name}
                                                            </button>
                                                        ))}
                                                        {matchedCredentials.length > 4 && (
                                                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', padding: '3px 4px' }}>
                                                                +{matchedCredentials.length - 4}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <span className="nf-icon nf-icon--lg nf-cred-card__chevron">chevron_right</span>
                                    </div>
                                ))}
                            </div>

                            {!loading && filteredClientsPage1.length === 0 && (
                                <div className="nf-empty-state">
                                    <span className="nf-icon" style={{ fontSize: '38px', opacity: 0.45 }}>
                                        {normalizedQuery ? 'search_off' : 'vpn_key_off'}
                                    </span>
                                    <p style={{ margin: 0, fontSize: '14px' }}>
                                        {normalizedQuery
                                            ? clientStatusFilter === 'ACTIVE'
                                                ? `Nenhum cliente ativo ou credencial encontrado para "${search}".`
                                                : clientStatusFilter === 'INACTIVE'
                                                    ? `Nenhum cliente inativo ou credencial encontrado para "${search}".`
                                                    : `Nenhum cliente ou credencial encontrado para "${search}".`
                                            : clientsWithCredentials.length > 0
                                                ? clientStatusFilter === 'ACTIVE'
                                                    ? 'Nenhum cliente ativo com credenciais cadastradas.'
                                                    : 'Nenhum cliente inativo com credenciais cadastradas.'
                                                : canCreateAnyCredential
                                                    ? 'Nenhuma credencial cadastrada ainda. Clique em "Nova Credencial" para começar.'
                                                    : 'Você ainda não possui acesso a credenciais de nenhum cliente.'}
                                    </p>
                                </div>
                            )}
                        </>
                    )}

                    {loading && (
                        <div className="nf-empty-state">
                            <span className="nf-icon nf-icon--xl nf-spin">progress_activity</span>
                        </div>
                    )}
                </div>
            </div>

            <CredentialFormModal
                isOpen={isFormOpen}
                clients={eligibleClientsForForm}
                defaultClientId={selectedClient?.id}
                onClose={() => setIsFormOpen(false)}
                onSubmit={handleCreateCredential}
            />

            {canManageAccess && selectedClient && (
                <ClientAccessModal
                    isOpen={isAccessModalOpen}
                    clientName={selectedClient.name}
                    users={orgUsers}
                    initialUserIds={selectedClientAccessUserIds}
                    onClose={() => setIsAccessModalOpen(false)}
                    onSave={handleSaveClientAccess}
                />
            )}
            {isTriageAdmin && (
                <PassworkImportModal
                    isOpen={isImportModalOpen}
                    existingTriageCredentials={triageCredentials}
                    onClose={() => setIsImportModalOpen(false)}
                    onImported={() => {
                        setIsTriageOpen(true);
                        void loadData();
                    }}
                />
            )}
        </div>
    );
}
