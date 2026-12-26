#!/usr/bin/env node
/**
 * Tracks progress for Taurifier 55.x (Tauri-Native CLI & `taurifier wrap`)
 * via a single open parent GitHub issue + focused native sub-issues in
 * HELIX-Origin-Dev/Taurifier.
 *
 * - Creates the parent issue + 5 workstream sub-issues if not yet present.
 * - On subsequent runs (push to main / daily cron / manual dispatch), posts a
 *   follow-up comment (no checkboxes) only when new relevant commits land on
 *   `main` after <!-- TAURIFIER_55_LAST_SHA:... -->.
 * - Automatically updates the parent SHA marker without overwriting manual
 *   checklist edits.
 *
 * Usage:
 *   node scripts/track-taurifier-55.mjs [--dry-run]
 */
const REPO = process.env.TRACKER_REPO || 'HELIX-Origin-Dev/Taurifier';
const BASE_BRANCH = process.env.BASE_BRANCH || 'main';
const TRACK_BRANCH = process.env.TRACK_BRANCH || 'v55.x';
const ISSUE_TITLE = '🚀 Taurifier 55.x — Tauri-Native CLI & wrap Command Tracker';
const COMMITS_API = `https://api.github.com/repos/${REPO}/commits?sha=${encodeURIComponent(TRACK_BRANCH)}&per_page=30`;
const COMPARE_API = `https://api.github.com/repos/${REPO}/compare/${encodeURIComponent(BASE_BRANCH)}...${encodeURIComponent(TRACK_BRANCH)}`;
const CONTENTS_API = `https://api.github.com/repos/${REPO}/contents`;
const ISSUE_API = `https://api.github.com/repos/${REPO}/issues`;
const SHA_MARKER_RE = /<!--\s*TAURIFIER_55_LAST_SHA:([a-f0-9]{7,40})\s*-->/;
const DRY_RUN = process.argv.includes('--dry-run');

const WORKSTREAMS = [
  {
    id: 'passthrough',
    title: '🔀 55.x: Verbatim pass-through for native cargo tauri commands',
    summary:
      'Forward upstream `cargo tauri` subcommands (`init`, `dev`, `build`, `icon`, `info`, `android`, `ios`, `signer`, `add`, `plugin`, `migrate`, `completions`) with full argument arrays and zero hand-rolled flag filtering.',
    checklist: [
      'Dispatch recognized upstream subcommands straight to `resolve_tauri_command()` in `builder/src/build/execute.rs`',
      'Remove the narrowed flag wrapper around `cargo tauri build` (`--target`, `--features`, `--ci`, `--no-sign`, `--config`, `--bundles`, etc. pass verbatim)',
      'Keep `taurifier init` 100% pure upstream `cargo tauri init`',
      'Add unit tests verifying argument arrays are forwarded untouched',
    ],
  },
  {
    id: 'wrap-command',
    title: '📦 55.x: Introduce dedicated taurifier wrap <url> command & drop --scaffold',
    summary:
      'Replace `--scaffold` with a clean, purpose-named `taurifier wrap <url>` command that scaffolds and stamps a Taurifier web-wrapper project (`tauri.conf.json`, `taurifier-options.json`, `inject.js`, `adguard`, `--crate`, `--catalogue`).',
    checklist: [
      'Implement `taurifier wrap <url> [out] [options...]` reusing the existing prepare/stamp pipeline',
      'Remove `--scaffold` and obsolete positional flag translations for the `55.x` major bump',
      'Ensure `taurifier wrap` writes clean `tauri.conf.json` so subsequent `taurifier build` / `taurifier dev` work with zero extra flags',
      'Add unit tests covering URL normalization, display-name space preservation, and crate/option stamping',
    ],
  },
  {
    id: 'slim-cli',
    title: '🧹 55.x: Slim CLI to Taurifier-only commands (resolve, normalize, sanitize, crates, catalogue)',
    summary:
      'Keep Taurifier-owned subcommands strictly focused on capabilities upstream Tauri does not provide, avoiding duplicate or conflicting flag names (`--config`, `--version`, `--features`, `--bundles`).',
    checklist: [
      'Keep only `wrap`, `resolve`, `normalize`, `sanitize`, `crates`, and `catalogue` as Taurifier-owned commands',
      'Audit flag collisions against upstream `cargo tauri` (`--version`, `--config`, `--features`, `--bundles`)',
      'Update `--help` / usage output to clearly separate native Tauri pass-throughs from Taurifier commands',
      'Keep `node-wrapper/` zero-dependency pass-through intact',
    ],
  },
  {
    id: 'docs-migration',
    title: '📚 55.x: Update docs, portal CLI reference, and 54.x → 55.x migration guide',
    summary:
      'Refresh `README.md`, `API.md`, `HACKING.md`, `CHANGELOG.md`, and `portal/_docs/` so every command matches the `55.x` Rust CLI, with a clear migration table from `54.x` (`--scaffold` / `--targets` → `wrap` / `build --bundles`).',
    checklist: [
      'Update `portal/_docs/user/cli-reference.md` directly against `builder/src/main.rs`',
      'Add a `54.x → 55.x` migration guide mapping removed flags to native Tauri equivalents',
      'Update `README.md`, `API.md`, `HACKING.md`, and `ROADMAP.md`',
      'Run `format:md` and verify zero hard-wrapped prose or stale references',
    ],
  },
  {
    id: 'cross-os-verify',
    title: '🧪 55.x: Verify CLI pass-through and wrap command across Linux/macOS/Windows',
    summary:
      'Prove the `55.x` CLI end-to-end across desktop and mobile targets before tagging `v55.0.0-rc.1`.',
    checklist: [
      'Verify `taurifier info`, `taurifier init`, `taurifier wrap <url>`, and `taurifier build --dry-run` on Linux, macOS, and Windows',
      'Confirm `taurifier android` / `taurifier ios` pass through cleanly to upstream Tauri CLI',
      'Verify zero compiler warnings (`cargo check -D warnings`) and full Rust + wrapper test suite pass',
      'Tag `v55.0.0-rc.1` and verify complete release asset set before promoting `v55.0.0`',
    ],
  },
];

