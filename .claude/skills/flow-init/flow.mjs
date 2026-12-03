#!/usr/bin/env node
/**
 * flow-kit runtime for Claude Code, Codex, Antigravity and OpenCode. No dependencies, no network.
 *
 *   node flow.mjs init --agents claude,codex,antigravity,opencode
 *   node flow.mjs session [agent]   session-start hook: print architecture + state + git position
 *   node flow.mjs guard <agent>     pre-tool hook: stop an architecture change nobody asked for
 *   node flow.mjs unlock <agent>    prompt hook (Codex, Antigravity): the user typed flow-arch, so allow changes
 *   node flow.mjs sync              after editing the Locked list: show what it covers, refresh OpenCode's rules
 *
 * init copies this file to <project>/.flow/, and every hook runs that copy.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = basename(HERE) === '.flow' ? dirname(HERE) : process.env.CLAUDE_PROJECT_DIR || process.cwd();
const AGENTS = ['claude', 'codex', 'antigravity', 'opencode'];
const RUNTIME = '.flow/flow.mjs';
const ARCH = 'docs/ai/ARCHITECTURE.md';
const STATE = 'docs/ai/STATE.md';
// Claude Code caps hook output at 10,000 characters; these leave room for the git lines.
const ARCH_MAX = 6500;
const STATE_MAX = 2000;
const UNFILLED = 'flow:unfilled';

const read = (rel) => {
  const p = join(ROOT, rel);
  return existsSync(p) ? readFileSync(p, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n') : null;
};

const git = (...args) => {
  try {
    return execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    }).trimEnd();
  } catch {
    return '';
  }
};

const lines = (s) => s.split('\n').filter(Boolean);

const write = (rel, text) => {
  mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
  writeFileSync(join(ROOT, rel), text);
};

const stdin = () => JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));

// ── session ─────────────────────────────────────────────────────
function fit(text, max, rel) {
  const t = text.replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, t.lastIndexOf('\n', max));
  return `${cut}\n[CUT: ${rel} is ${t.length} chars, limit ${max}. Read the rest if needed, and tell the user to trim it.]`;
}

function gitPosition() {
  const branch = git('branch', '--show-current');
  const dirty = lines(git('status', '--porcelain'));
  if (!branch && !dirty.length) return '';
  const out = [`branch: ${branch || '(detached)'}`];
  out.push(dirty.length ? `uncommitted (${dirty.length}):` : 'uncommitted: none');
  out.push(...dirty.slice(0, 12).map((l) => `  ${l}`));
  if (dirty.length > 12) out.push(`  … ${dirty.length - 12} more`);

  const stateCommit = git('log', '-1', '--format=%h', '--', STATE);
  if (stateCommit && !git('status', '--porcelain', '--', STATE)) {
    const newer = lines(git('log', '--format=%h %s', `${stateCommit}..HEAD`));
    if (newer.length) {
      out.push(`STATE.md is ${newer.length} commit(s) behind; trust git, then refresh it:`);
      out.push(...newer.slice(0, 5).map((l) => `  ${l.slice(0, 100)}`));
    }
  }
  return out.join('\n');
}

function sessionText() {
  const arch = read(ARCH);
  if (!arch || arch.includes(UNFILLED)) {
    return 'flow-kit: no architecture recorded yet. Suggest the user run the flow-init skill once.';
  }
  const state = read(STATE);
  const parts = [`<architecture file="${ARCH}">\n${fit(arch, ARCH_MAX, ARCH)}\n</architecture>`];
  parts.push(`<state file="${STATE}">\n${state ? fit(state, STATE_MAX, STATE) : '(missing)'}\n</state>`);
  const pos = gitPosition();
  if (pos) parts.push(`<git>\n${pos}\n</git>`);
  return parts.join('\n');
}

function session(agent) {
  const text = sessionText();
  console.log(agent === 'antigravity'
    ? JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: text } }] })
    : text);
}

// ── guard ───────────────────────────────────────────────────────
/**
 * Globs under "## Locked": the backticked paths that open a bullet, one or several
 * (`a`, `b` and `c` why). Backticks later in the sentence are description, not paths.
 */
