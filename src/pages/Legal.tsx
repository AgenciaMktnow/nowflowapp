import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Shield, Lock, FileText } from 'lucide-react';

export default function Legal() {
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'NowFlow | Termos e Privacidade';
        window.scrollTo(0, 0);
    }, []);

    const sections = [
        {
            title: 'Política de Dados',
            icon: <Shield size={24} className="nf-public-accent" />,
            content: 'Seus dados de tarefas, conversas e tempo pertencem a você. O NowFlow não comercializa informações de usuários com terceiros.'
        },
        {
            title: 'Assinatura e Cancelamento',
            icon: <FileText size={24} className="nf-public-accent" />,
            content: 'O serviço é prestado no modelo SaaS, sem fidelidade obrigatória, permitindo o cancelamento a qualquer momento sem taxas ocultas.'
        },
        {
            title: 'Privacidade e Segurança',
            icon: <Lock size={24} className="nf-public-accent" />,
            content: 'Coletamos apenas informações essenciais para a autenticação da conta e processamento de faturamento seguro.'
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

            <main className="nf-public-content nf-public-content--narrow">
                <div className="nf-public-hero">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <div className="nf-public-eyebrow">
                            Jurídico
                        </div>
                        <h1 className="nf-public-title nf-public-title--medium">
                            Termos de Uso e <br /><span className="nf-public-accent">Privacidade</span>
                        </h1>
                        <p className="nf-public-lead">Resumo Legal: Proteção e Transparência (LGPD)</p>
                    </motion.div>
                </div>

                <div className="nf-legal-sections">
                    {sections.map((section, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5, delay: idx * 0.1 }}
                            className="nf-legal-card"
                        >
                            <div className="nf-legal-card-content">
                                <div className="nf-public-icon-tile nf-legal-icon">
                                    {section.icon}
                                </div>
                                <div>
                                    <h3 className="nf-legal-card-title">{section.title}</h3>
                                    <p className="nf-legal-card-copy">
                                        {section.content}
                                    </p>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </main>
        </div>
    );
}
