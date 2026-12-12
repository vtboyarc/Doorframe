import type { Finding, ProjectData, Requirement, TestCase } from "@doorframe/core";
import { categoryLabel, severityLabel, sourceTypeLabel } from "./labels";
import { escapeHtml, matrixRows, summarizeReportFromRows, type MatrixRow, type ReportSummary } from "./shared";

const sectionLabels = {
  summary: "Summary",
  imports: "Imports",
  risks: "Top risks",
  matrix: "Matrix",
  work: "Missing work",
  verification: "Missing verification",
  closed: "Closed work",
  wording: "Weak wording",
  tests: "Test issues",
  duplicates: "Duplicates",
  appendix: "Appendix"
};

type SectionId = keyof typeof sectionLabels;

/** Each section is a keyboard-scrollable target for its own table on narrow screens. */
function sectionStart(id: SectionId, title: string): string {
  return `<section id="${id}" tabindex="0" aria-labelledby="${id}-title">
<div class="section-heading">
  <h2 id="${id}-title">${text(title)}</h2>
  <a href="#sections">Back to sections</a>
</div>`;
}

function text(value: string | number | undefined): string {
  return escapeHtml(String(value ?? ""));
}

function list(values: string[]): string {
  if (values.length === 0) {
    return "None";
  }
  return values.map((value) => escapeHtml(value)).join("<br />");
}

function severityRank(finding: Finding): number {
  if (finding.severity === "error") {
    return 3;
  }
  if (finding.severity === "warning") {
    return 2;
  }
  return 1;
}

function severityCounts(findings: Finding[]): { errors: number; warnings: number; info: number } {
  return {
    errors: findings.filter((finding) => finding.severity === "error").length,
    warnings: findings.filter((finding) => finding.severity === "warning").length,
    info: findings.filter((finding) => finding.severity === "info").length
  };
}

function testClass(status: TestCase["status"]): string {
  if (status === "passed") {
    return "ok";
  }
  if (status === "failed" || status === "errored") {
    return "bad";
  }
  return "warn";
}

/** Requirement external IDs linked to each work item, in trace-link order. */
function linkedRequirementIdsByWorkItem(data: ProjectData): Map<string, string[]> {
  const requirementsById = new Map(data.requirements.map((requirement) => [requirement.id, requirement]));
  const index = new Map<string, string[]>();
  data.traceLinks.forEach((link) => {
    const workIsSource = link.sourceType === "workItem" && link.targetType === "requirement";
    const workIsTarget = link.targetType === "workItem" && link.sourceType === "requirement";
    if (!workIsSource && !workIsTarget) {
      return;
    }

    const requirement = requirementsById.get(workIsSource ? link.targetId : link.sourceId);
    if (!requirement) {
      return;
    }

    const workItemId = workIsSource ? link.sourceId : link.targetId;
    const ids = index.get(workItemId);
    if (ids) {
      ids.push(requirement.externalId);
    } else {
      index.set(workItemId, [requirement.externalId]);
    }
  });
  return index;
}

/** First record for each id, matching what `Array.find` would return. */
function firstById<T extends { id: string }>(items: T[]): Map<string, T> {
  const byId = new Map<string, T>();
  items.forEach((item) => {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  });
  return byId;
}

function requirementRows(requirements: Requirement[]): string {
  return (
    requirements
      .map(
        (requirement) => `<tr>
<td>${text(requirement.externalId)}</td>
<td>${text(requirement.title)}</td>
<td>${text(requirement.status)}</td>
<td>${text(requirement.verificationMethod)}</td>
</tr>`
      )
      .join("\n") || `<tr><td colspan="4">None</td></tr>`
  );
}

