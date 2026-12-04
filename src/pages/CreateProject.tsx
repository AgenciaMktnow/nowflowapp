import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { boardService, type Board } from '../services/board.service';
import { clientService, type Client } from '../services/client.service';
import { teamService, type Team } from '../services/team.service';
import { projectService } from '../services/project.service';
import { type UserProfile } from '../services/auth.service';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';

export default function CreateProject() {
    const navigate = useNavigate();
    const [boards, setBoards] = useState<Board[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [teams, setTeams] = useState<Team[]>([]);
    const [managers, setManagers] = useState<UserProfile[]>([]);
    const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
    const [teamMemberIds, setTeamMemberIds] = useState<Set<string>>(new Set());

    const [searchParams] = useSearchParams();
    const preBoardId = searchParams.get('boardId') || '';
    const preClientId = searchParams.get('clientId') || '';

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        start_date: '',
        end_date: '',
        board_id: preBoardId,
        client_id: preClientId,
        team_id: '',
        manager_id: '',
        status: 'PLANNING',
        priority: 'MEDIUM'
    });

    const [selectedMembers, setSelectedMembers] = useState<UserProfile[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            const [boardsRes, clientsRes, teamsRes] = await Promise.all([
                boardService.getBoards(),
                clientService.getClients(),
                teamService.getTeams()
            ]);

            if (boardsRes.data) setBoards(boardsRes.data);
            if (clientsRes.data) setClients(clientsRes.data);
            if (teamsRes.data) setTeams(teamsRes.data);

            const { data: usersData } = await supabase
                .from('users')
                .select('*');

            if (usersData) {
                setAllUsers(usersData as UserProfile[]);
                setManagers(usersData.filter((u: any) => ['ADMIN', 'MANAGER'].includes(u.role)) as UserProfile[]);
            }
        };

        fetchData();
    }, []);

    // Effect to fetch team members when team_id changes
    useEffect(() => {
        if (formData.team_id) {
            teamService.getTeamMembers(formData.team_id).then(({ data }) => {
                if (data) {
                    setTeamMemberIds(new Set(data.map(m => m.id)));
                } else {
                    setTeamMemberIds(new Set());
                }
            });
        } else {
            setTeamMemberIds(new Set());
        }
        // Reset selected members when team changes? User might want to keep them but usually it's better to clear if team is the primary filter.
        // Actually, let's NOT clear them, maybe they want to add someone from another team.
    }, [formData.team_id]);

    const handleSave = async () => {
        if (!formData.name || !formData.client_id || !formData.team_id || !formData.board_id) {
            toast.error('Por favor, preencha todos os campos obrigatórios (Nome, Cliente, Equipe e Quadro)');
            return;
        }

        setIsSubmitting(true);
        try {
            const { error } = await projectService.createProject(formData);
            if (error) throw error;

            toast.success('Projeto criado com sucesso!');
            navigate('/kanban');
        } catch (err: any) {
            toast.error(err.message || 'Erro ao criar projeto');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Sort users: Team members first, then others
    const sortedUsers = [...allUsers].sort((a, b) => {
        const aIsTeam = teamMemberIds.has(a.id);
        const bIsTeam = teamMemberIds.has(b.id);
        if (aIsTeam && !bIsTeam) return -1;
        if (!aIsTeam && bIsTeam) return 1;
        return a.full_name.localeCompare(b.full_name);
    }).filter(u => !selectedMembers.find(sm => sm.id === u.id));

    return (
        <div className="nf-project-create-page">
            <header className="nf-project-create-header">
                <div className="nf-project-create-header-inner">
                    <button className="nf-project-create-mobile-menu">
                        <span className="material-symbols-outlined">menu</span>
                    </button>
                    <div className="nf-project-create-brand">
                        <span className="material-symbols-outlined nf-project-create-accent-icon">add_circle</span>
                        <h2>Novo Projeto</h2>
                    </div>
                </div>
            </header>

            <main className="nf-project-create-main">
                <div className="nf-project-create-content">
                    <nav className="nf-project-create-breadcrumbs">
                        <Link to="/">Home</Link>
                        <span>/</span>
                        <Link to="/kanban">Projetos</Link>
                        <span>/</span>
                        <span>Novo Projeto</span>
                    </nav>

                    <div className="nf-project-create-title-row">
                        <div className="nf-project-create-title-group">
                            <h1>Cadastro de Projeto</h1>
                            <p>O fluxo segue a hierarquia: Quadro &gt; Cliente &gt; Projeto &gt; Equipe &gt; Usuário.</p>
                        </div>
                    </div>

                    <div className="nf-project-create-card">
                        <div className="nf-project-create-card-header">
                            <h3 className="nf-project-create-card-title">
                                <span className="material-symbols-outlined nf-project-create-accent-icon">info</span>
                                Informações do Projeto
                            </h3>
                        </div>

                        <div className="nf-project-create-card-body">
                            <form className="nf-project-create-form">
                                <div className="nf-project-create-field nf-project-create-field--wide">
                                    <label>Nome do Projeto *</label>
                                    <input
                                        className="nf-project-create-control"
                                        placeholder="Ex: Redesign do E-commerce"
                                        type="text"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>

                                <div className="nf-project-create-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">grid_view</span>
                                        Quadro *
                                    </label>
                                    <div className="nf-project-create-select-wrap">
                                        <select
                                            className="nf-project-create-control nf-project-create-control--select"
                                            value={formData.board_id}
                                            onChange={e => setFormData({ ...formData, board_id: e.target.value })}
                                        >
                                            <option value="">Selecione um quadro</option>
                                            {boards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                                        </select>
                                        <div className="nf-project-create-select-icon">
                                            <span className="material-symbols-outlined">expand_more</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="nf-project-create-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">business</span>
                                        Cliente *
                                    </label>
                                    <div className="nf-project-create-select-wrap">
                                        <select
                                            className="nf-project-create-control nf-project-create-control--select"
                                            value={formData.client_id}
                                            onChange={e => setFormData({ ...formData, client_id: e.target.value })}
                                        >
                                            <option value="">Selecione um cliente</option>
                                            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                        <div className="nf-project-create-select-icon">
                                            <span className="material-symbols-outlined">expand_more</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="nf-project-create-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">groups</span>
                                        Equipe Resp. (Núcleo) *
                                    </label>
                                    <div className="nf-project-create-select-wrap">
                                        <select
                                            className="nf-project-create-control nf-project-create-control--select"
                                            value={formData.team_id}
                                            onChange={e => setFormData({ ...formData, team_id: e.target.value })}
                                        >
                                            <option value="">Selecione um núcleo</option>
                                            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                        </select>
                                        <div className="nf-project-create-select-icon">
                                            <span className="material-symbols-outlined">expand_more</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="nf-project-create-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">person</span>
                                        Gerente do Projeto
                                    </label>
                                    <div className="nf-project-create-select-wrap">
                                        <select
                                            className="nf-project-create-control nf-project-create-control--select"
                                            value={formData.manager_id}
                                            onChange={e => setFormData({ ...formData, manager_id: e.target.value })}
                                        >
                                            <option value="">Selecione um gerente</option>
                                            {managers.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                                        </select>
                                        <div className="nf-project-create-select-icon">
                                            <span className="material-symbols-outlined">expand_more</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="nf-project-create-field nf-project-create-field--wide">
                                    <label>Descrição</label>
                                    <textarea
                                        className="nf-project-create-control nf-project-create-control--description"
                                        placeholder="Breve descrição do escopo..."
                                        value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    />
                                </div>

                                <div className="nf-project-create-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">calendar_today</span>
                                        Data de Início
                                    </label>
                                    <input
                                        className="nf-project-create-control nf-project-create-control--date"
                                        type="date"
                                        value={formData.start_date}
                                        onChange={e => setFormData({ ...formData, start_date: e.target.value })}
                                    />
                                </div>

                                <div className="nf-project-create-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">event_available</span>
                                        Prazo Final
                                    </label>
                                    <input
                                        className="nf-project-create-control nf-project-create-control--date"
                                        type="date"
                                        value={formData.end_date}
                                        onChange={e => setFormData({ ...formData, end_date: e.target.value })}
                                    />
                                </div>

                                <div className="nf-project-create-field nf-project-create-field--wide nf-project-create-team-field">
                                    <label>
                                        <span className="material-symbols-outlined nf-project-create-field-icon">person_add</span>
                                        Equipe do Projeto (Usuários Escalados)
                                    </label>
                                    <div className="nf-project-create-members">
                                        {!formData.team_id && (
                                            <p className="nf-project-create-empty">Selecione um núcleo para escalar profissionais.</p>
                                        )}
                                        {selectedMembers.map(member => (
                                            <div key={member.id} className="nf-project-member-chip">
                                                <div className="nf-project-member-avatar" style={{ backgroundImage: member.avatar_url ? `url(${member.avatar_url})` : 'none' }}></div>
                                                <span className="nf-project-member-name">{member.full_name}</span>
                                                <button onClick={() => setSelectedMembers(selectedMembers.filter(m => m.id !== member.id))} className="nf-project-member-remove" type="button">
                                                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>close</span>
                                                </button>
                                            </div>
                                        ))}
                                        {formData.team_id && (
                                            <div className="nf-project-member-picker">
                                                <button className="nf-project-member-add" type="button">
                                                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>add</span>
                                                    Escalar Profissional
                                                </button>
                                                <div className="nf-project-member-menu">
                                                    {sortedUsers.length === 0 ? (
                                                        <p className="nf-project-member-empty">Nenhum profissional disponível.</p>
                                                    ) : (
                                                <div className="nf-project-member-options">
                                                            {sortedUsers.map(u => {
                                                                const isTeam = teamMemberIds.has(u.id);
                                                                return (
                                                                    <button
                                                                        key={u.id}
                                                                        onClick={() => setSelectedMembers([...selectedMembers, u])}
                                                                        type="button"
                                                                        className="nf-project-member-option"
                                                                    >
                                                                        <div className="nf-project-member-option-person">
                                                                            <div className="nf-project-member-option-avatar" style={{ backgroundImage: u.avatar_url ? `url(${u.avatar_url})` : 'none' }}>
                                                                                {!u.avatar_url && u.full_name.charAt(0)}
                                                                            </div>
                                                                            <div className="nf-project-member-option-details">
                                                                                <span className="nf-project-create-assignee-name">{u.full_name}</span>
                                                                                <span className="nf-project-member-option-email">{u.email}</span>
                                                                            </div>
                                                                        </div>
                                                                        {isTeam && (
                                                    <span className="nf-project-member-team-badge">TIME</span>
                                                                        )}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </form>
                        </div>

                        <div className="nf-project-create-footer">
                            <button className="nf-project-create-cancel" onClick={() => navigate('/kanban')} type="button">Cancelar</button>
                            <button
                                onClick={handleSave}
                                disabled={isSubmitting}
                                className="nf-btn nf-btn--primary nf-project-create-submit"
                            >
                                <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>{isSubmitting ? 'sync' : 'save'}</span>
                                {isSubmitting ? 'Salvando...' : 'Salvar Projeto'}
                            </button>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
