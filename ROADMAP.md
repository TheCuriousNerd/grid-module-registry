# Module registry roadmap

## Alpha · Pinned releases

Publishers host their modules. The default registry stores listing metadata, an exact source revision and the SHA-256 integrity pin for the reviewed client entry. Each listing identifies one version. Pushing a change to the publisher’s default branch leaves the listed version unchanged.

For a GitHub listing, use a full commit ID and a separate path. Reviewers check that the revision exists, matches the module version and yields the expected hash. The offline validator checks pin syntax. It cannot establish which bytes a remote host serves.

If a publisher removes a release, new installations may fail. The registry cannot recover the file from its hash. Removing a listing leaves installed copies in place.

## Future · Optional archival mirrors

Explore preserving the exact files needed to install accepted releases when the original host is unavailable. A mirror would serve the reviewed release files without copying the publisher’s entire Git history.

Before enabling mirrors:

- Establish redistribution rights for each release, including proprietary and commercial modules. A listing alone grants no permission to mirror files.
- Preserve license notices, attribution and applicable source obligations.
- Verify mirrored files against the original pins and reject mismatches.
- Define how publishers opt in, how long files remain available and how withdrawals and security incidents are handled.

Independent registries can choose their own distribution policies.
