import { useState, useRef, useEffect } from 'react';

interface NewColumnModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (title: string, color: string) => void;
}

export default function NewColumnModal({ isOpen, onClose, onAdd }: NewColumnModalProps) {
    const [title, setTitle] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;

        const colors = [
            'bg-blue-500/20 text-blue-300',
            'bg-green-500/20 text-green-300',
            'bg-purple-500/20 text-purple-300',
            'bg-yellow-500/20 text-yellow-300',
            'bg-red-500/20 text-red-300',
            'bg-orange-500/20 text-orange-300',
            'bg-pink-500/20 text-pink-300',
            'bg-teal-500/20 text-teal-300'
        ];
        const randomColor = colors[Math.floor(Math.random() * colors.length)];

        onAdd(title, randomColor);
        setTitle('');
        onClose();
    };

    return (
        <div className="nf-confirm-overlay">
            <div className="nf-column-modal">

                <div className="nf-column-modal-header">
                    <h3>Nova Coluna</h3>
                    <button
                        onClick={onClose}
                        className="nf-icon-btn"
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="nf-column-modal-field">
                        <label
                            className="nf-column-modal-label"
                            htmlFor="column-name"
                        >
                            Nome da Coluna
                        </label>
                        <input
                            ref={inputRef}
                            id="column-name"
                            autoFocus
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Ex: Em Teste, Deploy, Backlog..."
                            className="nf-input"
                        />
                    </div>

                    <div className="nf-column-modal-actions">
                        <button
                            type="button"
                            onClick={onClose}
                            className="nf-btn nf-btn--ghost"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={!title.trim()}
                            className="nf-btn nf-btn--primary"
                        >
                            Adicionar Coluna
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
