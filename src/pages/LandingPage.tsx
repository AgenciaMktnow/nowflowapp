import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
    ArrowRight,
    Check,
    Layout,
    TrendingUp,
    Database,
    Menu,
    X,
    Clock,
    AlertTriangle,
    ChevronDown,
    Moon,
    Sun
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { MockupDashboard } from '../components/landing/mockups/MockupDashboard';
import { MockupKanban } from '../components/landing/mockups/MockupKanban';
import { MockupTaskChat } from '../components/landing/mockups/MockupTaskChat';
import { MockupTimer } from '../components/landing/mockups/MockupTimer';

const Navbar = () => {
    const navigate = useNavigate();
    const { isDark, toggleTheme } = useTheme();
    const themeToggleLabel = `Alternar para tema ${isDark ? 'claro' : 'escuro'}`;
    const [scrolled, setScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [scrollProgress, setScrollProgress] = useState(0);

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 20);

            // Calculate progress
            const totalScroll = document.documentElement.scrollTop;
            const windowHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            setScrollProgress(windowHeight > 0 ? Math.min(1, Math.max(0, totalScroll / windowHeight)) : 0);
        };

        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    return (
        <nav className={`nf-landing-nav ${scrolled ? 'is-scrolled' : ''}`} aria-label="Navegação principal">
            {/* Reading Progress Bar */}
            <div className="nf-landing-progress" style={{ width: `${scrollProgress * 100}%` }} />

            <div className="nf-landing-nav-container">
                <div className="nf-landing-nav-row">
                    <button aria-label="Voltar ao início" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="nf-landing-logo-button">
                        <img src="/Logo-nowflow-banco.png" alt="NowFlow Logo" />
                    </button>

                    <div className="nf-landing-desktop-nav">
                        <button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}>Funcionalidades</button>
                        <button onClick={() => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' })}>Preços</button>
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="nf-landing-theme-toggle"
                            aria-label={themeToggleLabel}
                            title={themeToggleLabel}
                        >
                            {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
                        </button>
                        <button
                            onClick={() => navigate('/login')}
                            className="nf-landing-login-link"
                        >
                            Login
                        </button>
                        <button
                            onClick={() => navigate('/signup')}
                            className="nf-landing-nav-cta"
                        >
                            Começar Agora
                        </button>
                    </div>

                    <div className="nf-landing-mobile-toggle-wrap">
                        <button aria-label={mobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'} aria-expanded={mobileMenuOpen} aria-controls="nf-landing-mobile-menu" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="nf-landing-mobile-toggle">
                            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile Menu */}
            <div id="nf-landing-mobile-menu" className="nf-landing-mobile-menu" hidden={!mobileMenuOpen}>
                    <button onClick={() => { document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); setMobileMenuOpen(false); }}>Funcionalidades</button>
                    <button onClick={() => { document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }); setMobileMenuOpen(false); }}>Preços</button>
                    <button type="button" onClick={toggleTheme} className="nf-landing-mobile-theme-toggle">
                        {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
                        {themeToggleLabel}
                    </button>
                    <button onClick={() => navigate('/login')} className="is-login">Login</button>
                    <button onClick={() => navigate('/signup')} className="is-cta">
                        Começar Agora
                    </button>
            </div>
        </nav>
    );
};

// Helper Components for Animations
const Typewriter = ({ words }: { words: string[] }) => {
    const prefersReducedMotion = useReducedMotion();
    const [index, setIndex] = useState(0);
    const [subIndex, setSubIndex] = useState(0);
    const [reverse, setReverse] = useState(false);
    const [blink, setBlink] = useState(true);

    // Blinking cursor
    useEffect(() => {
        if (prefersReducedMotion) return;
        const timeout = setTimeout(() => setBlink(!blink), 500);
        return () => clearTimeout(timeout);
    }, [blink, prefersReducedMotion]);

    // Typing logic
    useEffect(() => {
        if (prefersReducedMotion) return;
        if (subIndex === words[index].length + 1 && !reverse) {
            const timeout = setTimeout(() => setReverse(true), 1500);
            return () => clearTimeout(timeout);
        }

        if (subIndex === 0 && reverse) {
            setReverse(false);
            setIndex((prev) => (prev + 1) % words.length);
            return;
        }

        const timeout = setTimeout(() => {
            setSubIndex((prev) => prev + (reverse ? -1 : 1));
        }, reverse ? 75 : subIndex === words[index].length ? 1000 : 150);

        return () => clearTimeout(timeout);
    }, [subIndex, index, reverse, words, prefersReducedMotion]);

    if (prefersReducedMotion) {
        return <span className="nf-landing-typewriter">sem burocracia.</span>;
    }

    return (
        <span className="nf-landing-typewriter">
            <span className="nf-landing-typewriter-text">{words[index].substring(0, subIndex)}.</span>
            <span className={`nf-landing-typewriter-cursor ${blink ? 'is-visible' : ''}`}>|</span>
        </span>
    );
};

