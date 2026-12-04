import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { toast } from 'sonner';

interface NotificationSettings {
    notify_task_created: boolean;
    notify_task_moved: boolean;
    notify_task_returned: boolean;
    notify_new_comment: boolean;
}

export default function NotificationsSettings() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [settings, setSettings] = useState<NotificationSettings>({
        notify_task_created: true,
        notify_task_moved: true,
        notify_task_returned: true,
        notify_new_comment: true
    });

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data } = await supabase
                .from('user_notification_settings')
                .select('*')
                .eq('user_id', user.id)
                .single();

            if (data) {
                setSettings(data);
            }
        } catch (error) {
            console.error('Error loading notification settings:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleToggle = async (key: keyof NotificationSettings) => {
        const newValue = !settings[key];
        setSettings(prev => ({ ...prev, [key]: newValue }));

        try {
            setSaving(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { error } = await supabase
                .from('user_notification_settings')
                .upsert({
                    user_id: user.id,
                    [key]: newValue,
                    created_at: new Date().toISOString()
                });

            if (error) throw error;
        } catch (error: any) {
            toast.error('Erro ao salvar preferência: ' + error.message);
            // Rollback UI
            setSettings(prev => ({ ...prev, [key]: !newValue }));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="nf-settings-loading">Carregando preferências...</div>;

    const navItems = [
        {
            key: 'notify_task_created',
            title: 'Criação de Tarefas',
            desc: 'Receber e-mail quando uma nova tarefa for criada ou atribuída a você.',
            icon: 'add_task'
        },
        {
            key: 'notify_task_moved',
            title: 'Movimentação de Tarefas',
            desc: 'Receber e-mail quando o status de uma tarefa sua for alterado.',
            icon: 'rocket_launch'
        },
        {
            key: 'notify_task_returned',
            title: 'Tarefa Devolvida',
            desc: 'Receber um alerta urgente quando uma tarefa retroceder no fluxo.',
            icon: 'keyboard_return'
        },
        {
            key: 'notify_new_comment',
            title: 'Novos Comentários',
            desc: 'Receber e-mail para novos comentários ou menções em suas tarefas.',
            icon: 'chat_bubble'
        }
    ];

    return (
        <div className="nf-notifications-settings">
            <div className="nf-notifications-heading">
                <h3>Preferências de Notificação</h3>
                <p>Controle quais alertas você deseja receber por e-mail.</p>
            </div>

            <div className="nf-notifications-grid">
                {navItems.map((item) => (
                    <div
                        key={item.key}
                        className="nf-notification-card"
                    >
                        <div className="nf-notification-content">
                            <div className="nf-notification-icon-wrap">
                                <span className="material-symbols-outlined">{item.icon}</span>
                            </div>
                            <div className="nf-notification-copy">
                                <h4>{item.title}</h4>
                                <p>{item.desc}</p>
                            </div>
                        </div>

                        <button
                            onClick={() => handleToggle(item.key as keyof NotificationSettings)}
                            disabled={saving}
                            className={`nf-notification-toggle ${settings[item.key as keyof NotificationSettings] ? 'nf-notification-toggle--on' : ''}`}
                        >
                            <span
                                className={`nf-notification-toggle-knob ${settings[item.key as keyof NotificationSettings] ? 'nf-notification-toggle-knob--on' : ''}`}
                            />
                        </button>
                    </div>
                ))}
            </div>

            <div className="nf-notifications-note">
                <span className="material-symbols-outlined">info</span>
                <p>
                    As notificações internas (sino no topo do app) continuarão ativas mesmo que o envio de e-mail esteja desligado.
                </p>
            </div>
            {/* Test Email Section */}
            <div className="nf-notifications-test-wrap">
                <div className="nf-notifications-test-card">
                    <div className="nf-notifications-test-copy">
                        <h4>Validar Configuração</h4>
                        <p>Envie um e-mail de teste para garantir que sua conta está recebendo notificações.</p>
                    </div>
                    <button
                        onClick={async () => {
                            try {
                                const toastId = toast.loading('Enviando e-mail de teste...');
                                const { data: { user } } = await supabase.auth.getUser();
                                if (!user) throw new Error('Usuário não autenticado');

                                const { error } = await supabase.functions.invoke('send-notification', {
                                    body: {
                                        type: 'test_email',
                                        data: { user_id: user.id }
                                    }
                                });

                                if (error) throw error;
                                toast.success('E-mail de teste enviado!', { id: toastId });
                            } catch (error: any) {
                                console.error('Error sending test email:', error);
                                toast.error('Erro ao enviar teste: ' + error.message);
                            }
                        }}
                        className="nf-notifications-test-button"
                    >
                        <span className="material-symbols-outlined">send</span>
                        Enviar E-mail de Teste
                    </button>
                </div>
            </div>
        </div>
    );
}
