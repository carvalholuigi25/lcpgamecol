#!/usr/bin/env node
// Runs the Jest unit tests with coverage and writes the results as HTML and Markdown.
//
//   npm run test:report                 # every test
//   npm run test:report -- src/theme    # extra arguments go to Jest (paths, -t "name", ...)
//
// Output (reports/tests/, git-ignored):
//   report.html         test results and coverage summary, one self-contained page
//   report.md           the same as Markdown (for pull requests and CI summaries)
//   results.json        Jest's raw JSON results
//   coverage/index.html Istanbul's line-by-line coverage browser
//
// The exit code is Jest's, so CI fails when a test fails. With GITHUB_STEP_SUMMARY set the
// Markdown is also appended to the GitHub Actions job summary.

import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'reports', 'tests');
const resultsFile = path.join(outDir, 'results.json');
const coverageDir = path.join(outDir, 'coverage');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// jest's "exports" hide bin/jest.js, so find it through package.json's "bin" field.
const jestPackage = createRequire(path.join(root, 'package.json')).resolve('jest/package.json');
const jestBin = path.join(
  path.dirname(jestPackage),
  JSON.parse(readFileSync(jestPackage, 'utf8')).bin,
);
const jestArgs = [
  jestBin,
  '--ci',
  '--json',
  `--outputFile=${resultsFile}`,
  '--coverage',
  `--coverageDirectory=${coverageDir}`,
  '--coverageReporters=json-summary',
  '--coverageReporters=html',
  '--coverageReporters=text-summary',
  '--collectCoverageFrom=src/**/*.{ts,tsx}',
  '--collectCoverageFrom=!src/**/*.test.{ts,tsx}',
  '--collectCoverageFrom=!src/**/*.d.ts',
  ...process.argv.slice(2),
];

console.log('Running unit tests with coverage...\n');
const run = spawnSync(process.execPath, jestArgs, { cwd: root, stdio: 'inherit' });
const exitCode = run.status ?? 1;

if (!existsSync(resultsFile)) {
  console.error('\nJest wrote no results; no report was generated.');
  process.exit(exitCode || 1);
}

const results = JSON.parse(readFileSync(resultsFile, 'utf8'));
const summaryFile = path.join(coverageDir, 'coverage-summary.json');
const coverage = existsSync(summaryFile) ? JSON.parse(readFileSync(summaryFile, 'utf8')) : null;

const report = buildReport(results, coverage);
writeFileSync(path.join(outDir, 'report.md'), toMarkdown(report));
writeFileSync(path.join(outDir, 'report.html'), toHtml(report));
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, toMarkdown(report));

console.log(`\nReports written to ${path.relative(root, outDir)}${path.sep}`);
console.log(`  report.html  report.md  results.json  coverage${path.sep}index.html`);
process.exit(exitCode);

// --- Report model --------------------------------------------------------------------------

function buildReport(results, coverage) {
  const suites = results.testResults
    .map((suite) => {
      const tests = suite.assertionResults.map((test) => ({
        name: [...test.ancestorTitles, test.title].join(' › '),
        status: test.status,
        duration: test.duration ?? 0,
        failure: (test.failureMessages ?? []).map(stripAnsi).join('\n'),
      }));
      return {
        file: path.relative(root, suite.name).split(path.sep).join('/'),
        status: suite.status,
        duration: (suite.endTime ?? 0) - (suite.startTime ?? 0),
        // A suite that fails to load (syntax error, missing module) has no tests, only a message.
        message: tests.length === 0 ? stripAnsi(suite.message ?? '') : '',
        tests,
      };
    })
    .sort((a, b) => a.file.localeCompare(b.file));

  const files = coverage
    ? Object.entries(coverage)
        .filter(([file]) => file !== 'total')
        .map(([file, metrics]) => ({
          file: path.relative(root, file).split(path.sep).join('/'),
          ...pickMetrics(metrics),
        }))
        .sort((a, b) => a.lines - b.lines || a.file.localeCompare(b.file))
    : [];

  return {
    generatedAt: new Date().toISOString(),
    success: results.success,
    totals: {
      suites: results.numTotalTestSuites,
      failedSuites: results.numFailedTestSuites,
      tests: results.numTotalTests,
      passed: results.numPassedTests,
      failed: results.numFailedTests,
      skipped: results.numPendingTests + (results.numTodoTests ?? 0),
      duration: Date.now() - results.startTime,
    },
    suites,
    coverage: coverage ? pickMetrics(coverage.total) : null,
    files,
  };
}

