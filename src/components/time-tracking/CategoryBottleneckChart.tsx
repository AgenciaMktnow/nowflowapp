import { type CategoryMetric } from '../../services/report.service';

interface CategoryBottleneckChartProps {
    categories: CategoryMetric[];
}

export default function CategoryBottleneckChart({ categories }: CategoryBottleneckChartProps) {

    if (categories.length === 0) return null;

    const maxHours = Math.max(...categories.map(c => c.totalHours), 1);

    return (

        <div className="nf-category-chart">

            {/* HEADER */}
            <div className="nf-category-chart-header">

                <div className="nf-category-chart-heading">

                    <span className="material-symbols-outlined nf-category-chart-icon">
                        monitoring
                    </span>

                    <h3>
                        Gargalos por Categoria
                    </h3>

                </div>

                <span className="nf-category-chart-description">
                    Tempo acumulado por categoria
                </span>

            </div>


            {/* LIST */}
            <div className="nf-category-chart-list">

                {categories.map((cat) => {

                    const width = (cat.totalHours / maxHours) * 100;

                    return (

                        <div
                            key={cat.category}
                            className="nf-category-chart-row"
                        >

                            {/* LABEL */}
                            <div className="nf-category-chart-label-row">

                                <span className="nf-category-chart-label">
                                    {cat.category}
                                </span>

                                <span className="nf-category-chart-value">
                                    {cat.totalHours.toFixed(1)}h
                                </span>

                            </div>


                            {/* BAR BACKGROUND */}
                            <div className="nf-category-chart-track">

                                {/* BAR */}
                                <div
                                    className="nf-category-chart-fill"
                                    style={{ width: `${width}%` }}
                                />

                            </div>

                        </div>

                    );

                })}

            </div>


            {/* FOOTER LEGEND */}
            <div className="nf-category-chart-legend">

                <div className="nf-category-chart-legend-item">

                    <div className="nf-category-chart-swatch nf-category-chart-swatch--low"></div>

                    Baixo impacto

                </div>

                <div className="nf-category-chart-legend-item">

                    <div className="nf-category-chart-swatch nf-category-chart-swatch--high"></div>

                    Maior gargalo

                </div>

            </div>

        </div>

    );
}
