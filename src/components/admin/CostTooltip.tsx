import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface CostTooltipProps {
    totalCost: number;
    userCount: number;
    userCost: number;
    storageMB: number;
    storageCost: number;
}

export default function CostTooltip({ totalCost, userCount, userCost, storageMB, storageCost }: CostTooltipProps) {
    const [isHovered, setIsHovered] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });
    const triggerRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (isHovered && triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            setPosition({
                top: rect.top - 10,
                left: rect.right - 256
            });
        }
    }, [isHovered]);

    return (
        <>
            <span
                ref={triggerRef}
                className="nf-admin-cost-trigger"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
            >
                R$ {totalCost.toFixed(2)}
            </span>
            {isHovered && createPortal(
                <div
                    className="nf-admin-cost-portal"
                    style={{
                        top: `${position.top}px`,
                        left: `${position.left}px`,
                        zIndex: 99999,
                        transform: 'translateY(-100%)'
                    }}
                >
                    <div className="nf-admin-cost-tooltip">
                        <div className="nf-admin-cost-title">Decomposição de Custos</div>
                        <div className="nf-admin-cost-rows">
                            <div className="nf-admin-cost-row">
                                <span>Usuários ({userCount} × R$ 0,50)</span>
                                <span className="nf-admin-cost-value">R$ {userCost.toFixed(2)}</span>
                            </div>
                            <div className="nf-admin-cost-row">
                                <span>Storage ({(storageMB / 1024).toFixed(2)}GB × R$ 0,50)</span>
                                <span className="nf-admin-cost-value">R$ {storageCost.toFixed(2)}</span>
                            </div>
                            <div className="nf-admin-cost-row nf-admin-cost-total">
                                <span>Total</span>
                                <span>R$ {totalCost.toFixed(2)}</span>
                            </div>
                        </div>
                    </div>
                </div >,
                document.body
            )
            }
        </>
    );
}