function lockedGlobs(arch) {
  const section = arch.replace(/<!--[\s\S]*?-->/g, '').match(/^## Locked\b.*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (!section) return [];
  const openings = section[1].matchAll(/^\s*[-*]\s+(`[^`\n]+`(?:(?:\s*[,;+&/]\s*(?:and\s+|và\s+)?|\s+(?:and|và)\s+|[ \t]+)`[^`\n]+`)*)/gm);
  return [...openings].flatMap(([, run]) => [...run.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
}

function globToRegExp(glob) {
  const g = glob.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/$/, '/**');
  const body = g.replace(/\*\*\/|\*\*|\*|\?|[.+^${}()|[\]\\]/g, (t) => {
    if (t === '**/') return '(?:.*/)?';
    if (t === '**') return '.*';
    if (t === '*') return '[^/]*';
    if (t === '?') return '[^/]';
    return `\\${t}`;
  });
  return new RegExp(`^${body}$`, process.platform === 'win32' ? 'i' : '');
}

const ADD_DEPENDENCY = [
  /\b(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:install|i|add)\b([^;&|\n]*)/g,
  /\b(?:pip3?|uv|poetry|cargo)\s+(?:pip\s+)?(?:install|add)\b([^;&|\n]*)/g,
  /\b(?:composer\s+require|go\s+get|dotnet\s+add(?:\s+\S+)?\s+package|(?:flutter|dart)\s+pub\s+add)\b([^;&|\n]*)/g,
];

/** True when the command names a new package, not when it only restores existing ones. */
function addsDependency(command) {
  return ADD_DEPENDENCY.some((re) =>
    [...command.matchAll(re)].some(([, rest]) => {
      const args = rest.trim().split(/\s+/).filter(Boolean);
      if (args.some((a) => a === '-g' || a === '--global' || a === '-r' || a === '--requirement')) return false;
      return args.some((a) => !a.startsWith('-') && a !== '.' && !/^\d?>/.test(a));
    }),
  );
}

/** Resolve links and Windows short names (SOMEUS~1), also for files that do not exist yet. */
function realPath(p) {
  try {
    return realpathSync.native(p);
  } catch {
    const parent = dirname(p);
    return parent === p ? p : join(realPath(parent), basename(p));
  }
}

/** Each agent names its tool fields differently. Returns the shell command and the files touched. */
function toolCall(input) {
  const args = input.tool_input ?? input.toolCall?.args ?? {};
  const cwd = input.cwd || ROOT;
  const command = args.command ?? args.CommandLine;
  const patched = command?.includes('*** Begin Patch')
    ? [...command.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\s*$/gm)].map((m) => m[1])
    : null;
  const file = args.file_path ?? args.notebook_path ?? args.Path ?? args.TargetFile;
  return {
    command: patched ? null : command,
    files: (patched ?? (file ? [file] : [])).map((f) => resolve(cwd, f)),
  };
}

function guardReason(input) {
  const arch = read(ARCH);
  if (!arch || arch.includes(UNFILLED)) return null;
  const { command, files } = toolCall(input);

  if (command) {
    if (addsDependency(command)) return 'adds a new dependency';
    const writes = />|\btee\b|\bsed\s+(?:-\w+\s+)*-i|\b(?:rm|mv|cp)\b|Set-Content|Out-File|Add-Content|Remove-Item|Move-Item|Copy-Item/i;
    return /docs[\\/]ai[\\/]ARCHITECTURE\.md/i.test(command) && writes.test(command) ? `may rewrite ${ARCH}` : null;
  }

  const globs = [ARCH, '.flow/**', ...lockedGlobs(arch)];
  for (const file of files) {
    const rel = relative(realPath(ROOT), realPath(file)).replace(/\\/g, '/');
    if (rel.startsWith('../')) continue;
    const hit = globs.find((g) => globToRegExp(g).test(rel));
    if (hit) return `edits ${rel} (locked by \`${hit}\`)`;
  }
  return null;
}

