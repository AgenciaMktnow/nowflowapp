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

        const colorOptions = ['blue', 'green', 'purple', 'yellow', 'red', 'orange', 'pink', 'teal'];
        const selectedColor = colorOptions[Math.floor(Math.random() * colorOptions.length)];

        onAdd(title, selectedColor);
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
