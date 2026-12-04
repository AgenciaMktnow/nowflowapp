import { useMemo } from 'react';
import { type DailyActivityBlock } from '../../services/report.service';

interface WorkHeatmapProps {
    blocks: DailyActivityBlock[];
}

export default function WorkHeatmap({ blocks }: WorkHeatmapProps) {

    const grid = useMemo(() => {
        const matrix: { timerSeconds: number, manualSeconds: number }[][] =
            Array(7).fill(null).map(() =>
                Array(24).fill(null).map(() => ({ timerSeconds: 0, manualSeconds: 0 }))
            );

        blocks.forEach(block => {
            const start = new Date(block.startTime);
            const end = new Date(block.endTime);

            let current = new Date(start);

            while (current < end && current.getDate() === start.getDate()) {

                const day = current.getDay();
                const hour = current.getHours();

                const secondsInHour = 3600;

                if (block.type === 'MANUAL') {
                    matrix[day][hour].manualSeconds += secondsInHour;
                } else {
                    matrix[day][hour].timerSeconds += secondsInHour;
                }

                current.setHours(current.getHours() + 1);
            }
        });

        return matrix;

    }, [blocks]);

    const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const hours = Array.from({ length: 24 }, (_, i) => i);

    return (

        <div className="nf-work-heatmap">

            {/* HEADER */}
            <div className="nf-work-heatmap-header">

                <div className="nf-work-heatmap-heading">

                    <span className="material-symbols-outlined nf-work-heatmap-icon">
                        grid_view
                    </span>

                    <h3>
                        Mapa de Trabalho Semanal
                    </h3>

                </div>

                <span className="nf-work-heatmap-description">
                    Distribuição por hora
                </span>

            </div>


            <div className="nf-work-heatmap-content">

                <div className="nf-work-heatmap-grid">

                    {/* Header Hours */}
                    <div></div>

                    {hours.map(h => (
                        <div
                            key={h}
                            className="nf-work-heatmap-hour-label"
                        >
                            {h}
                        </div>
                    ))}


                    {/* Rows */}
                    {days.map((dayName, dIndex) => (
                        <>
                            <div className="nf-work-heatmap-day-label">
                                {dayName}
                            </div>

                            {grid[dIndex].map((cell, hIndex) => {

                                const total = cell.timerSeconds + cell.manualSeconds;
                                const isManual = cell.manualSeconds > cell.timerSeconds;
                                const opacity = Math.min(total / 3600, 1);

                                let bgColor = '#020617';

                                if (total > 0) {

                                    bgColor = isManual
                                        ? `rgba(56,189,248,${opacity})`
                                        : `rgba(99,102,241,${opacity})`;

                                }

                                return (
                                    <div
                                        key={hIndex}
                                        className="nf-work-heatmap-cell"
                                        style={{ backgroundColor: bgColor }}
                                    >

                                        {/* base cell */}
                                        {total === 0 && (
                                            <div className="nf-work-heatmap-cell-empty"></div>
                                        )}

                                        {/* Tooltip */}
                                        {total > 0 && (

                                            <div className="nf-work-heatmap-tooltip-wrap">

                                                <div className="nf-work-heatmap-tooltip">

                                                    <div className="nf-work-heatmap-tooltip-title">
                                                        {dayName} {hIndex}:00
                                                    </div>

                                                    <div className="nf-work-heatmap-tooltip-timer">
                                                        Timer: {Math.round(cell.timerSeconds / 60)}m
                                                    </div>

                                                    <div className="nf-work-heatmap-tooltip-manual">
                                                        Manual: {Math.round(cell.manualSeconds / 60)}m
                                                    </div>

                                                </div>

                                            </div>

                                        )}

                                    </div>
                                );

                            })}
                        </>
                    ))}

                </div>


                {/* LEGEND */}
                <div className="nf-work-heatmap-legend">

                    <div className="nf-work-heatmap-legend-item">

                        <div className="nf-work-heatmap-swatch nf-work-heatmap-swatch--timer"></div>

                        Timer

                    </div>

                    <div className="nf-work-heatmap-legend-item">

                        <div className="nf-work-heatmap-swatch nf-work-heatmap-swatch--manual"></div>

                        Manual

                    </div>

                </div>

            </div>

        </div>
    );
}
