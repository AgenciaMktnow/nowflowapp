import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Board } from '../types/database.types';

interface MultiBoardSelectorProps {
    boards: Board[];
    selectedBoardIds: string[];
    onChange: (ids: string[]) => void;
}

export const MultiBoardSelector: React.FC<MultiBoardSelectorProps> = ({
    boards,
    selectedBoardIds,
    onChange
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [menuRect, setMenuRect] = useState<DOMRect | null>(null);

    const dropdownRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(target) &&
                menuRef.current &&
                !menuRef.current.contains(target)
            ) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const toggleBoard = (boardId: string) => {
        const newIds = selectedBoardIds.includes(boardId)
            ? selectedBoardIds.filter(id => id !== boardId)
            : [...selectedBoardIds, boardId];
        onChange(newIds);
    };

    const displayText =
        selectedBoardIds.length === 0
            ? 'Selecione os quadros...'
            : selectedBoardIds.length === 1
                ? boards.find(b => b.id === selectedBoardIds[0])?.name
                : `${selectedBoardIds.length} selecionados`;

    const handleOpen = () => {
        if (!dropdownRef.current) return;
        const rect = dropdownRef.current.getBoundingClientRect();
        setMenuRect(rect);
        setIsOpen(!isOpen);
    };

    return (
        <div className="nf-select-wrap" ref={dropdownRef}>
            <button
                type="button"
                onClick={handleOpen}
                className={`nf-select-trigger ${isOpen ? 'nf-select-trigger--open' : ''}`}
                style={{ minHeight: '44px' }}
            >
                <div className="nf-select-trigger__content">
                    <span className="nf-icon nf-icon--lg" style={{ color: 'var(--text-secondary)' }}>
                        view_kanban
                    </span>
                    <span className={`nf-select-trigger__text ${selectedBoardIds.length === 0 ? 'nf-select-trigger__placeholder' : ''}`}>
                        {displayText}
                    </span>
                </div>
                <span
                    className="nf-icon nf-icon--lg"
                    style={{
                        color: 'var(--text-secondary)',
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                        transition: 'transform 180ms ease',
                    }}
                >
                    expand_more
                </span>
            </button>

            {isOpen &&
                menuRect &&
                createPortal(
                    <div
                        ref={menuRef}
                        className="nf-popover nf-select-menu"
                        style={{
                            position: 'fixed',
                            top: menuRect.bottom + 6,
                            left: menuRect.left,
                            right: 'auto',
                            width: menuRect.width,
                            maxHeight: '300px',
                            zIndex: 9999,
                        }}
                    >
                        {boards.map(board => {
                            const isSelected = selectedBoardIds.includes(board.id);
                            return (
                                <button
                                    key={board.id}
                                    type="button"
                                    onClick={() => toggleBoard(board.id)}
                                    className={`nf-select-option ${isSelected ? 'nf-select-option--selected' : ''}`}
                                >
                                    <span className="nf-select-option__left">
                                        <span className="nf-icon nf-icon--md">
                                            {isSelected ? 'check_box' : 'check_box_outline_blank'}
                                        </span>
                                        <span>{board.name}</span>
                                    </span>
                                    {isSelected && <span className="nf-icon nf-icon--sm">check</span>}
                                </button>
                            );
                        })}
                    </div>,
                    document.body
                )}
        </div>
    );
};
