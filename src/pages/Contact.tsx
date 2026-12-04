import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, Clock } from 'lucide-react';

export default function Contact() {
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'NowFlow | Contato e Suporte';
        window.scrollTo(0, 0);
    }, []);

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
                            Fale Conosco
                        </div>
                        <h1 className="nf-public-title nf-public-title--large">
                            Estamos Aqui para <span className="nf-public-accent">Ajudar</span>
                        </h1>
                        <p className="nf-public-lead">
                            Precisa de ajuda ou quer saber como o NowFlow pode escalar sua operação específica? Nossa equipe de especialistas está pronta para atender você.
                        </p>
                    </motion.div>
                </div>

                <div className="nf-contact-grid">
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.5, delay: 0.2 }}
                        className="nf-contact-card"
                    >
                        <div className="nf-public-icon-tile">
                            <Mail size={24} className="nf-public-accent" />
                        </div>
                        <h3 className="nf-contact-card-title">Canais de Atendimento</h3>
                        <ul className="nf-contact-list">
                            <li>
                                <span className="nf-contact-label">Suporte Técnico</span>
                                <a href="mailto:nowflow@nowflow.com.br" className="nf-public-link">nowflow@nowflow.com.br</a>
                                <span className="nf-contact-note">(Atendimento humanizado em português)</span>
                            </li>
                            <li className="nf-contact-list-item--divided">
                                <span className="nf-contact-label">Parcerias e Vendas</span>
                                <a href="mailto:comercial@nowflow.com.br" className="nf-public-link">comercial@nowflow.com.br</a>
                            </li>
                        </ul>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.5, delay: 0.4 }}
                        className="nf-contact-card"
                    >
                        <div className="nf-public-icon-tile">
                            <Clock size={24} className="nf-public-accent" />
                        </div>
                        <h3 className="nf-contact-card-title">Horário de Atendimento</h3>
                        <p className="nf-contact-hours-copy">
                            Nossa equipe está disponível para garantir que sua operação nunca pare.
                        </p>
                        <div className="nf-contact-status">
                            <span></span>
                            Segunda a Sexta, das 09h às 18h
                        </div>
                    </motion.div>
                </div>
            </main>
        </div>
    );
}