function ghHeaders() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'taurifier-55-tracker',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function buildParentIssueBody(latestSha) {
  const today = new Date().toISOString().slice(0, 10);
  return [
    'Living tracker for **Taurifier `55.x`** — shifting to a **Tauri-native CLI** where upstream `cargo tauri` commands pass through verbatim and web-wrapper creation moves to a dedicated **`taurifier wrap <url>`** command (dropping `--scaffold`).',
    '',
    '## 📊 Status At A Glance',
    '',
    '| Area | Target | State | Notes |',
    '| --- | --- | --- | --- |',
    '| Milestone | `55.x` | ⏳ Planned | Follows `54.x` (Rust builder) and precedes `56.x` (Tauri v3) |',
    '| Upstream Pass-Through | `cargo tauri` | 🔄 Scoped | Full arg arrays forwarded verbatim — zero flag drift |',
    '| Web-Wrapper Init | `taurifier wrap <url>` | 🔄 Scoped | Replaces `--scaffold`; stamps options/crates/inject/adguard |',
    `| Branch | \`${TRACK_BRANCH}\` | 🔄 Active | Updated on \`${TRACK_BRANCH}\` pushes & daily \`13:30 UTC\` (\`${today}\`) |`,
    '',
    '## 🧭 Command Routing Architecture',
    '',
    '```mermaid',
    'flowchart LR',
    '  CLI["taurifier <cmd> [args...]"] --> Route{"Command Type"}',
    '  Route -->|"init / dev / build / icon / info / android / ios / signer / add / plugin / migrate / completions"| Tauri["cargo tauri <cmd> [args...] (verbatim)"]',
    '  Route -->|"wrap <url>"| Wrap["Taurifier Wrap Pipeline (template + options + crates)"]',
    '  Route -->|"resolve / normalize / sanitize / crates / catalogue"| Extras["Taurifier-Only Helpers"]',
    '```',
    '',
    '## 🗺️ Command Surface (`54.x` → `55.x`)',
    '',
    '| Command | Owner | Notes |',
    '| --- | --- | --- |',
    '| `init`, `dev`, `build`, `icon`, `info` | Upstream `cargo tauri` | Verbatim pass-through with all upstream flags |',
    '| `android`, `ios`, `signer`, `add`, `plugin`, `migrate`, `completions` | Upstream `cargo tauri` | Verbatim pass-through with all upstream flags |',
    '| `wrap <url> [out] [options...]` | Taurifier | Dedicated web-wrapper generator (replaces `--scaffold`) |',
    '| `resolve`, `normalize`, `sanitize`, `crates`, `catalogue` | Taurifier | Capabilities upstream Tauri does not provide |',
    '',
    '## ✅ Master Checklist',
    '',
    '- [ ] Complete verbatim pass-through for native `cargo tauri` commands',
    '- [ ] Implement `taurifier wrap <url>` and remove `--scaffold`',
    '- [ ] Slim CLI to Taurifier-only commands with zero flag collisions',
    '- [ ] Update docs, portal CLI reference, and `54.x → 55.x` migration guide',
    '- [ ] Verify across Linux, macOS, and Windows before tagging `v55.0.0-rc.1`',
    '',
    `<!-- TAURIFIER_55_LAST_SHA:${latestSha} -->`,
  ].join('\n');
}

