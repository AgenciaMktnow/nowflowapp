import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import Header from '../components/layout/Header/Header';
import { supabase } from '../lib/supabase';

const PORTFOLIO_ORDER = ['Victor', 'Neto', 'Bruno', 'Inativos'];

type Board = {
    id: string;
    name: string;
    description?: string | null;
    color?: string | null;
};

type Client = {
    id: string;
    name: string;
    company_name?: string | null;
    email?: string | null;
    phone?: string | null;
    status: 'ACTIVE' | 'INACTIVE';
    default_board_id?: string | null;
};

type ClientLink = {
    board_id: string;
    client_id: string;
};

export default function ClientPortfolios() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [boards, setBoards] = useState<Board[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [links, setLinks] = useState<ClientLink[]>([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);

    const requestedBoardId = searchParams.get('boardId');

    useEffect(() => {
        const loadPortfolios = async () => {
            setLoading(true);
            const [boardsResult, clientsResult, linksResult] = await Promise.all([
                supabase.from('boards').select('id, name, description, color').in('name', PORTFOLIO_ORDER),
                supabase.from('clients').select('id, name, company_name, email, phone, status, default_board_id').order('name'),
                supabase.from('client_projects').select('board_id, client_id'),
            ]);

            const error = boardsResult.error || clientsResult.error || linksResult.error;
            if (error) {
                console.error('Error loading client portfolios:', error);
                toast.error('Erro ao carregar as carteiras de clientes');
                setLoading(false);
                return;
            }

            const orderedBoards = [...(boardsResult.data || [])].sort(
                (a, b) => PORTFOLIO_ORDER.indexOf(a.name) - PORTFOLIO_ORDER.indexOf(b.name)
            );

            setBoards(orderedBoards);
            setClients((clientsResult.data || []) as Client[]);
            setLinks((linksResult.data || []) as ClientLink[]);
            setLoading(false);
        };

        loadPortfolios();
    }, []);

    const clientsByBoard = useMemo(() => {
        const clientMap = new Map(clients.map(client => [client.id, client]));

        return boards.reduce<Record<string, Client[]>>((groups, board) => {
            const linkedClientIds = new Set(
                links.filter(link => link.board_id === board.id).map(link => link.client_id)
            );

            clients.forEach(client => {
                if (client.default_board_id === board.id) {
                    linkedClientIds.add(client.id);
                }
            });

            groups[board.id] = Array.from(linkedClientIds)
                .map(clientId => clientMap.get(clientId))
                .filter((client): client is Client => Boolean(client))
                .sort((a, b) => a.name.localeCompare(b.name));
            return groups;
        }, {});
    }, [boards, clients, links]);

    const selectedBoard = boards.find(board => board.id === requestedBoardId) || null;
    const selectedBoardId = selectedBoard?.id || null;

    const visibleClients = useMemo(() => {
        if (!selectedBoardId) return [];
        const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR');
        const boardClients = clientsByBoard[selectedBoardId] || [];
        if (!normalizedSearch) return boardClients;

        return boardClients.filter(
            client =>
                client.name.toLocaleLowerCase('pt-BR').includes(normalizedSearch) ||
                client.company_name?.toLocaleLowerCase('pt-BR').includes(normalizedSearch)
        );
    }, [clientsByBoard, search, selectedBoardId]);

    return (
        <div className="nf-page">
            <Header title="Clientes" />

            <div className="nf-page__scroll">
                <div className="nf-page__container">
                    {selectedBoard ? (
                        <>
                            <div className="nf-page__toolbar">
                                <div className="nf-page__heading">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch('');
                                            setSearchParams({});
                                        }}
                                        className="nf-icon-btn nf-icon-btn--square"
                                        title="Voltar para carteiras"
                                    >
                                        <span className="nf-icon nf-icon--lg">arrow_back</span>
                                    </button>
                                    <div style={{ minWidth: 0 }}>
                                        <h1 className="nf-page__title">{selectedBoard.name}</h1>
                                        <p className="nf-page__subtitle">
                                            {(clientsByBoard[selectedBoard.id] || []).length} cliente(s)
                                        </p>
                                    </div>
                                </div>

                                <div className="nf-search-field nf-page__search-wrap">
                                    <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                                    <input
                                        value={search}
                                        onChange={event => setSearch(event.target.value)}
                                        placeholder="Buscar cliente"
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
                            </div>

                            <div className="nf-cred-grid">
                                {visibleClients.map(client => (
                                    <button
                                        key={client.id}
                                        type="button"
                                        onClick={() =>
                                            navigate(
                                                `/settings/clients?clientId=${encodeURIComponent(client.id)}&returnTo=${encodeURIComponent(`/clients?boardId=${selectedBoard.id}`)}`
                                            )
                                        }
                                        className="nf-cred-card"
                                    >
                                        <div className="nf-cred-card__body">
                                            <h2 className="nf-cred-card__title">{client.name}</h2>
                                            {client.company_name && client.company_name !== client.name && (
                                                <p className="nf-cred-card__meta">{client.company_name}</p>
                                            )}
                                            {(client.email || client.phone) && (
                                                <p className="nf-cred-card__sub">{client.email || client.phone}</p>
                                            )}
                                        </div>
                                        <span
                                            className={`nf-badge ${client.status === 'ACTIVE' ? 'nf-badge--success' : 'nf-badge--danger'}`}
                                        >
                                            {client.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                                        </span>
                                        <span className="nf-icon nf-icon--lg nf-cred-card__chevron">chevron_right</span>
                                    </button>
                                ))}
                            </div>

                            {!loading && visibleClients.length === 0 && (
                                <div className="nf-empty-state">
                                    <span className="nf-icon" style={{ fontSize: '38px', opacity: 0.45 }}>search_off</span>
                                    <p style={{ margin: 0, fontSize: '14px' }}>Nenhum cliente encontrado.</p>
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <div className="nf-page__toolbar">
                                <div>
                                    <h1 className="nf-page__title">Carteiras de clientes</h1>
                                    <p className="nf-page__subtitle">Selecione uma carteira para visualizar seus clientes.</p>
                                </div>
                            </div>

                            <div className="nf-cred-grid">
                                {boards.map(board => {
                                    const boardClients = clientsByBoard[board.id] || [];
                                    const inactiveCount = boardClients.filter(client => client.status === 'INACTIVE').length;

                                    return (
                                        <button
                                            key={board.id}
                                            type="button"
                                            onClick={() => {
                                                setSearch('');
                                                setSearchParams({ boardId: board.id });
                                            }}
                                            className="nf-cred-card"
                                            style={{ minHeight: '104px' }}
                                        >
                                            <div className="nf-cred-card__left">
                                                <span className="nf-cred-card__icon" style={{ width: '48px', height: '48px' }}>
                                                    <span className="nf-icon nf-icon--lg">business_center</span>
                                                </span>
                                                <div className="nf-cred-card__body">
                                                    <span className="nf-cred-card__title" style={{ fontSize: '17px' }}>
                                                        {board.name}
                                                    </span>
                                                    <p className="nf-cred-card__meta">
                                                        {boardClients.length} cliente(s)
                                                        {inactiveCount > 0 && board.name !== 'Inativos'
                                                            ? ` · ${inactiveCount} inativo(s)`
                                                            : ''}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="nf-icon nf-icon--lg nf-cred-card__chevron">chevron_right</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {!loading && boards.length === 0 && (
                                <div className="nf-empty-state">Nenhuma carteira encontrada.</div>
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
        </div>
    );
}