const FadeInScroll = ({ children, delay = 0 }: { children: React.ReactNode, delay?: number }) => {
    const [isVisible, setIsVisible] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.1 }
        );

        if (ref.current) {
            observer.observe(ref.current);
        }

        return () => observer.disconnect();
    }, []);

    return (
        <div
            ref={ref}
            className={`nf-landing-reveal ${isVisible ? 'is-visible' : ''}`}
            style={{ transitionDelay: `${delay}ms` }}
        >
            {children}
        </div>
    );
};

const Hero = () => {
    const navigate = useNavigate();
    return (
        <section className="nf-landing-hero">
            {/* Background Effects */}
            <div className="nf-landing-hero-glow" />

            <div className="nf-landing-hero-content">
                <div className="nf-landing-hero-badge">
                    <span className="nf-landing-hero-indicator" />
                    <span>Novo: Gestão de Produtividade 2.0</span>
                </div>

                <h1 className="nf-landing-hero-title">
                    Finalmente, um sistema de gestão que sua equipe realmente vai usar.
                </h1>

                <div className="nf-landing-hero-subtitle" aria-label="Pare de gerir o caos. Comece a fluir sem burocracia.">
                    Pare de gerir o caos. Comece a fluir <span aria-hidden="true"><Typewriter words={['sem burocracia', 'sem atrasos', 'sem complicações']} /></span>
                </div>

                <p className="nf-landing-hero-description">
                    Chega de softwares pesados e processos lentos. O NowFlow foi desenhado para quem precisa de agilidade, com Time Tracking nativo e interface ultra-rápida.
                </p>

                <div className="nf-landing-hero-actions" style={{ animationDelay: '0.1s' }}>
                    <button
                        onClick={() => navigate('/signup')}
                        className="nf-landing-primary-cta"
                    >
                        Começar Grátis
                        <ArrowRight className="nf-landing-cta-arrow" />
                    </button>

                </div>

                {/* Dashboard Screenshot Mockup */}
                <div className="nf-landing-hero-mockup">
                    <MockupDashboard />
                </div>
            </div>

        </section>
    );
};

const PainPoints = () => {
    const pains = [
        {
            icon: <Clock className="nf-landing-pain-icon nf-landing-pain-icon--red" />,
            title: "O 'jogo de adivinhação' do tempo",
            desc: "Sem rastreamento real, você nunca sabe se um projeto deu lucro ou se sua equipe está sobrecarregada. Pare de estimar e comece a medir."
        },
        {
            icon: <AlertTriangle className="nf-landing-pain-icon nf-landing-pain-icon--yellow" />,
            title: "A morte por mil notificações",
            desc: "Briefings no WhatsApp, arquivos no Email e feedback em comentários perdidos. O NowFlow enterra a dispersão de informações."
        },
        {
            icon: <TrendingUp className="nf-landing-pain-icon nf-landing-pain-icon--orange" />,
            title: "O efeito gargalo",
            desc: "Quando ninguém sabe quem faz o quê, o trabalho trava. Visualize fluxos de ponta a ponta e elimine a confusão de uma vez por todas."
        }
    ];

    return (
        <section className="nf-landing-pains">
            <div className="nf-landing-container">
                <div className="nf-landing-section-heading">
                    <h2>O custo invisível do caos operacional.</h2>
                    <p>
                        Sistemas fragmentados não apenas atrasam entregas; eles esgotam sua equipe e corroem sua margem de lucro.
                    </p>
                </div>

                <div className="nf-landing-pain-grid">
                    {pains.map((pain, idx) => (
                        <FadeInScroll key={idx} delay={idx * 200}>
                            <div className="nf-landing-pain-card">
                                <div className="nf-landing-pain-card-icon">
                                    {pain.icon}
                                </div>
                                <h3>{pain.title}</h3>
                                <p>
                                    {pain.desc}
                                </p>
                            </div>
                        </FadeInScroll>
                    ))}
                </div>
            </div>
        </section>
    );
};

