import { expect, test } from './support/app';

/** Floors agreed in the January 2027 design pass: 12px text and 44px controls. */
for (const path of ['/', '/nutrition', '/schedule', '/trends', '/workout/active/new?template=tpl-1']) {
    test(`text and touch sizes on ${path}`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator('main h1').first()).toBeVisible();
        await page.waitForTimeout(800); // data-driven sections
        const problems = await page.evaluate(() => {
            const found: string[] = [];
            const visible = (e: Element) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('nextjs-portal'); };
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const el = walker.currentNode.parentElement!;
                const text = walker.currentNode.textContent!.trim();
                if (text && visible(el) && !el.closest('[aria-hidden=true],script,style') && parseFloat(getComputedStyle(el).fontSize) < 12) found.push(`small text: ${text}`);
            }
            document.querySelectorAll('button, a[href]').forEach(e => {
                const b = e.getBoundingClientRect();
                if (visible(e) && !e.matches('.hit-area') && (b.height < 43.5 || b.width < 43.5)) found.push(`small control: ${e.getAttribute('aria-label') || e.textContent}`);
            });
            if (document.documentElement.scrollWidth > innerWidth) found.push('page scrolls sideways');
            return found;
        });
        expect(problems).toEqual([]);
    });
}
