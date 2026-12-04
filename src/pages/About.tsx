import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Target, Shield, Zap, Heart } from 'lucide-react';

export default function About() {
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'NowFlow | Sobre Nós';
        window.scrollTo(0, 0);
    }, []);

    const pillars = [
        {
            title: 'Design Centrado na Execução',
            description: 'Se a equipe não gosta de usar, o dado não é real. O NowFlow é desenhado para ser tão fluido quanto um chat.',
            icon: <Heart size={24} className="nf-public-accent" />
        },
        {
            title: 'Governança de Tempo Nativa',
            description: 'Fomos os primeiros a integrar a pausa inteligente programada, protegendo a lucratividade e o foco da sua operação sem esforço manual.',
            icon: <Shield size={24} className="nf-public-accent" />
        },
        {
            title: 'Transparência Radical',
            description: 'Acreditamos que dados claros geram equipes confiantes. Eliminamos o jogo de adivinhação sobre "quem está fazendo o quê".',
            icon: <Target size={24} className="nf-public-accent" />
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
                {/* Hero Section */}
                <div className="nf-public-hero nf-public-hero--spacious">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <div className="nf-public-eyebrow">
                            Sobre Nós
                        </div>
                        <h1 className="nf-public-title nf-public-title--medium">
                            Não somos apenas mais um software de gestão. <br />
                            Somos o novo padrão de <span className="nf-public-accent">sincronia operacional</span>.
                        </h1>
                    </motion.div>
                </div>

                {/* History & Pain */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.2 }}
                    className="nf-about-prose"
                >
                    <h2 className="nf-public-section-title">
                        <span></span>
                        A História e a Dor
                    </h2>
                    <p>
                        O NowFlow não nasceu em uma sala de reuniões corporativa, mas no campo de batalha das agências e empresas de tecnologia de alta performance.
                    </p>
                    <p>
                        Vimos de perto o "custo invisível do caos": gestores brilhantes consumidos por planilhas infinitas e equipes talentosas sufocadas por ferramentas pesadas que pareciam mais um obstáculo do que um suporte. Percebemos que o mercado estava saturado de "softwares de prateleira" que prometiam organização, mas entregavam burocracia.
                    </p>
                </motion.div>

                {/* Epiphany */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="nf-about-story-card"
                >
                    <h2 className="nf-public-section-title nf-public-section-title--spaced">
                        <Zap className="nf-public-accent" />
                        A Epifania (A Virada de Chave)
                    </h2>
                    <div className="nf-about-story-copy">
                        <p>
                            Entendemos que a verdadeira produtividade não vem de "gerir tarefas", mas de <strong>sincronizar energia</strong>.
                        </p>
                        <p>
                            Decidimos criar o que nós mesmos precisávamos: uma plataforma onde a execução e o tempo fluem juntos, de forma intuitiva. Onde o dono da empresa tem a segurança dos dados e o colaborador tem a liberdade de focar no que faz de melhor.
                        </p>
                    </div>
                </motion.div>

                {/* Pillars */}
                <div className="nf-about-pillars-section">
                    <h2 className="nf-public-subheading">Nossos Pilares</h2>
                    <div className="nf-about-pillars-grid">
                        {pillars.map((pillar, idx) => (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.5, delay: 0.6 + idx * 0.1 }}
                                className="nf-about-pillar-card"
                            >
                                <div className="nf-public-icon-tile nf-about-pillar-icon">
                                    {pillar.icon}
                                </div>
                                <h3>{pillar.title}</h3>
                                <p>
                                    {pillar.description}
                                </p>
                            </motion.div>
                        ))}
                    </div>
                </div>

                {/* Final CTA */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.6, delay: 0.8 }}
                    className="nf-public-cta nf-about-cta"
                >
                    <div className="nf-public-cta-content">
                        <h2>
                            Junte-se à nova era da gestão.
                        </h2>
                        <p>
                            Hoje, o NowFlow é o braço direito de centenas de gestores que decidiram parar de gerir o caos para começar a fluir em sincronia. Estamos prontos para ser o motor da sua próxima grande entrega.
                        </p>
                        <button
                            onClick={() => navigate('/signup')}
                            className="nf-public-cta-button"
                        >
                            Criar minha conta e começar o teste de 14 dias
                        </button>
                        <p className="nf-public-cta-note">
                            Sem cartão de crédito. Sem letras miúdas. Apenas resultados.
                        </p>
                    </div>
                </motion.div>
            </main>
        </div>
    );
}
