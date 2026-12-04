import { useState, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import { projectService, type Project } from '../services/project.service';
import { teamService, type Team } from '../services/team.service';
import { boardService, type Board } from '../services/board.service';
import ModernDropdown from './ModernDropdown';

interface NewProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    initialData?: Project | null;
}

export default function NewProjectModal({ isOpen, onClose, onSuccess, initialData }: NewProjectModalProps) {
    const [name, setName] = useState('');
    const [teamId, setTeamId] = useState('');
    const [teams, setTeams] = useState<Team[]>([]);

    // Board Selection
    const [boardId, setBoardId] = useState('');
    const [boards, setBoards] = useState<Board[]>([]);

    const [loading, setLoading] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            fetchTeams();
            fetchBoards();
            if (initialData) {
                setName(initialData.name);
                setTeamId(initialData.team_id || '');
                setBoardId(initialData.board_id || '');
            } else {
                setName('');
                setTeamId('');
                setBoardId('');
            }
            setTimeout(() => {
                if (inputRef.current) {
                    inputRef.current.focus();
                }
            }, 50);
        }
    }, [isOpen, initialData]);

    const fetchTeams = async () => {
        const { data } = await teamService.getTeams();
        if (data) setTeams(data);
    };

    const fetchBoards = async () => {
        const { data } = await boardService.getBoards();
        if (data) setBoards(data);
    };

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;

        if (!initialData && !teamId) {
            toast.warning('Por favor, selecione uma equipe.');
            return;
        }

        setLoading(true);
        try {
            if (initialData) {
                // Edit existing project
                const { error } = await projectService.updateProject(initialData.id, name, boardId, teamId);
                if (error) throw error;
                toast.success('Projeto atualizado com sucesso!');
            } else {
                // Create new project
                const { error } = await projectService.createProject({
                    name,
                    team_id: teamId,
                    board_id: boardId
                });
                if (error) throw error;
                toast.success('Projeto criado com sucesso!');
            }

            onSuccess();
            onClose();
            if (!initialData) {
                setName('');
                setTeamId('');
            }
        } catch (error: any) {
            console.error(error);
            toast.error(error.message || 'Erro ao salvar projeto');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="nf-project-modal-backdrop">
            <div className="nf-project-modal">

                <div className="nf-project-modal-header">
                    <h3 className="nf-project-modal-title">
                        {initialData ? 'Editar Projeto' : 'Novo Projeto'}
                    </h3>
                    <button
                        onClick={onClose}
                        className="nf-project-modal-close"
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="nf-project-modal-field">
                        <label
                            className="nf-project-modal-label"
                            htmlFor="project-name"
                        >
                            Nome do Projeto
                        </label>
                        <input
                            ref={inputRef}
                            id="project-name"
                            autoFocus
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ex: Website Redesign..."
                            className="nf-project-modal-input"
                        />
                    </div>



                    <div className="nf-project-modal-field">
                        <label
                            className="nf-project-modal-label"
                            htmlFor="project-board"
                        >
                            Quadro (Núcleo)
                        </label>
                        <ModernDropdown
                            value={boardId}
                            onChange={setBoardId}
                            options={boards.map(b => ({ id: b.id, name: b.name }))}
                            placeholder="Selecione um Quadro..."
                            icon="grid_view"
                        />
                    </div>

                    {!initialData && (
                        <div className="nf-project-modal-field nf-project-modal-field--team">
                            <div className="nf-project-modal-label-row">
                                <label className="nf-project-modal-label">
                                    Equipe Responsável
                                </label>
                                {teams.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const name = prompt("Nome da nova equipe:");
                                            if (name) {
                                                teamService.createTeam({ name }).then(res => {
                                                    if (res.data) {
                                                        setTeams(prev => [...prev, res.data!]);
                                                        setTeamId(res.data!.id);
                                                        toast.success("Equipe criada e selecionada!");
                                                    }
                                                });
                                            }
                                        }}
                                        className="nf-project-modal-link"
                                    >
                                        + Criar Equipe Rápida
                                    </button>
                                )}
                            </div>

                            {teams.length === 0 ? (
                                <div className="nf-project-modal-empty">
                                    <p className="nf-project-modal-empty-text">Nenhuma equipe encontrada.</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const name = prompt("Nome da nova equipe:");
                                            if (name) {
                                                teamService.createTeam({ name }).then(res => {
                                                    if (res.data) {
                                                        setTeams(prev => [...prev, res.data!]);
                                                        setTeamId(res.data!.id);
                                                        toast.success("Equipe criada e selecionada!");
                                                    }
                                                });
                                            }
                                        }}
                                        className="nf-project-modal-link"
                                    >
                                        Clique aqui para criar uma
                                    </button>
                                </div>
                            ) : (
                                <ModernDropdown
                                    value={teamId}
                                    onChange={setTeamId}
                                    options={teams.map(t => ({ id: t.id, name: t.name }))}
                                    placeholder="Selecione a equipe..."
                                    icon="group"
                                />
                            )}
                        </div>
                    )}

                    <div className="nf-project-modal-actions">
                        <button
                            type="button"
                            onClick={onClose}
                            className="nf-project-modal-cancel"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={!name.trim() || (!initialData && !teamId) || loading}
                            className="nf-btn nf-btn--primary nf-project-modal-submit"
                        >
                            {loading ? (
                                <span className="material-symbols-outlined animate-spin text-sm">progress_activity</span>
                            ) : (
                                initialData ? 'Salvar' : 'Criar Projeto'
                            )}
                        </button>
                    </div>
                </form>
            </div >
        </div >
    );
}
