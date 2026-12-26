import test from "node:test";
import assert from "node:assert/strict";
import { compareReleaseVersions, checkLatestRelease, latestReleaseEndpoint } from "../src/helpers/releaseCheck.mjs";

test("compares semantic version precedence rather than text or mere difference", () => {
  assert.equal(compareReleaseVersions("v2.10.0", "2.9.12"), 1);
  assert.equal(compareReleaseVersions("v2.3.2+build", "2.3.2"), 0);
  assert.equal(compareReleaseVersions("2.3.1", "2.3.2"), -1);
  assert.equal(compareReleaseVersions("2.3.2", "2.3.2-rc.10"), 1);
  assert.equal(compareReleaseVersions("2.3.2-rc.3", "2.3.2-rc.10"), -1);
  assert.throws(() => compareReleaseVersions("https://example.org", "2.3.2"));
});

test("checks the fixed repository, never uses an arbitrary response link, and surfaces failed lookups", async () => {
  const {signal} = new AbortController();
  const result = await checkLatestRelease("2.3.2", signal, async (url, options) => {
    assert.equal(url, latestReleaseEndpoint);
    assert.equal(options.signal, signal);
    return {ok:true,json:async () => ({tag_name:"v2.4.0",html_url:"https://example.org"})};
  });
  assert.deepEqual(result,{newer:true,latest:"2.4.0",url:"https://github.com/Museman01/weektodo-next/releases/tag/v2.4.0"});
  await assert.rejects(checkLatestRelease("2.3.2", signal, async () => ({ok:false})));
  await assert.rejects(checkLatestRelease("2.3.2", signal, async () => ({ok:true,json:async () => ({tag_name:"v3.0.0-beta",prerelease:true})})));
});

test("release check recognizes v2.5.0 and does not recommend downgrading", async () => {
  const { signal } = new AbortController();
  const request = async () => ({ ok: true, json: async () => ({ tag_name: "v2.5.0" }) });
  assert.equal((await checkLatestRelease("2.4.0", signal, request)).newer, true);
  assert.equal((await checkLatestRelease("2.5.0", signal, request)).newer, false);
  assert.equal((await checkLatestRelease("2.6.0", signal, request)).newer, false);
});
