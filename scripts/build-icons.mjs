/** Lấy riêng các biểu tượng Lucide mà giao diện có nhắc tên, ghi vào static/app/icons.js (bộ đầy đủ nặng 356 KB).
 *  Chạy lại khi dùng biểu tượng mới: node scripts/build-icons.mjs */
import { createRequire } from 'node:module';
import { globSync, readFileSync, writeFileSync } from 'node:fs';

const { icons } = createRequire(import.meta.url)('./vendor/lucide.min.js');
const pascal = (n) => n.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const words = new Set();
for (const f of globSync(['static/app/**/*.js', 'static/data/*.json', 'templates/index.html', '*.py'])) {
    if (f.endsWith('icons.js')) continue;
    for (const [, w] of readFileSync(f, 'utf8').matchAll(/["'`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)["'`]/g)) words.add(w);
}
const draw = ([, , kids]) => kids.map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
const used = [...words].sort().filter((w) => icons[pascal(w)]);
writeFileSync('static/app/icons.js', `/** Tạo bởi scripts/build-icons.mjs từ Lucide 0.460.0 (giấy phép ISC). Đừng sửa tay. */\nexport const ICONS = {\n${used.map((w) => `'${w}': '${draw(icons[pascal(w)])}',`).join('\n')}\n};\n`);
console.log(used.length, 'biểu tượng');