function buildWorkstreamBody(ws, parentNumber) {
  return [
    `${ws.summary}`,
    '',
    `- **Parent tracker:** #${parentNumber}`,
    `- **Target milestone:** \`55.x\``,
    '',
    '## ✅ Checklist',
    '',
    ...ws.checklist.map((item) => `- [ ] ${item}`),
    '',
    `<!-- TAURIFIER_55_WORKSTREAM:${ws.id} -->`,
  ].join('\n');
}

function buildProgressComment(newCommits, compare, audit) {
  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    `## 🛠️ Daily Code Evaluation — \`${BASE_BRANCH}...${TRACK_BRANCH}\` (\`${today}\`)`,
    '',
    '### 📊 Branch Comparison',
    '',
    '| Metric | Value |',
    '| --- | --- |',
    `| Commits ahead of \`${BASE_BRANCH}\` | \`${compare.aheadBy}\` |`,
    `| Commits behind \`${BASE_BRANCH}\` | \`${compare.behindBy}\` |`,
    `| Files changed vs \`${BASE_BRANCH}\` | \`${compare.filesChanged}\` |`,
    `| New commits since last check | \`${newCommits.length}\` |`,
    '',
    '### 🔍 Code Audit (Needed vs Completed on `' + TRACK_BRANCH + '`)',
    '',
    '| Requirement | Status | Evidence |',
    '| --- | --- | --- |',
    ...audit.map((row) => `| ${row.label} | ${row.done ? '✅ Done' : '⏳ Needed'} | ${row.evidence} |`),
    '',
  ];

  if (compare.files.length > 0) {
    lines.push('### 📂 Changed Files');
    lines.push('');
    for (const f of compare.files.slice(0, 20)) {
      lines.push(`- \`${f.status}\` \`${f.filename}\` (+\`${f.additions}\` / -\`${f.deletions}\`)`);
    }
    if (compare.files.length > 20) {
      lines.push(`- _…and ${compare.files.length - 20} more file(s)._`);
    }
    lines.push('');
  }

  lines.push('### 📝 Commits');
  lines.push('');
  if (newCommits.length === 0) {
    lines.push(`- _No new commits on \`${TRACK_BRANCH}\` since last check._`);
  } else {
    for (const c of newCommits.slice(0, 20)) {
      lines.push(`- \`${c.date}\` [\`${c.shortSha}\`](${c.url}) — ${c.title}`);
    }
    if (newCommits.length > 20) {
      lines.push(`- _…and ${newCommits.length - 20} more commit(s)._`);
    }
  }
  return lines.join('\n');
}

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: ghHeaders() });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}${body ? `: ${body.slice(0, 200)}` : ''}`);
  }
  return res.json();
}

async function fetchBranchCompare() {
  const data = await fetchJson(COMPARE_API);
  const files = Array.isArray(data.files) ? data.files : [];
  return {
    aheadBy: Number(data.ahead_by ?? 0),
    behindBy: Number(data.behind_by ?? 0),
    filesChanged: files.length,
    files: files.map((f) => ({
      filename: String(f.filename ?? ''),
      status: String(f.status ?? 'modified'),
      additions: Number(f.additions ?? 0),
      deletions: Number(f.deletions ?? 0),
    })),
  };
}

async function fetchRepoText(filePath, ref) {
  try {
    const data = await fetchJson(`${CONTENTS_API}/${filePath}?ref=${encodeURIComponent(ref)}`);
    if (!data.content) return '';
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

async function evaluateCode(ref) {
  const [mainRs, cliRs, executeRs, cliRefMd] = await Promise.all([
    fetchRepoText('builder/src/main.rs', ref),
    fetchRepoText('builder/src/options/cli.rs', ref),
    fetchRepoText('builder/src/build/execute.rs', ref),
    fetchRepoText('portal/_docs/user/cli-reference.md', ref),
  ]);

  const hasScaffold = mainRs.includes('"--scaffold"') || cliRs.includes('"--scaffold"');
  const hasWrapCmd = /\b"wrap"\b/.test(mainRs);
  const nativeCmds = ['init', 'dev', 'build', 'icon', 'info', 'android', 'ios', 'signer', 'add', 'plugin', 'migrate', 'completions'];
  const forwardedCount = nativeCmds.filter((cmd) => new RegExp(`"${cmd}"`).test(mainRs) || new RegExp(`"${cmd}"`).test(executeRs)).length;
  const docsMentionWrap = /\btaurifier wrap\b/.test(cliRefMd);

  return [
    {
      label: 'Remove `--scaffold` from Rust CLI',
      done: !hasScaffold,
      evidence: hasScaffold ? '`--scaffold` still present in `builder/src/main.rs` / `cli.rs`' : 'Removed from parser & usage',
    },
    {
      label: 'Add `taurifier wrap <url>` command',
      done: hasWrapCmd,
      evidence: hasWrapCmd ? 'Found `"wrap"` dispatch in `builder/src/main.rs`' : 'Not yet present in `builder/src/main.rs`',
    },
    {
      label: 'Forward native `cargo tauri` subcommands verbatim',
      done: forwardedCount === nativeCmds.length,
      evidence: `Matched \`${forwardedCount}/${nativeCmds.length}\` upstream subcommand names in \`builder/src/\``,
    },
    {
      label: 'Update `portal/_docs/user/cli-reference.md` for `55.x`',
      done: docsMentionWrap,
      evidence: docsMentionWrap ? 'Documents `taurifier wrap`' : 'Still documents `54.x` flags',
    },
  ];
}

