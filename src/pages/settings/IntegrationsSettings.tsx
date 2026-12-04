export default function IntegrationsSettings() {
    return (
        <div className="nf-settings-placeholder">
            <div className="nf-settings-placeholder-icon">
                <span className="material-symbols-outlined">extension</span>
            </div>
            <h2>Integrações</h2>
            <p>
                Conecte o NowFlow com suas ferramentas favoritas em breve.
                Slack, Google Calendar e Jira estão no roadmap.
            </p>
            <button
                disabled
                className="nf-settings-placeholder-button"
            >
                Em Breve
            </button>
        </div>
    );
}
