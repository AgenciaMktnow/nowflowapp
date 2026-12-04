import { useState, useRef } from 'react';
import { useClickOutside } from '../../hooks/useClickOutside';

export interface DropdownOption {
    value: string;
    label: string;
    icon?: string;
}

interface DropdownProps {
    value: string;
    options: DropdownOption[];
    onChange: (value: string) => void;
    placeholder?: string;
    minWidth?: string;
    align?: 'left' | 'right';
    className?: string;
    disabled?: boolean;
}

export default function Dropdown({
    value,
    options,
    onChange,
    placeholder = 'Selecione...',
    minWidth = '200px',
    align = 'left',
    className = '',
    disabled = false
}: DropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useClickOutside(dropdownRef, () => setIsOpen(false));

    const selectedOption = options.find(opt => opt.value === value);
    const displayText = selectedOption?.label || placeholder;

    const handleSelect = (optionValue: string) => {
        onChange(optionValue);
        setIsOpen(false);
    };

    return (
        <div className="nf-select-wrap" style={{ width: 'auto' }} ref={dropdownRef}>
            <button
                type="button"
                onClick={() => !disabled && setIsOpen(!isOpen)}
                disabled={disabled}
                className={`nf-select-trigger ${isOpen ? 'nf-select-trigger--open' : ''} ${className}`.trim()}
                style={{ minWidth, opacity: disabled ? 0.5 : 1 }}
            >
                <span className="nf-select-trigger__content">
                    {selectedOption?.icon && (
                        <span className="nf-icon nf-icon--sm">{selectedOption.icon}</span>
                    )}
                    <span className={`nf-select-trigger__text ${!selectedOption ? 'nf-select-trigger__placeholder' : ''}`}>
                        {displayText}
                    </span>
                </span>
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

            {isOpen && (
                <div
                    className="nf-popover nf-select-menu"
                    style={{
                        minWidth,
                        left: align === 'right' ? 'auto' : 0,
                        right: align === 'right' ? 0 : 'auto',
                    }}
                >
                    {options.map((option) => {
                        const isSelected = value === option.value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => handleSelect(option.value)}
                                className={`nf-select-option ${isSelected ? 'nf-select-option--selected' : ''}`}
                            >
                                <span className="nf-select-option__left">
                                    {option.icon && (
                                        <span className="nf-icon nf-icon--sm">{option.icon}</span>
                                    )}
                                    <span>{option.label}</span>
                                </span>
                                {isSelected && <span className="nf-icon nf-icon--sm">check</span>}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
