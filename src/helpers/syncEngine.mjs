import { syncDecision } from "./syncSnapshot.mjs";

const error = (code) => Object.assign(new Error(code), { code });

/**
 * A sync pass uses a fresh remote revision and a snapshot of local tasks.
 * Background passes never create a new remote file or replace the local
 * database: incoming changes are applied only from an explicit manual pass.
 */
export async function executeSync({ connection, baseline, automatic = false,
  readLocal, readRemote, writeRemote, installRemote, remember }) {
  if (automatic && !baseline) return { status: "autoNeedsSetup" };
  const local = await readLocal();
  const remote = await readRemote();
  const step = syncDecision({
    localDigest: local.digest, remoteDigest: remote?.digest,
    remoteEtag: remote?.etag, baseline,
  });
  const review = remote ? { remote, local, connection } : null;
  if (step === "review") return { status: remote ? "conflict" : "remoteMissing", review };
  if (step === "current") {
    remember({ etag: remote.etag, digest: remote.digest });
    return { status: "current" };
  }
  if (step === "download") {
    if (automatic) return { status: "remoteAvailable" };
    await installRemote(local, remote);
    remember({ etag: remote.etag, digest: remote.digest });
    return { status: "downloaded", reload: true };
  }
  // An edit made while the GET was outstanding must not upload a stale copy.
  if ((await readLocal()).digest !== local.digest) throw error("changed");
  const etag = await writeRemote(local, remote);
  remember({ etag, digest: local.digest });
  return { status: "uploaded" };
}
