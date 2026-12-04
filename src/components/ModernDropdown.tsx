import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

export type DropdownOption = {
    id: string;
    name: string;
};

interface ModernDropdownProps {
    options: DropdownOption[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    icon?: string;
    className?: string;
}

export default function ModernDropdown({
    options,
    value,
    onChange,
    placeholder = 'Selecione...',
    icon,
    className = '',
    disabled = false
}: ModernDropdownProps & { disabled?: boolean }) {
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
    const dropdownRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find(opt => opt.id === value);

    useEffect(() => {
        const updatePosition = () => {
            if (dropdownRef.current) {
                const rect = dropdownRef.current.getBoundingClientRect();
                setCoords({
                    top: rect.bottom + 6,
                    left: rect.left,
                    width: rect.width,
                });
            }
        };

        if (isOpen) {
            updatePosition();
            window.addEventListener('resize', updatePosition);
            window.addEventListener('scroll', updatePosition, true);
        }

        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [isOpen]);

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

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    return (
        <div className={`nf-select-wrap ${className}`.trim()} ref={dropdownRef}>
            <button
                type="button"
                onClick={() => !disabled && setIsOpen(!isOpen)}
                disabled={disabled}
                className={`nf-select-trigger ${isOpen ? 'nf-select-trigger--open' : ''}`}
                style={{ minHeight: '44px', opacity: disabled ? 0.5 : 1 }}
            >
                <div className="nf-select-trigger__content">
                    {icon && (
                        <span className="nf-icon nf-icon--lg" style={{ color: 'var(--text-secondary)' }}>
                            {icon}
                        </span>
                    )}
                    <span className={`nf-select-trigger__text ${!selectedOption ? 'nf-select-trigger__placeholder' : ''}`}>
                        {selectedOption ? selectedOption.name : placeholder}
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
                createPortal(
                    <div
                        ref={menuRef}
                        className="nf-popover nf-select-menu"
                        style={{
                            position: 'fixed',
                            top: coords.top,
                            left: coords.left,
                            right: 'auto',
                            width: coords.width,
                            zIndex: 9999,
                        }}
                    >
                        {options.length > 0 ? (
                            options.map(option => {
                                const isSelected = value === option.id;
                                return (
                                    <button
                                        key={option.id}
                                        type="button"
                                        onClick={() => {
                                            if (value === option.id) {
                                                onChange('');
                                            } else {
                                                onChange(option.id);
                                            }
                                            setIsOpen(false);
                                        }}
                                        className={`nf-select-option ${isSelected ? 'nf-select-option--selected' : ''}`}
                                    >
                                        <span>{option.name}</span>
                                        {isSelected && <span className="nf-icon nf-icon--sm">check</span>}
                                    </button>
                                );
                            })
                        ) : (
                            <div style={{ padding: '12px', textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)' }}>
                                Nenhuma opção disponível
                            </div>
                        )}
                    </div>,
                    document.body
                )}
        </div>
    );
}
