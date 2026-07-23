import assert from "node:assert/strict";
import test from "node:test";
import {
  blenderInvocationArguments,
  LineBuffer,
  parseBlenderOutputLine,
} from "../apps/desktop/src/main/blender/process-protocol.ts";

test("builds Blender background invocation without shell syntax", () => {
  assert.deepEqual(
    blenderInvocationArguments("C:\\PhySynth\\bootstrap.py", "D:\\jobs\\job.json"),
    [
      "--background",
      "--python-exit-code",
      "1",
      "--python",
      "C:\\PhySynth\\bootstrap.py",
      "--",
      "--job",
      "D:\\jobs\\job.json",
    ],
  );
});

test("line buffer preserves partial structured messages across chunks", () => {
  const buffer = new LineBuffer();
  assert.deepEqual(buffer.push("first\nPHYSYNTH_"), ["first"]);
  assert.deepEqual(buffer.push("EVENT {}\r\nthird"), ["PHYSYNTH_EVENT {}"]);
  assert.equal(buffer.flush(), "third");
  assert.equal(buffer.flush(), null);
});

test("parses only prefixed events for the expected job and protocol", () => {
  const line =
    'PHYSYNTH_EVENT {"protocol_version":"1.0","job_id":"job_01","type":"VALIDATION_COMPLETE"}';
  const parsed = parseBlenderOutputLine(line, "job_01");
  assert.equal(parsed.kind, "EVENT");
  if (parsed.kind === "EVENT") {
    assert.equal(parsed.event.type, "VALIDATION_COMPLETE");
  }
  assert.equal(parseBlenderOutputLine(line, "other").kind, "MALFORMED_EVENT");
  assert.equal(
    parseBlenderOutputLine(
      'PHYSYNTH_EVENT {"protocol_version":"2.0","job_id":"job_01","type":"VALIDATION_COMPLETE"}',
      "job_01",
    ).kind,
    "MALFORMED_EVENT",
  );
});

test("retains normal output and rejects malformed or unknown event lines", () => {
  assert.deepEqual(parseBlenderOutputLine("Blender startup log", "job"), {
    kind: "OUTPUT",
    line: "Blender startup log",
  });
  assert.equal(
    parseBlenderOutputLine("PHYSYNTH_EVENT not-json", "job").kind,
    "MALFORMED_EVENT",
  );
  assert.equal(
    parseBlenderOutputLine(
      'PHYSYNTH_EVENT {"protocol_version":"1.0","job_id":"job","type":"FUTURE_EVENT"}',
      "job",
    ).kind,
    "MALFORMED_EVENT",
  );
});
