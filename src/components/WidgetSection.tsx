'use client';

import { useEffect, useState } from 'react';
import { Check, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { addWidgetToHomeScreen, connectWidget, widgetStatus } from '@/lib/quick-log-widget';

/** Settings card for the Android quick-log widget. Renders nothing where there is no widget. */
export function WidgetSection({ connectNow = false }: { connectNow?: boolean }) {
    const [status, setStatus] = useState<Awaited<ReturnType<typeof widgetStatus>>>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        (async () => {
            try {
                // Arriving from the widget's "Tap to connect"
                if (connectNow && await connectWidget(true)) toast.success('Widget connected');
                setStatus(await widgetStatus());
            } catch (e) {
                console.error(e);
                toast.error("Couldn't connect the widget. Check your connection and try again.");
            }
        })();
    }, [connectNow]);

    if (!status) return null;

    async function add() {
        setBusy(true);
        try {
            await addWidgetToHomeScreen();
            setStatus(await widgetStatus());
        } catch (e) {
            console.error(e);
            toast.error("Couldn't add the widget. Check your connection and try again.");
        } finally {
            setBusy(false);
        }
    }

    const ready = status.placed > 0 && !!status.connectedUser;
    return (
        <section className="p-6 rounded-2xl border shadow-sm space-y-4" style={{ background: 'var(--color-surface-elevated)', borderColor: 'var(--color-border-light)' }}>
            <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                <h3 className="font-bold text-xs uppercase tracking-widest" style={{ color: 'var(--color-text-muted)' }}>Home screen widget</h3>
            </div>
            <p className="text-sm text-[var(--color-text-secondary)]">See your calories and protein, and log food by voice, barcode or one tap without opening the app.</p>
            {ready && <p className="text-sm font-semibold flex items-center gap-1.5" style={{ color: 'var(--color-success-text)' }}><Check className="w-4 h-4" aria-hidden="true" />On your home screen</p>}
            {status.canPin
                ? <Button fullWidth variant={ready ? 'ghost' : 'primary'} disabled={busy} onClick={add}>{busy ? 'Connecting…' : ready ? 'Add another' : 'Add to home screen'}</Button>
                : <p className="text-sm text-[var(--color-text-secondary)]">Long-press your home screen, choose Widgets, then Kinetic.</p>}
        </section>
    );
}
