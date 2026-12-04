import { useState, useEffect } from 'react';
import ModernDropdown from './ModernDropdown';

// Types
interface Team {
    id: string;
    name: string;
}

interface User {
    id: string;
    name: string;
}

export interface WorkflowStep {
    id: string;
    name: string;
    responsibleType: 'team' | 'user';
    assignee: string; // ID or Name of the team/user
    color?: string
}

interface Board {
    id: string;
    name: string;
}

interface NewWorkflowModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (name: string, description: string, steps: WorkflowStep[], boardId: string) => void;
    availableTeams: Team[];
    availableUsers: User[];
    availableBoards: Board[];
    isLoading?: boolean;
    initialData?: {
        name: string;
        description?: string;
        steps: WorkflowStep[];
        board_id?: string;
    } | null;
}

export default function NewWorkflowModal({
    isOpen,
    onClose,
    onSave,
    availableTeams,
    availableUsers,
    availableBoards,
    isLoading = false,
    initialData
}: NewWorkflowModalProps) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [boardId, setBoardId] = useState('');

    // ... (rest of state initialization)
    // We need to keep the state initialization logic intact, so I will target the props definition and then jump to the render part in a separate chunk or if it fits. 
    // Actually, I can just update the props destructuring here.

    // ...

    // (Jumping to render part in the ReplacementChunks array to be safe and clean)


    // Initial State with 3 default steps as per HTML reference but dynamic
    const [steps, setSteps] = useState<WorkflowStep[]>([
        { id: crypto.randomUUID(), name: 'Backlog', responsibleType: 'team', assignee: '' },
        { id: crypto.randomUUID(), name: 'Em Desenvolvimento', responsibleType: 'team', assignee: '' },
        { id: crypto.randomUUID(), name: 'Code Review', responsibleType: 'user', assignee: '' }
    ]);

    // Reset when opening
    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                setName(initialData.name);
                setDescription(initialData.description || '');
                setBoardId(initialData.board_id || '');
                setSteps(initialData.steps.length > 0 ? initialData.steps : [
                    { id: '1', name: 'Backlog', responsibleType: 'team', assignee: '' }
                ]);
            } else {
                setName('');
                setDescription('');
                setBoardId('');
                setSteps([
                    { id: '1', name: 'Backlog', responsibleType: 'team', assignee: '' },
                    { id: '2', name: 'Em Desenvolvimento', responsibleType: 'team', assignee: '' },
                    { id: '3', name: 'Code Review', responsibleType: 'user', assignee: '' }
                ]);
            }
        }
    }, [isOpen, initialData]);

    if (!isOpen) return null;

    const handleAddStep = () => {
        const newStep: WorkflowStep = {
            // id: Date.now().toString(),
            id: crypto.randomUUID(),
            name: '',
            responsibleType: 'team',
            assignee: ''
        };
        setSteps([...steps, newStep]);
    };

    const handleRemoveStep = (index: number) => {

        if (steps.length === 1) {
            alert('O fluxo precisa ter ao menos uma etapa.');
            return;
        }

        const newSteps = [...steps];
        newSteps.splice(index, 1);
        setSteps(newSteps);
    };

    const handleMoveStep = (index: number, direction: 'up' | 'down') => {
        if (direction === 'up' && index === 0) return;
        if (direction === 'down' && index === steps.length - 1) return;

        const newSteps = [...steps];
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        const temp = newSteps[targetIndex];
        newSteps[targetIndex] = newSteps[index];
        newSteps[index] = temp;
        setSteps(newSteps);
    };

    const handleUpdateStep = (index: number, field: keyof WorkflowStep, value: string) => {
        const newSteps = [...steps];
        // Create a shallow copy of the step being updated to avoid direct state mutation
        newSteps[index] = { ...newSteps[index], [field]: value };

        // If changing type, reset assignee to avoid type mismatch
        if (field === 'responsibleType') {
            newSteps[index].assignee = '';
        }

        setSteps(newSteps);
    };

    const handleSave = () => {
        if (!name.trim()) {
            alert('Informe o nome do fluxo.');
            return;
        }

        if (!boardId) {
            alert('Selecione um Quadro para este fluxo.');
            return;
        }

        const validSteps = steps.filter(step => step.name.trim() !== '');

        const stepNames = validSteps.map(s => s.name.toLowerCase());

        const hasDuplicates = stepNames.some((name, index) => stepNames.indexOf(name) !== index);

        if (hasDuplicates) {
            alert('Existem etapas com o mesmo nome.');
            return;
        }

        if (validSteps.length === 0) {
            alert('Adicione ao menos uma etapa.');
            return;
        }

        onSave(name, description, validSteps, boardId);
    };

    return (
        <div className="nf-wf-overlay">
            <div className="nf-wf-container">

                {/* Header */}
                <section className="nf-wf-header">
                    <nav className="nf-wf-breadcrumb">
                        <span>Configurações</span>
                        <span className="material-symbols-outlined nf-wf-chevron">chevron_right</span>
                        <span>Geral</span>
                        <span className="material-symbols-outlined nf-wf-chevron">chevron_right</span>
                        <span className="nf-wf-breadcrumb-current">Novo Fluxo</span>
                    </nav>
                    <div className="nf-wf-heading-row">
                        <div>
                            <h1 className="nf-wf-title">Criar Fluxo de Tarefas</h1>
                            <p className="nf-wf-description">
                                Defina as etapas, responsáveis e automações do seu novo processo de trabalho.
                            </p>
                        </div>
                        <div className="nf-wf-header-actions">
                            <button
                                onClick={onClose}
                                className="nf-wf-cancel"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSave}
                                className="nf-btn nf-btn--primary"
                            >
                                <span className="material-symbols-outlined">save</span>
                                Salvar Fluxo
                            </button>
                        </div>
                    </div>
                </section>

                {/* Content */}
                <div className="nf-wf-content">

                    {/* Basic Info */}
                    <div className="nf-wf-basic-grid">
                        <div className="nf-wf-basic-fields">
                            <label className="nf-wf-field">
                                <span className="nf-wf-label">Quadro Vinculado <span className="nf-wf-required">*</span></span>
                                <ModernDropdown
                                    value={boardId}
                                    onChange={setBoardId}
                                    options={availableBoards.map(b => ({ id: b.id, name: b.name }))}
                                    placeholder="Selecione um Quadro..."
                                    icon="grid_view"
                                />
                            </label>
                            <label className="nf-wf-field">
                                <span className="nf-wf-label">Nome do Fluxo <span className="nf-wf-required">*</span></span>
                                <input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="nf-wf-control"
                                    placeholder="Ex: Desenvolvimento Web, Onboarding de Clientes..."
                                    type="text"
                                />
                            </label>
                            <label className="nf-wf-field">
                                <span className="nf-wf-label">Descrição (Opcional)</span>
                                <textarea
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="nf-wf-control nf-wf-control--description"
                                    placeholder="Descreva o propósito deste fluxo..."
                                    rows={3}
                                ></textarea>
                            </label>
                        </div>
                        <div className="nf-wf-tip">
                            <div className="nf-wf-tip-title">
                                <span className="material-symbols-outlined">info</span>
                                <span>Dica do NowFlow</span>
                            </div>
                            <p className="nf-wf-tip-copy">
                                Fluxos bem definidos aumentam a produtividade em até 40%. Tente manter nomes de etapas curtos e claros (ex: "Backlog", "Em Análise", "Concluído").
                            </p>
                        </div>
                    </div>

                    {/* Step Builder */}
                    <div className="nf-wf-step-builder">
                        <div className="nf-wf-builder-header">
                            <h2 className="nf-wf-builder-title">
                                <span className="material-symbols-outlined">alt_route</span>
                                Construtor de Etapas
                            </h2>
                            <button className="nf-wf-expand-all">
                                Expandir Tudo
                            </button>
                        </div>

                        {/* Vertical Line Connector */}
                        <div className="nf-wf-connector" aria-hidden="true"></div>

                        {/* Steps List */}
                        <div className="nf-wf-steps-wrap">
                            {steps.map((step, index) => (
                                <div
                                    key={step.id || index}
                                    className="nf-wf-step-row" style={{ animationDelay: `${index * 50}ms` }}>
                                    <div className={`nf-wf-step-badge ${step.name ? 'nf-wf-step-badge--complete' : ''}`}>
                                        {index + 1}
                                    </div>
                                    <div className="nf-wf-step-card">
                                        <div className="nf-wf-step-layout">
                                            <div className="nf-wf-drag-handle">
                                                <span className="material-symbols-outlined">drag_indicator</span>
                                            </div>
                                            <div className="nf-wf-step-fields">
                                                <div className="nf-wf-step-field nf-wf-step-field--name">
                                                    <label className="nf-wf-step-label">Nome da Etapa</label>
                                                    <input
                                                        value={step.name}
                                                        onChange={(e) => handleUpdateStep(index, 'name', e.target.value)}
                                                        className="nf-wf-control nf-wf-step-control"
                                                        type="text"
                                                        placeholder="Nome da etapa"
                                                    />
                                                </div>
                                                <div className="nf-wf-step-field nf-wf-step-field--type">
                                                    <label className="nf-wf-step-label">Tipo de Responsável</label>
                                                    <ModernDropdown
                                                        value={step.responsibleType}
                                                        onChange={(val) => handleUpdateStep(index, 'responsibleType', val as 'team' | 'user')}
                                                        options={[
                                                            { id: 'team', name: 'Equipe' },
                                                            { id: 'user', name: 'Usuário' }
                                                        ]}
                                                        placeholder="Selecione..."
                                                    />
                                                </div>
                                                <div className="nf-wf-step-field nf-wf-step-field--assignee">
                                                    <label className="nf-wf-step-label">Atribuir a</label>
                                                    <div>
                                                        <ModernDropdown
                                                            value={step.assignee}
                                                            onChange={(val) => handleUpdateStep(index, 'assignee', val)}
                                                            options={step.responsibleType === 'team' ? availableTeams : availableUsers}
                                                            disabled={isLoading}
                                                            placeholder={isLoading ? 'Carregando...' : 'Selecione...'}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="nf-wf-step-actions">
                                                <button
                                                    onClick={() => handleMoveStep(index, 'up')}
                                                    disabled={index === 0}
                                                    className="nf-wf-step-action"
                                                    title="Subir"
                                                >
                                                    <span className="material-symbols-outlined">arrow_upward</span>
                                                </button>
                                                <button
                                                    onClick={() => handleMoveStep(index, 'down')}
                                                    disabled={index === steps.length - 1}
                                                    className="nf-wf-step-action"
                                                    title="Descer"
                                                >
                                                    <span className="material-symbols-outlined">arrow_downward</span>
                                                </button>
                                                <div className="nf-wf-step-divider"></div>
                                                <button
                                                    onClick={() => handleRemoveStep(index)}
                                                    className="nf-wf-step-action nf-wf-step-action--remove"
                                                    title="Remover Etapa"
                                                >
                                                    <span className="material-symbols-outlined">delete</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Add Button */}
                        <div className="nf-wf-add-row">
                            <div className="nf-wf-add-step-marker">
                                <span className="material-symbols-outlined">add</span>
                            </div>
                            <button
                                onClick={handleAddStep}
                                className="nf-wf-add-btn"
                            >
                                <span className="material-symbols-outlined">add_circle</span>
                                <span className="nf-wf-add-label">Adicionar Nova Etapa</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