function topRiskRows(data: ProjectData, matrix: MatrixRow[], summary: ReportSummary): string {
  const rows: { section: SectionId; concern: string; count: number }[] = [
    {
      section: "verification",
      concern: "Requirements without a passing linked test",
      count: summary.requirementsWithoutPassingTests
    },
    {
      section: "work",
      concern: "Requirements missing linked work",
      count: summary.requirementsWithoutWork
    },
    {
      section: "closed",
      concern: "Closed work without passing tests",
      count: data.findings.filter((finding) => finding.category === "closed_work_without_verification").length
    },
    {
      section: "tests",
      concern: "Requirements with failed or errored tests",
      count: matrix.filter((row) =>
        row.testCases.some((testCase) => testCase.status === "failed" || testCase.status === "errored")
      ).length
    },
    {
      section: "wording",
      concern: "Weak wording findings",
      count: data.findings.filter((finding) => finding.category === "weak_wording").length
    }
  ];

  return (
    rows
      .filter((row) => row.count > 0)
      .map((row) => `<tr><td><a href="#${row.section}">${text(row.concern)}</a></td><td>${row.count}</td></tr>`)
      .join("\n") || `<tr><td colspan="2">No top risk categories were triggered by the current findings.</td></tr>`
  );
}

export interface HtmlReportOptions {
  /** Doorframe version shown in the report header. Omitted when not provided. */
  version?: string;
}

