#!/usr/bin/env node
/**
 * Tracks upstream tauri-apps/tauri@v3 commits via a single open GitHub issue
 * in HELIX-Origin-Dev/Taurifier (no daily commits to main).
 *
 * - Creates the tracking issue if none exists with the master checklist.
 * - On subsequent runs, if new commits appear after <!-- TAURI_V3_LAST_SHA:... -->:
 *   - Posts a follow-up comment (no checkboxes, emoji-headed sections).
 *   - Updates only the hidden SHA marker in the issue body.
 *
 * Usage:
 *   node scripts/track-tauri-v3.mjs [--dry-run]
 */
const REPO = process.env.TRACKER_REPO || 'HELIX-Origin-Dev/Taurifier';
const ISSUE_TITLE = '🦀 Tauri v3 Migration Tracker (56.x)';
const UPSTREAM_API = 'https://api.github.com/repos/tauri-apps/tauri/commits?sha=v3&per_page=80';
const ISSUE_API = `https://api.github.com/repos/${REPO}/issues`;
const SHA_MARKER_RE = /<!--\s*TAURI_V3_LAST_SHA:([a-f0-9]{7,40})\s*-->/;
const BREAKING_RE = /^(refactor|feat|fix|chore|build)(\([^)]*\))?!:/;
const DRY_RUN = process.argv.includes('--dry-run');

function ghHeaders() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'taurifier-v3-tracker',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function escapeCell(text) {
  return text.replace(/\|/g, '\\|');
}

function buildInitialIssueBody(commits) {
  const latestSha = commits[0]?.sha ?? '';
  const breaking = commits.filter((c) => BREAKING_RE.test(c.title));
  const today = new Date().toISOString().slice(0, 10);

  const lines = [
    `Living tracker for **Taurifier \`56.x\`**, automatically updated daily from [\`tauri-apps/tauri@v3\`](https://github.com/tauri-apps/tauri/tree/v3).`,
    '',
    '## 📊 Status At A Glance',
    '',
    '| Area | Target | State | Notes |',
    '| --- | --- | --- | --- |',
    `| Upstream Branch | \`tauri-apps/tauri@v3\` | 🔄 Active | Checked daily at \`13:00 UTC\` (last checked \`${today}\`) |`,
    '| Taurifier Target | `56.x` | ⏳ Queued | Follows `54.x` (Rust builder) and `55.x` (Tauri-native CLI + `wrap`) |',
    '| Breaking Commits Seen | Latest 80 commits | `' + breaking.length + '` | Listed below and in follow-up comments |',
    '',
    '## 🧭 Migration Readiness Flow',
    '',
    '```mermaid',
    'flowchart LR',
    '  Track["Track upstream tauri-apps/tauri@v3"] --> Classify["Classify breaking vs runtime changes"]',
    '  Classify --> Audit["Audit template/app and builder/"]',
    '  Audit --> Native55["Complete 55.x native CLI pass-through"]',
    '  Native55 --> Branch56["Prototype Taurifier 56.x on v3 branch"]',
    '  Branch56 --> Verify["Verify desktop + mobile builds"]',
    '```',
    '',
    '## ✅ Migration Checklist',
    '',
    '- [ ] Complete `55.x` Tauri-native CLI pass-through and `taurifier wrap <url>`',
    '- [ ] Audit `tauri_utils::acl::Value` removal (`#15484`) across template and companion crates',
    '- [ ] Audit `ExecutionContext::Remote` → `UrlScope` (`#16747`) in `template/app/`',
    '- [ ] Audit closure-based runtime API (`#16767`) for custom runtime hooks',
    '- [ ] Audit `v1` config feature gating (`#16743`) and macOS-gated `file_associations_plist` (`#16744`)',
    '- [ ] Evaluate optional CEF runtime support alongside `tauri-runtime-wry`',
    '- [ ] Prototype `56.x` build against `v3` and verify desktop + mobile CI legs',
    '',
    `<!-- TAURI_V3_LAST_SHA:${latestSha} -->`,
  ];
  return lines.join('\n');
}

