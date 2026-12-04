import { useState, useEffect, useRef } from 'react';

interface DateRangePickerProps {
    startDate: Date;
    endDate: Date;
    onChange: (start: Date, end: Date) => void;
}

export default function DateRangePicker({ startDate, endDate, onChange }: DateRangePickerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [tempStart, setTempStart] = useState<string>(startDate.toISOString().split('T')[0]);
    const [tempEnd, setTempEnd] = useState<string>(endDate.toISOString().split('T')[0]);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleOpenToggle = () => {
        if (!isOpen) {
            setTempStart(startDate.toISOString().split('T')[0]);
            setTempEnd(endDate.toISOString().split('T')[0]);
        }
        setIsOpen(prev => !prev);
    };

    const handleApply = () => {
        if (tempStart && tempEnd) {
            const start = new Date(tempStart + 'T12:00:00');
            const end = new Date(tempEnd + 'T12:00:00');
            onChange(start, end);
            setIsOpen(false);
        }
    };

    const formatDateBR = (date: Date) => date.toLocaleDateString('pt-BR');

    return (
        <div className="nf-select-wrap" ref={containerRef}>
            <button
                type="button"
                onClick={handleOpenToggle}
                className={`nf-select-trigger ${isOpen ? 'nf-select-trigger--open' : ''}`}
                style={{ height: '44px' }}
            >
                <div className="nf-select-trigger__content">
                    <span className="nf-icon nf-icon--lg" style={{ color: 'var(--text-secondary)' }}>
                        calendar_month
                    </span>
                    <span className="nf-select-trigger__text">
                        {formatDateBR(startDate)} - {formatDateBR(endDate)}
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

            {isOpen && (
                <div className="nf-popover nf-daterange__popover" style={{ left: 0, right: 'auto', width: '320px' }}>
                    <div className="nf-daterange__grid">
                        <div className="nf-daterange__presets" style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px', marginBottom: 0 }}>
                            <button
                                type="button"
                                onClick={() => {
                                    const end = new Date();
                                    const start = new Date();
                                    start.setDate(end.getDate() - 7);
                                    onChange(start, end);
                                    setIsOpen(false);
                                }}
                                className="nf-btn nf-btn--sm nf-btn--secondary"
                                style={{ flex: 1 }}
                            >
                                7 Dias
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const end = new Date();
                                    const start = new Date();
                                    start.setDate(end.getDate() - 15);
                                    onChange(start, end);
                                    setIsOpen(false);
                                }}
                                className="nf-btn nf-btn--sm nf-btn--secondary"
                                style={{ flex: 1 }}
                            >
                                15 Dias
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const now = new Date();
                                    const start = new Date(now.getFullYear(), now.getMonth(), 1);
                                    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                                    onChange(start, end);
                                    setIsOpen(false);
                                }}
                                className="nf-btn nf-btn--sm nf-btn--secondary"
                                style={{ flex: 1 }}
                            >
                                Mês Atual
                            </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div>
                                <label className="nf-label">De</label>
                                <input
                                    type="date"
                                    value={tempStart}
                                    onChange={(e) => setTempStart(e.target.value)}
                                    className="nf-input"
                                    style={{ padding: '8px 10px', fontSize: '13px' }}
                                />
                            </div>
                            <div>
                                <label className="nf-label">Até</label>
                                <input
                                    type="date"
                                    value={tempEnd}
                                    onChange={(e) => setTempEnd(e.target.value)}
                                    className="nf-input"
                                    style={{ padding: '8px 10px', fontSize: '13px' }}
                                />
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                className="nf-btn nf-btn--sm nf-btn--ghost"
                                style={{ flex: 1 }}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleApply}
                                className="nf-btn nf-btn--sm nf-btn--primary"
                                style={{ flex: 1 }}
                            >
                                Aplicar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
