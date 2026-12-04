import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';

type Project = {
    id: string;
    name: string;
    description?: string;
    created_at: string;
};

export default function ProjectSettings() {
    const { userProfile } = useAuth();
    const [projects, setProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [newProjectName, setNewProjectName] = useState('');
    const [isCreating, setIsCreating] = useState(false);

    useEffect(() => {
        fetchProjects();
    }, []);

    const fetchProjects = async () => {
        try {
            const { data, error } = await supabase
                .from('projects')
                .select('*')
                .order('name');

            if (error) throw error;
            setProjects(data || []);
        } catch (error: any) {
            toast.error('Erro ao carregar projetos.');
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateProject = async () => {
        if (!newProjectName.trim()) return;

        setIsCreating(true);
        try {
            // Check if exists
            const exists = projects.some(p => p.name.toLowerCase() === newProjectName.trim().toLowerCase());
            if (exists) {
                toast.error('Já existe um projeto com este nome.');
                return;
            }

            if (!userProfile?.organization_id) {
                toast.error("Erro de Segurança: Organização não identificada.");
                return;
            }

            const { data, error } = await supabase
                .from('projects')
                .insert([{
                    name: newProjectName.trim(),
                    organization_id: userProfile.organization_id
                }])
                .select()
                .single();

            if (error) throw error;

            setProjects(prev => [...prev, data]);
            setNewProjectName('');
            toast.success('Projeto adicionado ao catálogo!');
        } catch (error: any) {
            toast.error(`Erro ao criar projeto: ${error.message}`);
        } finally {
            setIsCreating(false);
        }
    };

    const handleDeleteProject = async (id: string, name: string) => {
        if (!confirm(`Tem certeza que deseja remover "${name}" do catálogo global? Isso não afetará contratos existentes, mas impedirá novos vínculos.`)) return;

        try {
            const { error } = await supabase
                .from('projects')
                .delete()
                .eq('id', id);

            if (error) throw error;

            setProjects(prev => prev.filter(p => p.id !== id));
            toast.success('Projeto removido do catálogo.');
        } catch (error: any) {
            // Foreign key constraint likely prevents deletion if used
            if (error.code === '23503') { // Postgres FK violation code
                toast.error('Não é possível excluir este projeto pois ele está vinculado a clientes.');
            } else {
                toast.error(`Erro ao excluir: ${error.message}`);
            }
        }
    };

    return (
        <div className="nf-project-settings">
            <div className="nf-project-settings-heading">
                <h2>Catálogo de Projetos (Serviços)</h2>
                <p>Gerencie os tipos de projetos/serviços globais que sua agência oferece (ex: SEO, Manutenção, Website).</p>
            </div>

            <div className="nf-project-settings-grid">
                {/* Create New */}
                <div className="nf-project-form-card">
                    <h3 className="nf-project-card-title">
                        <span className="material-symbols-outlined">add_circle</span>
                        Adicionar Novo Serviço
                    </h3>
                    <div className="nf-project-create-row">
                        <input
                            className="nf-project-name-input"
                            placeholder="Nome do Serviço (ex: Consultoria de UX)"
                            value={newProjectName}
                            onChange={(e) => setNewProjectName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
                        />
                        <button
                            onClick={handleCreateProject}
                            disabled={isCreating || !newProjectName.trim()}
                            className="nf-project-add-button"
                        >
                            {isCreating ? 'Adicionando...' : 'Adicionar'}
                        </button>
                    </div>
                </div>

                {/* List */}
                <div className="nf-project-list-card">
                    <h3 className="nf-project-card-title">
                        <span className="material-symbols-outlined">list</span>
                        Serviços Disponíveis ({projects.length})
                    </h3>

                    {isLoading ? (
                        <div className="nf-project-list-state">Carregando catálogo...</div>
                    ) : (
                        <div className="nf-project-list">
                            {projects.length === 0 ? (
                                <div className="nf-project-list-state nf-project-list-state--empty">
                                    Nenhum serviço cadastrado.
                                </div>
                            ) : (
                                projects.map(project => (
                                    <div key={project.id} className="nf-project-list-item">
                                        <div className="nf-project-list-item-name">
                                            <span className="material-symbols-outlined">folder</span>
                                            <span>{project.name}</span>
                                        </div>
                                        <button
                                            onClick={() => handleDeleteProject(project.id, project.name)}
                                            className="nf-project-remove-button"
                                            title="Remover do catálogo"
                                        >
                                            <span className="material-symbols-outlined">delete</span>
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
