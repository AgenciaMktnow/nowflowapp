import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Lock, Server, Database, ShieldCheck, CheckCircle } from 'lucide-react';

export default function Security() {
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'NowFlow | Segurança de Nível Bancário';
        window.scrollTo(0, 0);
    }, []);

    const layers = [
        {
            title: '1. Proteção de Dados e Criptografia',
            icon: <Lock size={32} className="nf-public-accent" />,
            items: [
                { title: 'Em Trânsito', text: 'Todas as comunicações entre seu navegador e nossos servidores são protegidas por criptografia SSL/TLS (HTTPS) de 256 bits.' },
                { title: 'Em Repouso', text: 'Seus dados e arquivos são armazenados com criptografia AES-256, o padrão ouro de segurança cibernética.' },
                { title: 'Privacidade Radical', text: 'Nenhum colaborador do NowFlow tem acesso aos seus dados de tarefas ou conversas sem a sua autorização expressa via chamado de suporte.' }
            ]
        },
        {
            title: '2. Infraestrutura e Disponibilidade (Tier 4)',
            icon: <Server size={32} className="nf-public-accent" />,
            items: [
                { title: 'Datacenters Globais', text: 'Utilizamos infraestrutura de ponta com certificações ISO 27001, garantindo conformidade com os mais altos padrões de segurança internacional.' },
                { title: 'Redundância Geográfica', text: 'Seus dados são replicados em tempo real em múltiplos datacenters para garantir que, mesmo em casos de desastres naturais em uma região, sua operação nunca pare.' },
                { title: 'Uptime de 99,9%', text: 'Monitoramento 24/7/365 para garantir que o NowFlow esteja sempre disponível quando você precisar.' }
            ]
        },
        {
            title: '3. Backups e Recuperação',
            icon: <Database size={32} className="nf-public-accent" />,
            items: [
                { title: 'Backups Diários', text: 'Realizamos cópias de segurança automáticas de toda a sua conta a cada 24 horas.' },
                { title: 'Recuperação de Desastres', text: 'Protocolos de restauração rápida que garantem a integridade do seu histórico de produtividade contra qualquer falha técnica.' }
            ]
        },
        {
            title: '4. Conformidade (LGPD)',
            icon: <ShieldCheck size={32} className="nf-public-accent" />,
            items: [
                { title: '100% Alinhados', text: 'Estamos 100% alinhados à Lei Geral de Proteção de Dados (LGPD). Você é o único dono dos seus dados; nós somos apenas os custodiantes.' }
            ]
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

            <main className="nf-public-content nf-public-content--extra-wide">
                {/* Hero */}
                <div className="nf-public-hero nf-public-hero--spacious">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <div className="nf-public-eyebrow">
                            <ShieldCheck size={14} />
                            Segurança
                        </div>
                        <h1 className="nf-public-title nf-public-title--large nf-public-title--tight">
                            Segurança de Nível Bancário: <br />
                            Seu trabalho é criar, <span className="nf-public-accent">o nosso é proteger</span>.
                        </h1>
                        <p className="nf-public-lead nf-public-lead--wide">
                            No NowFlow, entendemos que as tarefas, arquivos e o tempo da sua equipe são o ativo mais precioso da sua empresa. Por isso, construímos uma infraestrutura de segurança multicamadas que segue os mesmos protocolos rigorosos usados por instituições financeiras globais. Você foca no fluxo; nós cuidamos da blindagem.
                        </p>
                    </motion.div>
                </div>

                {/* Layers */}
                <div className="nf-security-layers">
                    {layers.map((layer, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, x: idx % 2 === 0 ? -20 : 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.5, delay: idx * 0.1 }}
                            className="nf-security-card"
                        >
                            {/* Background Glow */}
                            <div className="nf-security-decoration"></div>

                            <div className="nf-security-card-content">
                                <div className="nf-security-icon-wrap">
                                    <div className="nf-public-icon-tile nf-security-icon">
                                        {layer.icon}
                                    </div>
                                </div>
                                <div className="nf-security-copy">
                                    <h3>{layer.title}</h3>
                                    <div className="nf-security-points">
                                        {layer.items.map((item, i) => (
                                            <div key={i} className="nf-security-point">
                                                <CheckCircle className="nf-public-accent nf-security-check" size={20} />
                                                <div>
                                                    <h4>{item.title}</h4>
                                                    <p>{item.text}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* Trust Trigger & CTA */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.6, delay: 0.8 }}
                    className="nf-public-cta nf-security-cta"
                >
                    <div className="nf-public-cta-content">
                        <Lock size={48} className="nf-public-accent nf-security-lock" />
                        <h2>
                            Sua empresa em mãos seguras.
                        </h2>
                        <p>
                            Sabemos que a confiança não se pede, se conquista. Por isso, investimos continuamente em auditorias e atualizações de segurança para que o NowFlow seja sempre o porto seguro da sua operação.
                        </p>
                        <button
                            onClick={() => navigate('/signup')}
                            className="nf-public-cta-button nf-security-cta-button"
                        >
                            <ShieldCheck size={20} />
                            Começar meu teste grátis e seguro
                        </button>
                        <p className="nf-public-cta-note">
                            Sem cartão de crédito. Sua privacidade é nossa prioridade.
                        </p>
                    </div>
                </motion.div>
            </main>
        </div>
    );
}
