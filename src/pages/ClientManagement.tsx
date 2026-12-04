import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';

type Client = {
    id: string;
    name: string;
    status: 'ACTIVE' | 'INACTIVE';
    default_board_id?: string;
    active_board_ids?: string[];
    created_at: string;
};

type ClientProjectMap = Map<string, Set<string>>;

type CatalogTemplate = {
    id: string;
    name: string;
};

type Board = {
    id: string;
    name: string;
};

type ClientManagementProps = {
    initialClientId?: string | null;
    onExit?: () => void;
};

export default function ClientManagement({ initialClientId, onExit }: ClientManagementProps) {
    const { userProfile } = useAuth();
    const openedClientIdRef = useRef<string | null>(null);
    const [viewMode, setViewMode] = useState<'LIST' | 'DETAIL'>('LIST');

    const [clients, setClients] = useState<Client[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [boards, setBoards] = useState<Board[]>([]);
    const [catalogTemplates, setCatalogTemplates] = useState<CatalogTemplate[]>([]);

    const [selectedClient, setSelectedClient] = useState<Client | null>(null);
    const [selectedContextBoardIds, setSelectedContextBoardIds] = useState<Set<string>>(new Set());
    const [clientProjectMap, setClientProjectMap] = useState<ClientProjectMap>(new Map());

    const [distributionTarget, setDistributionTarget] = useState<{
        serviceName: string;
        currentBoards: Set<string>;
    } | null>(null);

    const fetchClients = async () => {
        try {
            const { data: clientsData, error: clientsError } = await supabase
                .from('clients')
                .select('*')
                .order('created_at', { ascending: false });

            if (clientsError) throw clientsError;

            const { data: linksData, error: linksError } = await supabase
                .from('client_projects')
                .select('client_id, board_id');

            if (linksError) throw linksError;

            const clientBoardMap = new Map<string, Set<string>>();
            linksData?.forEach((link: { client_id: string | null; board_id: string | null }) => {
                if (link.client_id && link.board_id) {
                    if (!clientBoardMap.has(link.client_id)) {
                        clientBoardMap.set(link.client_id, new Set());
                    }
                    clientBoardMap.get(link.client_id)?.add(link.board_id);
                }
            });

            const finalClients =
                clientsData?.map(c => ({
                    ...c,
                    active_board_ids: Array.from(clientBoardMap.get(c.id) || []),
                })) || [];

            setClients(finalClients);
        } catch (error: any) {
            console.error('Error fetching clients:', error);
            toast.error(`Erro ao carregar clientes: ${error.message}`);
        }
    };

    const fetchBoards = async () => {
        try {
            const { data } = await supabase.from('boards').select('id, name').order('name');
            if (data) setBoards(data);
        } catch (error) {
            console.error('Error fetching boards:', error);
        }
    };

    const fetchCatalogTemplates = async () => {
        try {
            const { data, error } = await supabase
                .from('projects')
                .select('id, name')
                .order('name', { ascending: true });

            if (error) throw error;

            const uniqueMap = new Map<string, CatalogTemplate>();
            data?.forEach(p => {
                if (!uniqueMap.has(p.name)) {
                    uniqueMap.set(p.name, p);
                }
            });

            setCatalogTemplates(Array.from(uniqueMap.values()));
        } catch (error) {
            console.error('Error fetching catalog:', error);
            toast.error('Erro ao carregar o catálogo de serviços.');
        }
    };

    useEffect(() => {
        fetchClients();
        fetchBoards();
        fetchCatalogTemplates();
    }, []);

    const openClient = (client: Client) => {
        setSelectedClient(client);

        const initialBoards = new Set(client.active_board_ids || []);
        if (client.default_board_id) initialBoards.add(client.default_board_id);
        setSelectedContextBoardIds(initialBoards);

        setClientProjectMap(new Map());
        setViewMode('DETAIL');
    };

    useEffect(() => {
        if (!initialClientId || openedClientIdRef.current === initialClientId || clients.length === 0) return;

        openedClientIdRef.current = initialClientId;
        const requestedClient = clients.find(client => client.id === initialClientId);
        if (requestedClient) {
            openClient(requestedClient);
            return;
        }

        toast.error('Cliente não encontrado.');
        onExit?.();
    }, [clients, initialClientId, onExit]);

    useEffect(() => {
        const loadAllProjects = async () => {
            if (!selectedClient || selectedClient.id === 'new') {
                setClientProjectMap(new Map());
                return;
            }

            const { data } = await supabase
                .from('client_projects')
                .select('board_id, project:projects(name)')
                .eq('client_id', selectedClient.id);

            const newMap: ClientProjectMap = new Map();
            data?.forEach((item: any) => {
                const name = item.project?.name;
                const boardId = item.board_id;

                if (name && boardId) {
                    if (!newMap.has(name)) newMap.set(name, new Set());
                    newMap.get(name)?.add(boardId);
                }
            });
            setClientProjectMap(newMap);
        };

        loadAllProjects();
    }, [selectedClient?.id]);

    const handleCreateNewClient = () => {
        openClient({
            id: 'new',
            name: '',
            status: 'ACTIVE',
            created_at: new Date().toISOString(),
        });
    };

    const handleBack = () => {
        if (onExit) {
            onExit();
            return;
        }
        setViewMode('LIST');
        setSelectedClient(null);
    };

    const toggleProject = (templateName: string) => {
        const currentServiceBoards = clientProjectMap.get(templateName) || new Set();

        if (selectedContextBoardIds.size > 1) {
            setDistributionTarget({
                serviceName: templateName,
                currentBoards: new Set(currentServiceBoards),
            });
            return;
        }

        const singleContextId = Array.from(selectedContextBoardIds)[0];
        if (!singleContextId) {
            toast.error('Selecione pelo menos um quadro no contexto para editar.');
            return;
        }

        setClientProjectMap(prev => {
            const next = new Map(prev);
            const serviceSet = new Set(next.get(templateName) || []);

            if (serviceSet.has(singleContextId)) {
                serviceSet.delete(singleContextId);
            } else {
                serviceSet.add(singleContextId);
            }

            next.set(templateName, serviceSet);
            return next;
        });
    };

    const handleDistributionSave = (serviceName: string, newBoards: Set<string>) => {
        setClientProjectMap(prev => {
            const next = new Map(prev);
            const existingSet = new Set(next.get(serviceName) || []);

            selectedContextBoardIds.forEach(contextId => {
                if (newBoards.has(contextId)) {
                    existingSet.add(contextId);
                } else {
                    existingSet.delete(contextId);
                }
            });

            next.set(serviceName, existingSet);
            return next;
        });
        setDistributionTarget(null);
    };

    const handleSave = async () => {
        if (!selectedClient) return;
        if (!selectedClient.name.trim()) {
            toast.error('O nome do cliente é obrigatório.');
            return;
        }
        if (selectedContextBoardIds.size === 0) {
            toast.error('Selecione pelo menos um Quadro de contexto.');
            return;
        }

        try {
            let clientId = selectedClient.id;
            const firstBoard = Array.from(selectedContextBoardIds)[0];
            const clientData = {
                name: selectedClient.name,
                status: selectedClient.status,
                default_board_id: firstBoard,
                organization_id: userProfile?.organization_id,
            };

            if (clientId === 'new') {
                if (!userProfile?.organization_id) throw new Error('Erro de Segurança: Organização não definida.');

                const { data, error } = await supabase.from('clients').insert([clientData]).select().single();
                if (error) throw error;
                clientId = data.id;
            } else {
                const { error } = await supabase.from('clients').update(clientData).eq('id', clientId);
                if (error) throw error;
            }

            const allSelectedBoards = Array.from(selectedContextBoardIds);
            const allServiceNames = Array.from(clientProjectMap.keys());

            const { data: existingBoardLinks, error: boardLinksError } = await supabase
                .from('client_projects')
                .select('board_id')
                .eq('client_id', clientId);

            if (boardLinksError) throw boardLinksError;

            const removedBoardIds = Array.from(
                new Set(
                    (existingBoardLinks || [])
                        .map(link => link.board_id)
                        .filter(boardId => boardId && !selectedContextBoardIds.has(boardId))
                )
            );

            if (removedBoardIds.length > 0) {
                const { error: removeBoardLinksError } = await supabase
                    .from('client_projects')
                    .delete()
                    .eq('client_id', clientId)
                    .in('board_id', removedBoardIds);

                if (removeBoardLinksError) throw removeBoardLinksError;
            }

            const nameToIdMap = new Map<string, string>();

            if (allServiceNames.length > 0) {
                const { data: globalProjects } = await supabase
                    .from('projects')
                    .select('id, name')
                    .in('name', allServiceNames);

                globalProjects?.forEach(p => nameToIdMap.set(p.name, p.id));

                for (const name of allServiceNames) {
                    if (!nameToIdMap.has(name)) {
                        const { data: newProj, error: createError } = await supabase
                            .from('projects')
                            .insert({
                                name,
                                status: 'PLANNING',
                                organization_id: userProfile?.organization_id,
                            })
                            .select()
                            .single();

                        if (newProj) nameToIdMap.set(name, newProj.id);
                        if (createError) console.error('Error creating global service:', createError);
                    }
                }
            }

            for (const boardId of allSelectedBoards) {
                const desiredProjectIds = new Set<string>();
                clientProjectMap.forEach((boardsSet, serviceName) => {
                    if (boardsSet.has(boardId)) {
                        const pid = nameToIdMap.get(serviceName);
                        if (pid) desiredProjectIds.add(pid);
                    }
                });

                const { data: existingLinks } = await supabase
                    .from('client_projects')
                    .select('project_id')
                    .eq('client_id', clientId)
                    .eq('board_id', boardId);

                const existingIds = new Set(existingLinks?.map(l => l.project_id) || []);

                const toAdd = [...desiredProjectIds].filter(id => !existingIds.has(id));
                if (toAdd.length > 0) {
                    const { error: addErr } = await supabase
                        .from('client_projects')
                        .insert(toAdd.map(pid => ({ client_id: clientId, project_id: pid, board_id: boardId })));
                    if (addErr) throw addErr;
                }

                const toRemove = [...existingIds].filter(id => !desiredProjectIds.has(id));
                if (toRemove.length > 0) {
                    const { error: delErr } = await supabase
                        .from('client_projects')
                        .delete()
                        .eq('client_id', clientId)
                        .eq('board_id', boardId)
                        .in('project_id', toRemove);
                    if (delErr) throw delErr;
                }
            }

            toast.success('Cliente salvo com sucesso!');
            await fetchClients();
            handleBack();
        } catch (error: any) {
            console.error(error);
            toast.error(`Erro ao salvar: ${error.message}`);
        }
    };

    const handleDelete = async () => {
        if (!selectedClient || selectedClient.id === 'new') return;
        if (!confirm(`Excluir ${selectedClient.name}?`)) return;

        try {
            const { error } = await supabase.from('clients').delete().eq('id', selectedClient.id);
            if (error) throw error;
            toast.success('Cliente excluído.');
            await fetchClients();
            handleBack();
        } catch (error: any) {
            toast.error(error.message);
        }
    };

    // Detect boards selected in context that have zero services attached yet (UX helper)
    const boardsWithoutServices = Array.from(selectedContextBoardIds).filter(boardId => {
        for (const boardsSet of clientProjectMap.values()) {
            if (boardsSet.has(boardId)) return false;
        }
        return true;
    });

    if (viewMode === 'LIST') {
        const filteredClients = clients.filter(c =>
            c.name.toLowerCase().includes(searchQuery.toLowerCase())
        );

        return (
            <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                <div className="nf-page__toolbar">
                    <div>
                        <h1 className="nf-page__title">Gerenciar Clientes</h1>
                        <p className="nf-page__subtitle">Controle de clientes, quadros e serviços contratados.</p>
                    </div>
                    <button type="button" onClick={handleCreateNewClient} className="nf-btn nf-btn--primary">
                        <span className="nf-icon nf-icon--md">add</span>
                        Novo Cliente
                    </button>
                </div>

                <div className="nf-search-field" style={{ marginBottom: '20px', maxWidth: '420px' }}>
                    <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                    <input
                        className="nf-input nf-search-field__input"
                        placeholder="Buscar cliente..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="nf-search-field__clear"
                            title="Limpar busca"
                        >
                            <span className="nf-icon nf-icon--xs">close</span>
                        </button>
                    )}
                </div>

                <div className="nf-cm-grid-list">
                    {filteredClients.map(client => (
                        <div
                            key={client.id}
                            onClick={() => openClient(client)}
                            className="nf-cm-client-card"
                        >
                            <div className="nf-cm-client-card__top">
                                <div className="nf-cm-initials">
                                    {client.name.substring(0, 2).toUpperCase()}
                                </div>
                                <span
                                    className={`nf-badge ${client.status === 'ACTIVE' ? 'nf-badge--success' : 'nf-badge--neutral'}`}
                                >
                                    {client.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                                </span>
                            </div>
                            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {client.name}
                            </h3>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (!selectedClient) return null;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
            <div className="nf-page__toolbar">
                <div className="nf-page__heading">
                    <button type="button" onClick={handleBack} className="nf-btn nf-btn--secondary">
                        <span className="nf-icon nf-icon--md">arrow_back</span>
                        Voltar
                    </button>
                    <h1 className="nf-page__title">
                        {selectedClient.id === 'new' ? 'Novo Cadastro' : selectedClient.name}
                    </h1>
                </div>
            </div>

            <div className="nf-cm-detail-grid">
                {/* Left Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <section className="nf-cm-section">
                        <h3 className="nf-cm-section__title">
                            <span className="nf-icon nf-icon--lg">person</span>
                            Dados Principais
                        </h3>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div>
                                <label className="nf-label">Nome do Cliente</label>
                                <input
                                    className="nf-input"
                                    value={selectedClient.name}
                                    placeholder="Ex: Acme Corporation"
                                    onChange={(e) => setSelectedClient({ ...selectedClient, name: e.target.value })}
                                />
                            </div>

                            <div>
                                <label className="nf-label">Contexto do Quadro (Onde editar?)</label>
                                <div className="nf-cm-board-pills">
                                    {boards.map(board => {
                                        const isSelected = selectedContextBoardIds.has(board.id);
                                        return (
                                            <button
                                                key={board.id}
                                                type="button"
                                                onClick={() => {
                                                    const next = new Set(selectedContextBoardIds);
                                                    if (next.has(board.id)) next.delete(board.id);
                                                    else next.add(board.id);
                                                    setSelectedContextBoardIds(next);
                                                }}
                                                className={`nf-cm-board-pill ${isSelected ? 'nf-cm-board-pill--selected' : ''}`}
                                            >
                                                <span>{board.name}</span>
                                                {isSelected && <span className="nf-icon nf-icon--xs">check</span>}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--text-secondary)' }}>
                                    Marque os quadros onde este cliente atua e selecione ao menos um serviço ao lado para cada quadro.
                                </p>
                                {boardsWithoutServices.length > 0 && (
                                    <div
                                        style={{
                                            marginTop: '10px',
                                            padding: '9px 12px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--status-warning-border)',
                                            backgroundColor: 'var(--status-warning-bg)',
                                            color: 'var(--status-warning)',
                                            fontSize: '12px',
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            gap: '8px',
                                        }}
                                    >
                                        <span className="nf-icon nf-icon--sm" style={{ marginTop: '1px' }}>info</span>
                                        <span>
                                            Quadro(s) sem serviço vinculado:{' '}
                                            <strong>
                                                {boardsWithoutServices
                                                    .map(bid => boards.find(b => b.id === bid)?.name)
                                                    .filter(Boolean)
                                                    .join(', ')}
                                            </strong>
                                            . Clique em um serviço à direita para vinculá-lo.
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="nf-label">Status do Cliente</label>
                                <select
                                    className="nf-select"
                                    value={selectedClient.status}
                                    onChange={(e) =>
                                        setSelectedClient({
                                            ...selectedClient,
                                            status: e.target.value as 'ACTIVE' | 'INACTIVE',
                                        })
                                    }
                                >
                                    <option value="ACTIVE">Ativo</option>
                                    <option value="INACTIVE">Inativo</option>
                                </select>
                            </div>
                        </div>
                    </section>

                    {selectedClient.id !== 'new' && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="nf-btn nf-btn--danger"
                            style={{ width: '100%' }}
                        >
                            <span className="nf-icon nf-icon--md">delete_forever</span>
                            Excluir Cliente
                        </button>
                    )}
                </div>

                {/* Right Column: Service Catalog */}
                <section className="nf-cm-section">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
                        <h3 className="nf-cm-section__title" style={{ marginBottom: 0 }}>
                            <span className="nf-icon nf-icon--lg">local_offer</span>
                            Serviços Contratados
                        </h3>
                        <span className="nf-badge nf-badge--neutral">Catálogo Global</span>
                    </div>
                    <p style={{ margin: '0 0 18px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                        Clique em um serviço para ativá-lo nos quadros selecionados ao lado.
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {catalogTemplates.length === 0 ? (
                            <div className="nf-empty-state" style={{ padding: '40px 16px' }}>
                                <span className="nf-icon" style={{ fontSize: '36px', opacity: 0.45 }}>folder_off</span>
                                <p style={{ margin: 0 }}>O catálogo de serviços está vazio.</p>
                            </div>
                        ) : (
                            catalogTemplates.map(template => {
                                const projectBoards = clientProjectMap.get(template.name) || new Set();
                                const activeInCurrentContexts = Array.from(selectedContextBoardIds).filter(bid =>
                                    projectBoards.has(bid)
                                );
                                const isSelectedInAny = activeInCurrentContexts.length > 0;
                                const isSelectedInAll =
                                    selectedContextBoardIds.size > 0 &&
                                    activeInCurrentContexts.length === selectedContextBoardIds.size;

                                return (
                                    <div
                                        key={template.id}
                                        onClick={() => toggleProject(template.name)}
                                        className={`nf-cm-service-item ${isSelectedInAny ? 'nf-cm-service-item--active' : ''}`}
                                    >
                                        <div
                                            className={`nf-cm-checkbox ${isSelectedInAll ? 'nf-cm-checkbox--checked' : isSelectedInAny ? 'nf-cm-checkbox--partial' : ''}`}
                                        >
                                            {isSelectedInAll && <span className="nf-icon nf-icon--xs">check</span>}
                                            {!isSelectedInAll && isSelectedInAny && (
                                                <span className="nf-icon nf-icon--xs">remove</span>
                                            )}
                                        </div>

                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                {template.name}
                                            </h4>

                                            {isSelectedInAny && (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                                                    {activeInCurrentContexts.map(bid => {
                                                        const bName = boards
                                                            .find(b => b.id === bid)
                                                            ?.name.substring(0, 3)
                                                            .toUpperCase();
                                                        return (
                                                            <span key={bid} className="nf-badge nf-badge--neutral">
                                                                {bName}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </section>
            </div>

            {/* Distribution Modal */}
            {distributionTarget && (
                <div className="nf-modal-backdrop" onClick={() => setDistributionTarget(null)}>
                    <div
                        className="nf-modal"
                        style={{ maxWidth: '400px' }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="nf-modal__header">
                            <div>
                                <h3 className="nf-modal__title">Configurar &ldquo;{distributionTarget.serviceName}&rdquo;</h3>
                                <p className="nf-modal__subtitle">
                                    Em quais quadros este serviço deve ficar ativo?
                                </p>
                            </div>
                        </div>

                        <div className="nf-modal__body" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {Array.from(selectedContextBoardIds).map(boardId => {
                                const boardName = boards.find(b => b.id === boardId)?.name || '...';
                                const isChecked = distributionTarget.currentBoards.has(boardId);

                                return (
                                    <div
                                        key={boardId}
                                        onClick={() => {
                                            const next = new Set(distributionTarget.currentBoards);
                                            if (next.has(boardId)) next.delete(boardId);
                                            else next.add(boardId);
                                            setDistributionTarget({ ...distributionTarget, currentBoards: next });
                                        }}
                                        className={`nf-access-row ${isChecked ? 'nf-access-row--checked' : ''}`}
                                    >
                                        <span style={{ fontWeight: 600, fontSize: '14px' }}>{boardName}</span>
                                        <div className={`nf-cm-checkbox ${isChecked ? 'nf-cm-checkbox--checked' : ''}`}>
                                            {isChecked && <span className="nf-icon nf-icon--xs">check</span>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="nf-modal__footer">
                            <button
                                type="button"
                                onClick={() => setDistributionTarget(null)}
                                className="nf-btn nf-btn--secondary"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    handleDistributionSave(
                                        distributionTarget.serviceName,
                                        distributionTarget.currentBoards
                                    )
                                }
                                className="nf-btn nf-btn--primary"
                            >
                                Confirmar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="nf-cm-save-bar">
                <button
                    type="button"
                    onClick={handleSave}
                    className="nf-btn nf-btn--primary"
                    style={{ borderRadius: 'var(--radius-full)', padding: '12px 24px', boxShadow: 'var(--shadow-md)' }}
                >
                    <span className="nf-icon nf-icon--md">save</span>
                    Salvar e Voltar
                </button>
            </div>
        </div>
    );
}