/**
 * Codex hooks cannot ask, and Antigravity approves an "ask" by itself when nobody is at the
 * keyboard. So both refuse, and the user typing flow-arch unlocks that one session.
 */
const UNLOCK_WITH = { codex: '$flow-arch', antigravity: '/flow-arch' };
const unlockFile = (input) => {
  const session = input.rootConversationId ?? input.conversationId ?? input.session_id;
  return join(tmpdir(), `flow-kit-${createHash('sha256').update(`${realPath(ROOT)}|${session}`).digest('hex').slice(0, 24)}`);
};

function unlock(agent) {
  if (agent === 'antigravity') console.log('{}');
  const input = stdin();
  if (/\bflow-arch\b/.test(input.prompt ?? input.lastUserInput ?? '')) writeFileSync(unlockFile(input), '');
}

function guard(agent) {
  let reason = null;
  try {
    const input = stdin();
    reason = guardReason(input);
    if (reason && UNLOCK_WITH[agent] && existsSync(unlockFile(input))) reason = null;
  } catch (e) {
    console.error(`flow-kit guard skipped: ${e.message}`);
  }
  const message = `flow-kit: this ${reason}. Architecture changes only when the user asks for one. ` + (UNLOCK_WITH[agent]
    ? `Do not work around it. Stay inside the architecture, or explain the change and ask the user to type \`${UNLOCK_WITH[agent]} <change>\`, which unlocks this session.`
    : 'If this was refused, stay inside the current architecture or propose the change; do not work around it.');

  if (agent === 'antigravity') {
    // Antigravity needs a decision every time; "allow" hands over to its normal permission rules.
    console.log(JSON.stringify(reason ? { decision: 'deny', reason: message } : { decision: 'allow' }));
  } else if (reason) {
    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: UNLOCK_WITH[agent] ? 'deny' : 'ask',
        permissionDecisionReason: message,
      },
    }));
  }
}

