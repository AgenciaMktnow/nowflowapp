import { useState } from 'react';

export default function Help() {
    const [searchQuery, setSearchQuery] = useState('');


    const categories = [
        {
            id: 'getting-started',
            title: 'Primeiros Passos',
            icon: 'rocket_launch',
            description: 'Tudo o que você precisa saber para começar a usar o NowFlow.',
            articles: [
                { title: 'Conceitos Básicos do Kanban', content: 'Entenda como funcionam as colunas, cartões e o fluxo de trabalho.' },
                { title: 'Criando sua Primeira Tarefa', content: 'Aprenda a criar, atribuir e gerenciar tarefas rapidamente.' },
                { title: 'convidando sua Equipe', content: 'Adicione membros ao seu time e configure permissões de acesso.' }
            ]
        },
        {
            id: 'tasks',
            title: 'Gestão de Tarefas',
            icon: 'check_circle',
            description: 'Domine a criação, edição e acompanhamento de tarefas.',
            articles: [
                { title: 'Checklists e Subtarefas', content: 'Quebre tarefas complexas em etapas menores com checklists.' },
                { title: 'Anexos e Arquivos', content: 'Como fazer upload e gerenciar documentos nas tarefas.' },
                { title: 'Histórico e Comentários', content: 'Mantenha o rastro de todas as alterações e comunicações.' }
            ]
        },
        {
            id: 'time-tracking',
            title: 'Controle de Tempo',
            icon: 'timer',
            description: 'Monitore produtividade e horas trabalhadas.',
            articles: [
                { title: 'Usando o Timer', content: 'Inicie e pare o cronômetro enquanto trabalha nas tarefas.' },
                { title: 'Lançamento Manual', content: 'Esqueceu o timer? Saiba como registrar horas manualmente.' },
                { title: 'Relatórios de Tempo', content: 'Visualize e exporte relatórios de desempenho da equipe.' }
            ]
        },
        {
            id: 'admin',
            title: 'Administração',
            icon: 'admin_panel_settings',
            description: 'Configurações avançadas para donos e gerentes.',
            articles: [
                { title: 'Planos e Faturamento', content: 'Gerencie sua assinatura, limites e métodos de pagamento.' },
                { title: 'Configurações da Empresa', content: 'Personalize o nome, logo e identidade visual da sua agência.' },
                { title: 'Gestão de Clientes', content: 'Cadastre seus clientes, contratos e vincule projetos.' }
            ]
        }
    ];

    const filteredCategories = categories.filter(cat =>
        cat.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        cat.articles.some(art => art.title.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    return (
        <div className="nf-help-page">
            <div className="nf-help-content">

                {/* Header Section */}
                <div className="nf-help-heading">
                    <h1>
                        Como podemos <span>ajudar</span>?
                    </h1>
                    <p>
                        Encontre respostas, tutoriais e dicas para aproveitar ao máximo a plataforma NowFlow.
                    </p>

                    {/* Search Bar */}
                    <div className="nf-help-search-wrap">
                        <div className="nf-help-search-icon">
                            <span className="material-symbols-outlined">search</span>
                        </div>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar tópicos (ex: timer, tarefas, equipe)..."
                            className="nf-help-search-input"
                        />
                    </div>
                </div>

                {/* Categories Grid */}
                <div className="nf-help-category-grid">
                    {filteredCategories.map((category) => (
                        <div
                            key={category.id}
                            className="nf-help-category-card"
                        >
                            <div className="nf-help-category-heading">
                                <div className="nf-help-category-icon">
                                    <span className="material-symbols-outlined">{category.icon}</span>
                                </div>
                                <div>
                                    <h3>{category.title}</h3>
                                    <p>{category.description}</p>
                                </div>
                            </div>

                            <div className="nf-help-articles">
                                {category.articles.map((article, idx) => (
                                    <div key={idx} className="nf-help-article">
                                        <span className="material-symbols-outlined">article</span>
                                        <span>{article.title}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}

                    {filteredCategories.length === 0 && (
                        <div className="nf-help-empty">
                            <span className="material-symbols-outlined">search_off</span>
                            <p>Nenhum resultado encontrado para "{searchQuery}"</p>
                        </div>
                    )}
                </div>

                {/* Support Card */}
                <div className="nf-help-support-card">
                    <div className="nf-help-support-glow"></div>

                    <div className="nf-help-support-content">
                        <div className="nf-help-support-icon">
                            <span className="material-symbols-outlined">support_agent</span>
                        </div>
                        <div>
                            <h2>Ainda precisa de ajuda?</h2>
                            <p>
                                Nossa equipe de especialistas está pronta para ajudar você a resolver qualquer problema ou dúvida técnica.
                            </p>
                        </div>
                        <div className="nf-help-support-actions">
                            <a
                                href="mailto:suporte@nowflow.it"
                                className="nf-help-support-button nf-help-support-button--primary"
                            >
                                <span className="material-symbols-outlined">mail</span>
                                Fale com o Suporte
                            </a>
                            <button className="nf-help-support-button">
                                <span className="material-symbols-outlined">play_circle</span>
                                Ver Tutoriais em Vídeo
                            </button>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}
