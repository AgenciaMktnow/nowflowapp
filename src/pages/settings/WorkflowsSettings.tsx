import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabase';
import { boardService } from '../../services/board.service';
import { teamService } from '../../services/team.service';
import NewWorkflowModal, { type WorkflowStep } from '../../components/NewWorkflowModal';

interface Workflow {
    id: string;
    name: string;
    steps: WorkflowStep[];
    board_id?: string;
}

interface Board {
    id: string;
    name: string;
}

import { usePermissions } from '../../hooks/usePermissions';
import { useAuth } from '../../contexts/AuthContext';
import { useUsers } from '../../hooks/useUsers'

export default function WorkflowsSettings() {
    const { userProfile } = useAuth();
    const allUsers = useUsers()
    const [workflows, setWorkflows] = useState<Workflow[]>([]);
    const [boards, setBoards] = useState<Board[]>([]);
    const [teams, setTeams] = useState<{ id: string; name: string }[]>([]);
    const users = allUsers.map(u => ({
        id: u.id,
        name: u.full_name || 'Usuário'
    }))
    const [dataLoading, setDataLoading] = useState(false);
    const [isWorkflowModalOpen, setIsWorkflowModalOpen] = useState(false);
    const [editingWorkflow, setEditingWorkflow] = useState<Workflow | null>(null);

    const { can } = usePermissions();
    const canCustomWorkflows = can('custom_workflows');

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setDataLoading(true);
        await Promise.all([
            fetchWorkflows(),
            fetchBoards(),
            fetchTeams()
        ]);
        setDataLoading(false);
    };

    const fetchWorkflows = async () => {
        const { data } = await supabase.from('workflows').select('*').order('created_at');
        if (data) setWorkflows(data);
    };

    const fetchBoards = async () => {
        const { data } = await boardService.getBoards();
        if (data) setBoards(data);
    };

    const fetchTeams = async () => {
        const { data } = await teamService.getTeams();
        if (data) setTeams(data);
    };

    const handleSaveWorkflow = async (name: string, _description: string, steps: WorkflowStep[], boardId: string) => {
        try {
            if (editingWorkflow) {
                const { error } = await supabase
                    .from('workflows')
                    .update({ name, steps, board_id: boardId }) // description not in interface yet
                    .eq('id', editingWorkflow.id);

                if (error) throw error;
                toast.success('Fluxo atualizado com sucesso!');
            } else {
                if (!userProfile?.organization_id) throw new Error("Organização não definida.");
                const { error } = await supabase
                    .from('workflows')
                    .insert([{
                        name,
                        steps,
                        board_id: boardId,
                        organization_id: userProfile.organization_id
                    }]);

                if (error) throw error;
                toast.success('Fluxo criado com sucesso!');
            }
            fetchWorkflows();
            setIsWorkflowModalOpen(false);
            setEditingWorkflow(null);
        } catch (error: any) {
            toast.error('Erro ao salvar fluxo: ' + error.message);
        }
    };

    const handleDeleteWorkflow = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir este fluxo?')) return;

        try {
            const { error } = await supabase.from('workflows').delete().eq('id', id);
            if (error) throw error;
            toast.success('Fluxo excluído com sucesso!');
            fetchWorkflows();
        } catch (error: any) {
            toast.error('Erro ao excluir fluxo: ' + error.message);
        }
    };
    return (
        <div className="nf-workflows-settings">
            <div className="nf-workflows-heading-row">
                <div>
                    <h2>Fluxos de Trabalho</h2>
                    <p>Defina as etapas e processos para seus quadros.</p>
                </div>
                <button
                    onClick={() => {
                        if (!canCustomWorkflows) {
                            toast.error('Recurso exclusivo PRO: Upgrade para criar fluxos personalizados.');
                            return;
                        }
                        setEditingWorkflow(null);
                        setIsWorkflowModalOpen(true);
                    }}
                    className={`nf-workflow-new-button ${canCustomWorkflows ? 'nf-workflow-new-button--enabled' : 'nf-workflow-new-button--disabled'}`}
                >
                    <span className="material-symbols-outlined">{canCustomWorkflows ? 'add' : 'lock'}</span>
                    <span>{canCustomWorkflows ? 'Novo Fluxo' : 'Novo Fluxo (PRO)'}</span>
                </button>
            </div>

            <div className="nf-workflows-grid">
                {workflows.map(workflow => (
                    <div
    key={workflow.id}
                    className="nf-workflow-card-wrap"
>

    {/* background glow */}
    <div className="nf-workflow-card-glow" aria-hidden="true"></div>

    <div className="nf-workflow-card">

        {/* HEADER */}
        <div className="nf-workflow-card-header">

            <div>

                <h3>
                    {workflow.name}
                </h3>

                {workflow.board_id && (
                    <div className="nf-workflow-board-label">

                        <span className="nf-workflow-board-dot"></span>

                        {boards.find(b => b.id === workflow.board_id)?.name || 'Desconhecido'}

                    </div>
                )}

            </div>

            {/* ACTIONS */}
            <div className="nf-workflow-card-actions">

                <button
                    onClick={() => {
                        if (!canCustomWorkflows) {
                            toast.error('Recurso exclusivo PRO');
                            return;
                        }

                        setEditingWorkflow(workflow);
                        setIsWorkflowModalOpen(true);
                    }}
                    className="nf-workflow-card-action"
                >
                    <span className="material-symbols-outlined">
                        edit
                    </span>
                </button>

                <button
                    onClick={() => {
                        if (!canCustomWorkflows) {
                            toast.error('Recurso exclusivo PRO');
                            return;
                        }

                        handleDeleteWorkflow(workflow.id);
                    }}
                    className="nf-workflow-card-action nf-workflow-card-action--delete"
                >
                    <span className="material-symbols-outlined">
                        delete
                    </span>
                </button>

            </div>

        </div>

        {/* PIPELINE */}
        <div className="nf-workflow-steps">

            {workflow.steps.map((step, index) => (

                <div key={index} className="nf-workflow-step-wrap">

                    <div className="nf-workflow-step">

                        <div
                            className="nf-workflow-step-dot"
                            style={{
                                backgroundColor: step.color || '#6366f1',
                                boxShadow: `0 0 6px ${step.color || '#6366f1'}`
                            }}
                        ></div>

                        <span className="nf-workflow-step-name">
                            {step.name}
                        </span>

                    </div>

                    {index < workflow.steps.length - 1 && (

                        <span className="material-symbols-outlined nf-workflow-step-arrow">
                            arrow_forward
                        </span>

                    )}

                </div>

            ))}

        </div>

    </div>

</div>
                ))}

                {workflows.length === 0 && (
                    <div className="nf-workflow-empty">
                        <p>Nenhum fluxo criado ainda.</p>
                    </div>
                )}
            </div>

            <NewWorkflowModal
                isOpen={isWorkflowModalOpen}
                onClose={() => {
                    setIsWorkflowModalOpen(false);
                    setEditingWorkflow(null);
                }}
                onSave={handleSaveWorkflow}
                initialData={editingWorkflow || undefined}
                availableTeams={teams}
                availableUsers={users}
                availableBoards={boards}
                isLoading={dataLoading}
            />
        </div>
    );
}
