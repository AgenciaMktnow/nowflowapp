import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface Option {
    label: string;
    value: string;
}

interface SelectDropdownProps {
    options: Option[];
    value: string;
    onChange: (value: string) => void;
    icon?: string;
    placeholder?: string;
    className?: string;
}

export default function SelectDropdown({
    options,
    value,
    onChange,
    icon,
    placeholder,
    className = ''
}: SelectDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
    const containerRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find(opt => opt.value === value);

    useEffect(() => {
        const updatePosition = () => {
            if (containerRef.current) {
                const rect = containerRef.current.getBoundingClientRect();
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
                containerRef.current &&
                !containerRef.current.contains(target) &&
                dropdownRef.current &&
                !dropdownRef.current.contains(target)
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
        <div className={`nf-select-wrap ${className}`.trim()} ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`nf-select-trigger ${isOpen ? 'nf-select-trigger--open' : ''}`}
            >
                <div className="nf-select-trigger__content">
                    {icon && (
                        <span className="nf-icon nf-icon--md" style={{ color: 'var(--text-secondary)' }}>
                            {icon}
                        </span>
                    )}
                    <span className={`nf-select-trigger__text ${!selectedOption ? 'nf-select-trigger__placeholder' : ''}`}>
                        {selectedOption ? selectedOption.label : placeholder || 'Selecione'}
                    </span>
                </div>
                <span
                    className="nf-icon nf-icon--md"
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
                        ref={dropdownRef}
                        className="nf-popover nf-select-menu"
                        style={{
                            position: 'fixed',
                            top: coords.top,
                            left: coords.left,
                            right: 'auto',
                            minWidth: '200px',
                            width: coords.width > 200 ? coords.width : undefined,
                            zIndex: 9999,
                        }}
                    >
                        {options.map((option) => {
                            const isSelected = value === option.value;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(option.value);
                                        setIsOpen(false);
                                    }}
                                    className={`nf-select-option ${isSelected ? 'nf-select-option--selected' : ''}`}
                                >
                                    <span>{option.label}</span>
                                    {isSelected && <span className="nf-icon nf-icon--sm">check</span>}
                                </button>
                            );
                        })}
                    </div>,
                    document.body
                )}
        </div>
    );
}