const Features = () => {
    // Independent hover states for each section to avoid cross-talk
    const [hoverKanban, setHoverKanban] = useState<number | null>(null);
    const [hoverChat, setHoverChat] = useState<number | null>(null);
    const [hoverTimer, setHoverTimer] = useState<number | null>(null);

    return (
        <section id="features" className="nf-landing-features">
            {/* Glows */}
            <div className="nf-landing-features-glow" />

            <div className="nf-landing-container nf-landing-feature-list">
                {/* Feature 1: Kanban */}
                <div className="nf-landing-feature-row">
                    <div className="nf-landing-feature-copy">
                        <div className="nf-landing-feature-badge nf-landing-feature-badge--green">
                            <Layout size={14} />
                            <span>Visão Total</span>
                        </div>
                        <h2 className="nf-landing-feature-title">
                            Sua operação em <br /><span className="nf-landing-feature-highlight--green">um único olhar</span>.
                        </h2>
                        <p className="nf-landing-feature-description">
                            Substitua as planilhas estáticas por um fluxo vivo. Saiba o status de cada entrega sem precisar perguntar para ninguém.
                        </p>
                        <ul className="nf-landing-feature-points nf-landing-feature-points--green">
                            {['Workflows Personalizáveis', 'Drag & Drop Fluido', 'Tags e Prioridades Claras'].map((item, i) => (
                                <li
                                    key={i}
                                    role="button"
                                    tabIndex={0}
                                    aria-pressed={hoverKanban === i}
                                    onMouseEnter={() => setHoverKanban(i)}
                                    onMouseLeave={() => setHoverKanban(null)}
                                    onClick={() => setHoverKanban(hoverKanban === i ? null : i)}
                                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setHoverKanban(hoverKanban === i ? null : i); } }}
                                    className={`nf-landing-feature-point ${hoverKanban === i ? 'is-active' : ''}`}
                                >
                                    <div className={`nf-landing-feature-check ${hoverKanban === i ? 'is-active' : ''}`}>
                                        <Check size={16} strokeWidth={3} />
                                    </div>
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="nf-landing-feature-visual">
                        <div className={`nf-landing-feature-mockup ${hoverKanban !== null ? 'is-emphasized' : ''}`}>
                            <MockupKanban />
                        </div>
                    </div>
                </div>

                {/* Feature 2: Project Context */}
                <div className="nf-landing-feature-row nf-landing-feature-row--reverse">
                    <div className="nf-landing-feature-copy">
                        <div className="nf-landing-feature-badge nf-landing-feature-badge--purple">
                            <Database size={14} />
                            <span>Centralização</span>
                        </div>
                        <h2 className="nf-landing-feature-title">
                            O fim da dispersão <br /> <span className="nf-landing-feature-highlight--purple">de informações</span>.
                        </h2>
                        <p className="nf-landing-feature-description">
                            Briefings, arquivos e histórico de decisões no mesmo lugar. Recupere as horas perdidas procurando arquivos em conversas antigas.
                        </p>
                        <ul className="nf-landing-feature-points nf-landing-feature-points--purple">
                            {['Chat por Tarefa', 'Upload de Arquivos Integrado', 'Histórico de Atividades'].map((item, i) => (
                                <li
                                    key={i}
                                    role="button"
                                    tabIndex={0}
                                    aria-pressed={hoverChat === i}
                                    onMouseEnter={() => setHoverChat(i)}
                                    onMouseLeave={() => setHoverChat(null)}
                                    onClick={() => setHoverChat(hoverChat === i ? null : i)}
                                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setHoverChat(hoverChat === i ? null : i); } }}
                                    className={`nf-landing-feature-point ${hoverChat === i ? 'is-active' : ''}`}
                                >
                                    <div className={`nf-landing-feature-check ${hoverChat === i ? 'is-active' : ''}`}>
                                        <Check size={16} strokeWidth={3} />
                                    </div>
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="nf-landing-feature-visual">
                        <div className={`nf-landing-feature-mockup ${hoverChat !== null ? 'is-emphasized' : ''}`}>
                            <MockupTaskChat />
                        </div>
                    </div>
                </div>

                {/* Feature 3: Time Tracking */}
                <div className="nf-landing-feature-row">
                    <div className="nf-landing-feature-copy">
                        <div className="nf-landing-feature-badge nf-landing-feature-badge--cyan">
                            <Clock size={14} />
                            <span>FOCO TOTAL</span>
                        </div>
                        <h2 className="nf-landing-feature-title">
                            Transforme horas perdidas em <br /><span className="nf-landing-feature-highlight--cyan">resultados reais</span>.
                        </h2>
                        <p className="nf-landing-feature-description">
                            O único rastreador que sua equipe realmente vai usar. Entenda onde a energia do seu time está sendo investida e proteja o tempo das entregas que movem o ponteiro.
                        </p>
                        <ul className="nf-landing-feature-points nf-landing-feature-points--cyan">
                            {['Play/Pause intuitivo no Timer', 'Ajuste e Registro de Atividades', 'Visão de Esforço por Projeto'].map((item, i) => (
                                <li
                                    key={i}
                                    role="button"
                                    tabIndex={0}
                                    aria-pressed={hoverTimer === i}
                                    onMouseEnter={() => setHoverTimer(i)}
                                    onMouseLeave={() => setHoverTimer(null)}
                                    onClick={() => setHoverTimer(hoverTimer === i ? null : i)}
                                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setHoverTimer(hoverTimer === i ? null : i); } }}
                                    className={`nf-landing-feature-point ${hoverTimer === i ? 'is-active' : ''}`}
                                >
                                    <div className={`nf-landing-feature-check ${hoverTimer === i ? 'is-active' : ''}`}>
                                        <Check size={16} strokeWidth={3} />
                                    </div>
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="nf-landing-feature-visual">
                        <div className={`nf-landing-timer-frame ${hoverTimer !== null ? 'is-emphasized' : ''}`}>
                            {/* Background Decor */}
                            <div className="nf-landing-noise" />
                            <MockupTimer />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};


const TestimonialsCarousel = () => {
    const testimonials = [
        { text: "Gente, o NowFlow salvou meu dia. Finalmente parei de caçar briefing no grupo da empresa!", author: "Ana", role: "Gerente de Projetos" },
        { text: "O Time Tracking aqui mudou o jogo. Descobrimos que estávamos perdendo 15h por semana em reuniões inúteis.", author: "Carlos", role: "CEO de Agência" },
        { text: "Dá até um alívio abrir o Kanban e ver tudo limpo. O caos do WhatsApp acabou por aqui.", author: "Mariana", role: "Head de Operações" },
        { text: "O cliente perguntou do projeto e eu respondi em 10 segundos. O histórico na tarefa é vida!", author: "Pedro", role: "Atendimento" },
        { text: "Pela primeira vez em meses, minha equipe entregou tudo no prazo. Sincronia total.", author: "Fernanda", role: "Diretora de Criação" },
        { text: "O custo desse software se pagou no primeiro mês só com o tempo que a gente parou de perder.", author: "Ricardo", role: "Consultor Financeiro" },
        { text: "A integração do chat dentro da tarefa eliminou 80% dos meus e-mails internos. Sensacional.", author: "Juliana", role: "Coordenadora de RH" },
        { text: "Minha consultoria agora tem métrica real. Sei exatamente quanto tempo cada cliente consome.", author: "Lucas", role: "Consultor de TI" },
        { text: "Interface dark muito limpa. O time de TI viciou no Play/Pause do timer.", author: "Roberto", role: "Tech Lead" },
        { text: "NowFlow é o que o Trello deveria ter sido. Simples, mas com o controle que o gestor precisa.", author: "Camila", role: "Product Owner" }
    ];

    return (
        <section className="nf-landing-testimonials" aria-labelledby="nf-landing-testimonials-title">
            <div className="nf-landing-testimonials-heading">
                <h2 id="nf-landing-testimonials-title">O mercado está falando.</h2>
                <p>Deslize ou use as setas para ver o que dizem sobre nós.</p>
            </div>

            <div className="nf-landing-testimonials-viewport" role="region" aria-label="Depoimentos de clientes" tabIndex={0}>
                {/* Scroll Container */}
                <div className="nf-landing-testimonial-track">
                    {testimonials.map((t, i) => (
                        <div key={i} className="nf-landing-testimonial-item">
                            <div className="nf-landing-testimonial-card">
                                <p className="nf-landing-testimonial-quote">"{t.text}"</p>
                                <div className="nf-landing-testimonial-author">
                                    <div className="nf-landing-testimonial-avatar">
                                        {t.author.charAt(0)}
                                    </div>
                                    <div>
                                        <div className="nf-landing-testimonial-name">{t.author}</div>
                                        <div className="nf-landing-testimonial-role">{t.role}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

        </section>
    );
};

const Pricing = () => {
    const navigate = useNavigate();
    const [isAnnual, setIsAnnual] = useState(false);

    return (
        <section id="pricing" className="nf-landing-pricing" aria-label="Planos e Preços">
            <div className="nf-landing-container">
                <div className="nf-landing-pricing-heading">
                    <h2>Simples e Transparente.</h2>
                    <p>Escolha o plano ideal para escalar sua operação.</p>

                    {/* Faturamento Toggle */}
                <div className="nf-landing-pricing-toggle-row">
                        <span className={`nf-landing-pricing-period ${!isAnnual ? 'is-selected' : ''}`}>Mensal</span>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isAnnual}
                            aria-label="Faturamento anual"
                            onClick={() => setIsAnnual(!isAnnual)}
                            className="nf-landing-pricing-toggle"
                        >
                            <motion.div
                                animate={{ x: isAnnual ? 28 : 0 }}
                                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                className="nf-landing-pricing-toggle-knob"
                            />
                        </button>
                        <div className="nf-landing-pricing-annual-label">
                            <span className={`nf-landing-pricing-period ${isAnnual ? 'is-selected' : ''}`}>Anual</span>
                            <span className="nf-landing-pricing-savings">
                                Economize até 25%
                            </span>
                        </div>
                    </div>
                </div>

                <div className="nf-landing-pricing-grid">
                    {/* Free */}
                    <div className="nf-landing-pricing-card nf-landing-pricing-card--secondary">
                        <div className="nf-landing-pricing-card-intro">
                            <h3 className="nf-landing-pricing-card-title">Free</h3>
                            <p className="nf-landing-pricing-card-description">Para micro-equipes iniciarem o fluxo.</p>
                        </div>
                        <div className="nf-landing-pricing-card-price nf-landing-pricing-card-price--free">
                            <span className="nf-landing-pricing-amount">R$ 0</span>
                        </div>
                        <ul className="nf-landing-pricing-feature-list nf-landing-pricing-feature-list--free">
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Kanban Ilimitado</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Time Tracking Manual</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Até 3 Usuários</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> 500MB de Storage</li>
                        </ul>
                        <button onClick={() => navigate('/signup')} className="nf-landing-pricing-button nf-landing-pricing-button--outline">
                            Começar teste grátis
                        </button>
                        <p className="nf-landing-pricing-footnote">Sem fidelidade. Teste grátis por 14 dias sem cartão.</p>
                    </div>

                    {/* Pro (Highlighted) */}
                    <div className="nf-landing-pricing-card nf-landing-pricing-card--featured">
                        <div className="nf-landing-pricing-card-badge">
                            ESCOLHA ESTRATÉGICA
                        </div>
                        <div className="nf-landing-pricing-card-intro">
                            <h3 className="nf-landing-pricing-card-title">Pro</h3>
                            <p className="nf-landing-pricing-card-description nf-landing-pricing-card-description--accent">Controle total e inteligência.</p>
                        </div>
                        <div className="nf-landing-pricing-card-price">
                            <div className="nf-landing-pricing-amount-row">
                                <span className="nf-landing-pricing-currency">R$</span>
                                <AnimatePresence mode="wait">
                                    <motion.span
                                        key={isAnnual ? 'annual' : 'monthly'}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -10 }}
                                        className="nf-landing-pricing-amount"
                                    >
                                        {isAnnual ? '24,90' : '29,90'}
                                    </motion.span>
                                </AnimatePresence>
                                <span className="nf-landing-pricing-per-user">/usuário</span>
                            </div>
                            <div className="nf-landing-pricing-minimum">
                                <p className="nf-landing-pricing-minimum-copy">Mínimo 10 usuários (R$ {isAnnual ? '2.988,00' : '299,00'}/{isAnnual ? 'ano' : 'mês'})</p>
                                {isAnnual && (
                                    <span className="nf-landing-pricing-equivalent">Equivalente a R$ 249,00/mês</span>
                                )}
                            </div>
                        </div>
                        <ul className="nf-landing-pricing-feature-list">
                            <li className="nf-landing-pricing-feature nf-landing-pricing-feature--featured"><Check size={16} className="nf-landing-pricing-check" /> Tudo do Starter +</li>
                            <li className="nf-landing-pricing-feature nf-landing-pricing-feature--featured"><Check size={16} className="nf-landing-pricing-check" /> 25GB de Storage</li>
                            <li className="nf-landing-pricing-feature nf-landing-pricing-feature--top nf-landing-pricing-feature--featured"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--top" /> <span><span className="nf-landing-pricing-feature-emphasis">Pausa Inteligente Programada:</span> Configure limites automáticos para eliminar erros de registro e garantir a precisão do custo operacional.</span></li>
                            <li className="nf-landing-pricing-feature nf-landing-pricing-feature--featured"><Check size={16} className="nf-landing-pricing-check" /> <span className="nf-landing-pricing-feature-emphasis">Gestão de Carga Horária</span></li>
                            <li className="nf-landing-pricing-feature nf-landing-pricing-feature--top nf-landing-pricing-feature--featured"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--top" /> <span><span className="nf-landing-pricing-feature-emphasis">Relatórios Semanais de Produtividade:</span> Resumo automático do esforço da equipe enviado para o seu e-mail.</span></li>
                            <li className="nf-landing-pricing-feature nf-landing-pricing-feature--top nf-landing-pricing-feature--featured"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--top" /> <span><span className="nf-landing-pricing-feature-emphasis">Suporte Prioritário e Humanizado:</span> Canal direto com nosso time de sucesso do cliente.</span></li>
                        </ul>
                        <button onClick={() => navigate(`/signup?plan=pro&billing=${isAnnual ? 'annual' : 'monthly'}`)} className="nf-landing-pricing-button nf-landing-pricing-button--primary">
                            Começar teste grátis
                        </button>
                        <p className="nf-landing-pricing-footnote">Sem fidelidade. Teste grátis por 14 dias sem cartão.</p>
                    </div>

                    {/* Starter */}
                    <div className="nf-landing-pricing-card nf-landing-pricing-card--secondary">
                        <div className="nf-landing-pricing-card-intro">
                            <h3 className="nf-landing-pricing-card-title">Starter</h3>
                            <p className="nf-landing-pricing-card-description">Para processos padronizados.</p>
                        </div>
                        <div className="nf-landing-pricing-card-price">
                            <div className="nf-landing-pricing-amount-row">
                                <span className="nf-landing-pricing-currency">R$</span>
                                <AnimatePresence mode="wait">
                                    <motion.span
                                        key={isAnnual ? 'annual' : 'monthly'}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -10 }}
                                        className="nf-landing-pricing-amount"
                                    >
                                        {isAnnual ? '14,90' : '19,90'}
                                    </motion.span>
                                </AnimatePresence>
                                <span className="nf-landing-pricing-per-user">/usuário</span>
                            </div>
                            <div className="nf-landing-pricing-minimum">
                                <p className="nf-landing-pricing-minimum-copy">Mínimo 5 usuários (R$ {isAnnual ? '894,00' : '99,50'}/{isAnnual ? 'ano' : 'mês'})</p>
                                {isAnnual && (
                                    <span className="nf-landing-pricing-equivalent">Equivalente a R$ 74,50/mês</span>
                                )}
                            </div>
                        </div>
                        <ul className="nf-landing-pricing-feature-list">
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Tudo do Free +</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> 5GB de Storage</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Workflows Customizados</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Campos Personalizados</li>
                            <li className="nf-landing-pricing-feature"><Check size={16} className="nf-landing-pricing-check nf-landing-pricing-check--light" /> Relatórios de Tempo</li>
                        </ul>
                        <button onClick={() => navigate(`/signup?plan=starter&billing=${isAnnual ? 'annual' : 'monthly'}`)} className="nf-landing-pricing-button nf-landing-pricing-button--outline">
                            Começar teste grátis
                        </button>
                        <p className="nf-landing-pricing-footnote">Sem fidelidade. Teste grátis por 14 dias sem cartão.</p>
                    </div>
                </div>

                {/* Final CTA */}
                <div className="nf-landing-final-cta">
                    <div className="nf-landing-final-cta-noise" aria-hidden="true"></div>
                    <div className="nf-landing-final-cta-content">
                        <h2 className="nf-landing-final-cta-title">
                            Pronto para parar de <br /><span className="nf-landing-final-cta-highlight">perder tempo?</span>
                        </h2>
                        <button onClick={() => navigate('/signup')} className="nf-landing-final-cta-button">
                            Comece hoje seu teste gratuito
                        </button>
                        <p className="nf-landing-final-cta-note">Teste de 14 dias sem compromisso.</p>
                    </div>
                </div>
            </div>
        </section>
    );
};

