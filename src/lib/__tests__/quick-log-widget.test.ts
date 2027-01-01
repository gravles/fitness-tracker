import { describe, it, expect, vi, beforeEach } from 'vitest';

const plugin = vi.hoisted(() => ({ status: vi.fn(), prepareKey: vi.fn(), activateKey: vi.fn(), disconnect: vi.fn(), refresh: vi.fn(), requestPin: vi.fn() }));
let available = true;
let session: { user: { id: string }; access_token: string } | null;
vi.mock('@capacitor/core', () => ({
    Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => available },
    registerPlugin: () => plugin,
}));
vi.mock('../supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session } }) } } }));

import { connectWidget, pathForDeepLink } from '../quick-log-widget';

const fetchMock = vi.fn();
const status = (s: object) => plugin.status.mockResolvedValue({ placed: 1, connectedUser: null, revoked: false, canPin: true, ...s });

beforeEach(() => {
    vi.clearAllMocks();
    available = true;
    session = { user: { id: 'u1' }, access_token: 'jwt' };
    plugin.prepareKey.mockResolvedValue({ keyHash: 'h', deviceName: 'Phone' });
    plugin.refresh.mockResolvedValue(undefined);
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ code: 'ABC123' }) });
    vi.stubGlobal('fetch', fetchMock);
});

describe('connectWidget', () => {
    it('connects a placed widget using the signed-in session', async () => {
        status({});
        expect(await connectWidget()).toBe(true);
        expect(fetchMock.mock.calls.map(c => c[0])).toEqual(['/api/pair/start', '/api/pair/claim']);
        expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer jwt');
        expect(plugin.activateKey).toHaveBeenCalledWith({ userId: 'u1' });
    });
    it('creates no key without a widget, or quietly after one was revoked', async () => {
        status({ placed: 0 });
        expect(await connectWidget()).toBe(false);
        status({ revoked: true });
        expect(await connectWidget()).toBe(false);
        expect(plugin.prepareKey).not.toHaveBeenCalled();
        expect(await connectWidget(true)).toBe(true);
    });
    it('only refreshes when already connected, and reconnects for another account', async () => {
        status({ connectedUser: 'u1' });
        await connectWidget();
        expect(plugin.prepareKey).not.toHaveBeenCalled();
        expect(plugin.refresh).toHaveBeenCalled();
        status({ connectedUser: 'someone-else' });
        await connectWidget();
        expect(plugin.activateKey).toHaveBeenCalledWith({ userId: 'u1' });
    });
    it('does not activate a key the server refused', async () => {
        status({});
        fetchMock.mockResolvedValue({ ok: false, status: 500 });
        await expect(connectWidget()).rejects.toThrow();
        expect(plugin.activateKey).not.toHaveBeenCalled();
    });
    it('does nothing in app versions without the widget', async () => {
        available = false;
        expect(await connectWidget(true)).toBe(false);
    });
});

describe('pathForDeepLink', () => {
    it.each([
        ['com.nathandavie.fitnesstracker://open/eat', '/nutrition'],
        ['com.nathandavie.fitnesstracker://open/nowhere', null],
        ['com.nathandavie.fitnesstracker://open/eat?x=//evil.example', null],
        ['https://evil.example/open/eat', null],
        ['com.nathandavie.fitnesstracker://login-callback', null],
    ])('%s', (url, path) => expect(pathForDeepLink(url)).toBe(path));
});
