import { describe, expect, it } from "vitest";
import type { TestStatus } from "@doorframe/core";
import type { MatrixRow } from "@doorframe/reporting";
import { MATRIX_PAGE_SIZE, matrixFilter, matrixHref, matrixOptions, matrixPage, selectMatrixRows } from "./matrix";

const record = { projectId: "p", createdAt: "", updatedAt: "", source: "manual" };

function row(id: string, ...statuses: TestStatus[]): MatrixRow {
  return {
    requirement: { ...record, id, externalId: id, title: "Sensor display", text: "Show telemetry." },
    workItems: [],
    testCases: statuses.map((status, index) => ({
      ...record, id: String(index), externalId: `Suite.${id}.${index}`, name: `check ${id}`, status
    })),
    findings: []
  };
}

describe("traceability matrix", () => {
  it("searches imported and linked fields case-insensitively, then counts each view within the search", () => {
    const linked = row("REQ-1", "errored", "passed");
    linked.workItems.push({ ...record, id: "w", externalId: "FG-17", title: "Wire up panel" });
    const rows = [linked, row("REQ-2", "skipped"), row("REQ-3")];
    for (const query of ["  fg-17 ", "UP PANEL", "suite.req-1", "check req-1", "REQ-1"]) {
      expect(selectMatrixRows(rows, matrixFilter(query, null)).matches).toEqual([linked]);
    }
    const { matches, searched } = selectMatrixRows(rows, matrixFilter("Telemetry", "without-passing-tests"));
    expect(matches).toEqual(rows.slice(1));
    expect(matrixOptions(searched).map((option) => option.count)).toEqual([3, 2, 1, 2, 1, 0]);
    expect(selectMatrixRows(rows, matrixFilter("sensor", "failed-tests")).matches).toEqual([linked]);
    expect(selectMatrixRows(rows, matrixFilter("panel", "without-work")).matches).toEqual([]);
  });

  it("pages matches in order and offers all rows for print", () => {
    const rows = Array.from({ length: MATRIX_PAGE_SIZE + 2 }, (_, i) => row(String(i)));
    expect(matrixPage(rows, null).items).toHaveLength(MATRIX_PAGE_SIZE);
    expect(matrixPage(rows, "999")).toMatchObject({ page: 2, pageCount: 2, items: rows.slice(-2) });
    expect(matrixPage(rows, "1.5").page).toBe(1);
    expect(matrixPage([], "-1")).toMatchObject({ page: 1, pageCount: 1, items: [] });
    expect(matrixPage(rows, "all").items).toEqual(rows);
  });

  it("round-trips search terms and drops invalid views and default page numbers", () => {
    const filter = matrixFilter(" A+B & #4 ", "failed-tests");
    expect(matrixHref("/matrix", filter, 2)).toBe("/matrix?view=failed-tests&q=A%2BB+%26+%234&page=2");
    expect(matrixHref("/matrix", matrixFilter(" ", "constructor"), 1)).toBe("/matrix");
  });
});