const FAQ = () => {
    const questions = [
        {
            q: "O NowFlow substitui o Trello ou o Monday?",
            a: "Sim, e com uma vantagem: unimos a gestão visual deles com o rastreamento de tempo nativo que eles não possuem de forma integrada."
        },
        {
            q: "Preciso cadastrar cartão de crédito para testar?",
            a: "Não. O teste de 14 dias é totalmente livre. Só pediremos seus dados se você decidir que o NowFlow é essencial para sua empresa."
        },
        {
            q: "O que acontece se um colaborador esquecer o timer ligado?",
            a: "O NowFlow possui Pausa Inteligente Programada. O administrador define um limite (ex: 2 horas) e, caso não haja atividade, o sistema pausa o timer automaticamente. Isso garante relatórios 100% fiéis, sem horas fantasmadas."
        },
        {
            q: "Minha equipe vai precisar de treinamento?",
            a: "Desenhamos o NowFlow para ser intuitivo como um chat. A maioria das equipes começa a produzir no primeiro dia, sem manuais complexos. Menos burocracia, mais execução."
        },
        {
            q: "O suporte é em português?",
            a: "Sim, suporte 100% humano e em português via chat e e-mail."
        },
        {
            q: "Existe algum custo de implantação (Setup)?",
            a: "Zero. O sistema é self-service e desenhado para ser configurado em minutos."
        },
        {
            q: "Os dados de 500MB/5GB/25GB são por usuário ou por empresa?",
            a: "O armazenamento é total por organização, compartilhado entre todos os usuários do plano."
        },
        {
            q: "O NowFlow funciona offline?",
            a: "Você precisa de conexão para sincronizar as tarefas, mas o timer continua rodando mesmo se sua internet oscilar por alguns momentos."
        },
        {
            q: "Posso fazer upgrade ou downgrade a qualquer momento?",
            a: "Sim, a flexibilidade é total. Ajustamos a cobrança proporcionalmente no seu próximo ciclo."
        },
        {
            q: "Meus dados estão seguros?",
            a: "Utilizamos criptografia de ponta a ponta e servidores de alta disponibilidade (Tier 4), os mesmos padrões usados por bancos digitais."
        }
    ];

    const [activeIndex, setActiveIndex] = useState<number | null>(null);

    return (
        <section className="nf-landing-faq" aria-labelledby="nf-landing-faq-title">
            <div className="nf-landing-faq-container">
                <h2 id="nf-landing-faq-title" className="nf-landing-faq-title">Tire suas dúvidas</h2>
                <div className="nf-landing-faq-grid">
                    {questions.map((item, idx) => (
                        <div key={idx} className="nf-landing-faq-item">
                            <button
                                id={`nf-landing-faq-question-${idx}`}
                                type="button"
                                aria-expanded={activeIndex === idx}
                                aria-controls={`nf-landing-faq-answer-${idx}`}
                                onClick={() => setActiveIndex(activeIndex === idx ? null : idx)}
                                className="nf-landing-faq-question"
                            >
                                <span className={`nf-landing-faq-question-label ${activeIndex === idx ? 'is-open' : ''}`}>
                                    {item.q}
                                </span>
                                <ChevronDown
                                    className={`nf-landing-faq-chevron ${activeIndex === idx ? 'is-open' : ''}`}
                                />
                            </button>
                            <AnimatePresence>
                                {activeIndex === idx && (
                                    <motion.div
                                        id={`nf-landing-faq-answer-${idx}`}
                                        role="region"
                                        aria-labelledby={`nf-landing-faq-question-${idx}`}
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.3, ease: "easeInOut" }}
                                    >
                                        <div className="nf-landing-faq-answer">
                                            {item.a}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const Footer = () => {
    return (
        <footer className="nf-landing-footer">
            <div className="nf-landing-footer-container">
                <div className="nf-landing-footer-grid">
                    {/* Coluna 1: Logo e Valor */}
                    <div className="nf-landing-footer-brand">
                        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="nf-landing-footer-logo">
                            <img src="/Logo-nowflow-banco.png" alt="NowFlow Logo" className="nf-landing-footer-logo-image" />
                        </button>
                        <p className="nf-landing-footer-description">
                            A plataforma definitiva para equipes que precisam de agilidade sem abrir mão do controle financeiro e operacional.
                        </p>
                    </div>

                    {/* Coluna 2: Produto */}
                    <div>
                        <h4 className="nf-landing-footer-heading">Produto</h4>
                        <ul className="nf-landing-footer-links">
                            <li><button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} className="nf-landing-footer-link">Funcionalidades</button></li>
                            <li><button onClick={() => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' })} className="nf-landing-footer-link">Preços</button></li>

                            <li><Link to="/roadmap" className="nf-landing-footer-link">Roadmap</Link></li>
                        </ul>
                    </div>

                    {/* Coluna 3: Empresa */}
                    <div>
                        <h4 className="nf-landing-footer-heading">Empresa</h4>
                        <ul className="nf-landing-footer-links">
                            <li><Link to="/about" className="nf-landing-footer-link">Sobre Nós</Link></li>
                            <li><Link to="/contact" className="nf-landing-footer-link">Contato</Link></li>
                        </ul>
                    </div>

                    {/* Coluna 4: Legal */}
                    <div>
                        <h4 className="nf-landing-footer-heading">Legal</h4>
                        <ul className="nf-landing-footer-links">
                            <li><Link to="/legal" className="nf-landing-footer-link">Termos de Uso</Link></li>
                            <li><Link to="/legal" className="nf-landing-footer-link">Política de Privacidade</Link></li>
                            <li><Link to="/security" className="nf-landing-footer-link">Segurança</Link></li>
                        </ul>
                    </div>
                </div>

                <div className="nf-landing-footer-bottom">
                    <p className="nf-landing-footer-copyright">
                        © 2026 NowFlow. Todos os direitos reservados.
                    </p>
                </div>
            </div>
        </footer>
    );
};

// Sticky Mobile CTA for High Conversion
const StickyMobileCTA = () => {
    return (
        <div className="nf-landing-mobile-cta">
            <div className="nf-landing-mobile-cta-copy">
                <p className="nf-landing-mobile-cta-title">Teste o NowFlow</p>
                <p className="nf-landing-mobile-cta-note">Cancele quando quiser</p>
            </div>
            <Link to="/signup" className="nf-landing-mobile-cta-button">
                Começar Grátis
            </Link>
        </div>
    );
};

export default function LandingPage() {
    useEffect(() => {
        document.title = 'NowFlow | Gestão de Tarefas e Time Tracking para Equipes de Alta Performance';
        const description = 'Organize tarefas, acompanhe horas e tenha controle da operação em uma plataforma simples para equipes de alta performance.';
        let metaDescription = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        if (!metaDescription) {
            metaDescription = document.createElement('meta');
            metaDescription.name = 'description';
            document.head.append(metaDescription);
        }
        metaDescription.content = description;
    }, []);

    return (
        <div className="nf-landing-page">
            <Navbar />

            <main>
                <Hero />
                <PainPoints />
                <Features />
                <TestimonialsCarousel />
                <Pricing />
                <FAQ />
            </main>

            <Footer />
            <StickyMobileCTA />
        </div>
    );
}
