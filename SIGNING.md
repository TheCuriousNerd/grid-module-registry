# Registry signatures

The official registry uses a dedicated pair of keys under the ID `grid-zero-registry-2026-01`. Require **both** signatures. Module authors can still choose whether to sign their own releases.

## Public fingerprints

SHA-256 over DER SubjectPublicKeyInfo, in hexadecimal.

| Algorithm | Fingerprint |
| --- | --- |
| [Ed25519](signing/ed25519.pub.pem) | `7b2dbd639c9a03ac5489c0c86440343880fa42213d671a2d1276caacfac7ecc8` |
| [ML-DSA-65](signing/ml-dsa-65.pub.pem) | `033c56d8b0712535d51609bab5751efa225a8d3ddcfbc87e8814889382b36374` |

Use a trusted copy of the verifier and independently pinned public keys. Never accept replacement pins from the catalog being checked. The official signing keys are separate from Grid release and core image keys. Private keys and recovery material stay outside the repository and CI.

## Verify a snapshot

Use a current Node.js 26 installation with ML-DSA-65 support. Fetch the three catalog files and `registry.sig.json` from the same revision into a separate directory. From a trusted checkout, run the following commands with the snapshot directory and minimum acceptable revision set in your shell.

```sh
node scripts/registry-signing.mjs pins
node scripts/registry-signing.mjs verify "$SNAPSHOT" "$MINIMUM_REVISION"
```

Verification checks the catalog structure, both signatures and the supplied revision floor. A signature alone cannot establish freshness. Clients should retain the highest verified revision for each registry, reject older revisions and reject different content at the same revision. Keep the last verified cache on failure. Grid Zero 0.0.42 only reads the existing v1 index. It does not enforce registry signatures.

## Batch approved changes

1. Review each submission and its contributor certification independently. Record the approved PR and commit IDs in the batch PR. Keep pending catalog edits off the default branch because Grid Zero 0.0.42 reads its index directly.
2. Start a staging branch from the latest approved catalog. Combine the reviewed changes there. Keep publisher designations in a separate batch. Resolve conflicts and recheck affected approvals. If two changes replace the same release, use separate revisions so history matches each published transition.
3. Compare the combined result with the approved base using `node scripts/review.mjs /path/to/approved-registry` from the trusted staging checkout. Run the catalog tests. Prepare one snapshot of the approved data files.
4. [Sign and verify](#sign-an-approved-revision) the snapshot locally. Commit the detached signature alongside the catalog changes on the staging branch. Verify the final Git bytes before merging. If the catalog changes after signing, review again and use a fresh revision.
5. Merge the verified batch as a single update to the default branch. Fetch the four files from the resulting commit and verify them together. Link the resulting revision back to the individual PRs.

For an urgent security removal, start from the last published revision and immediately process the removal as its own signed batch. Rebase pending work on the result and check that it cannot restore the withdrawn release.

## Review checks

The catalog workflow uses Node.js 26. For an ordinary proposal, leave `registry.sig.json` untouched. The workflow checks the signed base and labels pending data changes as unsigned proposals. Passing the proposal checks is not authorization to merge those files into main. Only merge a verified batch. A changed signature must verify against the proposed files and advance the signed revision. The push check verifies the resulting main snapshot again.

## Sign an approved revision

On a trusted offline signing host, stage the exact approved bytes of `index.json`, `history.json` and `publishers.json` in a fresh directory. Review the diff and the approved source revision first. Use the next unused positive integer for the registry revision. Never run code from a submission on the signing host.

```sh
node scripts/registry-signing.mjs sign "$SNAPSHOT" "$REVISION" "$KEY_DIRECTORY"
node scripts/registry-signing.mjs verify "$SNAPSHOT" "$REVISION"
```

The directory argument for keys must be an absolute owner-only path. The signer expects owner-only PKCS#8 files named after the key ID with suffixes `.pem` and `-ml-dsa-65.pem`. The command checks the pins and both generated signatures before creating a new detached file. It refuses to overwrite a signature. It never publishes. Distribute all four files together and verify the retrieved bytes.

## Format

The detached JSON contains exactly `format`, `keyId`, `revision`, `ed25519` and `ml-dsa-65`. The signatures are standard padded Base64 over the same UTF-8 message. Join these lines with LF and include a final LF. Substitute the decimal revision and lowercase SHA-256 digests of raw file bytes. Use one ASCII space after each filename.

```text
grid-module-registry-signature-v1
grid-zero-registry-2026-01
<revision>
index.json <digest>
history.json <digest>
publishers.json <digest>
```
