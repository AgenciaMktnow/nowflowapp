import { useState, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import { boardService } from '../services/board.service';

interface ColumnMenuProps {
    columnId: string;
    onEdit: () => void;
    onDeleteSuccess: () => void;
}

export default function ColumnMenu({ columnId, onEdit, onDeleteSuccess }: ColumnMenuProps) {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    const handleDelete = async () => {
        if (window.confirm('Tem certeza que deseja excluir esta coluna?')) {
            const { error } = await boardService.deleteBoardColumn(columnId);
            if (error) {
                toast.error(error.message || 'Erro ao excluir coluna');
                return;
            }
            toast.success('Coluna excluída com sucesso');
            onDeleteSuccess();
            setIsOpen(false);
        }
    };

    return (
        <div className="nf-menu-wrap" ref={menuRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`nf-menu-trigger ${isOpen ? 'nf-menu-trigger--open' : ''}`}
            >
                <span className="nf-icon nf-icon--lg">more_horiz</span>
            </button>

            {isOpen && (
                <div className="nf-menu-popover">
                        <button
                            onClick={() => {
                                onEdit();
                                setIsOpen(false);
                            }}
                            className="nf-menu-item"
                        >
                            <span className="nf-icon nf-icon--md">edit</span>
                            Editar
                        </button>
                        <button
                            onClick={handleDelete}
                            className="nf-menu-item nf-menu-item--danger"
                        >
                            <span className="nf-icon nf-icon--md">delete</span>
                            Excluir
                        </button>
                </div>
            )}
        </div>
    );
}
