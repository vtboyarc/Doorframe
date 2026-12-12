import type { MatrixRow } from "@doorframe/reporting";

export const MATRIX_PAGE_SIZE = 100;

export type MatrixView = "without-work" | "without-tests" | "without-passing-tests" | "failed-tests" | "with-findings";

export interface MatrixFilter {
  query: string;
  view?: MatrixView;
}

const views: { value: MatrixView; label: string; matches: (row: MatrixRow) => boolean }[] = [
  { value: "without-work", label: "No work", matches: (row) => !row.workItems.length },
  { value: "without-tests", label: "No tests", matches: (row) => !row.testCases.length },
  {
    value: "without-passing-tests",
    label: "No passing test",
    matches: (row) => !row.testCases.some((test) => test.status === "passed")
  },
  {
    value: "failed-tests",
    label: "Failed or errored tests",
    matches: (row) => row.testCases.some((test) => test.status === "failed" || test.status === "errored")
  },
  { value: "with-findings", label: "With findings", matches: (row) => row.findings.length > 0 }
];

export function matrixFilter(query: string | null, view: string | null): MatrixFilter {
  return { query: query?.trim() ?? "", view: views.find((option) => option.value === view)?.value };
}

function matchesQuery({ requirement, workItems, testCases }: MatrixRow, query: string): boolean {
  const includes = (text?: string) => text?.toLowerCase().includes(query);
  return [requirement.externalId, requirement.title, requirement.text, requirement.status].some(includes)
    || workItems.some((item) => includes(item.externalId) || includes(item.title))
    || testCases.some((test) => includes(test.externalId) || includes(test.name));
}

/** Keep the complete match set for CSV and detail navigation. Only the table needs paging. */
export function selectMatrixRows(rows: MatrixRow[], filter: MatrixFilter) {
  const query = filter.query.toLowerCase();
  const searched = query ? rows.filter((row) => matchesQuery(row, query)) : rows;
  const active = views.find((option) => option.value === filter.view);
  return { searched, matches: active ? searched.filter(active.matches) : searched };
}

export function matrixOptions(searched: MatrixRow[]) {
  return [
    { label: "All", count: searched.length },
    ...views.map(({ value, label, matches }) => ({
      value,
      label,
      count: searched.reduce((count, row) => matches(row) ? count + 1 : count, 0)
    }))
  ];
}

export function matrixPage(matches: MatrixRow[], requestedPage: string | null) {
  const pageCount = Math.max(1, Math.ceil(matches.length / MATRIX_PAGE_SIZE));
  const number = Number(requestedPage);
  const page = Number.isSafeInteger(number) && number > 0 ? Math.min(number, pageCount) : 1;
  const showAll = requestedPage === "all";
  const start = showAll ? 0 : (page - 1) * MATRIX_PAGE_SIZE;
  const items = showAll ? matches : matches.slice(start, start + MATRIX_PAGE_SIZE);
  return { page, pageCount, showAll, start, items };
}

export function matrixParams(filter: MatrixFilter, page: number | "all" = 1): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.view) params.set("view", filter.view);
  if (filter.query) params.set("q", filter.query);
  if (page !== 1) params.set("page", String(page));
  return params;
}

export function matrixHref(path: string, filter: MatrixFilter, page: number | "all") {
  const query = matrixParams(filter, page).toString();
  return query ? `${path}?${query}` : path;
}
