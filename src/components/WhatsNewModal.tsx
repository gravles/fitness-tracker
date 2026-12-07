'use client';

import { useEffect, useState } from 'react';
import { ChevronRight, Sparkles, Gauge, Pill, Users, Watch } from 'lucide-react';
import { Modal } from './ui/Modal';

// Bump when a release is significant enough to re-show this splash.
// Anyone whose stored seen-version is lower sees it once on Home.
const APP_VERSION = '2.5';
const STORAGE_KEY = 'lifelogger_seen_version';

interface Slide {
    icon: React.ReactNode;
    title: string;
    body: string;
    accent: string;
}

const SLIDES: Slide[] = [
    {
        icon: <Sparkles className="w-6 h-6" />,
        title: 'Meet Kinetic',
        body: 'Life Logger has a new name and a new look. Tap the gold + button anywhere to log by voice, photo, barcode or text — and everything else lives in the new More hub.',
        accent: 'var(--color-gold)',
    },
    {
        icon: <Gauge className="w-6 h-6" />,
        title: 'Your Daily Readiness',
        body: 'A quick morning check-in turns your sleep, energy, drinks and training load into a 0–100 readiness score with a recommendation for today. On Android, connect Health Connect to sync sleep, steps and resting heart rate.',
        accent: 'var(--color-primary)',
    },
    {
        icon: <Users className="w-6 h-6" />,
        title: 'Train Together',
        body: 'Link up with workout partners to see each other’s progress, send nudges and run group challenges. Ate or trained together? Share it and your partner logs it in one tap.',
        accent: 'var(--chart-2)',
    },
    {
        icon: <Pill className="w-6 h-6" />,
        title: 'Supplements & Meds',
        body: 'Track your stack with flexible schedules, per-dose reminders and adherence history. Find it under More → Supplements & Meds.',
        accent: 'var(--color-gold)',
    },
    {
        icon: <Watch className="w-6 h-6" />,
        title: 'On Your Wrist',
        body: 'The new Wear OS app logs live workouts with heart rate, takes voice food and set logging, and shows your rings on a tile. Pair it in Settings → Pair a Device.',
        accent: 'var(--color-primary)',
    },
];

interface WhatsNewModalProps {
    onClose: () => void;
}

export function WhatsNewModal({ onClose }: WhatsNewModalProps) {
    const [slide, setSlide] = useState(0);
    const isLast = slide === SLIDES.length - 1;
    const current = SLIDES[slide];

    function dismiss() {
        localStorage.setItem(STORAGE_KEY, APP_VERSION);
        onClose();
    }

    function next() {
        if (isLast) {
            dismiss();
        } else {
            setSlide(s => s + 1);
        }
    }

    return (
        <Modal
            isOpen
            onClose={dismiss}
            aria-label="What's new in Kinetic"
            size="sm"
            padding={false}
            className="overflow-hidden"
        >
            <div style={{ background: 'var(--color-navy)', margin: '-1px' }} className="rounded-[inherit]">
                {/* Progress dots */}
                <div className="flex gap-1.5 justify-center pt-5 pb-1">
                    {SLIDES.map((_, i) => (
                        <button
                            key={i}
                            onClick={() => setSlide(i)}
                            aria-label={`Go to slide ${i + 1}`}
                            className="rounded-full transition-all duration-300"
                            style={{
                                width: i === slide ? '20px' : '6px',
                                height: '6px',
                                background: i === slide ? current.accent : 'rgba(255,255,255,0.2)',
                            }}
                        />
                    ))}
                </div>

                <div className="p-8 pt-6 text-center">
                    {/* Icon hero */}
                    <div
                        className="w-16 h-16 mx-auto mb-5 rounded-full flex items-center justify-center [&>svg]:w-8 [&>svg]:h-8"
                        style={{ background: `color-mix(in srgb, ${current.accent} 14%, transparent)`, color: current.accent }}
                        aria-hidden="true"
                    >
                        {current.icon}
                    </div>

                    {/* Icon badge */}
                    <div
                        className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold mb-4"
                        style={{ background: `color-mix(in srgb, ${current.accent} 14%, transparent)`, color: current.accent }}
                    >
                        {current.icon}
                        <span>New in v{APP_VERSION}</span>
                    </div>

                    <h2
                        className="text-2xl font-bold text-white mb-3"
                        style={{ fontFamily: 'var(--font-display)' }}
                    >
                        {current.title}
                    </h2>

                    <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
                        {current.body}
                    </p>
                </div>

                <div className="px-8 pb-8 space-y-3">
                    <button
                        onClick={next}
                        className="w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
                        style={{ background: current.accent, color: 'var(--color-navy)' }}
                    >
                        {isLast ? (
                            <span>Get Started</span>
                        ) : (
                            <><span>Next</span><ChevronRight className="w-5 h-5" /></>
                        )}
                    </button>

                    {!isLast && (
                        <button
                            onClick={dismiss}
                            className="w-full text-sm font-medium py-1"
                            style={{ color: 'rgba(255,255,255,0.35)' }}
                        >
                            Skip
                        </button>
                    )}
                </div>
            </div>
        </Modal>
    );
}

export function useWhatsNew(): [boolean, () => void] {
    const [show, setShow] = useState(false);

    useEffect(() => {
        try {
            const seen = localStorage.getItem(STORAGE_KEY);
            if (!seen || parseFloat(seen) < parseFloat(APP_VERSION)) {
                setShow(true);
            }
        } catch {
            // localStorage unavailable — skip
        }
    }, []);

    function dismiss() {
        try { localStorage.setItem(STORAGE_KEY, APP_VERSION); } catch { /* noop */ }
        setShow(false);
    }

    return [show, dismiss];
}
