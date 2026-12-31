// Development only: made-up projects with made-up talks, for the test of a team in more than one folder.
// Run: node talks.cjs <folder>. Then start the game with CLAUDE_CONFIG_DIR=<folder>/config
const fs = require('fs'), path = require('path'), os = require('os'), root = path.resolve(process.argv[2]), work = path.join(root, 'work'); let n = 0;
const code = p => p.replace(/[^a-zA-Z0-9]/g, '-'), folder = (...p) => { const f = path.join(work, ...p); fs.mkdirSync(f, { recursive: true }); return f }, repository = f => { fs.mkdirSync(path.join(f, '.git'), { recursive: true }); return f };
function talk(cwd, title, size = 0) {
  const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, home = path.join(root, 'config', 'projects', code(cwd)), file = path.join(home, id + '.jsonl'), time = new Date(Date.now() - 864e5 - n * 6e4), line = (type, content) => JSON.stringify({ type, cwd, sessionId: id, timestamp: time.toISOString(), message: { role: type, content, ...(type === 'assistant' && { stop_reason: 'end_turn' }) } });
  fs.mkdirSync(home, { recursive: true }); const long = Array.from({ length: Math.ceil(size / 2000) }, () => line('assistant', [{ type: 'text', text: 'made up '.repeat(230) }]));
  fs.writeFileSync(file, [JSON.stringify({ type: 'queue-operation', sessionId: id }), line('user', `First words of ${title}`), line('assistant', [{ type: 'text', text: 'Hello.' }]), ...long, JSON.stringify({ type: 'ai-title', aiTitle: title, sessionId: id }), ''].join('\n')); fs.utimesSync(file, time, time);
}
const shop = folder('Shop'), web = repository(folder('Shop', 'shop-web')); for (const t of ['texts', 'orders', 'KORDİNATÖR', 'prices', 'tests', 'pictures']) talk(shop, 'Shop ' + t); for (const t of ['pages', 'colors']) talk(web, 'Shop ' + t);
talk(folder('Shop2'), 'Second store'); talk(folder('Shop-shop-web'), 'Same code name as the folder in Shop'); talk(work, 'Collection'); const other = repository(folder('Other')); talk(other, 'Other project'); talk(repository(folder('Third')), 'Third project'); talk(folder('Other', '.claude', 'worktrees', 'copy'), 'Copy of the other project');
for (const f of ['web', 'team-api', 'team-app', 'team-docs']) repository(folder('Team', f)); talk(folder('Team', 'web'), 'Web'); talk(folder('Team'), 'All of the team');
talk(os.homedir(), 'At home'); talk(path.parse(root).root, 'On the drive'); const many = folder('Many'); for (let i = 0; i < 300; i++) talk(many, 'Talk ' + i, i % 15 ? 1e5 : 4e6);
console.log(`${n} made-up talks`);
