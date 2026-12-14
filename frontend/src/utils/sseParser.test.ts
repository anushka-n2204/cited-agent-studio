import assert from "node:assert/strict";
import test from "node:test";
import { parseSseBuffer } from "./sseParser.ts";

test("parseSseBuffer parses complete frames and retains partial trailing frame", () => {
  const chunk1 =
    'event: step_update\ndata: {"step_id":"planner","label":"Planning","status":"running"}\n\n' +
    'event: citation_added\ndata: {"id":"1","title":"Policy","source_type":"policy_doc"';

  const first = parseSseBuffer(chunk1);
  assert.equal(first.events.length, 1);
  assert.equal(first.events[0]?.event, "step_update");
  assert.ok(first.remainder.startsWith("event: citation_added"));

  const chunk2 =
    first.remainder +
    ',"snippet":"Rule text","url":"/doc/1","confidence":0.95,"document_timestamp":"2026-12-01T00:00:00Z"}\n\n' +
    'event: token\ndata: {"content":"Hello [1]."}\n\n';

  const second = parseSseBuffer(chunk2);
  assert.equal(second.events.length, 2);
  assert.equal(second.events[0]?.event, "citation_added");
  assert.equal(second.events[1]?.event, "token");
  assert.equal(second.remainder, "");
});

test("parseSseBuffer handles CRLF line endings", () => {
  const crlf = 'event: token\r\ndata: {"content":"chunk"}\r\n\r\n';
  const parsed = parseSseBuffer(crlf);
  assert.equal(parsed.events.length, 1);
  assert.equal(parsed.events[0]?.event, "token");
  if (parsed.events[0]?.event === "token") {
    assert.equal(parsed.events[0].data.content, "chunk");
  }
});
