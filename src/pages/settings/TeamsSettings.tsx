import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { teamService, type Team } from '../../services/team.service';

export default function TeamsSettings() {
    const [teams, setTeams] = useState<Team[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingTeam, setEditingTeam] = useState<Partial<Team>>({ color: '#10B981', text_color: '#FFFFFF' });

    useEffect(() => {
        fetchTeams();
    }, []);

    const fetchTeams = async () => {
        setLoading(true);
        const { data, error } = await teamService.getTeams();
        if (error) {
            toast.error(error.message);
        } else if (data) {
            setTeams(data);
        }
        setLoading(false);
    };

    const handleEdit = (team: Team) => {
        setEditingTeam(team);
        setIsModalOpen(true);
    };

    const handleCreate = () => {
        setEditingTeam({ color: '#10B981', text_color: '#FFFFFF' });
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!editingTeam.name) {
            toast.warning('O nome da equipe é obrigatório');
            return;
        }

        try {
            let error;
            if (editingTeam.id) {
                const res = await teamService.updateTeam(editingTeam.id, editingTeam);
                error = res.error;
            } else {
                const res = await teamService.createTeam(editingTeam as any);
                error = res.error;
            }

            if (error) throw error;

            toast.success(editingTeam.id ? 'Equipe atualizada com sucesso!' : 'Equipe criada com sucesso!');
            setIsModalOpen(false);
            fetchTeams();
        } catch (err: any) {
            console.error(err);
            toast.error(err.message || 'Erro ao salvar equipe.');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir esta equipe?')) return;

        const { error } = await teamService.deleteTeam(id);
        if (error) {
            toast.error(error.message);
        } else {
            toast.success('Equipe excluída com sucesso!');
            fetchTeams();
        }
    };

    const colorOptions = [
        { color: '#10B981', label: 'Verde' },
        { color: '#3B82F6', label: 'Azul' },
        { color: '#8B5CF6', label: 'Roxo' },
        { color: '#EF4444', label: 'Vermelho' },
        { color: '#F59E0B', label: 'Laranja' },
    ];

    return (
        <div className="nf-teams-settings">
            <div className="nf-teams-heading-row">
                <div>
                    <h2>Gerenciar Equipes (Núcleos)</h2>
                    <p>Defina os departamentos e núcleos da sua agência.</p>
                </div>
                <button
                    onClick={handleCreate}
                    className="nf-teams-create-button"
                >
                    <span className="material-symbols-outlined">add</span>
                    Nova Equipe
                </button>
            </div>

            {loading ? (
                <div className="nf-teams-loading">Carregando equipes...</div>
            ) : (
                <div className="nf-teams-grid">
                    {teams.map(team => (
                        <div key={team.id} className="nf-team-card">
                            <div className="nf-team-card-accent" style={{ backgroundColor: team.color }}></div>

                            <div className="nf-team-card-header">
                                <div className="nf-team-initials" style={{ backgroundColor: team.color, color: team.text_color }}>
                                    {team.initials || team.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="nf-team-card-actions">
                                    <button onClick={() => handleEdit(team)} className="nf-team-card-action">
                                        <span className="material-symbols-outlined">edit</span>
                                    </button>
                                    <button onClick={() => handleDelete(team.id)} className="nf-team-card-action nf-team-card-action--delete">
                                        <span className="material-symbols-outlined">delete</span>
                                    </button>
                                </div>
                            </div>

                            <h3 className="nf-team-card-name">{team.name}</h3>
                            <p className="nf-team-card-date">Criada em {new Date(team.created_at).toLocaleDateString('pt-BR')}</p>
                        </div>
                    ))}
                </div>
            )}

            {isModalOpen && (
                <div className="nf-team-modal-overlay">
                    <div className="nf-team-modal">
                        <div className="nf-team-modal-header">
                            <h2>{editingTeam.id ? 'Editar Equipe' : 'Nova Equipe'}</h2>
                            <button onClick={() => setIsModalOpen(false)} className="nf-team-modal-close">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>

                        <div className="nf-team-modal-body">
                            <div className="nf-team-form-field">
                                <label>Nome da Equipe</label>
                                <input
                                    className="nf-team-form-input"
                                    placeholder="Ex: Marketing"
                                    value={editingTeam.name || ''}
                                    onChange={e => setEditingTeam({ ...editingTeam, name: e.target.value })}
                                />
                            </div>

                            <div className="nf-team-form-grid">
                                <div className="nf-team-form-field">
                                    <label>Sigla</label>
                                    <input
                                        className="nf-team-form-input nf-team-form-input--uppercase"
                                        placeholder="Ex: MK"
                                        maxLength={3}
                                        value={editingTeam.initials || ''}
                                        onChange={e => setEditingTeam({ ...editingTeam, initials: e.target.value.toUpperCase() })}
                                    />
                                </div>
                                <div className="nf-team-form-field">
                                    <label>Cor</label>
                                    <div className="nf-team-color-options">
                                        {colorOptions.map(opt => (
                                            <button
                                                key={opt.color}
                                                onClick={() => setEditingTeam({ ...editingTeam, color: opt.color })}
                                                className={`nf-team-color-option ${editingTeam.color === opt.color ? 'nf-team-color-option--selected' : ''}`}
                                                style={{ backgroundColor: opt.color }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="nf-team-modal-footer">
                            <button onClick={() => setIsModalOpen(false)} className="nf-team-cancel-button">Cancelar</button>
                            <button onClick={handleSave} className="nf-team-save-button">Salvar Equipe</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