function pickMetrics(metrics) {
  return {
    lines: metrics.lines.pct,
    statements: metrics.statements.pct,
    functions: metrics.functions.pct,
    branches: metrics.branches.pct,
  };
}

function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;]*m/g, '');
}

// Function declarations (hoisted): the report is built before this point in the file runs.
function seconds(ms) {
  return `${(ms / 1000).toFixed(2)} s`;
}

function pct(value) {
  return typeof value === 'number' ? `${value.toFixed(1)}%` : '—';
}

function icon(status) {
  return { passed: '✅', failed: '❌', pending: '⏭️', todo: '📝' }[status] ?? '⏭️';
}

// --- Markdown ------------------------------------------------------------------------------

function toMarkdown(report) {
  const { totals, coverage } = report;
  const lines = [
    `# Unit test report ${report.success ? '✅' : '❌'}`,
    '',
    `Generated ${report.generatedAt}`,
    '',
    '| Suites | Tests | Passed | Failed | Skipped | Duration |',
    '| ---: | ---: | ---: | ---: | ---: | ---: |',
    `| ${totals.suites} | ${totals.tests} | ${totals.passed} | ${totals.failed} | ${totals.skipped} | ${seconds(totals.duration)} |`,
    '',
  ];

  if (coverage) {
    lines.push(
      '## Coverage',
      '',
      '| Lines | Statements | Functions | Branches |',
      '| ---: | ---: | ---: | ---: |',
      `| ${pct(coverage.lines)} | ${pct(coverage.statements)} | ${pct(coverage.functions)} | ${pct(coverage.branches)} |`,
      '',
    );
  }

  const failures = report.suites.flatMap((suite) => [
    ...(suite.message ? [{ name: suite.file, failure: suite.message }] : []),
    ...suite.tests
      .filter((test) => test.status === 'failed')
      .map((test) => ({ name: `${suite.file} › ${test.name}`, failure: test.failure })),
  ]);
  if (failures.length) {
    lines.push('## Failures', '');
    for (const { name, failure } of failures) {
      lines.push(`### ${name}`, '', '```text', failure.trim(), '```', '');
    }
  }

  lines.push('## Test suites', '');
  for (const suite of report.suites) {
    const passed = suite.tests.filter((test) => test.status === 'passed').length;
    lines.push(
      `<details><summary>${icon(suite.status)} <code>${suite.file}</code> — ${passed}/${suite.tests.length} passed in ${seconds(suite.duration)}</summary>`,
      '',
      ...suite.tests.map((test) => `- ${icon(test.status)} ${test.name.replace(/\|/g, '\\|')}`),
      '',
      '</details>',
      '',
    );
  }

  if (report.files.length) {
    lines.push(
      '## Coverage by file',
      '',
      '| File | Lines | Statements | Functions | Branches |',
      '| --- | ---: | ---: | ---: | ---: |',
      ...report.files.map(
        (file) =>
          `| \`${file.file}\` | ${pct(file.lines)} | ${pct(file.statements)} | ${pct(file.functions)} | ${pct(file.branches)} |`,
      ),
      '',
    );
  }
  return lines.join('\n');
}

// --- HTML ----------------------------------------------------------------------------------

function escapeHtml(text) {
  return String(text).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
}

function coverageClass(value) {
  if (typeof value !== 'number') return '';
  if (value >= 80) return 'good';
  if (value >= 50) return 'fair';
  return 'poor';
}

