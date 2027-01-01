import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/api-auth';
import { applyToDay, BadRequest, parseDate, parseItems, quickLogState } from '@/lib/quick-log-server';

async function handle(req: NextRequest, run: (userId: string) => Promise<unknown>) {
    try {
        const userId = await authenticateRequest(req);
        if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        return NextResponse.json(await run(userId), { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        if (error instanceof BadRequest || error instanceof SyntaxError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error('Quick log failed', error);
        return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
    }
}

/** GET ?date=YYYY-MM-DD (the phone's date): goals, usuals and the food list. */
export async function GET(req: NextRequest) {
    return handle(req, userId => quickLogState(userId, parseDate(req.nextUrl.searchParams.get('date'))));
}

/** POST { date, items, drinks? } adds entries; { date, remove: id } takes one back. Both can be repeated safely. */
export async function POST(req: NextRequest) {
    return handle(req, async userId => {
        const body = await req.json();
        const date = parseDate(body?.date);
        if (typeof body.remove === 'string') {
            return applyToDay(userId, { kind: 'remove', date, target: { id: body.remove, name: '' } });
        }
        const drinks = Number(body.drinks ?? 0);
        if (!Number.isFinite(drinks) || drinks < 0 || drinks > 50) throw new BadRequest('drinks is out of range');
        return applyToDay(userId, { kind: 'append', date, items: parseItems(body.items) }, drinks);
    });
}
