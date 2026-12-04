import { Plus } from 'lucide-react';

export function MockupKanban() {
    return (
        <div className="nf-mockup-board">
            {/* Header Simulado */}
            <div className="nf-mockup-board-header">
                <div className="nf-mockup-board-project">
                    <div className="nf-mockup-board-mark">W</div>
                    <div>
                        <div className="nf-mockup-board-project-title">Website Institucional</div>
                        <div className="nf-mockup-board-project-subtitle">MktNow - Sede • Sprint 24</div>
                    </div>
                </div>
                <div className="nf-mockup-board-people">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="nf-mockup-board-avatar">
                            {['JD', 'AN', 'MP'][i - 1]}
                        </div>
                    ))}
                    <div className="nf-mockup-board-avatar nf-mockup-board-avatar--more">+2</div>
                </div>
            </div>

            {/* Board Columns */}
            <div className="nf-mockup-board-columns">
                {/* Column 1: A Fazer */}
                <div className="nf-mockup-board-column">
                    <div className="nf-mockup-board-column-heading">
                        <span className="nf-mockup-board-column-title">A Fazer</span>
                        <div className="nf-mockup-board-add">
                            <Plus size={14} />
                        </div>
                    </div>
                    {/* Card 1 */}
                    <div className="nf-mockup-board-card">
                        <div className="nf-mockup-board-card-top">
                            <span className="nf-mockup-board-tag nf-mockup-board-tag--design">Design</span>
                        </div>
                        <p className="nf-mockup-board-card-title">Definir paleta de cores 2026</p>
                        <div className="nf-mockup-board-card-people">
                            <div className="nf-mockup-board-assignee">AN</div>
                        </div>
                    </div>
                    {/* Card 2 */}
                    <div className="nf-mockup-board-card">
                        <div className="nf-mockup-board-card-top">
                            <span className="nf-mockup-board-tag nf-mockup-board-tag--copy">Copy</span>
                        </div>
                        <p className="nf-mockup-board-card-title">Escrever textos da Home</p>
                        <div className="nf-mockup-board-card-people">
                            <div className="nf-mockup-board-assignee">MP</div>
                        </div>
                    </div>
                </div>

                {/* Column 2: Em Andamento */}
                <div className="nf-mockup-board-column">
                    <div className="nf-mockup-board-column-heading">
                        <span className="nf-mockup-board-column-title nf-mockup-board-column-title--active">Em Andamento</span>
                        <div className="nf-mockup-board-add">
                            <Plus size={14} />
                        </div>
                    </div>
                    {/* Active Card */}
                    <div className="nf-mockup-board-card nf-mockup-board-card--active">
                        <div className="nf-mockup-board-card-top">
                            <span className="nf-mockup-board-tag nf-mockup-board-tag--dev">Dev</span>
                            <div className="nf-mockup-board-tracking">
                                <span className="nf-mockup-board-tracking-dot"></span>
                                <span>Rastreando</span>
                            </div>
                        </div>
                        <p className="nf-mockup-board-card-title nf-mockup-board-card-title--strong">Implementar Autenticação OAuth</p>
                        <div className="nf-mockup-board-card-footer">
                            <div className="nf-mockup-board-card-people">
                                <div className="nf-mockup-board-assignee">ND</div>
                            </div>
                            <span className="nf-mockup-board-time">02:15:42</span>
                        </div>
                    </div>
                    {/* Card 3 */}
                    <div className="nf-mockup-board-card nf-mockup-board-card--muted">
                        <div className="nf-mockup-board-card-top">
                            <span className="nf-mockup-board-tag nf-mockup-board-tag--meeting">Reunião</span>
                        </div>
                        <p className="nf-mockup-board-card-title">Daily Sync com Cliente</p>
                    </div>
                </div>

                {/* Column 3: Concluído */}
                <div className="nf-mockup-board-column">
                    <div className="nf-mockup-board-column-heading">
                        <span className="nf-mockup-board-column-title">Concluído</span>
                        <div className="nf-mockup-board-add">
                            <Plus size={14} />
                        </div>
                    </div>
                    {/* Card 4 */}
                    <div className="nf-mockup-board-card nf-mockup-board-card--done">
                        <p className="nf-mockup-board-card-title nf-mockup-board-card-title--struck">Configurar Banco de Dados</p>
                        <div className="nf-mockup-board-done-row">
                            <span className="nf-mockup-board-done">Feito</span>
                        </div>
                    </div>
                    {/* Card 5 */}
                    <div className="nf-mockup-board-card nf-mockup-board-card--done">
                        <p className="nf-mockup-board-card-title nf-mockup-board-card-title--struck">Setup Inicial do Repo</p>
                        <div className="nf-mockup-board-done-row">
                            <span className="nf-mockup-board-done">Feito</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