async function fetchCommits() {
  const data = await fetchJson(COMMITS_API);
  if (!Array.isArray(data)) throw new Error('Unexpected commits payload.');
  return data.map((entry) => ({
    sha: String(entry.sha ?? ''),
    shortSha: String(entry.sha ?? '').slice(0, 7),
    date: String(entry.commit?.author?.date ?? '').slice(0, 10),
    url: String(entry.html_url ?? ''),
    title: String(entry.commit?.message ?? '').split('\n')[0].trim(),
  }));
}

async function findParentIssue() {
  const issues = await fetchJson(`${ISSUE_API}?state=open&per_page=100`);
  if (!Array.isArray(issues)) return null;
  return issues.find((i) => !i.pull_request && i.title === ISSUE_TITLE) ?? null;
}

async function listSubIssues(parentNumber) {
  try {
    const data = await fetchJson(`${ISSUE_API}/${parentNumber}/sub_issues?per_page=100`);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function ensureWorkstreamSubIssues(parentNumber, existingSubIssues) {
  let attached = 0;
  for (const ws of WORKSTREAMS) {
    const already = existingSubIssues.some(
      (s) =>
        String(s.body ?? '').includes(`<!-- TAURIFIER_55_WORKSTREAM:${ws.id} -->`) ||
        String(s.title ?? '') === ws.title
    );
    if (already) continue;

    if (DRY_RUN) {
      console.log(`[DRY-RUN] Would create & attach sub-issue under #${parentNumber}: ${ws.title}`);
      attached += 1;
      continue;
    }

    const created = await fetchJson(ISSUE_API, {
      method: 'POST',
      body: JSON.stringify({ title: ws.title, body: buildWorkstreamBody(ws, parentNumber) }),
    });
    await fetchJson(`${ISSUE_API}/${parentNumber}/sub_issues`, {
      method: 'POST',
      body: JSON.stringify({ sub_issue_id: created.id }),
    });
    existingSubIssues.push(created);
    console.log(`Attached sub-issue #${created.number} to parent #${parentNumber}: ${ws.title}`);
    attached += 1;
  }
  return attached;
}

async function main() {
  const [commits, compare, audit] = await Promise.all([
    fetchCommits(),
    fetchBranchCompare(),
    evaluateCode(TRACK_BRANCH),
  ]);
  if (commits.length === 0) {
    console.log('No commits returned.');
    return;
  }
  const latestSha = commits[0].sha;
  const existing = await findParentIssue();

  if (!existing) {
    const body = buildParentIssueBody(latestSha);
    const seedComment = buildProgressComment([], compare, audit);
    if (DRY_RUN) {
      console.log(`[DRY-RUN] Would create parent issue "${ISSUE_TITLE}" in ${REPO}`);
      console.log(body);
      console.log('\n--- Seed Evaluation Comment ---\n');
      console.log(seedComment);
      console.log('\n--- Planned Workstream Sub-Issues ---\n');
      for (const ws of WORKSTREAMS) console.log(`- ${ws.title}`);
      return;
    }
    const created = await fetchJson(ISSUE_API, {
      method: 'POST',
      body: JSON.stringify({ title: ISSUE_TITLE, body }),
    });
    await fetchJson(`${ISSUE_API}/${created.number}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: seedComment }),
    });
    const attached = await ensureWorkstreamSubIssues(created.number, []);
    console.log(`Created parent issue #${created.number} (${created.html_url}) with ${attached} sub-issue(s).`);
    return;
  }

  const subIssues = await listSubIssues(existing.number);
  const attached = await ensureWorkstreamSubIssues(existing.number, subIssues);

  const match = String(existing.body ?? '').match(SHA_MARKER_RE);
  const lastSha = match ? match[1] : '';
  const idx = lastSha ? commits.findIndex((c) => c.sha.startsWith(lastSha)) : 5;
  const newCommits = idx === -1 ? commits : commits.slice(0, idx);

  if (newCommits.length === 0 && compare.aheadBy === 0 && !DRY_RUN) {
    console.log(
      `Issue #${existing.number} is up to date (last SHA ${lastSha.slice(0, 7)}, ${TRACK_BRANCH} has 0 commits ahead of ${BASE_BRANCH}, ${attached} new sub-issue(s)).`
    );
    return;
  }

  const comment = buildProgressComment(newCommits, compare, audit);
  const updatedBody = match
    ? existing.body.replace(SHA_MARKER_RE, `<!-- TAURIFIER_55_LAST_SHA:${latestSha} -->`)
    : `${existing.body ?? ''}\n\n<!-- TAURIFIER_55_LAST_SHA:${latestSha} -->`;

  if (DRY_RUN) {
    console.log(`[DRY-RUN] Would comment on issue #${existing.number} (${compare.aheadBy} ahead, ${newCommits.length} new):`);
    console.log(comment);
    return;
  }

  await fetchJson(`${ISSUE_API}/${existing.number}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body: comment }),
  });
  await fetchJson(`${ISSUE_API}/${existing.number}`, {
    method: 'PATCH',
    body: JSON.stringify({ body: updatedBody }),
  });
  console.log(`Updated issue #${existing.number} with ${newCommits.length} new commit(s) (latest ${latestSha.slice(0, 7)}).`);
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
