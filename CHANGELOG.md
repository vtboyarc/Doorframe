# Changelog

## v0.1.21 - Draft

- Search the traceability matrix, filter by gaps or findings, and download matching rows as CSV. Page through large results and follow the same selection in requirement details.
- Show labeled matrix rows and a compact project menu on phones. Add keyboard-accessible section links, clearer test results, and better print layouts to offline HTML reports.
- Speed up baseline comparisons by indexing linked work and tests. Keep unchanged words aligned when text is inserted or removed.
- Reject malformed ReqIF documents with location details and preserve namespaced elements and zero-padded references.
- Update Next.js in the web app and CLI, refresh type definitions, and resolve npm advisories in fast-xml-parser and cross-spawn. Use Vite's built-in TypeScript path resolution.
- Align the npm package, Docker image, and installation examples at 0.1.21.

## v0.1.20 - Draft

- Search findings by requirement ID, issue text, or recommendation while keeping search and filters through pagination and finding navigation.
- Show accurate matching requirements counts, add a clear-search control, and support keyboard scrolling of the requirements table. Ignore obsolete sort columns in shared URLs.
- Preserve JUnit suite-name and failure-message requirement links, and reject malformed XML before importing partial results.
- Deduplicate imported trace links with indexed lookups instead of repeatedly scanning all prior links.
- Check supported Node.js 20, 22, and 24 runtimes in CI, including production build and npm package checks on Node.js 24.

- Refresh compatible runtime and development dependencies, keeping the packaged CLI and web app on the same pinned Next.js and React versions.
- Align npm, Docker, and install examples with the next unpublished release version.

## v0.1.19 - Draft

- Update the aligned web/CLI Next runtime and vulnerable dependencies; upgrade CSV parsing to the patched 7.x line.

- Correct missing-verification guidance so it no longer suggests an unsupported manual-completion marker.
- Document verification methods versus linked evidence and add regression coverage without weakening verification checks.

## v0.1.18 - Draft

- Support `doorframe serve -p <port>` (and `server`) and reject invalid port options; document npm, source, and Docker port configuration.
- Pin the npm package's Next/React runtime to the web build versions so fresh installs do not load a different framework against bundled build files.
- Cover fresh-project sample CSV import, empty-response errors, and project deletion; explain the existing Settings deletion flow.
- Align local Docker build version metadata with the package and image version.
- Check distribution version pins in tests to prevent release drift.

## v0.1.17 - Draft

Web app usability and correctness pass. The layout, navigation, and dark theme are unchanged.

- Home: explain the three steps and accepted formats, open the existing demo project instead of creating a copy on every click, and show requirement, finding, and last-updated counts on project cards.
- Projects can be renamed and deleted from Settings. Unknown project, finding, and requirement URLs show a not-found page with a way back.
- Dashboard: a "Get started" checklist for empty projects, a "Fully traced" percentage with its denominator, findings split by severity, and a direct link to the report.
- Requirements, Matrix, and Findings: filters and sorting are kept in the URL, browser Back restores them along with the table scroll position, IDs sort naturally (REQ-2 before REQ-10), detail pages have back and previous/next links, and duplicate-wording findings show both requirements side by side with the flagged terms highlighted.
- Imports: detect UTF-8 BOM, UTF-16 (with or without a byte-order mark), and Windows-1252 files and warn when the encoding was guessed; reject files containing NUL characters; warn when a CSV uses semicolons or tabs, even with quoted cells; warn when a Jira export is imported as Requirements CSV (the import waits until you switch type or confirm) or a requirements export as Jira CSV; re-importing requirements removes parent links that are no longer in the file.
- Imports, record removal, ruleset saves, and the demo load commit their records, import history, findings, and audit events together, so a failure or double submit cannot leave a project half-written.
- Baselines: show what changed per requirement, swap the compared baselines, keep the compared pair in the URL, reject duplicate labels, and download the comparison as the offline baseline diff report, which names the project and lists requirement, finding, trace link, work item, and test changes. The web demo now loads baselines A and B.
- Trace graph: work items on the left, requirements in the middle, tests on the right; focus and view are kept in the URL; requirements missing work or tests and unlinked work items or tests are marked; large projects open on "Needs attention".
- Reports: full-width preview with print and download buttons; opening the preview is no longer recorded in the audit log; download filenames use the local date; Ctrl+P prints the full report. The HTML report header shows the Doorframe version, severity counts use Errors, Warnings, and Info, and categories and sources use readable labels. The CSV matrix export neutralises cells that start with =, +, -, or @ so spreadsheets do not run them as formulas.
- MCP setup: pick the AI client and operating system, see warnings when the database path cannot be opened by the client (container or wrong-platform paths), copy a `mcp doctor` command, and see when the check results are out of date. The page opens quickly on large projects because MCP tool checks run from a "Run tool checks" button. The audit log path check handles folders and folders that will be created, and paths with characters that would break the copied command are rejected.
- MCP server: tools answer in well under a second on large projects instead of many seconds (for example, the review brief on 3,000 requirements), with the same results; `--max-results` also caps `list_findings` and `find_orphan_items` (up to 100), and audit log entries record only the project ID and name. Every MCP guide states that organizations approve their own tools and that returned data may become part of the AI client's context.
- Settings: the ruleset editor validates ID patterns, custom rules, and numeric ranges (in the form and the API), reports how the finding count changed, asks before in-app navigation discards unsaved edits, and restores unsaved edits after browser Back.
- Audit: readable action labels, event details, and "Show older events".
- API: consistent 404s for unknown projects, 400s with plain messages for invalid input, and a health check that reports when the database cannot be opened.
- JUnit: test cases with an empty `<skipped/>`, `<failure/>`, or `<error/>` element are no longer counted as passed.
- Analyzer: cap duplicate-wording candidates per requirement so very large imports cannot exhaust memory, match configured closed and draft statuses case-insensitively, and run duplicate detection and report generation faster on large projects with the same results.
- Accessibility: visible keyboard focus, higher-contrast form borders and primary buttons, and reduced-motion support.

