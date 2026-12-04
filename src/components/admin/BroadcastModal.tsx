import { useState } from 'react';
import { adminService } from '../../services/admin.service';
import { toast } from 'sonner';

interface BroadcastModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function BroadcastModal({ isOpen, onClose }: BroadcastModalProps) {
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [type, setType] = useState<'info' | 'warning' | 'error' | 'success'>('info');
    const [loading, setLoading] = useState(false);

    if (!isOpen) return null;

    const handleSend = async () => {
        if (!title.trim() || !message.trim()) {
            toast.error('Preencha título e mensagem');
            return;
        }

        if (!confirm('ATENÇÃO: Isso enviará uma notificação para TODOS os usuários online agora. Confirmar?')) {
            return;
        }

        setLoading(true);
        const { error } = await adminService.sendBroadcast(title, message, type);
        setLoading(false);

        if (error) {
            toast.error('Erro ao enviar broadcast');
        } else {
            toast.success('Broadcast enviado com sucesso!');
            setTitle('');
            setMessage('');
            onClose();
        }
    };

    return (
        <div className="nf-admin-modal-overlay">
            <div className="nf-admin-broadcast-modal">
                {/* Header */}
                <div className="nf-admin-modal-header">
                    <h3>
                        <span className="material-symbols-outlined">campaign</span>
                        Enviar Broadcast
                    </h3>
                    <button onClick={onClose} className="nf-admin-modal-close">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                {/* Body */}
                <div className="nf-admin-modal-body">
                    <div>
                        <label className="nf-admin-form-label">Título</label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Ex: Manutenção Programada"
                            className="nf-admin-form-control"
                        />
                    </div>

                    <div>
                        <label className="nf-admin-form-label">Mensagem</label>
                        <textarea
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            rows={4}
                            placeholder="Digite a mensagem que aparecerá para todos..."
                            className="nf-admin-form-control nf-admin-form-control--textarea"
                        />
                    </div>

                    <div>
                        <label className="nf-admin-form-label">Tipo de Alerta</label>
                        <div className="nf-admin-broadcast-types">
                            {(['info', 'success', 'warning', 'error'] as const).map((t) => (
                                <button
                                    key={t}
                                    onClick={() => setType(t)}
                                    className={`nf-admin-broadcast-type nf-admin-broadcast-type--${t} ${type === t ? 'nf-admin-broadcast-type--selected' : ''}`}
                                >
                                    {t}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="nf-admin-modal-footer">
                    <button
                        onClick={onClose}
                        className="nf-admin-modal-cancel"
                    >
                        Cancelar
                    </button>
                    <button
                        onClick={handleSend}
                        disabled={loading}
                        className="nf-admin-modal-submit"
                    >
                        {loading ? 'Enviando...' : (
                            <>
                                <span className="material-symbols-outlined">send</span>
                                Enviar para Todos
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
