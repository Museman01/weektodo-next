import test from "node:test";
import assert from "node:assert/strict";
import { syncEndpoint, validRevision, authorizationFor } from "../src/helpers/davTransport.mjs";

test("an existing HTTPS folder maps to one predictable DAV file", () => {
  assert.equal(syncEndpoint("https://cloud.example/remote.php/dav/我的目录/"), "https://cloud.example/remote.php/dav/%E6%88%91%E7%9A%84%E7%9B%AE%E5%BD%95/WeekToDo-sync.json");
  for (const addr of ["http://cloud.example/dav", "https://user:pass@cloud.example/dav", "https://cloud.example/dav?token=1"]) {
    assert.throws(() => syncEndpoint(addr));
  }
  assert.throws(() => syncEndpoint("http://localhost/dav", "test1.example"));
});

test("WebDAV requires a strong quoted ETag and keeps UTF-8 credentials in the header", () => {
  assert.ok(validRevision('"item-v3"'));
  for (const tag of ['W/"item-v3"', 'abc', null, '"one", "two"']) assert.equal(validRevision(tag), false);
  assert.equal(Buffer.from(authorizationFor("用户", "密钥").slice(6), "base64").toString(), "用户:密钥");
  assert.throws(() => authorizationFor("a:b", "secret"));
});
