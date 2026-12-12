import { normalizeText, type RequirementInput, type TestStatus } from "@doorframe/core";

export type BaselineDiffField =
  | "title"
  | "text"
  | "status"
  | "type"
  | "priority"
  | "verificationMethod"
  | "parentExternalId";

export type ChangeConcern = "high" | "medium" | "low";

export interface BaselineDiffWorkItemContext {
  externalId: string;
  title: string;
  status?: string;
  requirementIds: string[];
}

export interface BaselineDiffTestContext {
  externalId: string;
  name: string;
  status: TestStatus;
  requirementIds: string[];
}

export interface BaselineDiffInput {
  baselineAName: string;
  baselineBName: string;
  requirementsA: RequirementInput[];
  requirementsB: RequirementInput[];
  workItems?: BaselineDiffWorkItemContext[];
  testCases?: BaselineDiffTestContext[];
}

export interface BaselineWordDiffToken {
  value: string;
  type: "unchanged" | "added" | "removed";
}

export interface BaselineFieldChange {
  field: BaselineDiffField;
  before?: string;
  after?: string;
  wordDiff?: BaselineWordDiffToken[];
}

export interface BaselineChangedRequirement {
  externalId: string;
  title: string;
  concern: ChangeConcern;
  concernReasons: string[];
  changes: BaselineFieldChange[];
  affectedWorkItems: string[];
  affectedTests: string[];
  recommendations: string[];
}

export interface BaselineDiffReport {
  generatedAt: string;
  baselineAName: string;
  baselineBName: string;
  summary: {
    baselineARequirements: number;
    baselineBRequirements: number;
    added: number;
    deleted: number;
    changed: number;
    unchanged: number;
    highConcern: number;
    mediumConcern: number;
    lowConcern: number;
  };
  added: RequirementInput[];
  deleted: RequirementInput[];
  changed: BaselineChangedRequirement[];
  unchanged: string[];
}

const CHANGE_FIELDS: BaselineDiffField[] = [
  "title",
  "text",
  "status",
  "type",
  "priority",
  "verificationMethod",
  "parentExternalId"
];

const CONCERN_TERMS = [
  "shall",
  "within",
  "must",
  "operator",
  "safety",
  "authentication",
  "audit",
  "encrypt",
  "log",
  "alert",
  "timeout",
  "override"
];

function byExternalId(requirements: RequirementInput[]): Map<string, RequirementInput> {
  return new Map(requirements.map((requirement) => [requirement.externalId, requirement]));
}

function fieldValue(requirement: RequirementInput, field: BaselineDiffField): string {
  return requirement[field] ?? "";
}

function tokenize(value: string): string[] {
  return value.match(/\S+/g) ?? [];
}

// Limit the longest common subsequence table to 512 KiB per comparison.
const MAX_DIFF_CELLS = 512 * 512;

function diffMiddle(before: string[], after: string[]): BaselineWordDiffToken[] {
  const tokens: BaselineWordDiffToken[] = [];
  const width = after.length + 1;
  const cells = (before.length + 1) * width;
  if (!before.length || !after.length || cells > MAX_DIFF_CELLS) {
    // Fall back to positional comparisons for oversized changes.
    for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
      if (before[index] === after[index]) {
        tokens.push({ value: before[index], type: "unchanged" });
      } else {
        if (before[index]) tokens.push({ value: before[index], type: "removed" });
        if (after[index]) tokens.push({ value: after[index], type: "added" });
      }
    }
    return tokens;
  }

  // Each cell counts the words we can keep from the remaining suffixes.
  const lengths = new Uint16Array(cells);
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      const cell = i * width + j;
      lengths[cell] = before[i] === after[j]
        ? 1 + lengths[cell + width + 1]
        : Math.max(lengths[cell + width], lengths[cell + 1]);
    }
  }

  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    const cell = i * width + j;
    if (before[i] === after[j]) {
      tokens.push({ value: before[i++], type: "unchanged" });
      j += 1;
    } else if (j === after.length || (i < before.length && lengths[cell + width] >= lengths[cell + 1])) {
      tokens.push({ value: before[i++], type: "removed" });
    } else {
      tokens.push({ value: after[j++], type: "added" });
    }
  }
  return tokens;
}

export function wordDiff(before: string, after: string): BaselineWordDiffToken[] {
  const left = tokenize(before);
  const right = tokenize(after);
  const shorter = Math.min(left.length, right.length);
  let start = 0;
  while (start < shorter && left[start] === right[start]) {
    start += 1;
  }
  let endLeft = left.length;
  let endRight = right.length;
  while (endLeft > start && endRight > start && left[endLeft - 1] === right[endRight - 1]) {
    endLeft -= 1;
    endRight -= 1;
  }

  const unchanged = (value: string): BaselineWordDiffToken => ({ value, type: "unchanged" });
  return [
    ...left.slice(0, start).map(unchanged),
    ...diffMiddle(left.slice(start, endLeft), right.slice(start, endRight)),
    ...left.slice(endLeft).map(unchanged)
  ];
}

function numericThresholdChanged(before: string, after: string): boolean {
  const numberPattern = /\b\d+(?:\.\d+)?\b/g;
  const beforeNumbers = before.match(numberPattern) ?? [];
  const afterNumbers = after.match(numberPattern) ?? [];
  return beforeNumbers.join("|") !== afterNumbers.join("|");
}

function groupByRequirement<T extends { requirementIds: string[] }>(items: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    // Multiple links from one record to the same requirement still count once.
    for (const id of new Set(item.requirementIds)) {
      const linked = grouped.get(id);
      if (linked) {
        linked.push(item);
      } else {
        grouped.set(id, [item]);
      }
    }
  }
  return grouped;
}

