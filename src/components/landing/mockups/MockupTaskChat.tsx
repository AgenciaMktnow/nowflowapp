import { useState, useEffect, useRef } from 'react';
import { Send, Paperclip } from 'lucide-react';

export function MockupTaskChat() {
    const [messages, setMessages] = useState<Array<{ id: number, text: string, sender: 'me' | 'them', time: string }>>([
        { id: 1, text: 'O layout final foi aprovado?', sender: 'them', time: '10:42' }
    ]);
    const [isTyping, setIsTyping] = useState(false);
    const hasAutoReplied = useRef(false);

    useEffect(() => {
        // Simple simulation loop
        const timer1 = setTimeout(() => {
            if (!hasAutoReplied.current) {
                setIsTyping(true);
            }
        }, 1500);

        const timer2 = setTimeout(() => {
            if (!hasAutoReplied.current) {
                setIsTyping(false);
                setMessages(prev => [...prev, { id: 2, text: 'Sim! Acabei de subir os arquivos finais na tarefa. 🚀', sender: 'me', time: '10:43' }]);
                hasAutoReplied.current = true;
            }
        }, 3500);

        // Reset for loop effect
        const resetTimer = setTimeout(() => {
            setMessages([{ id: 1, text: 'O layout final foi aprovado?', sender: 'them', time: '10:42' }]);
            hasAutoReplied.current = false;
        }, 8000);

        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
            clearTimeout(resetTimer);
        };
    }, [messages]); // Re-run when messages change isn't strictly necessary for this logic but effectively keeps the loop alive if we depended on it, but here timeouts do formatting. Actually, let's fix the dependency or logic.
    // Better logic: use a recursive timeout or just dependency on length.

    // Simplification for the demo: Just run once on mount, then reset.

    return (
        <div className="nf-mockup-chat">
            {/* Header */}
            <div className="nf-mockup-chat-header">
                <span className="nf-mockup-chat-title">Chat da Tarefa #2024</span>
                <div className="nf-mockup-chat-avatars">
                    <div className="nf-mockup-chat-avatar nf-mockup-chat-avatar--purple">JD</div>
                    <div className="nf-mockup-chat-avatar nf-mockup-chat-avatar--green">EU</div>
                </div>
            </div>

            {/* Messages Area */}
            <div className="nf-mockup-chat-messages">
                <div className="nf-mockup-chat-day">Hoje</div>

                {messages.map(msg => (
                    <div key={msg.id} className={`nf-mockup-chat-message-row ${msg.sender === 'me' ? 'is-mine' : ''}`}>
                        <div className={`nf-mockup-chat-bubble ${msg.sender === 'me' ? 'is-mine' : ''}`}>
                            {msg.text}
                            <span className="nf-mockup-chat-time">
                                {msg.time}
                            </span>
                        </div>
                    </div>
                ))}

                {isTyping && (
                    <div className="nf-mockup-chat-typing-row">
                        <div className="nf-mockup-chat-typing">
                            <div className="nf-mockup-chat-dot" style={{ animationDelay: '0ms' }} />
                            <div className="nf-mockup-chat-dot" style={{ animationDelay: '150ms' }} />
                            <div className="nf-mockup-chat-dot" style={{ animationDelay: '300ms' }} />
                        </div>
                    </div>
                )}
            </div>

            {/* Input Area */}
            <div className="nf-mockup-chat-input-row">
                <button className="nf-mockup-chat-attach">
                    <Paperclip size={18} />
                </button>
                <div className="nf-mockup-chat-placeholder">
                    Digite uma mensagem...
                </div>
                <button className="nf-mockup-chat-send">
                    <Send size={16} />
                </button>
            </div>
        </div>
    );
};
