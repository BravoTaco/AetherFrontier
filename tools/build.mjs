// Build the current source into a portable, offline HTML file.
// This project uses named static imports only. No third-party bundler required.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const visited = new Set();
const chunks = [];
function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    let code = readFileSync(file, 'utf8');
    const imports = /^import\s+\{[^}]+\}\s+from\s+['"](.+?)['"];\s*$/gm;
    for (const match of code.matchAll(imports)) visit(resolve(dirname(file), match[1].split('?')[0]));
    code = code.replace(imports, '').replace(/^export\s*\{[^}]+\};\s*$/gm, '').replace(/^export\s+(?=const |let |function )/gm, '');
    // Embed sprite files for the self-contained distribution.
    code = code.replace(/"(assets\/(?:ships|environments|effects)\/[a-z0-9-]+\.webp)"/g, (_, asset) =>
        JSON.stringify('data:image/webp;base64,' + readFileSync(resolve(root, asset)).toString('base64')));
    chunks.push(`// ===== ${relative(root, file)} =====\n${code}`);
}
visit(resolve(root, 'src/main.js'));
const css = readFileSync(resolve(root, 'styles/game.css'), 'utf8');
const html = readFileSync(resolve(root, 'index.html'), 'utf8')
    .replace(/<link[^>]*href="styles\/game\.css(?:\?[^\"]*)?"[^>]*>/, () => `<style>\n${css}\n</style>`)
    .replace(/<script[^>]*src="src\/main\.js(?:\?[^"]*)?"[^>]*>\s*<\/script>/, () => `<script>\n(()=>{\n${chunks.join('\n\n')}\n})();\n</script>`);
if (!html.includes('===== src/main.js =====')) throw new Error('Could not locate the entry script');
mkdirSync(resolve(root,'dist'),{recursive:true});
writeFileSync(resolve(root,'dist/aether-frontier.html'),html);
console.log('Built dist/aether-frontier.html');