// ── init ────────────────────────────────────────────────────────
function readJson(rel) {
  const text = read(rel);
  if (text === null) return {};
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${rel} is not plain JSON, so it was left alone. Fix it and run init again. (${e.message})`);
  }
}

const writeJson = (rel, value) => write(rel, `${JSON.stringify(value, null, 2)}\n`);

/** Finds .flow/flow.mjs from any subfolder. Written to survive bash, cmd and PowerShell quoting. */
const fromAnywhere = (args) =>
  `node -e "const p=require('path'),f=require('fs');let d=process.cwd();` +
  `while(!f.existsSync(p.join(d,'.flow/flow.mjs'))){const u=p.dirname(d);if(u===d)process.exit(0);d=u}` +
  `process.argv.splice(1,0,p.join(d,'.flow/flow.mjs'));import(require('url').pathToFileURL(process.argv[1]).href)" ${args}`;

/** Replace our own hook groups in a Claude/Codex style file and keep everyone else's. */
function mergeHooks(rel, groups) {
  const config = readJson(rel);
  config.hooks ??= {};
  for (const [event, group] of Object.entries(groups)) {
    const others = (config.hooks[event] ?? []).filter((g) => !/\.flow\/flow\.mjs|flow-init\/flow\.mjs/.test(JSON.stringify(g)));
    config.hooks[event] = [...others, group];
  }
  writeJson(rel, config);
}

const template = (name) => readFileSync(join(HERE, 'templates', name), 'utf8').replace(/\r\n/g, '\n');

/** Codex, Antigravity and OpenCode all read AGENTS.md. Only the marked block is ours. */
function writeAgentsMd() {
  const block = `<!-- flow-kit:start -->\n${template('flow-core.md').trim()}\n<!-- flow-kit:end -->`;
  const old = read('AGENTS.md');
  const ours = /<!-- flow-kit:start -->[\s\S]*?<!-- flow-kit:end -->/;
  if (old === null) write('AGENTS.md', `${block}\n`);
  else write('AGENTS.md', ours.test(old) ? old.replace(ours, () => block) : `${old.trimEnd()}\n\n${block}\n`);
  return old === null;
}

const setup = {
  claude() {
    const importsAgents = /^@(?:\.\/)?AGENTS\.md\b/m.test(read('CLAUDE.md') ?? '');
    if (importsAgents) writeAgentsMd();
    else write('.claude/rules/flow-core.md', template('flow-core.md'));
    const hook = (cmd) => ({ type: 'command', command: 'node', args: [`\${CLAUDE_PROJECT_DIR}/${RUNTIME}`, cmd, 'claude'], timeout: 15 });
    mergeHooks('.claude/settings.json', {
      SessionStart: { hooks: [hook('session')] },
      PreToolUse: { matcher: 'Edit|Write|NotebookEdit|Bash|PowerShell', hooks: [hook('guard')] },
    });
    return `hooks in .claude/settings.json, rules in ${importsAgents ? 'AGENTS.md (CLAUDE.md imports it)' : '.claude/rules/flow-core.md'}`;
  },
  codex() {
    const hook = (cmd, extra) => ({ type: 'command', command: fromAnywhere(`${cmd} codex`), timeout: 15, ...extra });
    mergeHooks('.codex/hooks.json', {
      SessionStart: { hooks: [hook('session', { additionalContextLimit: 0 })] },
      UserPromptSubmit: { hooks: [hook('unlock')] },
      PreToolUse: { matcher: 'Bash|apply_patch', hooks: [hook('guard')] },
    });
    return 'hooks in .codex/hooks.json. The user must open Codex here, type /hooks and trust them, or they do not run';
  },
  antigravity() {
    const hook = (cmd) => ({ type: 'command', command: fromAnywhere(`${cmd} antigravity`), timeout: 15 });
    const config = readJson('.agents/hooks.json');
    config['flow-kit'] = {
      SessionStart: [hook('session')],
      PreInvocation: [hook('unlock')],
      PreToolUse: [{
        matcher: 'write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content|run_command',
        hooks: [hook('guard')],
      }],
    };
    writeJson('.agents/hooks.json', config);
    return 'hooks in .agents/hooks.json';
  },
  opencode() {
    syncOpencode();
    return 'instructions and ask rules in opencode.json. After editing the Locked list, run: node .flow/flow.mjs sync';
  },
};

const PACKAGE_COMMANDS = [
  'npm install', 'npm i', 'npm add', 'pnpm add', 'pnpm install', 'yarn add', 'bun add', 'bun install', 'pip install', 'pip3 install',
  'uv add', 'uv pip install', 'poetry add', 'cargo add', 'composer require', 'go get', 'dotnet add', 'flutter pub add', 'dart pub add',
];

/** OpenCode has native ask rules, so it needs no hook. Its `*` also matches "/". Last match wins. */
function syncOpencode() {
  if (existsSync(join(ROOT, 'opencode.jsonc'))) {
    throw new Error('opencode.jsonc may hold comments, so it was left alone. Rename it to opencode.json without comments and run this again.');
  }
  const record = '.flow/opencode-rules.json';
  const previous = new Set((existsSync(join(ROOT, record)) ? readJson(record) : []).map((r) => JSON.stringify(r)));
  const locked = [ARCH, '.flow/**', ...lockedGlobs(read(ARCH) ?? '')]
    .filter((g) => !g.startsWith('path/to/'))
    .map((g) => g.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/$/, '/**').replace(/\*\*\/?/g, '*'));
  const ask = (action) => (resource) => ({ action, resource, effect: 'ask' });
  const rules = [...locked.map(ask('edit')), ...PACKAGE_COMMANDS.map((c) => ask('shell')(`${c} *`))];

  const config = { $schema: 'https://opencode.ai/config.json', ...readJson('opencode.json') };
  config.instructions = [...new Set([...(config.instructions ?? []), ARCH, STATE])];
  config.permissions = [...(config.permissions ?? []).filter((r) => !previous.has(JSON.stringify(r))), ...rules];
  writeJson('opencode.json', config);
  writeJson(record, rules);
}

