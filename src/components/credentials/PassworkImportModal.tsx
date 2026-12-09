import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { credentialService, type ClientCredential } from '../../services/credential.service';
import { parsePassworkJson, type ParsedPassworkCredential, type PassworkVaultSummary } from '../../utils/passworkImport';

interface PassworkImportModalProps {
    isOpen: boolean;
    existingTriageCredentials: ClientCredential[];
    onClose: () => void;
    onImported: (importedCount: number) => void;
}

function buildDedupKey(vault: string | null | undefined, service: string, username: string | null | undefined): string {
    return `${(vault || '').trim().toLowerCase()}|${service.trim().toLowerCase()}|${(username || '').trim().toLowerCase()}`;
}

export default function PassworkImportModal({
    isOpen,
    existingTriageCredentials,
    onClose,
    onImported,
}: PassworkImportModalProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [fileName, setFileName] = useState<string>('');
    const [parseError, setParseError] = useState<string | null>(null);
    const [parsedData, setParsedData] = useState<{
        items: ParsedPassworkCredential[];
        vaults: PassworkVaultSummary[];
        rawCount: number;
        splitExtraCount: number;
    } | null>(null);

    const [importing, setImporting] = useState(false);
    const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
    const [importResult, setImportResult] = useState<{
        imported: number;
        skipped: number;
        failed: number;
        firstError?: string;
    } | null>(null);

    if (!isOpen) return null;

    const resetState = () => {
        setFileName('');
        setParseError(null);
        setParsedData(null);
        setImporting(false);
        setProgress({ done: 0, total: 0 });
        setImportResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleClose = () => {
        if (importing) return;
        resetState();
        onClose();
    };

    const handleFile = async (file: File) => {
        setParseError(null);
        setImportResult(null);
        setFileName(file.name);

        try {
            const text = await file.text();
            const result = parsePassworkJson(text);
            if (result.items.length === 0) {
                setParseError('Nenhuma credencial encontrada dentro do arquivo JSON.');
                setParsedData(null);
                return;
            }
            setParsedData(result);
        } catch (err) {
            setParseError(err instanceof Error ? err.message : 'Erro ao ler o arquivo JSON.');
            setParsedData(null);
        }
    };

    const handleStartImport = async () => {
        if (!parsedData || importing) return;

        setImporting(true);
        setImportResult(null);

        const existingKeys = new Set(
            existingTriageCredentials.map((c) =>
                buildDedupKey(c.import_source_vault, c.service_name, c.username)
            )
        );

        const toImport: ParsedPassworkCredential[] = [];
        let skipped = 0;

        parsedData.items.forEach((item) => {
            const key = buildDedupKey(item.vaultName, item.service_name, item.username);
            if (existingKeys.has(key)) {
                skipped++;
            } else {
                existingKeys.add(key);
                toImport.push(item);
            }
        });

        setProgress({ done: 0, total: toImport.length });

        let imported = 0;
        let failed = 0;
        let firstError: string | undefined;

        const BATCH_SIZE = 5;
        for (let i = 0; i < toImport.length; i += BATCH_SIZE) {
            const batch = toImport.slice(i, i + BATCH_SIZE);
            const results = await Promise.all(
                batch.map((item) =>
                    credentialService.createCredential({
                        client_id: null,
                        service_name: item.service_name,
                        url: item.url,
                        username: item.username,
                        password: item.password,
                        notes: item.notes,
                        import_source_vault: item.vaultName,
                    })
                )
            );

            results.forEach((res) => {
                if (res.error) {
                    failed++;
                    if (!firstError) firstError = res.error.message;
                } else {
                    imported++;
                }
            });

            setProgress({ done: Math.min(i + batch.length, toImport.length), total: toImport.length });

            // Abort early if migration has not been applied yet
            if (firstError && /import_source_vault|null value in column "client_id"|does not exist/i.test(firstError)) {
                failed += toImport.length - Math.min(i + batch.length, toImport.length);
                break;
            }
        }

        setImporting(false);
        setImportResult({ imported, skipped, failed, firstError });

        if (imported > 0) {
            toast.success(`${imported} credencial(is) importada(s) para a Triagem!`);
            onImported(imported);
        } else if (failed > 0) {
            toast.error('Falha ao importar credenciais. Verifique a mensagem no modal.');
        } else if (skipped > 0) {
            toast.info('Todas as credenciais desse arquivo já estavam na Triagem.');
        }
    };

    const progressPct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

    return (
        <div className="nf-modal-overlay" onClick={handleClose}>
            <div className="nf-modal nf-modal--lg" onClick={(e) => e.stopPropagation()}>
                <div className="nf-modal__header">
                    <div>
                        <h3 className="nf-modal__title">Importar do Passwork (.json)</h3>
                        <p className="nf-modal__subtitle">
                            Todas as credenciais entram na <strong>Triagem</strong> (sem cliente vinculado) e com senhas criptografadas em AES-256.
                        </p>
                    </div>
                    <button type="button" onClick={handleClose} className="nf-icon-btn" disabled={importing} title="Fechar">
                        <span className="nf-icon nf-icon--lg">close</span>
                    </button>
                </div>

                <div className="nf-modal__body nf-import-body">
                    {/* File Drop / Picker */}
                    <div
                        className="nf-import-dropzone"
                        onClick={() => !importing && fileInputRef.current?.click()}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                            e.preventDefault();
                            if (importing) return;
                            const dropped = e.dataTransfer.files?.[0];
                            if (dropped) void handleFile(dropped);
                        }}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".json,application/json"
                            className="nf-visually-hidden"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleFile(file);
                            }}
                        />
                        <span className="nf-icon nf-icon--xl nf-import-dropzone__icon">upload_file</span>
                        <div className="nf-import-dropzone__text">
                            <strong>{fileName || 'Clique para selecionar o arquivo JSON do Passwork'}</strong>
                            <span>ou arraste e solte o arquivo aqui (processado localmente no navegador)</span>
                        </div>
                    </div>

                    {parseError && (
                        <div className="nf-import-alert nf-import-alert--danger">
                            <span className="nf-icon nf-icon--md">error</span>
                            <span>{parseError}</span>
                        </div>
                    )}

                    {/* Preview */}
                    {parsedData && (
                        <div className="nf-import-preview">
                            <div className="nf-import-stats">
                                <div className="nf-import-stat">
                                    <span>Cofres (grupos)</span>
                                    <strong>{parsedData.vaults.length}</strong>
                                </div>
                                <div className="nf-import-stat">
                                    <span>Acessos no JSON</span>
                                    <strong>{parsedData.rawCount}</strong>
                                </div>
                                <div className="nf-import-stat">
                                    <span>Total a importar</span>
                                    <strong>{parsedData.items.length}</strong>
                                </div>
                            </div>

                            {parsedData.splitExtraCount > 0 && (
                                <p className="nf-import-note">
                                    <span className="nf-icon nf-icon--sm">shield</span>
                                    {parsedData.splitExtraCount} senha(s)/chave(s) adicional(is) em campos customizados foram separadas em cards próprios para ficarem 100% criptografadas em AES-256.
                                </p>
                            )}

                            <div className="nf-import-vault-list">
                                {parsedData.vaults.map((vault) => (
                                    <div key={vault.vaultName} className="nf-import-vault-row">
                                        <div className="nf-import-vault-name">
                                            <span className="nf-icon nf-icon--sm">folder</span>
                                            <span>{vault.vaultName}</span>
                                        </div>
                                        <span className="nf-badge nf-badge--neutral">{vault.count}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Progress */}
                    {importing && (
                        <div className="nf-import-progress">
                            <div className="nf-import-progress__row">
                                <span>Criptografando e salvando na Triagem...</span>
                                <span>
                                    {progress.done} / {progress.total} ({progressPct}%)
                                </span>
                            </div>
                            <div className="nf-import-progress__track">
                                <div className="nf-import-progress__fill" style={{ width: `${progressPct}%` }} />
                            </div>
                        </div>
                    )}

                    {/* Final Summary */}
                    {importResult && (
                        <div
                            className={`nf-import-alert ${
                                importResult.failed > 0 ? 'nf-import-alert--danger' : 'nf-import-alert--success'
                            }`}
                        >
                            <span className="nf-icon nf-icon--md">
                                {importResult.failed > 0 ? 'warning' : 'check_circle'}
                            </span>
                            <div>
                                <div>
                                    <strong>Importadas:</strong> {importResult.imported} ·{' '}
                                    <strong>Já existentes (puladas):</strong> {importResult.skipped} ·{' '}
                                    <strong>Erros:</strong> {importResult.failed}
                                </div>
                                {importResult.firstError && (
                                    <div className="nf-import-alert__detail">
                                        Detalhe: {importResult.firstError}
                                        {/import_source_vault|client_id|does not exist/i.test(importResult.firstError) &&
                                            ' — Aplique a migration 20261209170000_credential_triage_and_import.sql no banco antes de importar.'}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div className="nf-modal__footer">
                    <button type="button" onClick={handleClose} className="nf-btn nf-btn--secondary" disabled={importing}>
                        {importResult && importResult.imported > 0 ? 'Concluir' : 'Cancelar'}
                    </button>
                    <button
                        type="button"
                        onClick={handleStartImport}
                        className="nf-btn nf-btn--primary"
                        disabled={!parsedData || importing}
                    >
                        <span className="nf-icon nf-icon--sm">download</span>
                        {importing ? 'Importando...' : `Importar para Triagem (${parsedData?.items.length || 0})`}
                    </button>
                </div>
            </div>
        </div>
    );
}