function buildUpdateComment(newCommits) {
  const breaking = newCommits.filter((c) => BREAKING_RE.test(c.title));
  const today = new Date().toISOString().slice(0, 10);

  const lines = [
    `## 🔍 Upstream \`tauri-apps/tauri@v3\` Update (\`${today}\`)`,
    '',
    `- **New commits detected:** \`${newCommits.length}\``,
    `- **Breaking-change commits (\`!:\`):** \`${breaking.length}\``,
    '',
  ];

  if (breaking.length > 0) {
    lines.push('### ⚠️ Breaking Changes');
    lines.push('');
    lines.push('| Date | Commit | Summary |');
    lines.push('| --- | --- | --- |');
    for (const c of breaking) {
      lines.push(`| \`${c.date}\` | [\`${c.shortSha}\`](${c.url}) | ${escapeCell(c.title)} |`);
    }
    lines.push('');
  }

  lines.push('### 📝 Commits');
  lines.push('');
  for (const c of newCommits.slice(0, 25)) {
    lines.push(`- \`${c.date}\` [\`${c.shortSha}\`](${c.url}) — ${c.title}`);
  }
  if (newCommits.length > 25) {
    lines.push(`- _…and ${newCommits.length - 25} more commit(s) on \`tauri-apps/tauri@v3\`._`);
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

async function fetchUpstreamCommits() {
  const data = await fetchJson(UPSTREAM_API);
  if (!Array.isArray(data)) throw new Error('Unexpected upstream commits payload.');
  return data.map((entry) => ({
    sha: String(entry.sha ?? ''),
    shortSha: String(entry.sha ?? '').slice(0, 7),
    date: String(entry.commit?.author?.date ?? '').slice(0, 10),
    url: String(entry.html_url ?? ''),
    title: String(entry.commit?.message ?? '').split('\n')[0].trim(),
  }));
}

async function findOpenTrackerIssue() {
  const issues = await fetchJson(`${ISSUE_API}?state=open&per_page=100`);
  if (!Array.isArray(issues)) return null;
  return issues.find((i) => !i.pull_request && i.title === ISSUE_TITLE) ?? null;
}

function buildBreakingSubIssueBody(commit, parentNumber) {
  return [
    `Upstream breaking change detected on [\`tauri-apps/tauri@v3\`](${commit.url}) affecting **Taurifier \`56.x\`** (parent tracker: #${parentNumber}).`,
    '',
    '## 🔍 Upstream Change',
    '',
    `- **Commit:** [\`${commit.shortSha}\`](${commit.url}) (\`${commit.date}\`)`,
    `- **Summary:** ${commit.title}`,
    '',
    '## ✅ Adaptation Checklist',
    '',
    '- [ ] Review upstream diff for API/template impact',
    '- [ ] Update `builder/` or `template/app/` as needed for `56.x`',
    '- [ ] Check companion crates for compatibility',
    '- [ ] Verify affected desktop/mobile builds',
    '',
    `<!-- TAURI_V3_COMMIT_SHA:${commit.sha} -->`,
  ].join('\n');
}

async function listSubIssues(parentNumber) {
  try {
    const data = await fetchJson(`${ISSUE_API}/${parentNumber}/sub_issues?per_page=100`);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function ensureBreakingSubIssue(parentNumber, commit, existingSubIssues) {
  const already = existingSubIssues.some(
    (s) =>
      String(s.body ?? '').includes(`<!-- TAURI_V3_COMMIT_SHA:${commit.sha} -->`) ||
      String(s.title ?? '').includes(commit.shortSha)
  );
  if (already) return false;

  const title = `⚠️ v3 Breaking: ${commit.title} (${commit.shortSha})`.slice(0, 200);
  const body = buildBreakingSubIssueBody(commit, parentNumber);

  if (DRY_RUN) {
    console.log(`[DRY-RUN] Would create & attach sub-issue under #${parentNumber}: ${title}`);
    return true;
  }

  const created = await fetchJson(ISSUE_API, {
    method: 'POST',
    body: JSON.stringify({ title, body }),
  });
  await fetchJson(`${ISSUE_API}/${parentNumber}/sub_issues`, {
    method: 'POST',
    body: JSON.stringify({ sub_issue_id: created.id }),
  });
  existingSubIssues.push(created);
  console.log(`Attached sub-issue #${created.number} to parent #${parentNumber}: ${title}`);
  return true;
}

async function main() {
  const commits = await fetchUpstreamCommits();
  if (commits.length === 0) {
    console.log('No upstream commits returned.');
    return;
  }
  const latestSha = commits[0].sha;
  const existing = await findOpenTrackerIssue();

  if (!existing) {
    const body = buildInitialIssueBody(commits);
    const seedComment = buildUpdateComment(commits.slice(0, 15));
    const seedBreaking = commits.filter((c) => BREAKING_RE.test(c.title));
    if (DRY_RUN) {
      console.log(`[DRY-RUN] Would create issue "${ISSUE_TITLE}" in ${REPO}`);
      console.log(body);
      console.log('\n--- Seed Comment ---\n');
      console.log(seedComment);
      if (seedBreaking.length > 0) {
        console.log('\n--- Planned Breaking-Change Sub-Issues ---\n');
        for (const bc of seedBreaking) {
          console.log(`- ⚠️ v3 Breaking: ${bc.title} (${bc.shortSha})`);
        }
      }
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
    const subIssues = [];
    for (const bc of seedBreaking) {
      await ensureBreakingSubIssue(created.number, bc, subIssues);
    }
    console.log(
      `Created tracking issue #${created.number} (${created.html_url}) with ${seedBreaking.length} breaking-change sub-issue(s).`
    );
    return;
  }

  const match = String(existing.body ?? '').match(SHA_MARKER_RE);
  const lastSha = match ? match[1] : '';
  const idx = lastSha ? commits.findIndex((c) => c.sha.startsWith(lastSha)) : 15;
  const newCommits = idx === -1 ? commits : commits.slice(0, idx);

  if (newCommits.length === 0) {
    console.log(`Issue #${existing.number} is already up to date (last SHA ${lastSha.slice(0, 7)}).`);
    return;
  }

  const newBreaking = newCommits.filter((c) => BREAKING_RE.test(c.title));
  const comment = buildUpdateComment(newCommits);
  const updatedBody = match
    ? existing.body.replace(SHA_MARKER_RE, `<!-- TAURI_V3_LAST_SHA:${latestSha} -->`)
    : `${existing.body ?? ''}\n\n<!-- TAURI_V3_LAST_SHA:${latestSha} -->`;

  if (DRY_RUN) {
    console.log(`[DRY-RUN] Would comment on issue #${existing.number} with ${newCommits.length} new commit(s):`);
    console.log(comment);
    for (const bc of newBreaking) {
      console.log(`[DRY-RUN] Would attach sub-issue under #${existing.number}: ${bc.title} (${bc.shortSha})`);
    }
    return;
  }

  await fetchJson(`${ISSUE_API}/${existing.number}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body: comment }),
  });
  if (newBreaking.length > 0) {
    const subIssues = await listSubIssues(existing.number);
    for (const bc of newBreaking) {
      await ensureBreakingSubIssue(existing.number, bc, subIssues);
    }
  }
  await fetchJson(`${ISSUE_API}/${existing.number}`, {
    method: 'PATCH',
    body: JSON.stringify({ body: updatedBody }),
  });
  console.log(
    `Updated issue #${existing.number} with ${newCommits.length} new commit(s) and ${newBreaking.length} breaking-change sub-issue(s) (latest ${latestSha.slice(0, 7)}).`
  );
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