/** Put the three skills where each chosen agent looks, unless they are already there. */
function shareSkills(agents) {
  const from = dirname(HERE);
  const dirs = new Set(agents.map((a) => (a === 'claude' ? '.claude/skills' : '.agents/skills')));
  for (const dir of dirs) {
    for (const name of ['flow-init', 'flow-arch', 'flow-review']) {
      const dest = join(ROOT, dir, name);
      if (existsSync(join(from, name)) && !existsSync(dest)) cpSync(join(from, name), dest, { recursive: true, dereference: true });
    }
  }
}

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'target', 'vendor', 'bin', 'obj', '.next', '.venv', '__pycache__']);

function walk(dir = ROOT, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.isFile()) acc.push(relative(ROOT, p).replace(/\\/g, '/'));
  }
  return acc;
}

function projectFiles() {
  const tracked = lines(git('ls-files', '--cached', '--others', '--exclude-standard'));
  return tracked.length ? tracked : walk();
}

/** Show what the Locked list really covers, so a typo does not look like protection. */
function sync() {
  if (existsSync(join(ROOT, '.flow/opencode-rules.json'))) {
    syncOpencode();
    console.log('opencode.json: ask rules refreshed');
  }
  const arch = read(ARCH) ?? '';
  const globs = lockedGlobs(arch);
  const files = projectFiles();
  console.log(`LOCKED (${globs.length}):${globs.length ? '' : ' nothing'}`);
  for (const glob of globs) {
    const n = files.filter((f) => globToRegExp(glob).test(f)).length;
    console.log(`  ${glob}  ${n ? `${n} file(s)` : 'MATCHES NOTHING: write the path from the project root, or use **/ in front'}`);
  }
}

/** What already steers agents here. Found before init writes anything, so it lists only other people's setup. */
function existingSetup() {
  const found = [];
  const agentsMd = (read('AGENTS.md') ?? '').replace(/<!-- flow-kit:start -->[\s\S]*?<!-- flow-kit:end -->/, '').trim();
  if (agentsMd) found.push(`AGENTS.md (${agentsMd.length} chars)`);
  for (const f of ['CLAUDE.md', '.claude/CLAUDE.md', 'GEMINI.md']) {
    const text = read(f);
    if (text) found.push(`${f} (${text.length} chars)`);
  }
  for (const dir of ['.claude/rules', '.agents/rules', '.cursor/rules', 'docs/ai']) {
    if (!existsSync(join(ROOT, dir))) continue;
    const names = readdirSync(join(ROOT, dir)).filter((n) => /\.mdc?$/.test(n) && n !== 'flow-core.md');
    found.push(...names.map((n) => `${dir}/${n}`).filter((f) => !(f === ARCH || (f === STATE && (read(ARCH) ?? '')))));
  }
  for (const f of ['.claude/settings.json', '.codex/hooks.json']) {
    let hooks = [];
    try {
      hooks = (readJson(f).hooks?.SessionStart ?? []).flatMap((g) => g.hooks ?? []);
    } catch { /* that agent's own setup step reports the broken file */ }
    for (const h of hooks) {
      const command = [h.command, ...(h.args ?? [])].join(' ');
      if (!/flow\.mjs/.test(command)) found.push(`${f}: session hook "${command}" (may load the same memory twice)`);
    }
  }
  if (/^@(?:\.\/)?docs\/ai\/(?:STATE|ARCHITECTURE)\.md/m.test(read('CLAUDE.md') ?? '')) {
    found.push('CLAUDE.md imports docs/ai files that the Claude Code session hook also loads');
  }
  return found;
}

