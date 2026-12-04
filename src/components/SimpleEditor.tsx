
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { ResizableImageExtension } from './editor/extensions/ResizableImageExtension';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import CodeBlock from '@tiptap/extension-code-block';
import FontFamily from '@tiptap/extension-font-family';
import { FontSize } from './editor/extensions/FontSize';
import { useEffect, useCallback, useState } from 'react';
import { toast } from 'sonner';
import Mention from '@tiptap/extension-mention';
import suggestion from './mention/suggestion';

interface SimpleEditorProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    onImageUpload?: (file: File) => Promise<string>;
    hideToolbar?: boolean;
    onEditorReady?: (editor: Editor) => void;
}

const SimpleEditor = ({ value, onChange, placeholder, onImageUpload, hideToolbar = false, onEditorReady }: SimpleEditorProps) => {
    // Force re-render on editor updates to ensure toolbar active states are immediate
    const [, forceUpdate] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        console.log('SimpleEditor mounted, ready for uploads.');
    }, []);

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                bulletList: {
                    keepMarks: true,
                    keepAttributes: false,
                },
                orderedList: {
                    keepMarks: true,
                    keepAttributes: false,
                },
                // Disable built-in extensions that we're configuring separately
                codeBlock: false,
            }),
            Underline,
            ResizableImageExtension.configure({
                inline: true,
                allowBase64: true,
            }),
            TaskList,
            TaskItem.configure({
                nested: true,
            }),
            Link.configure({
                openOnClick: false,
                autolink: true,
            }),
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            TextStyle,
            Color,
            CodeBlock,
            FontFamily,
            FontSize,
            Placeholder.configure({
                placeholder: placeholder || 'Digite aqui (use @ para mencionar)...',
                emptyEditorClass: 'is-editor-empty relative before:content-[attr(data-placeholder)] before:text-gray-500 before:absolute before:left-0 before:top-0 before:pointer-events-none',
            }),
            Mention.configure({
                HTMLAttributes: {
                    class: 'mention text-primary bg-primary/10 rounded px-1 font-bold',
                },
                suggestion,
            }),
        ],
        content: value,
        onUpdate: ({ editor }) => {
            onChange(editor.getHTML());
        },
        onTransaction: () => {
            forceUpdate((n) => n + 1);
        },
        onSelectionUpdate: () => {
            forceUpdate((n) => n + 1);
        },
        onCreate: ({ editor }) => {
            if (onEditorReady) {
                onEditorReady(editor);
            }
        },
        editorProps: {
            attributes: {
                class: 'prose prose-invert max-w-none focus:outline-none h-full text-text-main p-4 leading-relaxed [&_ul]:list-disc [&_ul]:ml-4 [&_ol]:list-decimal [&_ol]:ml-4 [&_li]:marker:text-gray-400',
            },
            handlePaste: (view, event, _slice) => {
                const items = Array.from(event.clipboardData?.items || []);
                const imageItem = items.find(item => item.type.startsWith('image/'));

                if (imageItem && onImageUpload) {
                    event.preventDefault();
                    const file = imageItem.getAsFile();
                    if (file) {
                        toast.promise(onImageUpload(file), {
                            loading: 'Fazendo upload da imagem...',
                            success: (url) => {
                                view.dispatch(view.state.tr.replaceSelectionWith(
                                    view.state.schema.nodes.image.create({ src: url })
                                ));
                                return 'Imagem inserida com sucesso!';
                            },
                            error: (e) => {
                                console.error('Erro no SimpleEditor paste:', e);
                                return `Erro ao fazer upload: ${e.message || 'Desconhecido'}`;
                            }
                        });
                    }
                    return true;
                }
                return false;
            },
        },
    });

    // Drag and Drop Handler
    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);

        if (files && files.length > 0 && editor) {
            for (const file of files) {
                if (file.type.startsWith('image/')) {
                    if (onImageUpload) {
                        try {
                            // Show loading state if needed (placeholder)
                            const url = await onImageUpload(file);
                            editor.chain().focus().setImage({ src: url, alt: file.name }).run();
                        } catch (error) {
                            console.error('Upload failed', error);
                            alert('Falha ao fazer upload da imagem.');
                        }
                    } else {
                        // Fallback to local preview
                        const url = URL.createObjectURL(file);
                        editor.chain().focus().setImage({ src: url, alt: file.name }).run();
                    }
                } else {
                    // For non-image files, insert a "card" simulation
                    const content = `
                        <div class="nf-editor-file-card">
                             <span class="nf-icon nf-icon--lg nf-editor-file-icon">description</span>
                             <div class="nf-editor-file-meta">
                                <span class="nf-editor-file-name">${file.name}</span>
                                <span class="nf-editor-file-size">${(file.size / 1024).toFixed(1)}kb</span>
                             </div>
                        </div>
                    `;
                    editor.chain().focus().insertContent(content).run();
                }
            }
        }
    }, [editor, onImageUpload]);

    // Cleanup object URLs to avoid leaks (simplified for this context)
    // In a real app we'd track these.

    useEffect(() => {
        if (editor && value !== editor.getHTML()) {
            if (editor.isEmpty && value === '<p></p>') return;
            if (editor.getHTML() !== value) {
                editor.commands.setContent(value);
            }
        }
    }, [value, editor]);

    // Handle Escape key to exit fullscreen
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isFullscreen) {
                setIsFullscreen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isFullscreen]);

    if (!editor) {
        return null;
    }

    const addImage = () => {
        const url = window.prompt('URL da imagem:');
        if (url) {
            editor.chain().focus().setImage({ src: url }).run();
        }
    };

    const setLink = () => {
        const previousUrl = editor.getAttributes('link').href;
        const url = window.prompt('URL do link:', previousUrl);

        // cancelled
        if (url === null) {
            return;
        }

        // empty
        if (url === '') {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            return;
        }

        // update
        editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    };


    return (
        <div
            className={`nf-editor-wrap ${isFullscreen ? 'nf-editor-wrap--fullscreen' : ''}`}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
        >
            {/* Toolbar */}
            {!hideToolbar && (
                <div className={`nf-editor-toolbar ${isFullscreen ? 'nf-editor-toolbar--fullscreen' : ''}`}>

                    {/* Font Family Selector */}
                    <select
                        onChange={(e) => {
                            const value = e.target.value;
                            if (value === 'default') {
                                editor.chain().focus().unsetFontFamily().run();
                            } else {
                                editor.chain().focus().setFontFamily(value).run();
                            }
                        }}
                        value={editor.getAttributes('textStyle').fontFamily || 'default'}
                        className="nf-editor-select"
                        style={{ maxWidth: '100px' }}
                    >
                        <option value="default">Fonte</option>
                        <option value="Inter, sans-serif">Inter</option>
                        <option value="serif">Serif</option>
                        <option value="monospace">Mono</option>
                        <option value="Comic Sans MS, Comic Sans">Comic Sans</option>
                    </select>

                    {/* Font Size Selector */}
                    <select
                        onChange={(e) => {
                            const value = e.target.value;
                            if (value === 'default') {
                                editor.chain().focus().unsetFontSize().run();
                            } else {
                                editor.chain().focus().setFontSize(value).run();
                            }
                        }}
                        value={editor.getAttributes('textStyle').fontSize || 'default'}
                        className="nf-editor-select"
                    >
                        <option value="default">Size</option>
                        <option value="12px">12</option>
                        <option value="14px">14</option>
                        <option value="16px">16</option>
                        <option value="18px">18</option>
                        <option value="20px">20</option>
                        <option value="24px">24</option>
                        <option value="30px">30</option>
                        <option value="36px">36</option>
                    </select>

                    <div className="nf-editor-divider"></div>

                    {/* Headings Selector */}
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().setParagraph().run()}
                        className={`nf-editor-btn nf-editor-btn--text ${editor.isActive('paragraph') ? 'nf-editor-btn--active' : ''}`}
                    >
                        Normal
                    </button>
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                        className={`nf-editor-btn ${editor.isActive('heading', { level: 1 }) ? 'nf-editor-btn--active' : ''}`}
                        title="Título 1"
                    >
                        <span className="nf-editor-heading-label">H1</span>
                    </button>


                    <div className="nf-editor-divider"></div>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleBold().run()}
                        className={`nf-editor-btn ${editor.isActive('bold') ? 'nf-editor-btn--active' : ''}`}
                        title="Negrito"
                    >
                        <span className="nf-icon nf-icon--lg">format_bold</span>
                    </button>
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleItalic().run()}
                        className={`nf-editor-btn ${editor.isActive('italic') ? 'nf-editor-btn--active' : ''}`}
                        title="Itálico"
                    >
                        <span className="nf-icon nf-icon--lg">format_italic</span>
                    </button>
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleUnderline().run()}
                        className={`nf-editor-btn ${editor.isActive('underline') ? 'nf-editor-btn--active' : ''}`}
                        title="Sublinhado"
                    >
                        <span className="nf-icon nf-icon--lg">format_underlined</span>
                    </button>
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleStrike().run()}
                        className={`nf-editor-btn ${editor.isActive('strike') ? 'nf-editor-btn--active' : ''}`}
                        title="Tachado"
                    >
                        <span className="nf-icon nf-icon--lg">strikethrough_s</span>
                    </button>
                    <label className="nf-editor-btn nf-editor-color-control" title="Cor de Destaque">
                        <input
                            type="color"
                            onInput={(e) => editor.chain().focus().setColor((e.target as HTMLInputElement).value).run()}
                            value={editor.getAttributes('textStyle').color || '#000000'}
                            className="nf-visually-hidden"
                        />
                        <span
                            className="nf-icon nf-icon--lg"
                            style={{ color: editor.getAttributes('textStyle').color }}
                        >
                            format_color_text
                        </span>
                    </label>


                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={setLink}
                        className={`nf-editor-btn ${editor.isActive('link') ? 'nf-editor-btn--active' : ''}`}
                        title="Link"
                    >
                        <span className="nf-icon nf-icon--lg">link</span>
                    </button>

                    <div className="nf-editor-divider"></div>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleOrderedList().run()}
                        className={`nf-editor-btn ${editor.isActive('orderedList') ? 'nf-editor-btn--active' : ''}`}
                        title="Lista Numerada"
                    >
                        <span className="nf-icon nf-icon--lg">format_list_numbered</span>
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleBulletList().run()}
                        className={`nf-editor-btn ${editor.isActive('bulletList') ? 'nf-editor-btn--active' : ''}`}
                        title="Lista com marcadores"
                    >
                        <span className="nf-icon nf-icon--lg">format_list_bulleted</span>
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().setTextAlign('left').run()}
                        className={`nf-editor-btn ${editor.isActive({ textAlign: 'left' }) ? 'nf-editor-btn--active' : ''}`}
                        title="Alinhar Esquerda"
                    >
                        <span className="nf-icon nf-icon--lg">format_align_left</span>
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleTaskList().run()}
                        className={`nf-editor-btn ${editor.isActive('taskList') ? 'nf-editor-btn--active' : ''}`}
                        title="Checklist"
                    >
                        <span className="nf-icon nf-icon--lg">check_box</span>
                    </button>

                    <div className="nf-editor-divider"></div>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleBlockquote().run()}
                        className={`nf-editor-btn ${editor.isActive('blockquote') ? 'nf-editor-btn--active' : ''}`}
                        title="Citação"
                    >
                        <span className="nf-icon nf-icon--lg">format_quote</span>
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                        className={`nf-editor-btn ${editor.isActive('codeBlock') ? 'nf-editor-btn--active' : ''}`}
                        title="Código"
                    >
                        <span className="nf-icon nf-icon--lg">code</span>
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={addImage}
                        className="nf-editor-btn"
                        title="Inserir Imagem"
                    >
                        <span className="nf-icon nf-icon--lg">image</span>
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => alert('Arraste um arquivo para o editor para anexar.')}
                        className="nf-editor-btn"
                        title="Arquivo"
                    >
                        <span className="nf-icon nf-icon--lg">description</span>
                    </button>

                    <div className={isFullscreen ? 'nf-editor-spacer--hidden' : 'nf-editor-spacer'}></div>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        className={`nf-editor-btn nf-editor-fullscreen-button ${isFullscreen ? 'nf-editor-btn--active nf-editor-fullscreen-button--open' : ''}`}
                        title={isFullscreen ? "Sair da Tela Cheia" : "Tela Cheia"}
                    >
                        <span className="nf-icon nf-icon--lg">{isFullscreen ? 'close_fullscreen' : 'open_in_full'}</span>
                    </button>
                </div>
            )}

            {/* Editor Content */}
            <div className={`nf-editor-content ${isFullscreen ? 'nf-editor-content--fullscreen' : ''}`}>
                <EditorContent editor={editor} />
            </div>
</div >
    );
};

export default SimpleEditor;