## v0.1.15 - Draft

- Consolidate the web app's repeated panel styling classes into a single shared constant; no visual changes.

## v0.1.14 - Draft

- Restore readable print colors for warning (`warn`) and failed (`bad`) status pills in printed or PDF reports, completing the passed-pill fix from v0.1.13.
- Give passed test statuses in the web app a distinct green (`--success`) so they no longer blend into regular text on the dark theme.
- Replace the global `bg-white` CSS overrides with theme variables at each call site so the dark theme no longer depends on remapping Tailwind utility classes.

## v0.1.13 - Draft

- Restore readable print colors for passed (`ok`) status pills so traceability matrix results stay visible when reports are printed or saved to PDF.

## v0.1.12 - Draft

- Apply a dark theme to the web app and generated HTML reports.
- Add a linked-requirements hero metric (requirements traced to both work items and tests) to the project dashboard.

## v0.1.11 - Draft

- Keep matrix finding counts aligned with the related findings shown on requirement detail pages.
- Count unique requirements with failed or errored linked tests in both the dashboard metric and its drilldown.

## v0.1.10 - Draft

- Add finding detail pages with affected-entity context, recommendations, and related requirement links.
- Make dashboard metrics, priority findings, audit events, matrix rows, and requirement finding counts actionable.
- Add filtered requirement views for missing work, missing tests, and failed linked tests.
- Highlight the active project section and order findings by severity.

## v0.1.9 - Draft

- Add `doorframe --version` and a `doorframe mcp doctor` stdio smoke check for validating MCP setup outside an AI client.
- Pin generated MCP configs to the serving Doorframe npm package version when available.
- Document Claude Desktop's first-use tool permission prompt and improve MCP troubleshooting for stale `--project-id` failures.
- Clarify that missing baseline history only limits baseline-specific MCP tools.

## v0.1.8 - Draft

- Redesign the MCP Setup page as a guided three-step flow: pick a client from labeled cards, follow per-client numbered instructions with exact config file locations and docs links, then verify the connection.
- Explain ChatGPT/OpenAI remote-MCP limitations in plain language with supported alternatives instead of a raw text block.
- Move data mode, max results, hide-raw-text, and audit log into a collapsible "Data & privacy options" section with descriptions of each data mode.
- Default the MCP Setup page to Claude Desktop and show a project-data readiness badge in the header.

## v0.1.7 - Draft

- Generate Windows-compatible MCP configs that launch npx through `cmd /c`, with Windows-safe command quoting and an OS note on the MCP Setup page.
- Resolve `DOORFRAME_DATA_DIR` to an absolute path so generated MCP configs never contain relative database paths.
- Pass the packaged CLI entrypoint to the web app so the MCP health check passes for npx and global installs.
- Warn in the MCP health check when the audit log path is relative.
- Add an end-to-end MCP stdio handshake to the packaged CLI smoke test.
- Document the Windows `spawn npx ENOENT` fix and align MCP client guides.

## v0.1.6 - Draft

- Keep generated MCP connections scoped to the project selected in the web app.
- Resolve relative `doorframe serve --data-dir` paths before launching the packaged web server.
- Preserve the MCP audit-log filename in CLI help output.

## v0.1.5

- Add a browser-first MCP Setup page with generated client configs, data-minimization controls, health checks, starter questions, and setup docs.
- Clarify Docker and local stdio MCP limitations.

## v0.1.3 - Draft

- Publish the local web app onboarding updates from PR #16 through the npm and Docker release path.

## v0.1.0 - Draft

Initial public release candidate for Doorframe.

- Local web app for importing requirements, Jira-style work items, and JUnit test evidence.
- CLI analysis command that generates an offline HTML traceability report.
- Docker local deployment path.
- Review-ready HTML traceability report with executive summary, import summary, risk sections, traceability matrix, finding sections, and appendix.
- Fictional Falcon Telemetry Gateway demo project.
- Requirements baseline diff command and offline baseline diff report.
- CSV, Jira CSV, JUnit XML, ReqIF, and ReqIFZ import support.
- Read-only MCP server for local Doorframe project databases.
- Local-first, no-telemetry, trust, and data-handling documentation.

Doorframe remains useful without AI. MCP is optional and read-only.