function scan() {
  const files = projectFiles().filter((f) => !/^(\.claude|\.agents|\.codex|\.flow|docs\/ai)\//.test(f));
  const dirs = new Map();
  for (const f of files) {
    const parts = f.split('/').slice(0, -1);
    const key = parts.slice(0, 3).join('/') || '.';
    dirs.set(key, (dirs.get(key) ?? 0) + 1);
  }
  const sorted = [...dirs].sort(([a], [b]) => (a < b ? -1 : 1));
  console.log(`\nSCAN: ${files.length} files`);
  console.log(sorted.slice(0, 60).map(([d, n]) => `  ${d} (${n})`).join('\n'));
  if (sorted.length > 60) console.log(`  … ${sorted.length - 60} more folders`);

  const manifest = /(^|\/)(package\.json|pyproject\.toml|requirements\.txt|go\.mod|Cargo\.toml|composer\.json|pubspec\.yaml|pom\.xml|build\.gradle(\.kts)?|[^/]+\.csproj|docker-compose\.ya?ml|schema\.prisma)$/;
  const found = files.filter((f) => manifest.test(f)).slice(0, 15);
  console.log(`\nMANIFESTS:\n${found.map((f) => `  ${f}`).join('\n') || '  none'}`);
  for (const f of found.filter((x) => x.endsWith('package.json')).slice(0, 5)) {
    try {
      const j = JSON.parse(read(f));
      console.log(`\n${f}`);
      console.log(`  scripts: ${Object.entries(j.scripts ?? {}).map(([k, v]) => `${k}="${v}"`).join('; ')}`);
      console.log(`  deps: ${Object.keys({ ...j.dependencies, ...j.devDependencies }).join(', ')}`);
    } catch { /* unreadable manifest: the path above is enough */ }
  }
}

function init() {
  const flag = process.argv.indexOf('--agents');
  const agents = (flag > 0 ? process.argv[flag + 1] ?? '' : '').split(',').map((a) => a.trim()).filter(Boolean);
  const unknown = agents.filter((a) => !AGENTS.includes(a));
  if (!agents.length || unknown.length) {
    throw new Error(`${unknown.length ? `unknown agent: ${unknown.join(', ')}. ` : ''}Use --agents with any of: ${AGENTS.join(',')}`);
  }
  if (basename(HERE) === '.flow') throw new Error('run init from the flow-init skill folder, not from .flow/');

  const existing = existingSetup();
  write(RUNTIME, readFileSync(fileURLToPath(import.meta.url), 'utf8'));
  for (const rel of [ARCH, STATE]) {
    const exists = existsSync(join(ROOT, rel));
    if (!exists) write(rel, template(basename(rel)));
    console.log(`${rel}: ${exists ? 'kept (already exists)' : 'created from template'}`);
  }
  shareSkills(agents);
  if (agents.some((a) => a !== 'claude')) {
    const created = writeAgentsMd();
    console.log(`AGENTS.md: flow-kit block ${created ? 'created' : 'updated'}`);
    if (created && agents.includes('opencode') && existsSync(join(ROOT, 'CLAUDE.md'))) {
      console.log('NOTE: OpenCode reads AGENTS.md instead of CLAUDE.md. Tell the user to copy over anything it still needs.');
    }
  }
  let failed = false;
  for (const agent of agents) {
    try {
      console.log(`${agent}: ${setup[agent]()}`);
    } catch (e) {
      failed = true;
      console.log(`${agent}: NOT SET UP. ${e.message}`);
    }
  }
  console.log(`\nEXISTING AGENT SETUP:\n${existing.map((f) => `  ${f}`).join('\n') || '  none'}`);
  scan();
  if (failed) process.exitCode = 1;
}

const commands = { init, session, guard, unlock, sync };
const run = commands[process.argv[2]];
if (!run) {
  console.error(`usage: node flow.mjs ${Object.keys(commands).join('|')}`);
  process.exit(1);
}
try {
  run(process.argv[3]);
} catch (e) {
  console.error(`flow-kit: ${e.message}`);
  process.exit(1);
}
