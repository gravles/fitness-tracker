import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { sha256 } from '@/lib/pairing';

/** DELETE with a device key as the bearer token: that device gives up its own access (sign-out). */
export async function DELETE(req: NextRequest) {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '').trim();
    if (!token.startsWith('ftk_')) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { error } = await supabaseAdmin.from('mcp_api_keys').delete().eq('key_hash', sha256(token));
    if (error) return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
    return NextResponse.json({ success: true });
}
