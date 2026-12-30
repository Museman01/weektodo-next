import json, os, subprocess
from pathlib import Path

repo = os.environ["GITHUB_REPOSITORY"]
assert repo.lower() == "museman01/weektodo-next"
changes = json.loads(Path(".github/release-notes-update.json").read_text())
assert len(changes) == 10
assert len({r["id"] for r in changes}) == len(changes)

def api(endpoint, body=None):
    command = ["gh", "api", f"repos/{repo}/{endpoint}"]
    kwargs = {}
    if body is not None:
        command += ["--method", "PATCH", "--input", "-"]
        kwargs["input"] = json.dumps(body).encode()
    return json.loads(subprocess.check_output(command, **kwargs))

def unchanged(current, expected):
    for key in ["id", "tag_name", "name", "draft", "prerelease"]:
        assert current[key] == expected[key], (expected["tag_name"], key)
    assets = [{key: a.get(key) for key in ["name", "size", "digest"]} for a in current["assets"]]
    assert assets == expected["assets"], (expected["tag_name"], "assets")
    assert not current["draft"]

# Validate the entire inventory before changing any release.
for item in changes:
    current = api(f'releases/{item["id"]}')
    unchanged(current, item)
    assert current["body"] in [item["old_body"], item["body"]], (item["tag_name"], "unexpected existing description")

for item in changes:
    endpoint = f'releases/{item["id"]}'
    current = api(endpoint)
    unchanged(current, item)
    if current["body"] != item["body"]:
        assert current["body"] == item["old_body"]
        api(endpoint, {"body": item["body"]})
    verified = api(endpoint)
    unchanged(verified, item)
    assert verified["body"] == item["body"], item["tag_name"]
    print("VERIFIED_RELEASE", item["tag_name"], len(verified["assets"]), flush=True)
print("DESCRIPTIONS_VERIFIED", len(changes))
