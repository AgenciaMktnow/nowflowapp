import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RefreshCw, Clock } from 'lucide-react';

export function MockupTimer() {
    const [isRunning, setIsRunning] = useState(false);
    const [seconds, setSeconds] = useState(16320); // Starts at 04:32:00
    const intervalRef = useRef<any>(null);

    const toggleTimer = () => {
        if (isRunning) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            setIsRunning(false);
        } else {
            setIsRunning(true);
            intervalRef.current = setInterval(() => {
                setSeconds(s => s + 1);
            }, 1000);
        }
    };

    // Cleanup
    useEffect(() => {
        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, []);

    const formatTime = (totalSeconds: number) => {
        const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
        const s = (totalSeconds % 60).toString().padStart(2, '0');
        return `${h}:${m}:${s}`;
    };

    return (
        <div className="nf-mockup-timer-wrap">
            <div className="nf-mockup-timer-card">
                {/* Glow Effect when running */}
                {isRunning && (
                    <div className="nf-mockup-timer-glow" />
                )}

                {/* Header */}
                <div className="nf-mockup-timer-label">
                    <Clock size={14} />
                    <span>Time Tracking</span>
                </div>

                {/* Digital Display */}
                <div className={`nf-mockup-timer-display ${isRunning ? 'is-running' : ''}`}>
                    {formatTime(seconds)}
                </div>

                {/* Controls */}
                <div className="nf-mockup-timer-controls">
                    <button
                        onClick={() => {
                            setSeconds(0);
                            setIsRunning(false);
                            if (intervalRef.current) clearInterval(intervalRef.current);
                        }}
                        className="nf-mockup-timer-reset"
                    >
                        <RefreshCw size={20} />
                    </button>

                    <button
                        onClick={toggleTimer}
                        className={`nf-mockup-timer-toggle ${isRunning ? 'is-running' : ''}`}
                    >
                        {isRunning
                            ? <Pause size={32} fill="currentColor" />
                            : <Play size={32} fill="currentColor" className="nf-mockup-timer-play" />
                        }
                    </button>
                </div>

                {/* Recent Log Placeholder */}
                <div className="nf-mockup-timer-log">
                    <div className="nf-mockup-timer-log-row">
                        <span>Última sessão</span>
                        <span>2h 14m</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
