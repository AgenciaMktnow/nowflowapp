import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useKeyboardShortcut } from '../../../hooks/useKeyboardShortcut';
import Fuse from 'fuse.js';

type SearchResult = {
    type: 'task' | 'action' | 'suggestion';
    id: string;
    taskNumber?: number;
    title: string;
    projectName?: string;
    clientName?: string;
    icon: string;
    action: () => void;
    matchIndices?: readonly [number, number][]; // For fuzzy highlighting
    isSuggestion?: boolean;
};

// Fuse.js configuration
const fuseOptions = {
    keys: ['title', 'projectName', 'clientName'],
    threshold: 0.3, // 30% tolerance for typos
    includeScore: true,
    includeMatches: true,
    minMatchCharLength: 2,
    ignoreLocation: true,
};

export default function SearchBar() {
    const [value, setValue] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [results, setResults] = useState<SearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    const searchRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const navigate = useNavigate();

    // Click outside to close
    useClickOutside(searchRef, () => {
        setIsOpen(false);
        setSelectedIndex(-1);
    });

    // Cmd/Ctrl + K to focus search
    useKeyboardShortcut({
        key: 'k',
        ctrlKey: true,
        metaKey: true,
        callback: () => {
            inputRef.current?.focus();
            if (!value.trim()) {
                fetchSuggestions().then(suggestions => {
                    setResults([...suggestions, ...getQuickActions()]);
                    setIsOpen(true);
                });
            }
        }
    });

    const getQuickActions = (): SearchResult[] => [
        {
            type: 'action',
            id: 'new-task',
            title: 'Nova Tarefa',
            icon: 'add_task',
            action: () => {
                navigate('/tasks/new');
                setIsOpen(false);
                setValue('');
            }
        },
        {
            type: 'action',
            id: 'my-queue',
            title: 'Minha Fila',
            icon: 'list',
            action: () => {
                navigate('/queue');
                setIsOpen(false);
                setValue('');
            }
        },
        {
            type: 'action',
            id: 'dashboard',
            title: 'Dashboard',
            icon: 'dashboard',
            action: () => {
                navigate('/dashboard');
                setIsOpen(false);
                setValue('');
            }
        }
    ];

    const fetchSuggestions = async (): Promise<SearchResult[]> => {
        try {
            // Get 2 most recently updated tasks
            const { data: recentTasks } = await supabase
                .from('tasks')
                .select(`
                    id,
                    title,
                    task_number,
                    created_at,
                    project:projects(
                        name,
                        client:clients!projects_client_id_fkey(name)
                    ),
                    client:clients(name)
                `)
                .order('created_at', { ascending: false })
                .limit(3);
            console.log('SearchBar: Fetching suggestions (Limit 3)...');

            // Get top 2 active clients
            const { data: activeClients } = await supabase
                .from('clients')
                .select('id, name')
                .limit(5);

            const suggestions: SearchResult[] = [];

            recentTasks?.forEach(task => {
                const clientName = (task.client as any)?.name || (task.project as any)?.client?.name;
                const projectName = (task.project as any)?.name;

                suggestions.push({
                    type: 'suggestion',
                    id: task.id,
                    taskNumber: task.task_number,
                    title: task.title,
                    projectName,
                    clientName,
                    icon: 'schedule', // Icon implies recency
                    isSuggestion: true,
                    action: () => {
                        navigate(`/tasks/${task.task_number}`);
                        setIsOpen(false);
                        setValue('');
                    }
                });
            });

            activeClients?.forEach(client => {
                suggestions.push({
                    type: 'suggestion',
                    id: `client-${client.id}`,
                    title: `Ver tarefas de ${client.name}`,
                    clientName: client.name,
                    icon: 'business',
                    isSuggestion: true,
                    action: () => {
                        setValue(client.name);
                        // Trigger search for this client
                    }
                });
            });

            return suggestions;
        } catch (error) {
            console.error('Error fetching suggestions:', error);
            return [];
        }
    };

    // Handle input focus for zero-state
    const handleFocus = () => {
        if (!value.trim()) {
            fetchSuggestions().then(suggestions => {
                setResults([...suggestions, ...getQuickActions()]);
                setIsOpen(true);
            });
        } else {
            setIsOpen(true);
        }
    };

    // Debounced search
    useEffect(() => {
        const handler = setTimeout(() => {
            if (value.trim()) {
                performGlobalSearch(value.trim());
            } else {
                fetchSuggestions().then(suggestions => {
                    setResults([...suggestions, ...getQuickActions()]);
                });
            }
        }, 300);

        // Update selectedIndex when results change to avoid keeping selection on gone item
        setSelectedIndex(-1);

        return () => clearTimeout(handler);
    }, [value]);

    const performGlobalSearch = async (searchTerm: string) => {
        setLoading(true);
        const quickActions = getQuickActions();
        const searchResults: SearchResult[] = [];

        try {
            const isNumeric = /^\d+$/.test(searchTerm);

            // Priority 1: Exact numeric match
            if (isNumeric) {
                const { data: exactTask } = await supabase
                    .from('tasks')
                    .select(`
                        id,
                        title,
                        task_number,
                        project:projects(
                            name,
                            client:clients!projects_client_id_fkey(name)
                        ),
                        client:clients(name)
                    `)
                    .eq('task_number', parseInt(searchTerm))
                    .single();

                if (exactTask) {
                    const clientName = (exactTask.client as any)?.name || (exactTask.project as any)?.client?.name;
                    const projectName = (exactTask.project as any)?.name;

                    searchResults.push({
                        type: 'task',
                        id: exactTask.id,
                        taskNumber: exactTask.task_number,
                        title: exactTask.title,
                        projectName,
                        clientName,
                        icon: 'task_alt',
                        action: () => {
                            navigate(`/tasks/${exactTask.task_number}`);
                            setIsOpen(false);
                            setValue('');
                        }
                    });
                }
            }

            // Priority 2: Fuzzy search (Limit 200 for cache)
            const { data: allTasks } = await supabase
                .from('tasks')
                .select(`
                    id,
                    title,
                    task_number,
                    project:projects(
                        name,
                        client:clients!projects_client_id_fkey(name)
                    ),
                    client:clients(name)
                `)
                .limit(200);

            if (allTasks && allTasks.length > 0) {
                const tasksForFuse = allTasks.map(task => ({
                    id: task.id,
                    taskNumber: task.task_number,
                    title: task.title,
                    projectName: (task.project as any)?.name || '',
                    clientName: (task.client as any)?.name || (task.project as any)?.client?.name || ''
                }));

                const fuse = new Fuse(tasksForFuse, fuseOptions);
                const fuseResults = fuse.search(searchTerm);

                fuseResults.slice(0, 10).forEach(result => {
                    // Avoid duplicates if exact match already found
                    if (searchResults.some(r => r.id === result.item.id)) return;

                    const task = result.item;
                    const matches = result.matches?.[0]?.indices as [number, number][];

                    searchResults.push({
                        type: 'task',
                        id: task.id,
                        taskNumber: task.taskNumber,
                        title: task.title,
                        projectName: task.projectName,
                        clientName: task.clientName,
                        icon: 'task_alt',
                        matchIndices: matches,
                        action: () => {
                            navigate(`/tasks/${task.taskNumber}`);
                            setIsOpen(false);
                            setValue('');
                        }
                    });
                });
            }

            setResults([...searchResults, ...quickActions]);
            setIsOpen(true);
        } catch (error) {
            console.error('Global search error:', error);
            setResults(quickActions);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        // Collect all navigable items (tasks + suggestions + actions)
        const allItems = [...groupedResults.tasks, ...groupedResults.suggestions, ...groupedResults.actions];

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setSelectedIndex(prev => (prev < allItems.length - 1 ? prev + 1 : 0));
                break;
            case 'ArrowUp':
                e.preventDefault();
                setSelectedIndex(prev => (prev > 0 ? prev - 1 : allItems.length - 1));
                break;
            case 'Enter':
                e.preventDefault();
                if (selectedIndex >= 0 && selectedIndex < allItems.length) {
                    allItems[selectedIndex].action();
                }
                break;
            case 'Escape':
                e.preventDefault();
                setIsOpen(false);
                inputRef.current?.blur();
                break;
        }
    };

    // Highlight helper using indices
    const highlightSearchTerm = (text: string, searchTerm: string, matchIndices?: readonly [number, number][]) => {
        if (!text) return text;

        // Strategy A: Fuse.js indices (Fuzzy)
        if (matchIndices && matchIndices.length > 0) {
            const parts: React.ReactNode[] = [];
            let lastIndex = 0;

            // Sort indices just in case
            const sortedIndices = [...matchIndices].sort((a, b) => a[0] - b[0]);

            sortedIndices.forEach(([start, end], i) => {
                if (start > lastIndex) {
                    parts.push(text.substring(lastIndex, start));
                }
                parts.push(
                    <span key={i} style={{ fontWeight: 700, textDecoration: 'underline' }}>
                        {text.substring(start, end + 1)}
                    </span>
                );
                lastIndex = end + 1;
            });

            if (lastIndex < text.length) {
                parts.push(text.substring(lastIndex));
            }
            return parts;
        }

        // Strategy B: Fallback Regex (Exact/Partial)
        if (!searchTerm.trim()) return text;
        const regex = new RegExp(`(${searchTerm})`, 'gi');
        const parts = text.split(regex);
        return parts.map((part, index) =>
            regex.test(part) ? (
                <span key={index} style={{ fontWeight: 700, textDecoration: 'underline' }}>
                    {part}
                </span>
            ) : part
        );
    };

    // Grouping for UI
    const groupedResults = {
        tasks: results.filter(r => r.type === 'task').sort((a, b) => {
            const val = value.trim().toLowerCase();
            const isNumeric = /^\d+$/.test(val);

            const isExact = (task: any) => {
                if (isNumeric) {
                    const exactId = task.taskNumber?.toString() === val;
                    const wordRegex = new RegExp(`\\b${val}\\b`, 'i');
                    const exactWord = wordRegex.test(task.title) ||
                        (task.projectName && wordRegex.test(task.projectName)) ||
                        (task.clientName && wordRegex.test(task.clientName));
                    return exactId || exactWord;
                }
                // For non-numeric searches, we don't apply strict "exactness" for sorting purposes here.
                // Fuse's ranking will handle the order, and all will be treated as "exact" for the UI split.
                return true;
            };

            const aExact = isExact(a);
            const bExact = isExact(b);

            if (aExact && !bExact) return -1; // a is exact, b is not -> a comes first
            if (!aExact && bExact) return 1;  // b is exact, a is not -> b comes first
            return 0; // Both are exact, both are not, or non-numeric search -> preserve original order (Fuse's ranking)
        }),
        suggestions: results.filter(r => r.type === 'suggestion'),
        actions: results.filter(r => r.type === 'action')
    };

    // Calculate global index offsets for keyboard navigation
    const getGlobalIndex = (section: 'task' | 'suggestion' | 'action', localIndex: number) => {
        if (section === 'task') return localIndex;
        if (section === 'suggestion') return groupedResults.tasks.length + localIndex;
        if (section === 'action') return groupedResults.tasks.length + groupedResults.suggestions.length + localIndex;
        return 0;
    };

    const shortcutHint = navigator.platform.toLowerCase().includes('mac') ? '⌘K' : 'Ctrl+K';

    // Identify split point for UI rendering
    const exactMatches = groupedResults.tasks.filter(task => {
        const val = value.trim().toLowerCase();
        const isNumeric = /^\d+$/.test(val);
        if (isNumeric) {
            const exactId = task.taskNumber?.toString() === val;
            const wordRegex = new RegExp(`\\b${val}\\b`, 'i');
            const exactWord = wordRegex.test(task.title) ||
                (task.projectName && wordRegex.test(task.projectName)) ||
                (task.clientName && wordRegex.test(task.clientName));
            return exactId || exactWord;
        }
        return true; // Treat all text matches as "exact" enough to be in the main list unless we want strict text rules too.
    });

    const fuzzyMatches = groupedResults.tasks.filter(t => !exactMatches.includes(t));

    return (
        <div className="nf-searchbar" ref={searchRef}>
            <div className="nf-searchbar__box">
                <span className="nf-icon nf-icon--lg nf-searchbar__icon">search</span>
                <input
                    ref={inputRef}
                    type="text"
                    className="nf-searchbar__input"
                    placeholder="Buscar tarefas, projetos..."
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    onFocus={handleFocus}
                    onKeyDown={handleKeyDown}
                />

                {value !== '' ? (
                    <button
                        type="button"
                        onClick={() => {
                            setValue('');
                            inputRef.current?.focus();
                        }}
                        className="nf-search-field__clear"
                        title="Limpar busca"
                    >
                        <span className="nf-icon nf-icon--sm">close</span>
                    </button>
                ) : loading ? (
                    <span
                        className="nf-icon nf-icon--md nf-spin"
                        style={{ position: 'absolute', right: '12px', color: 'var(--text-secondary)' }}
                    >
                        progress_activity
                    </span>
                ) : (
                    <kbd className="nf-searchbar__shortcut">{shortcutHint}</kbd>
                )}
            </div>

            {isOpen && (
                <div className="nf-popover nf-searchbar__dropdown">
                    {/* 1. Tasks Section */}
                    {groupedResults.tasks.length > 0 && (
                        <div style={{ padding: '6px 0' }}>
                            {exactMatches.length > 0 && (
                                <div>
                                    <div className="nf-searchbar__section-title">
                                        Tarefas Encontradas ({exactMatches.length})
                                    </div>
                                    {exactMatches.map((result) => {
                                        const originalIndex = groupedResults.tasks.indexOf(result);
                                        const isSelected = selectedIndex === getGlobalIndex('task', originalIndex);
                                        return (
                                            <button
                                                key={result.id}
                                                type="button"
                                                onClick={result.action}
                                                className={`nf-searchbar__result ${isSelected ? 'nf-searchbar__result--selected' : ''}`}
                                            >
                                                <div className="nf-searchbar__result-main">
                                                    <span
                                                        style={{
                                                            fontFamily: 'var(--font-mono)',
                                                            fontSize: '12px',
                                                            fontWeight: 700,
                                                            color: 'var(--text-secondary)',
                                                            minWidth: '42px',
                                                        }}
                                                    >
                                                        #{result.taskNumber}
                                                    </span>
                                                    <div style={{ minWidth: 0, flex: 1 }}>
                                                        <div className="nf-searchbar__result-title">
                                                            {highlightSearchTerm(result.title, value, result.matchIndices)}
                                                        </div>
                                                        {result.projectName && (
                                                            <div className="nf-searchbar__result-sub">
                                                                [{result.projectName}]
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {result.clientName && (
                                                    <span className="nf-badge nf-badge--neutral">
                                                        {result.clientName}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {fuzzyMatches.length > 0 && (
                                <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '6px', paddingTop: '6px' }}>
                                    <div className="nf-searchbar__section-title">
                                        {exactMatches.length === 0
                                            ? `Sugestões para "${value.toUpperCase()}"`
                                            : 'Outras Sugestões Relacionadas'}
                                    </div>
                                    {fuzzyMatches.map((result) => {
                                        const originalIndex = groupedResults.tasks.indexOf(result);
                                        const isSelected = selectedIndex === getGlobalIndex('task', originalIndex);
                                        return (
                                            <button
                                                key={result.id}
                                                type="button"
                                                onClick={result.action}
                                                className={`nf-searchbar__result ${isSelected ? 'nf-searchbar__result--selected' : ''}`}
                                                style={{ opacity: isSelected ? 1 : 0.85 }}
                                            >
                                                <div className="nf-searchbar__result-main">
                                                    <span
                                                        style={{
                                                            fontFamily: 'var(--font-mono)',
                                                            fontSize: '12px',
                                                            fontWeight: 600,
                                                            color: 'var(--text-muted)',
                                                            minWidth: '42px',
                                                        }}
                                                    >
                                                        #{result.taskNumber}
                                                    </span>
                                                    <div style={{ minWidth: 0, flex: 1 }}>
                                                        <div className="nf-searchbar__result-title">
                                                            {highlightSearchTerm(result.title, value, result.matchIndices)}
                                                        </div>
                                                        {result.projectName && (
                                                            <div className="nf-searchbar__result-sub">
                                                                [{result.projectName}]
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {result.clientName && (
                                                    <span className="nf-badge nf-badge--neutral">
                                                        {result.clientName}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 2. Suggestions Section */}
                    {groupedResults.suggestions.length > 0 && groupedResults.tasks.length === 0 && (
                        <div style={{ padding: '6px 0' }}>
                            <div className="nf-searchbar__section-title">Sugestões</div>
                            {groupedResults.suggestions.map((result, index) => {
                                const isSelected = selectedIndex === getGlobalIndex('suggestion', index);
                                return (
                                    <button
                                        key={result.id}
                                        type="button"
                                        onClick={result.action}
                                        className={`nf-searchbar__result ${isSelected ? 'nf-searchbar__result--selected' : ''}`}
                                    >
                                        <div className="nf-searchbar__result-main">
                                            <span className="nf-icon nf-icon--md" style={{ color: 'var(--text-secondary)' }}>
                                                {result.icon}
                                            </span>
                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div className="nf-searchbar__result-title">{result.title}</div>
                                                {result.taskNumber && (
                                                    <div className="nf-searchbar__result-sub">
                                                        Tarefa #{result.taskNumber} • {result.clientName}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* 3. Quick Actions */}
                    {groupedResults.actions.length > 0 && (
                        <div
                            style={{
                                padding: '6px 0',
                                borderTop:
                                    groupedResults.tasks.length > 0 || groupedResults.suggestions.length > 0
                                        ? '1px solid var(--border-subtle)'
                                        : 'none',
                            }}
                        >
                            <div className="nf-searchbar__section-title">Ações Rápidas</div>
                            {groupedResults.actions.map((result, index) => {
                                const isSelected = selectedIndex === getGlobalIndex('action', index);
                                return (
                                    <button
                                        key={result.id}
                                        type="button"
                                        onClick={result.action}
                                        className={`nf-searchbar__result ${isSelected ? 'nf-searchbar__result--selected' : ''}`}
                                    >
                                        <div className="nf-searchbar__result-main">
                                            <span className="nf-icon nf-icon--md" style={{ color: 'var(--text-primary)' }}>
                                                {result.icon}
                                            </span>
                                            <span className="nf-searchbar__result-title">{result.title}</span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* Empty State */}
                    {results.length === 0 && !loading && (
                        <div className="nf-empty-state" style={{ padding: '32px 20px' }}>
                            <span className="nf-icon nf-icon--xl" style={{ opacity: 0.45 }}>
                                search_off
                            </span>
                            <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>
                                Nenhuma tarefa encontrada
                            </p>
                            <p style={{ margin: 0, fontSize: '12px' }}>
                                Tente um número de ID ou outra palavra-chave.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

