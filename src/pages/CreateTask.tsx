import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export default function CreateTask() {
    const navigate = useNavigate();
    const { user, userProfile } = useAuth();
    const [clients, setClients] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    // Form State
    const [clientId, setClientId] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [briefing, setBriefing] = useState('');
    const [priority, setPriority] = useState('medium');
    const [checklistItems, setChecklistItems] = useState<string[]>(['Revisão de requisitos iniciais', 'Configuração do ambiente de homologação']);
    const [newItem, setNewItem] = useState('');

    useEffect(() => {
        fetchClients();
    }, []);

    const fetchClients = async () => {
        try {
            const { data, error } = await supabase.from('clients').select('id, name').order('name');
            if (error) throw error;
            setClients(data || []);
        } catch (error) {
            console.error('Error fetching clients:', error);
        }
    };

    const handleAddItem = () => {
        if (!newItem.trim()) return;
        setChecklistItems([...checklistItems, newItem.trim()]);
        setNewItem('');
    };

    const handleRemoveItem = (index: number) => {
        setChecklistItems(checklistItems.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (!userProfile?.organization_id) throw new Error("Organização não definida.");

            const { error } = await supabase.from('tasks').insert({
                title: briefing.split('\n')[0] || 'Nova Tarefa',
                description: briefing,
                client_id: clientId || null,
                due_date: dueDate || null,
                priority: priority.toUpperCase(),
                status: 'PLANNING',
                checklist: checklistItems,
                created_by: user?.id,
                organization_id: userProfile.organization_id
            });

            if (error) throw error;
            navigate('/kanban');
        } catch (error) {
            console.error('Error creating task:', error);
            alert('Erro ao criar tarefa. Tente novamente.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="nf-quick-task-layout">
            {/* Sidebar Produtividade */}
            <div className="nf-quick-task-sidebar">
                <div className="nf-quick-task-sidebar-intro">
                    <h3 className="nf-quick-task-sidebar-title">Produtividade</h3>
                    <p className="nf-quick-task-sidebar-copy">Mantenha o foco no que importa. Preencha apenas os dados essenciais para garantir que sua equipe inicie o trabalho imediatamente.</p>
                </div>
                <div className="nf-quick-task-benefits">
                    <div className="nf-quick-task-benefit">
                        <div className="nf-quick-task-benefit-icon">
                            <span className="material-symbols-outlined nf-quick-task-icon">bolt</span>
                        </div>
                        <div>
                            <p className="nf-quick-task-benefit-title">Rápido</p>
                            <p className="nf-quick-task-benefit-copy">Decisões em 3 segundos</p>
                        </div>
                    </div>
                    <div className="nf-quick-task-benefit">
                        <div className="nf-quick-task-benefit-icon">
                            <span className="material-symbols-outlined nf-quick-task-icon">check_circle</span>
                        </div>
                        <div>
                            <p className="nf-quick-task-benefit-title">Simples</p>
                            <p className="nf-quick-task-benefit-copy">Sem campos desnecessários</p>
                        </div>
                    </div>
                </div>
                <div className="nf-quick-task-sidebar-art-wrap">
                    <div className="nf-quick-task-sidebar-art" style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuChEwBqyXmmBWebsaF4FtwXoEH70jXVO8XZTDjyJN9uxF8y-X0NoFIDGw8N8_o1HcLsCrflXxcKYUi4rcNDHD6OKttSBwEk3mDcJJXddH2UVXCVYLkXWsWLYS9R0zDKIk5E2C_VoyeioD7_xWtJK7R81muBjfQLajIueVt9BbPtrGkt5D25MSQH7RfMEklcqHXZpeVipnNBFzMWOAQwYFncERN1E9nXIHdSd4rwPsPLgrqsvWi3tzjMpW-j-c-pvJezCG984tp9nYg')" }}></div>
                </div>
            </div>

            {/* Content Area */}
            <div className="nf-quick-task-content">
                <div className="nf-quick-task-form-content">
                    <div className="nf-quick-task-heading">
                        <div>
                            <h1 className="nf-quick-task-title">Nova Tarefa</h1>
                            <p className="nf-quick-task-subtitle">Preencha os campos obrigatórios (*) para criar um novo card.</p>
                        </div>
                        <button onClick={() => navigate(-1)} className="nf-task-form-back">
                            <span className="material-symbols-outlined">close</span>
                        </button>
                    </div>

                    <form className="nf-quick-task-form" onSubmit={handleSubmit}>
                        <div className="nf-quick-task-context-grid">
                            <div className="nf-quick-task-field">
                                <label className="nf-quick-task-label">
                                    Cliente <span className="nf-quick-task-required">*</span>
                                </label>
                                <div className="nf-quick-task-field-control">
                                    <select
                                        value={clientId}
                                        onChange={(e) => setClientId(e.target.value)}
                                        required
                                        className="nf-quick-task-control nf-quick-task-control--select"
                                    >
                                        <option disabled value="">Selecione o cliente...</option>
                                        {clients.map(client => (
                                            <option key={client.id} value={client.id}>{client.name}</option>
                                        ))}
                                    </select>
                                    <div className="nf-quick-task-select-icon">
                                        <span className="material-symbols-outlined">expand_more</span>
                                    </div>
                                </div>
                            </div>
                            <div className="nf-quick-task-field">
                                <label className="nf-quick-task-label">
                                    Prazo <span className="nf-quick-task-optional">(Opcional)</span>
                                </label>
                                <div className="nf-quick-task-field-control">
                                    <input
                                        type="date"
                                        value={dueDate}
                                        onChange={(e) => setDueDate(e.target.value)}
                                        className="nf-quick-task-control nf-quick-task-control--date"
                                        placeholder="DD/MM/AAAA"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="nf-quick-task-field">
                            <label className="nf-quick-task-label">
                                Briefing <span className="nf-quick-task-required">*</span>
                            </label>
                            <div className="nf-quick-task-field-control nf-quick-task-field-control--briefing">
                                <textarea
                                    value={briefing}
                                    onChange={(e) => setBriefing(e.target.value)}
                                    required
                                    className="nf-quick-task-control nf-quick-task-control--briefing"
                                    placeholder="Descreva a tarefa de forma breve e clara. O que precisa ser entregue?"
                                ></textarea>
                                <div className="nf-quick-task-markdown-hint">
                                    Markdown suportado
                                </div>
                            </div>
                        </div>

                        <div className="nf-quick-task-field">
                            <div className="nf-quick-task-section-heading">
                                <label className="nf-quick-task-label">Checklist</label>
                                <span className="nf-quick-task-count">{checklistItems.length} itens</span>
                            </div>
                            <div className="nf-quick-task-checklist">
                                {checklistItems.length > 0 && (
                                    <ul className="nf-quick-task-checklist-items">
                                        {checklistItems.map((item, index) => (
                                            <li key={index} className="nf-quick-task-checklist-item">
                                                <div className="nf-quick-task-checklist-text">
                                                    <button className="nf-quick-task-checklist-check" type="button">
                                                        <span className="material-symbols-outlined nf-quick-task-icon">check_box_outline_blank</span>
                                                    </button>
                                                    <span className="nf-quick-task-checklist-label">{item}</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveItem(index)}
                                                    aria-label="Remover item"
                                                    className="nf-quick-task-checklist-remove"
                                                >
                                                    <span className="material-symbols-outlined nf-quick-task-icon nf-quick-task-icon--small">close</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <div className="nf-quick-task-checklist-add-row">
                                    <span className="material-symbols-outlined nf-quick-task-icon">add</span>
                                    <input
                                        value={newItem}
                                        onChange={(e) => setNewItem(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddItem())}
                                        className="nf-quick-task-add-input"
                                        placeholder="Adicionar novo item ao checklist..."
                                        type="text"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddItem}
                                        className="nf-quick-task-add-button"
                                    >
                                        Adicionar
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="nf-quick-task-field">
                            <label className="nf-quick-task-label">
                                Anexos
                            </label>
                            <label className="nf-quick-task-upload">
                                <div className="nf-quick-task-upload-content">
                                    <span className="material-symbols-outlined nf-quick-task-upload-icon">cloud_upload</span>
                                    <p className="nf-quick-task-upload-copy"><span className="nf-quick-task-upload-link">Clique para fazer upload</span> ou arraste e solte</p>
                                    <p className="nf-quick-task-upload-help">SVG, PNG, JPG ou PDF (max. 10MB)</p>
                                </div>
                                <input className="nf-visually-hidden" multiple type="file" />
                            </label>
                        </div>

                        <div className="nf-quick-task-field">
                            <label className="nf-quick-task-label">Prioridade</label>
                            <div className="nf-quick-task-priorities">
                                {[
                                    { value: 'low', label: 'Baixa', variant: 'low' },
                                    { value: 'medium', label: 'Média', variant: 'medium' },
                                    { value: 'high', label: 'Alta', variant: 'high' }
                                ].map((p) => (
                                    <label key={p.value} className="nf-quick-task-priority-option">
                                        <input
                                            className="nf-quick-task-priority-input"
                                            name="priority"
                                            type="radio"
                                            value={p.value}
                                            checked={priority === p.value}
                                            onChange={(e) => setPriority(e.target.value)}
                                        />
                                        <div className={`nf-quick-task-priority-chip nf-quick-task-priority-chip--${p.variant}`}>
                                            {p.label}
                                        </div>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="nf-quick-task-actions">
                            <button
                                className="nf-quick-task-cancel"
                                type="button"
                                onClick={() => navigate(-1)}
                            >
                                Cancelar
                            </button>
                            <button
                                className="nf-btn nf-btn--primary nf-quick-task-submit"
                                type="submit"
                                disabled={loading}
                            >
                                <span>{loading ? 'Salvando...' : 'Criar Tarefa'}</span>
                                <span className="material-symbols-outlined nf-quick-task-icon nf-quick-task-icon--small">arrow_forward</span>
                            </button>
                        </div>
                    </form>
                </div>
                <div className="nf-quick-task-shortcut">
                    Pressione <kbd className="nf-quick-task-shortcut-key">Ctrl</kbd> + <kbd className="nf-quick-task-shortcut-key">Enter</kbd> para enviar
                </div>
            </div>
        </div>
    );
}
