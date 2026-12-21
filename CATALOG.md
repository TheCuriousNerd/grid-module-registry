# Alpha catalog reference

[Example listing](examples/listing.json) · [Submit a module](CONTRIBUTING.md) · [Grid 0.0.42 format](https://github.com/TheCuriousNerd/grid/blob/v0.0.42/docs/module-registry/README.md)

## What Grid reads

The root [index](index.json) stays at format `grid-module-registry`, version 1. It contains at most 200 current listings and 512 KiB of UTF-8 JSON. Each module ID appears once. Grid Zero 0.0.42 reads the name, description, ID, version, icon, source and integrity fields. It ignores the new fields. In particular, it cannot display the declarations, resolve dependencies, enforce publisher identity or install historical releases from this metadata. The additional fields support review and future clients.

## Listing fields

| Field | Meaning |
| --- | --- |
| id | Unique external ID, up to 128 characters. Begin with an ASCII letter or digit. Dots, underscores, colons and hyphens are also allowed. Reserve core.* and the three bundled IDs. |
| name, description | Trimmed text up to 128 and 1,000 characters respectively. |
| version | Three numeric components with optional prerelease and build identifiers, matching the JS manifest. Build labels alone do not distinguish releases. |
| releaseNotes | One trimmed plain-text line, up to 1,000 characters. Required for new versions after initial listing. See [release notes](CONTRIBUTING.md#release-notes). |
| maturity | One of `experimental`, `alpha`, `beta` or `stable`. Describe actual readiness independently of the channel. |
| maintenance | `active`, `maintenance-only`, `seeking-maintainers`, `archived` or `unavailable`. A publisher can update this through a reviewed correction. |
| platforms | `independent` or a [support map](#platforms-and-relationships) for all six environments. |
| limitations | Plain text, up to 1,000 characters. Required for limited support. |
| relationships | Optional list of related modules with publisher and module IDs. |
| category, tags | One [category](CONTRIBUTING.md#categories-and-tags). Optional tags are unique ignoring case and at most 64 characters each. |
| icon | Optional Grid icon token such as `grid:puzzle`. |
| publisher | An object with a display name and stable id. Use `github:owner` in lowercase for GitHub, or the HTTPS origin for direct hosting. |
| license | An object with name, url and redistribution. Prefer an SPDX name when applicable. Use permitted, restricted or unknown for redistribution. Review applicable conditions before sharing. |
| integrity | sha256- followed by 64 lowercase hexadecimal digits for the decoded UTF-8 client source, excluding a leading byte order mark. Maximum client size is 1 MiB. |
| compatibility | Runtime and dependency requirements, described below. |
| privacy | The developer declarations below. |
| links | Optional HTTPS links under website, documentation, tutorial, changelog, discussion, support, donate or video. Use an array for screenshots. |
| signature | Optional detached signature reference with algorithm, keyId and url. The tools check the reference format only. They do not authenticate the signature. |

## Platforms and relationships

Use `"platforms": "independent"` if the module only needs standard Grid APIs. Otherwise declare each platform as `supported`, `limited`, `untested` or `unsupported`. Describe limitations and known issues. Actual test results belong in the PR.

```json
{
  "platforms": {
    "windows": "supported",
    "macos": "supported",
    "linux": "untested",
    "browser": "supported",
    "mobile": "limited",
    "webxr": "unsupported"
  },
  "limitations": "Keyboard shortcuts require a connected keyboard on mobile.",
  "relationships": [
    {
      "type": "replacement",
      "publisher": "github:example",
      "id": "ext.example.original",
      "details": "Reads the original version 1 drawing format."
    }
  ]
}
```

Choose `fork`, `alternative`, `successor`, `replacement` or `extension`. Include `details` for a replacement. Relationships are informational and grant no permissions, trust or update rights.

## Release channels

Use ordinary three-part versions on any channel. The version identifies the build and the channel identifies its release stream. Prerelease suffixes remain optional. The registry never infers a channel from the version string.

The top-level release is the default that Grid Zero 0.0.42 sees. Its optional `channel` is `stable` when omitted. Publishers may choose `stable`, `beta` or `alpha` as the default. Prefer Stable when available. The `nightly` channel requires explicit opt-in and can only appear as an alternate in the active index. Use the optional `channels` object for additional releases keyed by channel name. Omit it when there are no alternatives. See the [two-channel example](examples/channels.json).

- Each alternate value is a complete release with the same module ID and publisher ID. Its key supplies its channel. Nested values cannot contain `channel` or `channels`.
- Pin and disclose each release independently, including source, integrity, license, dependencies and privacy. No fields are inherited. Every version must be distinct across current and archived channels, ignoring build labels.
- The default cannot appear again in the map. One module with four releases counts as one listing. All bytes count toward the 512 KiB index limit.
- Changing the default changes what older clients see. To switch defaults, move the new default to the top level, set its channel and put the previous release under its original key. Preserve each release and version unchanged.

## Metadata corrections

On an active release, a reviewed correction may change only `maintenance`, `description`, `category`, `tags`, `links.documentation`, `links.screenshots`, `links.support` and `links.donate`. The same rules apply to each channel. Changes to maintenance status, support or donation destinations require [publisher authorization](GOVERNANCE.md#community-corrections), including removals. Existing validation still applies. Other release fields stay fixed for that version. Git and PR history preserve the before and after values. When a release is eventually replaced or removed, archive its last approved metadata. Archived records remain immutable.

## Promotion

Move an approved release toward Stable along Nightly → Alpha → Beta → Stable. Skipping intermediate channels is allowed. Only the channel label can change. The previously reviewed version, source, hash, signature metadata, compatibility and disclosures must match exactly. The promoted release stays active once. Git and the original PR retain its review history. Archive only displaced or removed releases.

The helper keeps the existing default unless the source was the default, in which case the destination becomes the default. Review the destination version for potential downgrades. A channel change alone does not change version ordering in Grid Zero 0.0.42.

## Pin one source

- **GitHub** uses `repository` in the form `https://github.com/owner/project/tree/FULL_SHA` with a 40-character lowercase commit ID. Put the relative file or directory in `path`. Omit path for a root addon.json. The manifest must fit 64 KiB and name the client in client.entry. The Hub only retrieves the client. Disclose necessary server setup.
- **Direct HTTPS** uses `url` for a stable JS download and `revision` for its full source commit. Omit repository and path. For raw.githubusercontent.com, pin the same SHA in the URL and use the GitHub owner identity. Provide the source repository for human review in the PR.

Use public HTTPS links without credentials, query strings or fragments. Keep secrets, private reports and executable packages out of the registry.

## Compatibility and privacy

Set compatibility.runtime to a Grid range such as `>=0.0.42 <0.1.0`. The required and optional arrays contain objects with id and range. External dependencies also need publisher, the publisher ID string. Use `*` for an unversioned built-in module. A dependency may come from an independent registry. The check validates declarations and known publisher conflicts. It does not resolve availability or installation order.

Set privacy.execution to sandboxed or unrestricted. Supply short text for each of the following fields, up to 1,000 characters per answer.

| Field | What to disclose |
| --- | --- |
| data | Files, profiles, messages and spaces read or written |
| network | Remote services and information sent |
| hardware | Camera, microphone, controllers and other devices |
| collection | Analytics, telemetry and other collection |
| retention | Storage locations, duration and deletion |
| accounts | Sign-in or account requirements |
| subscriptions | Independent external service charges, affected features and whether each service is required or optional. Use `none` when absent. Module features must remain free under the [eligibility rules](GOVERNANCE.md#listing-eligibility). |
| server | Additional server components or setup |

## Publisher reviews and history

Default listings are community submissions. The maintainer records verified and official designations in [publishers.json](publishers.json) in a separate review. Each key is the publisher ID. Its value has a level of verified or official and an evidence URL pointing to a public review record. Never include private identity documents. Verification concerns identity only. Review control of the actual distribution source on every release.

The [history file](history.json) has format grid-module-history, version 1 and an append-only releases array. Archive each replaced or removed release separately, omitting the sibling map. Stable releases omit the channel tag in history. Other releases retain their channel name. Changing a sibling alone leaves the other releases out of history. Active and historical records share the same publisher for each ID. The global ID restriction in this catalog avoids ambiguity in 0.0.42. It does not reserve names across registries.

History preserves metadata and source pointers. Availability depends on the host. Before using an older release, check current advisories and saved-data compatibility. Historical entries are never offered as automatic downgrades.
