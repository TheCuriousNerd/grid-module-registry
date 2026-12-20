# Module registry roadmap

## Alpha · Pinned releases

Publishers host their modules. The default registry stores listing metadata, an exact source revision and the SHA-256 integrity pin for the reviewed client entry. Each listing identifies one version. Pushing a change to the publisher’s default branch leaves the listed version unchanged.

For a GitHub listing, use a full commit ID and a separate path. Reviewers check that the revision exists, matches the module version and yields the expected hash. The offline validator checks pin syntax. It cannot establish which bytes a remote host serves.

If a publisher removes a release, new installations may fail. The registry cannot recover the file from its hash. Removing a listing leaves installed copies in place.

## Alpha · Module compatibility

Publishers should declare supported runtime version ranges and list required and optional module dependencies by ID and applicable version range. Explain what still works when an optional dependency is missing. Record these details in the submission until the catalog and Module Hub support structured declarations.

The planned Module Hub display distinguishes four outcomes. A supported runtime with all dependencies is **Compatible**. A missing optional dependency means **Limited functionality**. A confirmed unmet requirement means **Incompatible**. Show **Unknown** when the client lacks enough information to decide.

## Future · Granular capability detection

Let modules declare individual APIs, interface versions and device capabilities. Clients should check what the running environment provides, including replacements supplied by custom core images and independent clients. For example, a drawing module could require spatial rendering and optionally use pressure input. A compatible implementation should be able to satisfy those requirements under its own name.

## Future · Optional archival mirrors

Explore preserving the exact files needed to install accepted releases when the original host is unavailable. A mirror would serve the reviewed release files without copying the publisher’s entire Git history.

Before enabling mirrors:

- Establish redistribution rights for each release, including proprietary and commercial modules. A listing alone grants no permission to mirror files.
- Preserve license notices, attribution and applicable source obligations.
- Verify mirrored files against the original pins and reject mismatches.
- Define how publishers opt in, how long files remain available and how withdrawals and security incidents are handled.

Independent registries can choose their own distribution policies.
