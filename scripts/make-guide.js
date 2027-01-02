/* Chụp ảnh và ghi nội dung trang Hướng dẫn. Chạy lại mỗi khi giao diện đổi.
 *   Cần máy chủ thử với cơ sở dữ liệu trống: BASE=http://localhost:5057 ADMIN_PASSWORD=... node scripts/make-guide.js [mã bài...]
 *   Có mã bài thì chỉ chụp lại các bài đó. Ảnh chỉ dùng dữ liệu mẫu. */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { signIn } = require('../tests/browser_roles_lib');
const { seed } = require('./guide-seed');
const { roles, log } = require('./guide-content');

const BASE = process.env.BASE || 'http://localhost:5057';
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'static/help');
const only = process.argv.slice(2);
const missing = [];

async function newPage(browser, view, clock) {
    const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    if (clock) await page.clock.setFixedTime(new Date(clock));
    return page;
}

/** Khoanh chỗ cần bấm và gắn số của bước. */
async function mark(page, name, steps, from) {
    for (const [i, [, sel]] of steps.entries()) {
        if (!sel) continue;
        const el = page.locator(sel).filter({ visible: true }).first();
        const box = await el.boundingBox({ timeout: 2500 }).catch(() => null);
        const { width, height } = page.viewportSize();
        const bare = box && await el.evaluate((e) => { const b = e.getBoundingClientRect(); return [0.25, 0.5, 0.75].every((k) => { const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height * k); return hit && (e.contains(hit) || hit.contains(e)) && !hit.closest('.bottom-nav,.topbar'); }); });
        if (!box || !bare || box.y < 0 || box.y > height - 20 || box.x > width) { missing.push(`${name} bước ${from + i}: ${sel} ${box ? `ngoài ảnh (y=${Math.round(box.y)})` : 'không thấy'}`); continue; }
        await page.evaluate(([b, n]) => {
            const d = document.createElement('div');
            const x = Math.max(3, b.x - 4), y = Math.max(3, b.y - 4), r = Math.min(innerWidth - 3, b.x + b.width + 4), t = Math.min(innerHeight - 3, b.y + b.height + 4);
            d.className = 'guide-mark';
            d.style.cssText = `position:fixed;z-index:99999;pointer-events:none;left:${x}px;top:${y}px;width:${r - x}px;height:${t - y}px;border:3px solid #C8102E;border-radius:12px;box-sizing:border-box`;
            d.innerHTML = `<b style="position:absolute;left:${x < 14 ? -3 : -13}px;top:${y < 14 ? -3 : -13}px;width:27px;height:27px;border-radius:50%;background:#C8102E;color:#fff;font:700 15px/23px system-ui;text-align:center;border:2px solid #fff;box-sizing:border-box">${n}</b>`;
            document.body.append(d);
        }, [box, from + i]);
    }
}

async function save(page, file, wide) {
    const png = (await page.screenshot()).toString('base64');
    const data = await page.evaluate(async ([src, w]) => {
        const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
        const c = document.createElement('canvas'); c.width = w; c.height = Math.round(img.height * w / img.width);
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
        return [c.toDataURL('image/webp', 0.74), c.width, c.height];
    }, [png, wide ? 1400 : 600]);
    fs.writeFileSync(file, Buffer.from(data[0].split(',')[1], 'base64'));
    return [data[1], data[2]];
}

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const jsonFile = path.join(ROOT, 'static/data/guide.json');
    const old = fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, 'utf8')) : { roles: [] };
    const sizes = Object.fromEntries(old.roles.flatMap((r) => r.topics.flatMap((t) => t.pics.map((p) => [p.src, [p.w, p.h]]))));
    const who = await seed(BASE);
    const browser = await chromium.launch();
    const shoot = async (topics) => {
        const pages = {};
        const pageFor = async (pic) => {
            const key = pic.as || (pic.wide ? 'wide' : pic.fresh ? 'fresh' : 'demo');
            if (pages[key]) return pages[key];
            const wide = pic.wide || ['gv', 'admin', 'ctsv'].includes(pic.as);
            const page = await newPage(browser, wide ? { width: 1040, height: 700 } : { width: 390, height: 760 }, pic.as || pic.wide ? '' : '2026-11-18T06:30:00+07:00');
            await page.goto(`${BASE}/#${pic.as ? 'login' : 'dashboard'}`);
            if (pic.as) {
                await page.waitForSelector('.login-wrap');
                await signIn(page, { gv: 'lecturer', an: 'student' }[pic.as] || 'school', who[pic.as].login, who[pic.as].password);
                await page.waitForFunction(() => !document.querySelector('.login-wrap'));
            } else await page.waitForSelector('.start-card');
            if (!pic.fresh && !wide) {
                await page.evaluate(async () => {
                    const d = await import('/static/app/db.js');
                    await d.loadDemoData();
                    await d.putItem('app_settings', { ...await d.getSettings(), onboardingDismissed: true, demo: null });
                });
                await page.reload(); await page.waitForTimeout(500);
            }
            return (pages[key] = page);
        };
        for (const t of topics) {
            let n = 1;
            for (const [i, pic] of t.pics.entries()) {
                const from = n; n += pic.steps.length;
                const name = `${t.id}-${i + 1}`;
                pic.src = `/static/help/${name}.webp`;
                if (only.length && !only.includes(t.id)) { [pic.w, pic.px] = sizes[pic.src] || [600, 1000]; continue; }
                try {
                    const page = await pageFor(pic);
                    await page.keyboard.press('Escape');
                    await page.setViewportSize({ width: pic.vw || (page.viewportSize().width > 500 ? 1040 : 390), height: pic.h });
                    await page.evaluate((h) => { document.querySelectorAll('.guide-mark').forEach((e) => e.remove()); history.replaceState(null, '', '#x'); location.hash = `#${h}`; }, `${pic.at}${pic.at.includes('?') ? '&' : '?'}r=1`);
                    await page.waitForTimeout(900);
                    if (pic.act) await pic.act(page);
                    await page.evaluate(() => document.activeElement?.blur());
                    if (pic.top) await page.locator(pic.top).first().evaluate((e, lift) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 90 - lift), pic.lift || 0);
                    else if (!pic.act) await page.evaluate(() => scrollTo(0, 0));
                    await page.waitForTimeout(350);
                    await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove()));
                    await mark(page, name, pic.steps, from);
                    [pic.w, pic.px] = await save(page, path.join(OUT, `${name}.webp`), page.viewportSize().width > 500);
                } catch (e) { missing.push(`${name}: ${e.message.slice(0, 200)}`); }
            }
        }
    };
    const [st, le, sc] = roles.map((r) => r.topics);
    await Promise.all([shoot(st.slice(0, 12)), shoot(st.slice(12)), shoot(le), shoot(sc)]);
    await browser.close();
    const topics = (list) => list.map(({ pics, ...t }) => ({ ...t, pics: pics.map((p) => ({ src: p.src, w: p.w, h: p.px, steps: p.steps.map(([text]) => text) })) }));
    fs.writeFileSync(jsonFile, `${JSON.stringify({ roles: roles.map((r) => ({ ...r, topics: topics(r.topics) })), log }, null, 1)}\n`);
    if (missing.length) { console.log(missing.join('\n')); process.exitCode = 1; } else console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
