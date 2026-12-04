import { useState, useRef, useEffect } from 'react';

export type DropdownOption = {
    id: string;
    name: string;
};

interface MultiSelectDropdownProps {
    options: DropdownOption[];
    selectedValues: string[];
    onChange: (values: string[]) => void;
    placeholder?: string;
    label?: string;
    icon?: string;
    className?: string;
}

export default function MultiSelectDropdown({
    options,
    selectedValues,
    onChange,
    placeholder = 'Selecione...',
    label,
    icon,
    className = ''
}: MultiSelectDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);

    const filteredOptions = options.filter(opt =>
        (opt.name || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const selectedOptions = options.filter(opt => selectedValues.includes(opt.id));

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            const searchInput = dropdownRef.current?.querySelector('input');
            if (searchInput) setTimeout(() => searchInput.focus(), 50);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    const handleToggleOption = (optionId: string) => {
        if (selectedValues.includes(optionId)) {
            onChange(selectedValues.filter(id => id !== optionId));
        } else {
            onChange([...selectedValues, optionId]);
        }
    };

    const triggerLabel =
        selectedValues.length === 0
            ? placeholder
            : selectedValues.length === 1
                ? selectedOptions[0]?.name
                : `${selectedValues.length} selecionados`;

    return (
        <div className={className} ref={dropdownRef}>
            {label && <label className="nf-label">{label}</label>}

            <div className="nf-select-wrap">
                <button
                    type="button"
                    onClick={() => setIsOpen(!isOpen)}
                    className={`nf-select-trigger ${isOpen ? 'nf-select-trigger--open' : ''}`}
                    style={{ height: '38px' }}
                >
                    <div className="nf-select-trigger__content">
                        {icon && (
                            <span className="nf-icon nf-icon--md" style={{ color: 'var(--text-secondary)' }}>
                                {icon}
                            </span>
                        )}
                        <span className={`nf-select-trigger__text ${selectedValues.length === 0 ? 'nf-select-trigger__placeholder' : ''}`}>
                            {triggerLabel}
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

                {isOpen && (
                    <div className="nf-popover" style={{ left: 0, right: 0, top: 'calc(100% + 6px)' }}>
                        <div className="nf-select-search">
                            <div className="nf-search-field">
                                <span className="nf-icon nf-icon--sm nf-search-field__icon">search</span>
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Buscar..."
                                    className="nf-input nf-search-field__input"
                                    style={{ paddingTop: '6px', paddingBottom: '6px', fontSize: '12px' }}
                                />
                            </div>
                        </div>

                        <div style={{ maxHeight: '240px', overflowY: 'auto', padding: '4px' }}>
                            {filteredOptions.length > 0 ? (
                                filteredOptions.map(option => {
                                    const isSelected = selectedValues.includes(option.id);
                                    return (
                                        <button
                                            key={option.id}
                                            type="button"
                                            onClick={() => handleToggleOption(option.id)}
                                            className={`nf-select-option ${isSelected ? 'nf-select-option--selected' : ''}`}
                                        >
                                            <span>{option.name}</span>
                                            {isSelected && <span className="nf-icon nf-icon--sm">check</span>}
                                        </button>
                                    );
                                })
                            ) : (
                                <div className="nf-empty-state" style={{ padding: '24px 12px', fontSize: '12px' }}>
                                    <span className="nf-icon nf-icon--lg" style={{ opacity: 0.45 }}>search_off</span>
                                    <span>Nenhum resultado encontrado</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
