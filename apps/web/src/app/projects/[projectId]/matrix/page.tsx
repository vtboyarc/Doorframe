import { Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { matrixRows, type MatrixRow } from "@doorframe/reporting";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { RequirementViewNav } from "@/components/RequirementViewNav";
import { RestoredScrollBox } from "@/components/RestoredScrollBox";
import { getProjectData } from "@/lib/db";
import { matrixFilter, matrixHref, matrixOptions, matrixPage, matrixParams, selectMatrixRows } from "@/lib/matrix";
import { projectPageMetadata } from "@/lib/metadata";
import { testStatusClass } from "@/lib/severity";
import { coveragePercent } from "@/lib/view-models";
import { fieldClass, panelClass, primaryButtonClass, secondaryButtonClass, tableScrollClass, textLinkClass } from "@/lib/ui";

export function generateMetadata({ params }: { params: Promise<{ projectId: string }> }) {
  return projectPageMetadata(params, "Traceability matrix");
}

const headerClass =
  "sticky top-0 z-10 whitespace-nowrap border-b border-[var(--line)] bg-[var(--panel)] px-3 py-3 text-left text-xs font-semibold uppercase text-[var(--muted)]";
const cellClass = "min-w-0 text-left align-top [overflow-wrap:anywhere] sm:border-b sm:border-[var(--line)] sm:p-3 print:border-b print:p-1";
const labeledCellClass = `${cellClass} max-sm:grid max-sm:grid-cols-[5.5rem_minmax(0,1fr)] max-sm:items-start print:table-cell`;
const mobileLabelClass = "text-[var(--muted)] sm:hidden print:hidden";

function gapBadge(text: string) {
  return (
    <span className="inline-flex justify-self-start whitespace-nowrap border border-[var(--warning)] bg-[var(--warning-soft)] px-1.5 py-0.5 text-xs font-medium text-[var(--warning)]">
      {text}
    </span>
  );
}

type SearchValue = string | string[] | undefined;

function first(value: SearchValue) {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

export default async function MatrixPage({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ q?: SearchValue; view?: SearchValue; page?: SearchValue }>;
}) {
  const { projectId } = await params;
  const data = getProjectData(projectId);
  if (!data) {
    notFound();
  }

  const base = `/projects/${projectId}`;
  const rows = matrixRows(data);
  const covered = rows.filter((row) => row.workItems.length > 0 && row.testCases.length > 0).length;
  const search = await searchParams;
  const filter = matrixFilter(first(search.q), first(search.view));
  const filtered = Boolean(filter.view || filter.query);
  const { matches, searched } = selectMatrixRows(rows, filter);
  const { items, page, pageCount, start, showAll } = matrixPage(matches, first(search.page));
  const path = `${base}/matrix`;
  const pageHref = (number: number | "all") => matrixHref(path, filter, number);
  const back = encodeURIComponent(pageHref(showAll ? "all" : page));
  const download = matrixParams(filter);
  download.set("format", "csv");
  download.set("download", "1");
  const requirementHref = (externalId: string, hash = "") =>
    `${base}/requirements/${encodeURIComponent(externalId)}?back=${back}${hash}`;

  return (
    <PageShell project={data.project}>
      <PageHeader
        title="Traceability matrix"
        description={
          rows.length > 0
            ? `${covered} of ${rows.length} requirements (${coveragePercent(covered, rows.length)}%) have both linked work and tests.`
            : "Each requirement with its linked work items, tests, and findings."
        }
        actions={
          matches.length > 0 ? (
            <a href={`/api/projects/${projectId}/report?${download}`} className={secondaryButtonClass}>
              <Download size={16} aria-hidden="true" />
              {filtered ? `Download filtered CSV (${matches.length})` : "Download CSV"}
            </a>
          ) : null
        }
      />
      {rows.length === 0 ? (
        <section className={`${panelClass} p-6`}>
          <h2 className="text-lg font-semibold">No requirements yet</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Import requirements to populate the matrix.</p>
          <Link href={`${base}/imports?type=requirements-csv`} className={`mt-4 ${primaryButtonClass}`}>
            Import requirements
          </Link>
        </section>
      ) : (
        <>
          <div className="print:hidden">
            <form
              action={path}
              method="get"
              role="search"
              aria-label="Search matrix"
              className="mb-3 flex flex-wrap items-center gap-2"
            >
              {filter.view ? <input type="hidden" name="view" value={filter.view} /> : null}
              <input
                key={filter.query}
                type="search"
                name="q"
                defaultValue={filter.query}
                aria-label="Search requirements, work items, or tests"
                placeholder="ID, title, text, work item, or test"
                className={`${fieldClass} min-w-0 flex-1 sm:max-w-lg`}
              />
              <button type="submit" className={primaryButtonClass}>Search</button>
              {filter.query ? (
                <Link href={filter.view ? `${path}?view=${filter.view}` : path} className={`${secondaryButtonClass} max-sm:hidden`}>
                  Clear search
                </Link>
              ) : null}
            </form>
            <RequirementViewNav basePath={path} activeView={filter.view} options={matrixOptions(searched)} />
          </div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted)]">
            <p aria-live="polite" className="min-w-0 [overflow-wrap:anywhere]">
              {matches.length
                ? `Showing ${start + 1}–${start + items.length} of ${matches.length} requirement${matches.length === 1 ? "" : "s"}`
                : "No requirements match these filters"}
              {filter.query ? <> for &ldquo;{filter.query}&rdquo;</> : null}
              {filtered ? <Link href={path} className={`ml-3 print:hidden ${textLinkClass}`}>Clear all filters</Link> : null}
            </p>
            {pageCount > 1 ? (
              <nav aria-label="Matrix pages" className="flex flex-wrap items-center gap-3 print:hidden">
                <Link href={pageHref(showAll ? 1 : "all")} className={textLinkClass}>
                  {showAll ? "Use pages" : "Show all for printing"}
                </Link>
                {!showAll ? (
                  <>
                    {page > 1 ? <Link href={pageHref(page - 1)} className={secondaryButtonClass}>Previous</Link> : null}
                    Page {page} of {pageCount}
                    {page < pageCount ? <Link href={pageHref(page + 1)} className={secondaryButtonClass}>Next</Link> : null}
                  </>
                ) : null}
              </nav>
            ) : null}
          </div>
          {items.length > 0 ? (
            <RestoredScrollBox key={back} label="Traceability matrix" className={`${panelClass} ${tableScrollClass}`}>
              <MatrixTable items={items} requirementHref={requirementHref} />
            </RestoredScrollBox>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

function MatrixTable({ items, requirementHref }: {
  items: MatrixRow[];
  requirementHref: (externalId: string, hash?: string) => string;
}) {
  return (
    <table className="w-full border-collapse text-sm max-sm:block sm:min-w-[880px] print:table print:min-w-0">
      <caption className="sr-only">Traceability matrix</caption>
      <thead className="max-sm:sr-only print:not-sr-only print:table-header-group">
        <tr>
          <th className={`${headerClass} left-0 z-20 print:static`}>Requirement</th>
          <th className={headerClass}>Title</th>
          <th className={headerClass}>Status</th>
          <th className={headerClass}>Work items</th>
          <th className={headerClass}>Tests</th>
          <th className={headerClass}>Findings</th>
        </tr>
      </thead>
      <tbody className="max-sm:block print:table-row-group">
        {items.map((row) => (
          <tr key={row.requirement.id} className="hover:bg-[var(--panel-strong)] max-sm:grid max-sm:gap-2 max-sm:border-b max-sm:border-[var(--line)] max-sm:p-4 print:table-row">
            <td className={`${cellClass} sm:sticky sm:left-0 sm:max-w-48 sm:bg-[var(--panel)] print:static`}>
              <Link
                href={requirementHref(row.requirement.externalId)}
                className="font-medium text-[var(--accent-strong)] hover:underline"
              >
                {row.requirement.externalId}
              </Link>
            </td>
            <td className={`${cellClass} max-sm:font-semibold`}>{row.requirement.title}</td>
            <td className={labeledCellClass}>
              <span aria-hidden="true" className={mobileLabelClass}>Status</span>
              {row.requirement.status ?? <span className="text-[var(--muted)]">—</span>}
            </td>
            <td className={labeledCellClass}>
              <span aria-hidden="true" className={mobileLabelClass}>Work</span>
              {row.workItems.length > 0 ? (
                <ul className="grid gap-1">
                  {row.workItems.map((workItem) => (
                    <li key={workItem.id} className="sm:whitespace-nowrap print:whitespace-normal" title={workItem.title}>
                      {workItem.externalId}
                      {workItem.status ? <span className="text-[var(--muted)]"> · {workItem.status}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                gapBadge("No work")
              )}
            </td>
            <td className={labeledCellClass}>
              <span aria-hidden="true" className={mobileLabelClass}>Tests</span>
              {row.testCases.length > 0 ? (
                <ul className="grid gap-1">
                  {row.testCases.map((testCase) => (
                    <li key={testCase.id} className="[overflow-wrap:anywhere]">
                      {testCase.name}{" "}
                      <span className={`whitespace-nowrap font-medium ${testStatusClass[testCase.status]}`}>
                        {testCase.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                gapBadge("No tests")
              )}
            </td>
            <td className={labeledCellClass}>
              <span aria-hidden="true" className={mobileLabelClass}>Findings</span>
              {row.findings.length > 0 ? (
                <Link
                  href={requirementHref(row.requirement.externalId, "#findings")}
                  aria-label={`Findings for ${row.requirement.externalId} (${row.findings.length})`}
                  className={`font-medium ${textLinkClass}`}
                >
                  {row.findings.length}
                </Link>
              ) : (
                <span className="text-[var(--muted)]">0</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
