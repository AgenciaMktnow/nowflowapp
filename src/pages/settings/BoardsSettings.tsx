import { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import { boardService, type Board } from '../../services/board.service';
import { supabase } from '../../lib/supabase';

// Adapted from Boards.tsx to fit into Settings layout
export default function BoardsSettings() {
    const [boards, setBoards] = useState<Board[]>([]);
    const [loading, setLoading] = useState(true);

    // Edit/Create Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingBoard, setEditingBoard] = useState<Partial<Board>>({ color: '#10B981' });
    const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

    // Member Selection UI State
    const [memberSearch, setMemberSearch] = useState('');

    // Data for dropdowns
    const [allUsers, setAllUsers] = useState<{ id: string, name: string, avatar_url?: string }[]>([]);

    useEffect(() => {
        fetchBoards();
        fetchUsers();
    }, []);

    const fetchBoards = async () => {
        setLoading(true);
        const { data } = await boardService.getBoards();
        if (data) {
            setBoards(data);
        }
        setLoading(false);
    };

    const fetchUsers = async () => {
        const { data } = await supabase.from('users').select('id, full_name, avatar_url');
        if (data) {
            setAllUsers(data.map(u => ({
                id: u.id,
                name: u.full_name || 'Usuário sem nome',
                avatar_url: u.avatar_url
            })));
        }
    };

    const handleEdit = (board: Board) => {
        setEditingBoard(board);
        setSelectedMemberIds(board.members?.map(m => m.id) || []);
        setMemberSearch('');
        setIsModalOpen(true);
    };

    const handleCreate = () => {
        setEditingBoard({ color: '#10B981' }); // Default color
        setSelectedMemberIds([]);
        setMemberSearch('');
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!editingBoard.name) {
            toast.warning('O nome do quadro é obrigatório');
            return;
        }

        try {
            let error;
            if (editingBoard.id) {
                // Update
                const res = await boardService.updateBoard(editingBoard.id, editingBoard, selectedMemberIds);
                error = res.error;
            } else {
                // Create
                const res = await boardService.createBoard(editingBoard, selectedMemberIds);
                error = res.error;
            }

            if (error) throw error;

            toast.success(editingBoard.id ? 'Quadro atualizado com sucesso!' : 'Quadro criado com sucesso!');
            setIsModalOpen(false);
            fetchBoards();
        } catch (err: any) {
            console.error(err);
            toast.error(err.message || 'Erro ao salvar quadro. Tente novamente.');
        }
    };

    const handleDelete = async (board: Board) => {
        if (board.active_projects_count && board.active_projects_count > 0) {
            toast.warning(`Não é possível excluir este quadro pois existem ${board.active_projects_count} projetos ativos vinculados a ele.`);
            return;
        }

        // Custom confirm using browser built-in for simplicity, but toaster for result
        if (!confirm(`Tem certeza que deseja excluir o quadro "${board.name}"?`)) return;

        const { error } = await boardService.deleteBoard(board.id);

        if (error) {
            toast.error('Erro ao excluir quadro.');
        } else {
            toast.success('Quadro excluído com sucesso!');
            fetchBoards();
        }
    };

    const toggleMember = (userId: string) => {
        setSelectedMemberIds(prev =>
            prev.includes(userId)
                ? prev.filter(id => id !== userId)
                : [...prev, userId]
        );
    };

    const filteredUsers = useMemo(() => {
        return allUsers.filter(u => u.name.toLowerCase().includes(memberSearch.toLowerCase()));
    }, [allUsers, memberSearch]);

    const selectedMembersData = useMemo(() => {
        return allUsers.filter(u => selectedMemberIds.includes(u.id));
    }, [allUsers, selectedMemberIds]);

    const colorOptions = [
        { color: '#10B981', label: 'Verde (Design)' },
        { color: '#3B82F6', label: 'Azul (Marketing)' },
        { color: '#8B5CF6', label: 'Roxo (Dev)' },
        { color: '#EF4444', label: 'Vermelho (Urgente)' },
        { color: '#F59E0B', label: 'Laranja (Comercial)' },
        { color: '#EC4899', label: 'Rosa (RH)' },
    ];

    return (
        <div className="nf-boards-settings">
            <div className="nf-boards-heading-row">
                <div>
                    <h2>Gerenciar Quadros (Núcleos)</h2>
                    <p>Crie e organize os núcleos da sua agência.</p>
                </div>
                <button
                    onClick={handleCreate}
                    className="nf-boards-create-button"
                >
                    <span className="material-symbols-outlined">add</span>
                    Novo Quadro
                </button>
            </div>

            {loading ? (
                <div className="nf-boards-loading">Carregando quadros...</div>
            ) : (
                <div className="nf-boards-grid">
                    {boards.map(board => (
                        <div key={board.id} className="nf-board-card">
                            {/* Color Stripe */}
                            <div
                                className="nf-board-card-accent"
                                style={{ backgroundColor: board.color }}
                            ></div>

                            {/* Action Buttons (Top Right) */}
                            <div className="nf-board-card-actions">
                                <button
                                    onClick={() => handleEdit(board)}
                                    className="nf-board-card-action"
                                    title="Editar"
                                >
                                    <span className="material-symbols-outlined">edit</span>
                                </button>
                                {board.active_projects_count === 0 && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleDelete(board); }}
                                        className="nf-board-card-action nf-board-card-action--delete"
                                        title="Excluir Quadro"
                                    >
                                        <span className="material-symbols-outlined">delete</span>
                                    </button>
                                )}
                            </div>

                            <div className="nf-board-card-copy">
                                <div>
                                    <h3>{board.name}</h3>
                                    <p>
                                        {board.description || 'Sem descrição definida.'}
                                    </p>
                                </div>
                            </div>

                            {/* Stats & Members */}
                            <div className="nf-board-card-footer">
                                <div className="nf-board-card-stats">
                                    <div className="nf-board-card-stat" title="Total de Clientes">
                                        <span className="material-symbols-outlined">business_center</span>
                                        {board.active_clients_count || 0}
                                    </div>
                                    <div className="nf-board-card-stat" title="Total de Usuários">
                                        <span className="material-symbols-outlined">group</span>
                                        {board.members?.length || 0}
                                    </div>
                                </div>

                                <div className="nf-board-members">
                                    {board.members?.slice(0, 3).map((member) => (
                                        <div
                                            key={member.id}
                                            className="nf-board-member-avatar"
                                            title={member.full_name}
                                        >
                                            {member.avatar_url ? (
                                                <img src={member.avatar_url} alt={member.full_name} className="nf-board-member-avatar-image" />
                                            ) : (
                                                member.full_name?.charAt(0).toUpperCase()
                                            )}
                                        </div>
                                    ))}
                                    {board.members && board.members.length > 3 && (
                                        <div className="nf-board-member-avatar nf-board-member-count">
                                            +{board.members.length - 3}
                                        </div>
                                    )}
                                    {(!board.members || board.members.length === 0) && (
                                        <span className="nf-board-no-members">Sem membros</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal */}
            {isModalOpen && (
                <div className="nf-board-modal-overlay">
                    <div className="nf-board-modal">
                        <div className="nf-board-modal-header">
                            <h2>
                                {editingBoard.id ? 'Editar Quadro' : 'Novo Quadro'}
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="nf-board-modal-close">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>

                        <div className="nf-board-modal-body">
                            <div className="nf-board-form-grid">
                                <div className="nf-board-form-field">
                                    <label>Nome do Núcleo</label>
                                    <input
                                        className="nf-board-form-input"
                                        placeholder="Ex: Marketing"
                                        value={editingBoard.name || ''}
                                        onChange={e => setEditingBoard({ ...editingBoard, name: e.target.value })}
                                    />
                                </div>
                                <div className="nf-board-form-field">
                                    <label>Cor</label>
                                    <div className="nf-board-color-options">
                                        {colorOptions.map(opt => (
                                            <button
                                                key={opt.color}
                                                onClick={() => setEditingBoard({ ...editingBoard, color: opt.color })}
                                                className={`nf-board-color-option ${editingBoard.color === opt.color ? 'nf-board-color-option--selected' : ''}`}
                                                style={{ backgroundColor: opt.color }}
                                                title={opt.label}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="nf-board-form-field">
                                <label>Descrição</label>
                                <textarea
                                    className="nf-board-form-input nf-board-form-textarea"
                                    placeholder="O que este núcleo faz?"
                                    value={editingBoard.description || ''}
                                    onChange={e => setEditingBoard({ ...editingBoard, description: e.target.value })}
                                />
                            </div>

                            {/* New Member Selection UI */}
                            <div className="nf-board-members-section">
                                <label className="nf-board-members-label">Membros do Núcleo ({selectedMemberIds.length})</label>

                                {/* Selected Members Chips */}
                                {selectedMemberIds.length > 0 && (
                                    <div className="nf-board-selected-members">
                                        {selectedMembersData.map(user => (
                                            <div key={user.id} className="nf-board-member-chip">
                                                {user.avatar_url ? (
                                                    <img src={user.avatar_url} alt="" className="nf-board-chip-avatar" />
                                                ) : (
                                                    <div className="nf-board-chip-avatar nf-board-chip-avatar--fallback">
                                                        {user.name.charAt(0)}
                                                    </div>
                                                )}
                                                <span className="nf-board-chip-name">{user.name}</span>
                                                <button
                                                    onClick={() => toggleMember(user.id)}
                                                    className="nf-board-chip-remove"
                                                >
                                                    <span className="material-symbols-outlined">close</span>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Search & List */}
                                <div className="nf-board-member-picker">
                                    <div className="nf-board-member-search-wrap">
                                        <div className="nf-board-member-search">
                                            <span className="material-symbols-outlined">search</span>
                                            <input
                                                className="nf-board-form-input nf-board-member-search-input"
                                                placeholder="Filtrar por nome..."
                                                value={memberSearch}
                                                onChange={e => setMemberSearch(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div className="nf-board-member-results">
                                        {filteredUsers.length === 0 ? (
                                            <div className="nf-board-member-empty">
                                                <span className="material-symbols-outlined">person_off</span>
                                                Nenhum usuário encontrado.
                                            </div>
                                        ) : (
                                            filteredUsers.map(user => {
                                                const isSelected = selectedMemberIds.includes(user.id);
                                                return (
                                                    <label
                                                        key={user.id}
                                                        className={`nf-board-member-option ${isSelected ? 'nf-board-member-option--selected' : ''}`}
                                                    >
                                                        <div className={`nf-board-member-checkbox ${isSelected ? 'nf-board-member-checkbox--selected' : ''}`}>
                                                            {isSelected && <span className="material-symbols-outlined">check</span>}
                                                        </div>

                                                        {user.avatar_url ? (
                                                            <img src={user.avatar_url} alt="" className="nf-board-result-avatar" />
                                                        ) : (
                                                            <div className="nf-board-result-avatar nf-board-result-avatar--fallback">
                                                                {user.name.charAt(0)}
                                                            </div>
                                                        )}

                                                        <span className={`nf-board-result-name ${isSelected ? 'nf-board-result-name--selected' : ''}`}>
                                                            {user.name}
                                                        </span>

                                                        <input
                                                            type="checkbox"
                                                            className="nf-board-member-checkbox-input"
                                                            checked={isSelected}
                                                            onChange={() => toggleMember(user.id)}
                                                        />
                                                    </label>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                                <p className="nf-board-member-help">
                                    Usuários podem pertencer a múltiplos núcleos simultaneamente.
                                </p>
                            </div>
                        </div>

                        <div className="nf-board-modal-footer">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="nf-board-cancel-button"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSave}
                                className="nf-board-save-button"
                            >
                                Salvar Quadro
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
