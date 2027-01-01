/**
 * Bridge to the native Android home-screen widget (android/.../quicklog).
 * The widget logs on its own, without opening the app, so it holds its own
 * device key. The phone creates the key; only its hash ever reaches the server.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { supabase } from './supabase';

interface QuickLogPlugin {
    /** placed: widgets on the home screen. revoked: the server refused this device's key. */
    status(): Promise<{ placed: number; connectedUser: string | null; revoked: boolean; canPin: boolean }>;
    prepareKey(): Promise<{ keyHash: string; deviceName: string }>;
    activateKey(options: { userId: string }): Promise<void>;
    disconnect(): Promise<void>;
    refresh(): Promise<void>;
    requestPin(): Promise<void>;
}

const QuickLog = registerPlugin<QuickLogPlugin>('QuickLog');

/** False in browsers, on iOS and in app versions older than the widget. */
export const widgetSupported = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('QuickLog');

let connecting: Promise<boolean> | null = null;

/**
 * Give the widget access to the signed-in account if it needs it.
 * `asked` is an explicit tap by the user. Without one, nothing happens unless a
 * widget is on the home screen, and a revoked key is never quietly replaced.
 */
export function connectWidget(asked = false): Promise<boolean> {
    connecting ??= connect(asked).finally(() => { connecting = null; });
    return connecting;
}

async function connect(asked: boolean): Promise<boolean> {
    if (!widgetSupported()) return false;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const status = await QuickLog.status();
    if (status.connectedUser === session.user.id) {
        await QuickLog.refresh();
        return true;
    }
    if (!asked && (status.placed === 0 || status.revoked)) return false;

    // Same handshake as the watch, with the app itself confirming the code
    const post = async (path: string, body: object, headers: Record<string, string> = {}) => {
        const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
        if (!res.ok) throw new Error(`Connecting the widget failed (${res.status})`);
        return res.json();
    };
    const { keyHash, deviceName } = await QuickLog.prepareKey();
    const { code } = await post('/api/pair/start', { key_hash: keyHash, device_name: deviceName });
    await post('/api/pair/claim', { code }, { Authorization: `Bearer ${session.access_token}` });
    await QuickLog.activateKey({ userId: session.user.id });
    return true;
}

/** Ask Android to place the widget, already connected. */
export async function addWidgetToHomeScreen(): Promise<void> {
    await connectWidget(true);
    await QuickLog.requestPin();
}

export async function widgetStatus() {
    return widgetSupported() ? QuickLog.status() : null;
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null;

/** Food changed in the app: bring the widget's numbers in line. Never throws. */
export function refreshWidget(): void {
    if (!widgetSupported()) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        QuickLog.refresh().catch(e => console.error('Widget not refreshed', e));
    }, 800);
}

/** Signed out: the widget must not keep showing or changing this account. */
export async function disconnectWidget(): Promise<void> {
    if (!widgetSupported()) return;
    await QuickLog.disconnect().catch(e => console.error('Widget not disconnected', e));
}

/** Screens native surfaces may open. Anything else in a link is ignored. */
const DEEP_LINKS: Record<string, string> = {
    eat: '/nutrition',
    workout: '/schedule',
    connect: '/settings?widget=connect',
};

export function pathForDeepLink(url: string): string | null {
    const target = /^com\.nathandavie\.fitnesstracker:\/\/open\/([a-z]+)$/.exec(url)?.[1];
    return target ? DEEP_LINKS[target] ?? null : null;
}