export function generateHtmlTraceabilityReport(data: ProjectData, options: HtmlReportOptions = {}): string {
  const matrix = matrixRows(data);
  const summary = summarizeReportFromRows(data, matrix);
  const counts = severityCounts(data.findings);
  const generatedAt = new Date().toISOString();
  const topConcerns = [...data.findings]
    .sort((left, right) => severityRank(right) - severityRank(left))
    .slice(0, 3);
  const requirementsWithoutWork = matrix.filter((row) => row.workItems.length === 0).map((row) => row.requirement);
  const requirementsWithoutPassingVerification = matrix
    .filter((row) => row.testCases.length === 0 || !row.testCases.some((testCase) => testCase.status === "passed"))
    .map((row) => row.requirement);
  const workItemsById = firstById(data.workItems);
  const requirementsById = firstById(data.requirements);
  const requirementIdsByWorkItem = linkedRequirementIdsByWorkItem(data);
  const closedWorkWithoutPassingTests = data.findings
    .filter((finding) => finding.category === "closed_work_without_verification")
    .flatMap((finding) => {
      const workItem = workItemsById.get(finding.entityId);
      return workItem ? [{ workItem, finding }] : [];
    });
  const weakLanguageFindings = data.findings
    .filter((finding) => finding.category === "weak_wording")
    .flatMap((finding) => {
      const requirement = requirementsById.get(finding.entityId);
      return requirement ? [{ requirement, finding }] : [];
    });
  const testIssuesByRequirement = matrix.flatMap((row) =>
    row.testCases
      .filter((testCase) => testCase.status === "failed" || testCase.status === "skipped" || testCase.status === "errored")
      .map((testCase) => ({ requirement: row.requirement, testCase }))
  );
  const duplicateFindings = data.findings.filter((finding) => finding.category === "duplicate_candidate");
  const categories = Array.from(new Set(data.findings.map((finding) => finding.category))).sort();

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Doorframe Traceability Report – ${text(data.project.name)}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; color: #f4f5f7; background: #08090b; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; line-height: 1.5; }
  main { max-width: 1180px; margin: 0 auto; padding: 32px 24px 56px; overflow-wrap: anywhere; }
  h1, h2, h3 { color: #f4f5f7; line-height: 1.2; margin: 0 0 12px; }
  h1 { font-size: 30px; }
  h2 { margin: 0; font-size: 20px; }
  a { color: #adc0ff; text-underline-offset: 3px; }
  a:hover { color: #fff; }
  :focus-visible { outline: 2px solid #adc0ff; outline-offset: 3px; }
  nav { display: flex; flex-wrap: wrap; gap: 2px 18px; margin-top: 18px; font-size: 14px; scroll-margin-top: 16px; }
  nav a { padding: 6px 0; }
  section { margin-top: 32px; scroll-margin-top: 16px; }
  .section-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #2a2d35; }
  .section-heading a { white-space: nowrap; font-size: 13px; }
  p { margin: 0 0 12px; }
  table { border-collapse: collapse; width: 100%; margin-top: 12px; }
  th, td { border: 0; border-bottom: 1px solid #2a2d35; padding: 12px 10px; text-align: left; vertical-align: top; font-size: 13px; }
  th { color: #a3a5ad; font-weight: 700; text-transform: uppercase; overflow-wrap: normal; }
  #matrix td:nth-child(3), #closed td:nth-child(2) { min-width: 5.5em; }
  #summary td:nth-child(3), #appendix td:first-child { min-width: 7.5em; }
  .test + .test { margin-top: 6px; }
  .meta { color: #a3a5ad; font-size: 13px; }
  .summary-grid { display: grid; grid-template-columns: repeat(8, 1fr); border: 1px solid #2a2d35; margin: 18px 0 24px; }
  .metric { border-right: 1px solid #2a2d35; border-bottom: 1px solid #2a2d35; padding: 14px; font-size: 12px; color: #a3a5ad; text-transform: uppercase; }
  .metric strong { display: block; margin-bottom: 10px; font-size: 36px; line-height: 1; color: #f4f5f7; }
  .pill { display: inline-block; white-space: nowrap; border-radius: 999px; border: 1px solid #565a66; padding: 3px 9px; font-size: 12px; font-weight: 700; text-transform: uppercase; }
  .ok { color: #edf0f7; border-color: #565a66; background: rgba(237, 240, 247, 0.1); }
  .warn { color: #d6a760; border-color: rgba(214, 167, 96, 0.65); background: rgba(214, 167, 96, 0.14); }
  .bad { color: #8fa2ff; border-color: rgba(143, 162, 255, 0.65); background: rgba(143, 162, 255, 0.14); }
  .small { font-size: 12px; color: #a3a5ad; }
  footer { margin-top: 36px; color: #a3a5ad; font-size: 12px; border-top: 1px solid #2a2d35; padding-top: 12px; }
  @media screen {
    section { overflow-x: auto; }
    .section-heading, .summary-grid { position: sticky; left: 0; }
    table { min-width: 38rem; }
    #matrix table { min-width: 58rem; }
    #risks table, #appendix table { min-width: 0; }
  }
  @media (max-width: 1100px) {
    .summary-grid { grid-template-columns: repeat(4, 1fr); }
  }
  @media screen and (max-width: 590px) {
    main { padding: 20px 14px; }
    h1 { font-size: 24px; }
    .summary-grid { grid-template-columns: repeat(2, 1fr); }
    .section-heading { flex-wrap: wrap; }
  }
  @media print {
    :root { color-scheme: light; }
    main { max-width: none; padding: 0; }
    nav, .section-heading a { display: none; }
    a { color: inherit; text-decoration: none; }
    body { background: #fff; color: #172026; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    h1, h2, h3 { color: #111827; }
    .section-heading { border-bottom-color: #d7dce2; page-break-after: avoid; }
    th, td { border: 1px solid #d7dce2; color: #172026; padding: 5px; font-size: 11px; }
    th { background: #f1f3f5; color: #111827; font-size: 10px; }
    .meta, .small, footer { color: #4b5563; }
    .summary-grid { border-color: #d7dce2; break-inside: avoid; }
    .metric { border-color: #d7dce2; color: #4b5563; }
    .metric strong { color: #111827; }
    .pill { border-color: #c3c8d0; padding: 0 4px; font-size: 9px; }
    .ok { color: #1f7a3d; border-color: rgba(31, 122, 61, 0.55); background: rgba(31, 122, 61, 0.12); }
    .warn { color: #92400e; border-color: rgba(146, 64, 14, 0.55); background: rgba(146, 64, 14, 0.1); }
    .bad { color: #9f1239; border-color: rgba(159, 18, 57, 0.55); background: rgba(159, 18, 57, 0.1); }
    tr { page-break-inside: avoid; page-break-after: auto; }
    #appendix tr { break-inside: auto; }
  }
</style>
</head>
<body>
<main>
<h1>Doorframe Traceability Report</h1>
<p class="meta">Project: ${text(data.project.name)}</p>
<p class="meta">Generated: ${text(generatedAt)}${options.version ? ` · Doorframe version: ${text(options.version)}` : ""}</p>
<p class="meta">Generated from local imported data. The report contains only data available in this Doorframe project.</p>

<nav id="sections" aria-label="Report sections" tabindex="-1">
${Object.entries(sectionLabels).map(([id, label]) => `<a href="#${id}">${text(label)}</a>`).join("\n")}
</nav>

${sectionStart("summary", "Executive Summary")}
<div class="summary-grid">
  <div class="metric"><strong>${data.requirements.length}</strong>Requirements</div>
  <div class="metric"><strong>${data.workItems.length}</strong>Work items</div>
  <div class="metric"><strong>${data.testCases.length}</strong>Tests</div>
  <div class="metric"><strong>${data.traceLinks.length}</strong>Trace links</div>
  <div class="metric"><strong>${data.findings.length}</strong>Total findings</div>
  <div class="metric"><strong>${counts.errors}</strong>Errors</div>
  <div class="metric"><strong>${counts.warnings}</strong>Warnings</div>
  <div class="metric"><strong>${counts.info}</strong>Info</div>
</div>
<table>
<thead><tr><th>Top concern</th><th>Severity</th><th>Category</th><th>Recommendation</th></tr></thead>
<tbody>
${topConcerns
    .map(
      (finding) => `<tr>
<td>${text(finding.title)}<br /><span class="small">${text(finding.description)}</span></td>
<td>${text(severityLabel(finding.severity))}</td>
<td>${text(categoryLabel(finding.category))}</td>
<td>${text(finding.recommendation)}</td>
</tr>`
    )
    .join("\n") || `<tr><td colspan="4">No findings generated.</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("imports", "Import Summary")}
<table>
<thead><tr><th>Imported file</th><th>Source type</th><th>Records</th><th>Errors or warnings</th></tr></thead>
<tbody>
${data.importBatches
    .map(
      (batch) => `<tr>
<td>${text(batch.filename)}</td>
<td>${text(sourceTypeLabel(batch.sourceType))}</td>
<td>${batch.recordCount}</td>
<td>${batch.errors.length > 0 ? list(batch.errors) : "None"}</td>
</tr>`
    )
    .join("\n") || `<tr><td colspan="4">No import batches recorded.</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("risks", "Top Risks Before Review")}
<table>
<thead><tr><th>Risk prompt</th><th>Count</th></tr></thead>
<tbody>${topRiskRows(data, matrix, summary)}</tbody>
</table>
</section>

${sectionStart("matrix", "Traceability Matrix")}
<table>
<thead><tr><th>Requirement ID</th><th>Requirement title</th><th>Status</th><th>Verification method</th><th>Linked work items</th><th>Linked tests and status</th><th>Finding count</th></tr></thead>
<tbody>
${matrix
    .map(
      (row) => `<tr>
<td>${escapeHtml(row.requirement.externalId)}</td>
<td>${escapeHtml(row.requirement.title)}</td>
<td>${escapeHtml(row.requirement.status ?? "")}</td>
<td>${escapeHtml(row.requirement.verificationMethod ?? "")}</td>
<td>${row.workItems.map((item) => `${escapeHtml(item.externalId)}: ${escapeHtml(item.title)}`).join("<br />") || "None"}</td>
<td>${row.testCases
        .map((item) => `<div class="test">${text(item.name)} <span class="pill ${testClass(item.status)}">${text(item.status)}</span></div>`)
        .join("") || "None"}</td>
<td>${row.findings.length}</td>
</tr>`
    )
    .join("\n") || `<tr><td colspan="7">No requirements imported.</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("work", "Requirements Missing Work")}
<table>
<thead><tr><th>Requirement ID</th><th>Title</th><th>Status</th><th>Verification method</th></tr></thead>
<tbody>${requirementRows(requirementsWithoutWork)}</tbody>
</table>
</section>

${sectionStart("verification", "Requirements Missing Verification")}
<table>
<thead><tr><th>Requirement ID</th><th>Title</th><th>Status</th><th>Verification method</th></tr></thead>
<tbody>${requirementRows(requirementsWithoutPassingVerification)}</tbody>
</table>
</section>

${sectionStart("closed", "Closed Work Without Passing Tests")}
<table>
<thead><tr><th>Work item</th><th>Status</th><th>Affected requirements</th><th>Finding</th></tr></thead>
<tbody>
${closedWorkWithoutPassingTests
    .map(
      ({ workItem, finding }) => `<tr>
<td>${text(workItem.externalId)}<br />${text(workItem.title)}</td>
<td>${text(workItem.status)}</td>
<td>${list(requirementIdsByWorkItem.get(workItem.id) ?? [])}</td>
<td>${text(finding.description)}</td>
</tr>`
    )
    .join("\n") || `<tr><td colspan="4">None</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("wording", "Weak Requirement Language")}
<table>
<thead><tr><th>Requirement ID</th><th>Phrase flagged</th><th>Reason</th><th>Recommendation</th></tr></thead>
<tbody>
${weakLanguageFindings
    .map(({ requirement, finding }) => {
      const phrase = finding.description.match(/vague wording: ([^.]+)\./i)?.[1] ?? "See finding";
      return `<tr>
<td>${text(requirement.externalId)}</td>
<td>${text(phrase)}</td>
<td>${text(finding.description)}</td>
<td>${text(finding.recommendation)}</td>
</tr>`;
    })
    .join("\n") || `<tr><td colspan="4">None</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("tests", "Failed, Errored, or Skipped Tests by Requirement")}
<table>
<thead><tr><th>Requirement ID</th><th>Test</th><th>Status</th><th>Failure message</th></tr></thead>
<tbody>
${testIssuesByRequirement
    .map(
      ({ requirement, testCase }) => `<tr>
<td>${text(requirement.externalId)}</td>
<td>${text(testCase.name)}</td>
<td><span class="pill ${testClass(testCase.status)}">${text(testCase.status)}</span></td>
<td>${text(testCase.failureMessage)}</td>
</tr>`
    )
    .join("\n") || `<tr><td colspan="4">None</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("duplicates", "Duplicate Requirement Candidates")}
<table>
<thead><tr><th>Candidate</th><th>Reason</th><th>Recommendation</th></tr></thead>
<tbody>
${duplicateFindings
    .map(
      (finding) => `<tr>
<td>${text(finding.title)}</td>
<td>${text(finding.description)}</td>
<td>${text(finding.recommendation)}</td>
</tr>`
    )
    .join("\n") || `<tr><td colspan="3">None</td></tr>`}
</tbody>
</table>
</section>

${sectionStart("appendix", "Appendix")}
<table>
<thead><tr><th>Item</th><th>Values</th></tr></thead>
<tbody>
<tr><td>All requirement IDs</td><td>${list(data.requirements.map((requirement) => requirement.externalId))}</td></tr>
<tr><td>All work item IDs</td><td>${list(data.workItems.map((workItem) => workItem.externalId))}</td></tr>
<tr><td>All test IDs</td><td>${list(data.testCases.map((testCase) => testCase.externalId))}</td></tr>
<tr><td>Finding categories</td><td>${list(categories.map(categoryLabel))}</td></tr>
<tr><td>Rule definitions</td><td>Missing work trace, missing or non-passing verification, weak wording, multiple shall statements, non-verifiable wording, duplicate candidates, stale links, closed work without passing verification, and custom rules when configured.</td></tr>
</tbody>
</table>
</section>
<p class="small">Summary details: ${summary.requirementsWithoutWork} requirements without linked work, ${summary.requirementsWithoutTests} requirements without linked tests, ${summary.requirementsWithoutPassingTests} requirements without passing linked tests, ${summary.failingTests} failed or errored tests.</p>
<footer>Doorframe · Generated locally · Offline report · No external assets.</footer>
</main>
</body>
</html>`;
}
