import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Zap, Brain, Presentation } from 'lucide-react';

export default function Roadmap() {
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'NowFlow | Roadmap de Inovação';
        window.scrollTo(0, 0);
    }, []);

    const roadmapItems = [
        {
            quarter: 'Q1 2026',
            title: 'Integração de Ecossistemas',
            description: 'Integração nativa com ecossistemas Google Workspace e Slack.',
            icon: <Zap size={24} className="nf-public-accent" />
        },
        {
            quarter: 'Q2 2026',
            title: 'Inteligência Artificial',
            description: 'Módulo de Inteligência Artificial para estimativa automática de prazos baseada no histórico da equipe.',
            icon: <Brain size={24} className="nf-public-accent" />
        },
        {
            quarter: 'Q3 2026',
            title: 'Dashboards Customizáveis',
            description: 'Dashboards customizáveis para exportação direta em apresentações de performance.',
            icon: <Presentation size={24} className="nf-public-accent" />
        }
    ];

    return (
        <div className="nf-public-page">
            <nav className="nf-public-nav">
                <div className="nf-public-nav-container">
                    <div className="nf-public-nav-row">
                        <button onClick={() => navigate('/')} className="nf-public-brand-button">
                            <img src="/Logo-nowflow-banco.png" alt="NowFlow Logo" className="nf-public-logo" />
                        </button>
                        <button
                            onClick={() => navigate('/')}
                            className="nf-public-back-link"
                        >
                            <ArrowLeft size={16} /> Voltar para Home
                        </button>
                    </div>
                </div>
            </nav>

            <main className="nf-public-content nf-public-content--wide">
                <div className="nf-public-hero">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <div className="nf-public-eyebrow">
                            Roadmap
                        </div>
                        <h1 className="nf-public-title nf-public-title--large">
                            O Futuro da <span className="nf-public-accent">Produtividade</span>
                        </h1>
                        <p className="nf-public-lead">
                            Trabalhamos em um ciclo de inovação contínua para manter o NowFlow como o sistema de execução mais ágil do mercado. Confira o que estamos construindo.
                        </p>
                    </motion.div>
                </div>

                <div className="nf-roadmap">
                    {/* Linha Vertical Conectora */}
                    <div className="nf-roadmap-rail"></div>

                    <div className="nf-roadmap-items">
                        {roadmapItems.map((item, idx) => (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.5, delay: idx * 0.2 }}
                                className="nf-roadmap-item"
                            >
                                {/* Ponto na Linha */}
                                <div className="nf-roadmap-marker"></div>

                                <div className="nf-roadmap-card">
                                    <div className="nf-roadmap-card-content">
                                        <div className="nf-public-icon-tile nf-roadmap-icon">
                                            {item.icon}
                                        </div>
                                        <div>
                                            <div className="nf-roadmap-quarter">{item.quarter}</div>
                                            <h3 className="nf-roadmap-title">{item.title}</h3>
                                            <p className="nf-roadmap-copy">
                                                {item.description}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>

                <div className="nf-roadmap-future">
                    <h2 className="nf-public-subheading">
                        O Futuro da Inteligência <span className="nf-public-accent">NowFlow</span>
                    </h2>
                    <div className="nf-roadmap-future-grid">
                        <div className="nf-roadmap-future-card">
                            <div className="nf-roadmap-quarter">Q3 2026</div>
                            <h3>Dashboards de Tendência</h3>
                            <p>
                                Análise preditiva de gargalos e projeção de entregas baseada em IA de alta performance.
                            </p>
                        </div>
                        <div className="nf-roadmap-future-card">
                            <div className="nf-roadmap-quarter">Q4 2026</div>
                            <h3>Churn Preditivo</h3>
                            <p>
                                Identificação antecipada de riscos de cancelamento e desengajamento da equipe ou clientes.
                            </p>
                        </div>
                    </div>
                </div>

                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1 }}
                    className="nf-roadmap-note"
                >
                    <p>
                        "Foco: Visão e Inovação contínua."
                    </p>
                </motion.div>
            </main>
        </div>
    );
}