function toHtml(report) {
  const { totals, coverage } = report;
  const card = (label, value, tone = '') =>
    `<div class="card ${tone}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const metric = (value) => `<td class="num ${coverageClass(value)}">${pct(value)}</td>`;

  const suites = report.suites
    .map((suite) => {
      const tests = suite.tests
        .map(
          (test) => `<li class="${test.status}">
            <span>${icon(test.status)} ${escapeHtml(test.name)}</span>
            <small>${test.duration} ms</small>
            ${test.failure ? `<pre>${escapeHtml(test.failure)}</pre>` : ''}
          </li>`,
        )
        .join('');
      const passed = suite.tests.filter((test) => test.status === 'passed').length;
      return `<details ${suite.status === 'failed' ? 'open' : ''} class="suite ${suite.status}">
        <summary>${icon(suite.status)} <code>${escapeHtml(suite.file)}</code>
          <small>${passed}/${suite.tests.length} passed · ${seconds(suite.duration)}</small></summary>
        ${suite.message ? `<pre>${escapeHtml(suite.message)}</pre>` : ''}
        <ul>${tests}</ul>
      </details>`;
    })
    .join('\n');

  const files = report.files
    .map(
      (file) =>
        `<tr><td><code>${escapeHtml(file.file)}</code></td>${metric(file.lines)}${metric(file.statements)}${metric(file.functions)}${metric(file.branches)}</tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Unit test report</title>
<style>
  :root { color-scheme: light dark; --bg: #f4f5ef; --panel: #fffefa; --ink: #202823; --muted: #747e75;
    --line: #dfe4da; --ok: #245f48; --bad: #c2412d; --warn: #b7791f; }
  @media (prefers-color-scheme: dark) { :root { --bg: #151d1c; --panel: #202a28; --ink: #edf4f0;
    --muted: #a6b4ad; --line: #3a4944; --ok: #78b89a; --bad: #ff8a7a; --warn: #e5c46e; } }
  body { margin: 0; padding: 24px; background: var(--bg); color: var(--ink);
    font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1080px; margin: 0 auto; display: grid; gap: 20px; }
  h1 { margin: 0; } h2 { margin: 8px 0 0; font-size: 1.15rem; }
  .muted, small { color: var(--muted); }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 12px 16px; }
  .card span { display: block; color: var(--muted); font-size: .85rem; }
  .card strong { font-size: 1.5rem; }
  .card.ok strong, .good { color: var(--ok); } .card.bad strong, .poor { color: var(--bad); } .fair { color: var(--warn); }
  .suite { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 10px 16px; }
  .suite.failed { border-color: var(--bad); }
  summary { cursor: pointer; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  summary small { margin-left: auto; }
  ul { list-style: none; padding: 0; margin: 8px 0 0; }
  li { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 4px 0; border-top: 1px solid var(--line); }
  li.failed span { color: var(--bad); font-weight: 600; }
  pre { grid-column: 1 / -1; overflow: auto; background: var(--bg); border-radius: 8px; padding: 10px;
    font-size: .8rem; white-space: pre-wrap; }
  table { width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--line);
    border-radius: 12px; overflow: hidden; }
  th, td { padding: 6px 12px; border-bottom: 1px solid var(--line); text-align: left; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  a { color: var(--ok); }
</style>
</head>
<body>
<main>
  <header>
    <h1>${report.success ? '✅' : '❌'} Unit test report</h1>
    <p class="muted">Generated ${escapeHtml(report.generatedAt)}${coverage ? ' · <a href="coverage/index.html">Line-by-line coverage</a>' : ''}</p>
  </header>
  <section class="cards">
    ${card('Suites', `${totals.suites - totals.failedSuites}/${totals.suites}`, totals.failedSuites ? 'bad' : 'ok')}
    ${card('Tests', totals.tests)}
    ${card('Passed', totals.passed, 'ok')}
    ${card('Failed', totals.failed, totals.failed ? 'bad' : '')}
    ${card('Skipped', totals.skipped)}
    ${card('Duration', seconds(totals.duration))}
  </section>
  ${
    coverage
      ? `<h2>Coverage</h2>
  <section class="cards">
    ${card('Lines', pct(coverage.lines), coverageClass(coverage.lines) === 'poor' ? 'bad' : 'ok')}
    ${card('Statements', pct(coverage.statements))}
    ${card('Functions', pct(coverage.functions))}
    ${card('Branches', pct(coverage.branches))}
  </section>`
      : ''
  }
  <h2>Test suites</h2>
  ${suites}
  ${
    files
      ? `<h2>Coverage by file</h2>
  <table>
    <thead><tr><th>File</th><th class="num">Lines</th><th class="num">Statements</th><th class="num">Functions</th><th class="num">Branches</th></tr></thead>
    <tbody>${files}</tbody>
  </table>`
      : ''
  }
</main>
</body>
</html>
`;
}