function isClosed(status: string | undefined): boolean {
  return ["done", "closed", "resolved", "complete", "completed"].includes((status ?? "").trim().toLowerCase());
}

function concernForChange(
  before: RequirementInput,
  after: RequirementInput,
  changes: BaselineFieldChange[],
  workItems: BaselineDiffWorkItemContext[],
  testCases: BaselineDiffTestContext[]
): { concern: ChangeConcern; reasons: string[]; recommendations: string[] } {
  const reasons: string[] = [];
  const recommendations = new Set<string>();
  const textChanged = changes.some((change) => change.field === "text");
  const verificationChanged = changes.some((change) => change.field === "verificationMethod");
  const linkedPassing = testCases.some((testCase) => testCase.status === "passed");
  const linkedFailed = testCases.some((testCase) => testCase.status === "failed" || testCase.status === "errored");
  const linkedClosedWork = workItems.some((workItem) => isClosed(workItem.status));
  const changedText = `${before.text}\n${after.text}`;
  const normalizedChangedText = normalizeText(changedText);

  if (textChanged && !linkedPassing) {
    reasons.push("Requirement text changed and no linked passing test evidence was found.");
    recommendations.add("Confirm verification evidence against the changed requirement text.");
  }

  if (textChanged && numericThresholdChanged(before.text, after.text)) {
    reasons.push("A numeric timing or threshold value changed.");
    recommendations.add("Review tests and acceptance criteria for the changed threshold.");
  }

  if (verificationChanged) {
    reasons.push("Verification method changed.");
    recommendations.add("Confirm the review plan still matches the verification method.");
  }

  if (linkedFailed) {
    reasons.push("The requirement is linked to failed or errored test evidence.");
    recommendations.add("Resolve failed or errored linked tests before review.");
  }

  if (linkedClosedWork && !linkedPassing) {
    reasons.push("Closed work is linked but no passing updated test evidence was found.");
    recommendations.add("Check closed work against current verification evidence.");
  }

  const matchedTerms = CONCERN_TERMS.filter((term) => new RegExp(`\\b${term}\\b`, "i").test(normalizedChangedText));
  if (matchedTerms.length > 0 && textChanged) {
    reasons.push(`Changed text includes review-sensitive terms: ${matchedTerms.join(", ")}.`);
    recommendations.add("Review the changed requirement with the responsible reviewer.");
  }

  if (reasons.length === 0) {
    reasons.push("Changed requirement fields should be reviewed before the next baseline is accepted.");
    recommendations.add("Confirm the change is intentional and trace links remain current.");
  }

  const concern: ChangeConcern =
    reasons.some((reason) => /no linked passing|numeric|failed|errored|closed work/i.test(reason))
      ? "high"
      : reasons.some((reason) => /verification|review-sensitive/i.test(reason))
        ? "medium"
        : "low";

  return { concern, reasons, recommendations: Array.from(recommendations) };
}

export function compareRequirementBaselines(input: BaselineDiffInput): BaselineDiffReport {
  const beforeById = byExternalId(input.requirementsA);
  const afterById = byExternalId(input.requirementsB);
  const added = input.requirementsB.filter((requirement) => !beforeById.has(requirement.externalId));
  const deleted = input.requirementsA.filter((requirement) => !afterById.has(requirement.externalId));
  const changed: BaselineChangedRequirement[] = [];
  const unchanged: string[] = [];
  const workByRequirement = groupByRequirement(input.workItems ?? []);
  const testsByRequirement = groupByRequirement(input.testCases ?? []);

  input.requirementsB.forEach((after) => {
    const before = beforeById.get(after.externalId);
    if (!before) {
      return;
    }

    const changes = CHANGE_FIELDS.flatMap((field): BaselineFieldChange[] => {
      const beforeValue = fieldValue(before, field);
      const afterValue = fieldValue(after, field);
      if (beforeValue === afterValue) {
        return [];
      }
      return [
        {
          field,
          before: beforeValue || undefined,
          after: afterValue || undefined,
          wordDiff: field === "text" ? wordDiff(beforeValue, afterValue) : undefined
        }
      ];
    });

    if (changes.length === 0) {
      unchanged.push(after.externalId);
      return;
    }

    const workItems = workByRequirement.get(after.externalId) ?? [];
    const testCases = testsByRequirement.get(after.externalId) ?? [];
    const concern = concernForChange(before, after, changes, workItems, testCases);
    changed.push({
      externalId: after.externalId,
      title: after.title,
      concern: concern.concern,
      concernReasons: concern.reasons,
      changes,
      affectedWorkItems: workItems.map((workItem) => workItem.externalId),
      affectedTests: testCases.map((testCase) => `${testCase.name} (${testCase.status})`),
      recommendations: concern.recommendations
    });
  });

  const summary = {
    baselineARequirements: input.requirementsA.length,
    baselineBRequirements: input.requirementsB.length,
    added: added.length,
    deleted: deleted.length,
    changed: changed.length,
    unchanged: unchanged.length,
    highConcern: changed.filter((change) => change.concern === "high").length,
    mediumConcern: changed.filter((change) => change.concern === "medium").length,
    lowConcern: changed.filter((change) => change.concern === "low").length
  };

  return {
    generatedAt: new Date().toISOString(),
    baselineAName: input.baselineAName,
    baselineBName: input.baselineBName,
    summary,
    added,
    deleted,
    changed,
    unchanged
  };
}
