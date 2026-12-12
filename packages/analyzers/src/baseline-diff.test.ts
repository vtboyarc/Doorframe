import { describe, expect, it } from "vitest";
import type { RequirementInput } from "@doorframe/core";
import { compareRequirementBaselines, wordDiff } from "./baseline-diff";

function req(externalId: string, text: string, overrides: Partial<RequirementInput> = {}): RequirementInput {
  return {
    externalId,
    title: externalId,
    text,
    source: "requirements-csv",
    status: "Approved",
    priority: "Medium",
    verificationMethod: "Test",
    ...overrides
  };
}

describe("wordDiff", () => {
  it("keeps unchanged words aligned between insertions, deletions, and replacements", () => {
    const tokens = wordDiff(
      "The gateway shall record every packet within 5 seconds.",
      "The local gateway shall record packet within 2 seconds."
    );
    expect(tokens.filter((token) => token.type !== "unchanged")).toEqual([
      { value: "local", type: "added" },
      { value: "every", type: "removed" },
      { value: "5", type: "removed" },
      { value: "2", type: "added" }
    ]);
  });

  it("does not count a repeated word in both the common prefix and suffix", () => {
    expect(wordDiff("log log", "log")).toEqual([
      { value: "log", type: "unchanged" },
      { value: "log", type: "removed" }
    ]);
    expect(wordDiff("", "log")).toEqual([{ value: "log", type: "added" }]);
    expect(wordDiff("", "")).toEqual([]);
  });

  it("preserves both versions and the common ends of a very large replacement", () => {
    const before = `Record ${"old ".repeat(2000)}events.`;
    const after = `Record ${"new ".repeat(2000)}events.`;
    const tokens = wordDiff(before, after);
    expect(tokens.filter((token) => token.type !== "added").map((token) => token.value).join(" ")).toBe(before);
    expect(tokens.filter((token) => token.type !== "removed").map((token) => token.value).join(" ")).toBe(after);
    expect(tokens.filter((token) => token.type === "unchanged").map((token) => token.value)).toEqual(["Record", "events."]);
  });
});

describe("compareRequirementBaselines", () => {
  it("detects added, deleted, changed, and unchanged requirements", () => {
    const result = compareRequirementBaselines({
      baselineAName: "a",
      baselineBName: "b",
      requirementsA: [
        req("REQ-001", "The system shall display status within 2 seconds."),
        req("REQ-002", "The system shall log failures within 2 seconds."),
        req("REQ-003", "The system shall export a report within 60 seconds.")
      ],
      requirementsB: [
        req("REQ-001", "The system shall display status within 1 second."),
        req("REQ-002", "The system shall log failures within 2 seconds."),
        req("REQ-004", "The system shall show import warnings within 2 seconds.")
      ]
    });

    expect(result.summary).toMatchObject({
      added: 1,
      deleted: 1,
      changed: 1,
      unchanged: 1
    });
    expect(result.added.map((requirement) => requirement.externalId)).toEqual(["REQ-004"]);
    expect(result.deleted.map((requirement) => requirement.externalId)).toEqual(["REQ-003"]);
    expect(result.changed[0]?.externalId).toBe("REQ-001");
  });

  it("flags numeric threshold changes as high concern", () => {
    const result = compareRequirementBaselines({
      baselineAName: "a",
      baselineBName: "b",
      requirementsA: [req("REQ-014", "The system shall process telemetry packets within 5 seconds.")],
      requirementsB: [req("REQ-014", "The system shall process telemetry packets within 2 seconds.")],
      testCases: [
        {
          externalId: "TelemetryPacketProcessorTests.testPacketProcessedWithinFiveSeconds_REQ_014",
          name: "testPacketProcessedWithinFiveSeconds_REQ_014",
          status: "passed",
          requirementIds: ["REQ-014"]
        }
      ]
    });

    expect(result.changed[0]?.concern).toBe("high");
    expect(result.changed[0]?.concernReasons.join("\n")).toContain("numeric timing or threshold");
  });

  it("surfaces affected work items and tests when context is provided", () => {
    const result = compareRequirementBaselines({
      baselineAName: "a",
      baselineBName: "b",
      requirementsA: [req("REQ-014", "The system shall process telemetry packets within 5 seconds.")],
      requirementsB: [req("REQ-014", "The system shall process telemetry packets within 2 seconds.")],
      workItems: [{ externalId: "FG-27", title: "Update timing", status: "Done", requirementIds: ["REQ-014"] }],
      testCases: [{ externalId: "T1", name: "testPacketProcessedWithinFiveSeconds_REQ_014", status: "failed", requirementIds: ["REQ-014"] }]
    });

    expect(result.changed[0]?.affectedWorkItems).toEqual(["FG-27"]);
    expect(result.changed[0]?.affectedTests).toEqual(["testPacketProcessedWithinFiveSeconds_REQ_014 (failed)"]);
  });

  it("uses only linked evidence for each change, preserving order and counting repeated links once", () => {
    const result = compareRequirementBaselines({
      baselineAName: "a",
      baselineBName: "b",
      requirementsA: [req("REQ-1", "Record packets."), req("REQ-2", "Display packets.")],
      requirementsB: [req("REQ-1", "Record all packets."), req("REQ-2", "Display all packets.")],
      workItems: [
        { externalId: "FG-2", title: "Both", status: "Done", requirementIds: ["REQ-1", "REQ-2", "REQ-1"] },
        { externalId: "FG-1", title: "Record", requirementIds: ["REQ-1"] }
      ],
      testCases: [
        { externalId: "T1", name: "record", status: "passed", requirementIds: ["REQ-1", "REQ-1"] },
        { externalId: "T2", name: "display", status: "failed", requirementIds: ["REQ-2"] }
      ]
    });
    expect(result.changed).toMatchObject([
      { concern: "low", affectedWorkItems: ["FG-2", "FG-1"], affectedTests: ["record (passed)"] },
      { concern: "high", affectedWorkItems: ["FG-2"], affectedTests: ["display (failed)"] }
    ]);
    expect(result.changed[1].concernReasons.join(" ")).toContain("Closed work");
  });
});
