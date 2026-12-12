import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseReqif, parseReqifz } from "./reqif";

const examplesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../examples");

describe("parseReqif (type-aware)", () => {
  it.each([
    '<REQ-IF><SPEC-OBJECT IDENTIFIER="REQ-1"/>',
    '<REQ-IF><SPEC-OBJECT IDENTIFIER="REQ-1"></REQ-IF>',
    ""
  ])("rejects malformed XML without importing partial requirements: %s", (xml) => {
    const result = parseReqif(xml);
    expect(result.records).toEqual([]);
    expect(result.errors[0]).toContain("ReqIF XML parse failed at line");
  });

  it("requires a single REQ-IF root even when another element contains SPEC-OBJECTs", () => {
    const other = '<export><SPEC-OBJECT IDENTIFIER="REQ-1"/></export>';
    expect(parseReqif(other)).toEqual({
      records: [],
      errors: ["Expected a single ReqIF <REQ-IF> root element."]
    });
    for (const xml of [`<REQ-IF/>${other}`, "<REQ-IF/><REQ-IF/>"]) {
      const result = parseReqif(xml);
      expect(result.records).toEqual([]);
      expect(result.errors).toHaveLength(1);
    }
    expect(parseReqif("<REQ-IF/>")).toEqual({ records: [], errors: [] });
  });

  it("resolves prefixed ReqIF elements and preserves zero-padded references", () => {
    const xml = `<?xml version="1.0"?>
      <r:REQ-IF xmlns:r="http://www.omg.org/spec/ReqIF/20110401/reqif.xsd">
        <r:ATTRIBUTE-DEFINITION-STRING IDENTIFIER="001" LONG-NAME="Priority"/>
        <r:SPEC-OBJECT IDENTIFIER="REQ-1">
          <r:VALUES>
            <r:ATTRIBUTE-VALUE-STRING THE-VALUE="High">
              <r:DEFINITION><r:ATTRIBUTE-DEFINITION-STRING-REF>001</r:ATTRIBUTE-DEFINITION-STRING-REF></r:DEFINITION>
            </r:ATTRIBUTE-VALUE-STRING>
          </r:VALUES>
        </r:SPEC-OBJECT>
      </r:REQ-IF>`;
    const result = parseReqif(xml);
    expect(result.errors).toEqual([]);
    expect(result.records[0]).toMatchObject({ externalId: "REQ-1", priority: "High" });
  });

  it("maps named attributes and spec hierarchy to requirement fields", () => {
    const xml = readFileSync(path.join(examplesDir, "sample.reqif"), "utf8");
    const result = parseReqif(xml);

    expect(result.errors).toHaveLength(0);
    const byId = new Map(result.records.map((r) => [r.externalId, r]));

    const req6 = byId.get("REQ-006");
    expect(req6?.text).toContain("reject telemetry packets");
    expect(req6?.priority).toBe("High");
    expect(req6?.verificationMethod).toBe("Test");
    expect(req6?.status).toBe("Approved");

    const req7 = byId.get("REQ-007");
    expect(req7?.status).toBe("Draft");
    // REQ-007 is nested under REQ-006 in the spec hierarchy.
    expect(req7?.parentExternalId).toBe("REQ-006");
  });

  it("falls back to longest VALUES text when no named text attribute exists", () => {
    const xml = `<?xml version="1.0"?><REQ-IF><CORE-CONTENT><REQ-IF-CONTENT><SPEC-OBJECTS>
      <SPEC-OBJECT IDENTIFIER="REQ-100" LONG-NAME="Simple">
        <VALUES><ATTRIBUTE-VALUE-STRING THE-VALUE="The system shall remain simple." /></VALUES>
      </SPEC-OBJECT>
    </SPEC-OBJECTS></REQ-IF-CONTENT></CORE-CONTENT></REQ-IF>`;
    const result = parseReqif(xml);
    expect(result.records[0].externalId).toBe("REQ-100");
    expect(result.records[0].text).toContain("remain simple");
  });
});

describe("parseReqifz", () => {
  it("names a malformed entry and keeps only records from valid documents", async () => {
    const archive = new JSZip();
    archive.file("partial.reqif", '<REQ-IF><SPEC-OBJECT IDENTIFIER="REQ-1"/>');
    archive.file("complete.reqif", '<REQ-IF><SPEC-OBJECT IDENTIFIER="REQ-2"/></REQ-IF>');

    const result = await parseReqifz(await archive.generateAsync({ type: "nodebuffer" }));
    expect(result.records.map((record) => record.externalId)).toEqual(["REQ-2"]);
    expect(result.errors[0]).toContain("partial.reqif: ReqIF XML parse failed at line");
  });
});
