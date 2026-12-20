# Module registry roadmap

## Alpha · Pinned releases

Publishers host their modules. The default registry stores listing metadata, an exact source revision and the SHA-256 integrity pin for the reviewed client entry. Each listing identifies one default release and may include other release channels. Pushing a change to the publisher’s default branch leaves the listed version unchanged.

For a GitHub listing, use a full commit ID and a separate path. Reviewers check that the revision exists, matches the module version and yields the expected hash. The offline validator checks pin syntax. It cannot establish which bytes a remote host serves.

If a publisher removes a release, new installations may fail. The registry cannot recover the file from its hash. Removing a listing leaves installed copies in place.

## Alpha · Registry signatures

Use [detached registry signatures](SIGNING.md) for every approved catalog revision. Require both Ed25519 and ML-DSA-65 in supporting clients and keep the last verified snapshot on failure. Keep publisher signatures optional. Grid Zero 0.0.42 continues reading the v1 index without signature enforcement.

## Alpha · Batch signing

Group individually approved changes into [one locally signed revision](SIGNING.md#batch-approved-changes). Verify and distribute the catalog and detached signatures together. Process urgent security removals immediately in a separate batch.

## Alpha · Cached registry browsing

Plan for Module Hub to keep the last successfully validated catalog for each configured registry across restarts. Grid Zero 0.0.42 does not yet provide this fallback.

- Keep listings visible while refreshing. Replace the cache and its timestamp together only after validating the complete response. A valid empty catalog clears the previous listings.
- If the registry is unreachable or a response fails validation, retain the last valid copy. Label it as cached, show the last successful refresh and warn that listings and security information may be outdated.
- Retry when connectivity returns and offer manual refresh. With no cache, show that the registry is unavailable. Keep bundled modules and installed copies available independently.
- Before installing or updating from a cached listing, refresh and validate the registry, confirm the selected release is still offered and verify the downloaded code against its current integrity pin. If the release changed, show the changes for review. If verification fails, leave installed copies untouched.

## Alpha · Version history and rollback

Keep one current listing per module ID in the v1 index. Grid Zero 0.0.42 rejects duplicate IDs. The separate [release history](history.json) keeps superseded and delisted records out of the current index.

For each accepted release, retain the version, source revision, integrity hash, compatibility requirements and dependencies. Show current security advisories for that version, including any issued after its release. Older releases depend on the publisher keeping the source available until archival mirrors exist.

Let users choose an older compatible version for installation or replace the installed version with it. Recheck dependencies and integrity before switching. Warn when a newer version has migrated saved data. Rolling back code does not undo data migrations.

## Alpha · Optional release channels

Publishers can maintain one or more channels under the same module ID and publisher. **Stable** is for general use, **Beta** previews upcoming features, **Alpha** offers experimental releases and **Nightly** tracks frequent development builds. Maintaining a single channel is sufficient. Use ordinary three-part versions across channels and keep prerelease suffixes optional. A channel selects an update stream. Maturity describes an individual release.

The v1 index stores [additional channels](CATALOG.md#release-channels) inside each listing. Grid Zero 0.0.42 reads only the top-level default. Publishers select Stable (recommended), Beta or Alpha through a reviewed submission. Nightly requires explicit opt-in. Channel selection is future client work. Changing the publisher default must preserve existing explicit channel subscriptions. Let each profile explicitly opt into another channel and switch back. Check for updates within the selected channel and respect version pins. When switching would install an older version, apply the existing rollback and saved-data warnings.

## Alpha · Reviewed promotions

Publishers can [promote a tested release](CONTRIBUTING.md#promote-a-tested-release) without rebuilding. Recheck compatibility, disclosures and source integrity and require maintainer approval. Future clients should reuse locally verified bytes when the publisher, module and integrity pin match. Ask before changing a subscription.

## Alpha · Retired release channels

When a successful catalog refresh confirms that a subscribed channel has disappeared from an otherwise active listing, keep the installed version and its data. A failed refresh does not establish retirement. Notify the user and offer to review the publisher’s default, choose another channel or keep the current version. Never silently switch channels, downgrade or remove software. Continue showing applicable security advisories even when updates are paused.

## Alpha · Installed module updates

Periodically check configured registries for updates by default. Let users disable automatic checks, check manually, skip a release or pin an installed version. Show the current and proposed versions, publisher, compatibility, release notes and changes to access or saved data. Install only when the user chooses to update. Recheck publisher identity, dependencies and integrity before switching versions.

## Alpha · Recovery snapshots

Before updating a module, automatically snapshot its Grid-managed data for the active profile. Record the publisher, module ID, version, time and size. Offer recovery after a failed update and let users review snapshots and configure retention and storage limits in Cyberdeck Data Management.

Enable automatic cleanup by default. Set the initial limits to three snapshots per module, 30 days of retention and 2 GB total across modules. Let users adjust these settings and protect individual snapshots. Automatic cleanup must always preserve each module’s latest recovery snapshot and every manually protected snapshot, even when they exceed a limit. Keep the previous latest snapshot protected until its replacement is saved and verified.

When space is short and automatic cleanup is enabled, remove expired or excess eligible snapshots first, oldest first. If the new snapshot would exceed the storage budget, reclaim only as much additional space as needed from the oldest eligible snapshots. Recheck available space and retry before prompting.

If a snapshot still cannot be created, pause automatic updates for that module. For a manual update, explain the failure and the risk of permanent data loss. Show required and available space when known. Offer **Manage Storage**, **Update Without Backup** and **Cancel**, with Cancel selected by default. Require explicit confirmation for this update only. Skipping the backup leaves all remaining snapshots intact.

Let users restore managed data separately from switching to an available, verified earlier release. Show any changes that restoration would overwrite and ask for confirmation. Leave external files and saved spaces untouched. A data snapshot does not guarantee that the old executable will still be available.

## Alpha · Module compatibility

Publishers should declare supported runtime version ranges and list required and optional module dependencies by ID and applicable version range. Explain what still works when an optional dependency is missing. The catalog records these declarations. Displaying and resolving them in Module Hub is future client work.

The planned Module Hub display distinguishes four outcomes. A supported runtime with all dependencies is **Compatible**. A missing optional dependency means **Limited functionality**. A confirmed unmet requirement means **Incompatible**. Show **Unknown** when the client lacks enough information to decide.

## Alpha · Platform declarations

Publishers can choose **Platform-independent** for modules that use standard Grid APIs without platform-specific requirements. Otherwise, mark Windows, macOS, Linux, browser, mobile and WebXR as **Supported**, **Limited**, **Untested** or **Unsupported**. Explain limitations such as a keyboard requirement or desktop-only file access. Keep actual test results separate so a portability claim never implies testing on every platform.

## Alpha · Compatibility warnings and overrides

In the Module Hub installation review, proceed normally for supported and platform-independent modules. Explain limited functionality and show an informational notice for untested platforms. For a platform marked unsupported, warn the user and offer **Install Anyway**.

Block activation while a mandatory runtime requirement is known to be unmet. A platform override never bypasses this block, integrity verification, security restrictions or permission checks.

## Alpha · Shared packages and independent profiles

Store one copy of identical verified package bytes per Grid installation. Check the requested integrity pin before reuse. Each profile independently controls installation, enabled status, permissions, trust, settings, saved data, version selection and recovery snapshots. Reusing cached bytes grants no permissions and never activates a module for another profile.

Each profile can select one version per module. Different profiles can select different versions. Keep package files until no profile or retained recovery dependency needs them. Updating or uninstalling in one profile leaves the others unchanged.

## Alpha · Guest module sessions

Both persistent and temporary guests can install external modules, configure permissions and export module data. Persistent guests retain their installations, permissions, settings and data across sessions.

For temporary guests, keep installations, trust decisions, permissions, settings, managed data and recovery snapshots scoped to the session. Before leaving, summarize installed modules, saved spaces and data size. Offer **Create Profile**, **Keep as Persistent Guest**, **Export Data** and **Discard Session**. Warn about unsaved work before discarding. Clear temporary session records on discard. Preserve explicit exports and external files. Verified package bytes may remain in the shared cache without retaining the guest’s installation or personal records.

When converting in place to a full profile or persistent guest, preserve the guest’s identity, spaces, installed modules, settings and saved data. Let the guest review permission grants before making them persistent. Keep the original session recoverable until conversion succeeds.

## Alpha · Dependency installation

Grid should reuse compatible installed modules and look for missing dependencies in registries the user has configured. Never add or trust a new registry automatically.

Before installing anything, show one review prompt that distinguishes the requested module, required dependencies and optional extras. Show each module’s publisher, version, source registry, declared permissions and download size when known. Let users decline optional extras. Flag version conflicts and unresolved requirements before confirmation.

When removing a module, keep dependencies that other installed modules still use.

## Alpha · Missing modules in shared spaces

When someone enters a shared space, group missing modules and their dependencies into one prompt. Distinguish modules required for specific features from optional extras. Explain which features will be unavailable if the visitor declines.

- **Review & Install** opens the dependency review before the visitor confirms installation. Entering a space alone never authorizes new code to run.
- **Continue Without** opens the space with the available features and shows placeholders for unsupported components.
- **Leave Space** exits without installing anything.

## Alpha · Preserve data when a module is missing

Keep unsupported components and their saved configuration intact when a user edits, saves, reopens or shares a space. Show a placeholder that identifies the missing module and offers a way to review it for installation.

Let users move, rotate, scale and duplicate the object without interpreting or discarding the missing component’s data. When a compatible module becomes available, restore the component with its saved settings and retain the user’s edits. Test this by editing a space on a second client without the module and reopening the saved result on the original client.

## Alpha · Uninstall and Cyberdeck Data Management

Grid Zero 0.0.42 already preserves registered profile data on uninstall and offers a separate reset for installed modules. Build on that behavior with three choices:

- **Uninstall** removes the module and keeps its settings and saved data by default.
- **Export data** saves a portable copy before the user decides whether to remove anything.
- **Uninstall and delete data** previews the affected module data and requires explicit confirmation. Report any data that could not be cleared.

Add a **Data Management** section to the Cyberdeck. Show storage use by module for the current profile, including data left by uninstalled modules. Let users export or explicitly remove retained data without silently reinstalling or running removed code. Preserve objects, files and component data belonging to saved spaces across all three choices.

## Alpha · Encrypted module data transfers

Provide a standard encrypted export and import flow in Cyberdeck Data Management. Let users move settings and saved content between installations or restore them after reinstalling a module. Support exporting one module, a selection or all module data for the active profile. Let users include selected module data in a portable profile backup.

Exclude credentials, authentication tokens and device-specific secrets by default. Before importing, show which modules and data are included, identify existing data that would be replaced and ask for confirmation before overwriting it.

## Alpha · Direct and peer-to-peer module sharing

Let users share a module through Grid’s file transfers, including on a local network without internet access, when its license permits redistribution and the sender can meet its conditions. If permission is unclear or redistribution is prohibited, share a link to the authorized source instead.

Transfer the package with its publisher identity, original source, version, integrity hash, license, attribution, permission and privacy disclosures, and publisher signature when available. Include any required source and notices. Keep local settings, credentials and user data out of the package.

Recipients review and approve installation. Show which checks could be completed offline. A hash supplied by the sender alone cannot establish publisher identity.

## Alpha · Publisher-scoped module IDs

Encourage new modules to use `ext.<publisher>.<module>`, such as `ext.example.sketchbook`. Preserve existing IDs and reserve `core.*` and bundled IDs. Display the current publisher alongside the module name so different publishers can use the same display name.

Keep IDs unique within this catalog for Grid Zero 0.0.42. Independent registries need no central namespace registration. A prefix alone cannot establish ownership. Keep the ID stable across verified transfers and show the current publisher even when the original prefix differs.

## Alpha · Module identity across registries

Identify a module by its publisher and module ID. Use verified control of the publisher’s source repository as evidence of identity. Record the publisher, repository and registry used at installation so users can trace where an update comes from.

Different registries can list the same module. Group their listings only when the publisher and module ID match. A matching ID alone never authorizes an update. If another publisher uses the same ID, show the conflict and prevent silent replacement. If ownership is uncertain, keep the installed copy and ask the user to review the source.

## Alpha · Linked forks and alternatives

Let publishers link to another module by publisher and module ID and describe the relationship as **Fork of**, **Alternative to**, **Successor to**, **Compatible replacement for** or **Extension of**. Explain the scope of compatibility, such as which drawing formats a fork can read.

Each listing keeps its own publisher, module ID, permissions and update channel. A relationship alone never transfers trust, replaces an installation or satisfies a dependency.

## Alpha · Verified publisher transfers

Keep the module ID only when both publishers confirm the handoff and the maintainer verifies source control and approves it. Record the previous publisher, successor, effective release and approval publicly. Preserve the publisher attribution on every historical release. If the original publisher is unavailable, require a fork with a new ID.

Ask existing users to accept the new publisher before installing its first update. Declining keeps the installed copy. The current catalog requires one publisher per ID across history. Keep that safeguard until validation can verify the transfer record and clients can enforce the consent step.

## Alpha · Voluntary withdrawal

Follow the [withdrawal policy](GOVERNANCE.md#voluntary-withdrawal). Remove active listings and registry update offers, preserve historical records, and leave installations and user data intact. Allow reviewed relisting. Never infer a security advisory from a withdrawal.

## Alpha · Reporting module problems

Use [dedicated GitHub issue forms](README.md#report-a-problem) for download, listing and compatibility problems. Route suspected malware, security issues, privacy violations and sensitive disputes to the private reporting mailbox.

## Alpha · Compromised releases

When a release is confirmed malicious or compromised, delist the affected release and publish a security advisory. Identify the publisher, module ID, affected versions and known integrity hashes. Explain the risk and link to a verified fix when one is available.

Grid should warn users whose installed copies match the advisory and offer to disable or remove the module. The user decides what to do. Delisting alone should never disable an installation or flag unaffected releases.

## Alpha · Listing eligibility

List free open-source and free proprietary modules. Allow optional donations and disclosed independent service costs. Apply the [official registry’s eligibility rules](GOVERNANCE.md#listing-eligibility) during maintainer review of new listings and updates. Independent catalogs can set their own policies.

## Alpha · Community nominations

Anyone can [nominate a public module](CONTRIBUTING.md#nominate-a-module) through GitHub Issues. Require publisher confirmation and a reviewed, certified pull request before listing it.

## Alpha · Simple listings

A short description and links to the publisher’s repository and source are enough to introduce a module. Keep the [submission requirements](CONTRIBUTING.md#what-to-provide) focused on identity, compatibility, rights and safety. Developers can include optional materials in the submission or project README. A listing can stand on its own without a screenshot, video or promotional page.

## Alpha · Categories and tags

Use [one primary category](CONTRIBUTING.md#categories-and-tags) per listing and optional tags chosen by the publisher. Plan for alphabetical browsing by default. As the catalog grows, add filters for compatibility, license and publisher verification.

## Alpha · Module maintenance

Show maintenance status separately from release maturity. A stable module can remain useful for years without updates. Never infer abandonment from release age alone.

- **Active** — The publisher actively maintains the module.
- **Maintenance only** — Work focuses on bug fixes and security updates.
- **Seeking maintainers** — The publisher welcomes contributors or a successor.
- **Archived** — Development has deliberately ended.
- **Unavailable** — The source or distribution cannot be reached.

Keep archived listings discoverable with a notice. Encourage community forks and link successors where available. A successor link does not authorize an update or transfer ownership.

## Alpha · Module maturity

Publishers choose a maturity level for each listed release and disclose known limitations. All levels share the same catalog and undergo the same security, licensing and integrity review.

- **Experimental** — A proof of concept that may be incomplete.
- **Alpha** — Functional and under active development.
- **Beta** — Ready for broader testing.
- **Stable** — Suitable for general use.

## Future · Reporting in Module Hub

Add a **Report Module** action with public and private reporting options, optional diagnostics and report status tracking. Let users preview and remove diagnostic details before sending. Support reporting from Grid without a GitHub account and keep private submissions and status updates out of public issues.

## Future · Cyberdeck compatibility preferences

Let users choose a global compatibility policy. **Strict** allows only confirmed compatible modules. **Standard** follows the Alpha warnings and explicit overrides. **Developer** allows experimental compatibility overrides. All modes retain mandatory activation and security checks.

## Future · Maturity filters and preferences

Let users filter Module Hub by maturity level and remember whether to show experimental modules in Browse. Explain that publishers choose these labels so users can distinguish maturity from compatibility and review status.

## Future · Optional decentralized synchronization

Let users opt in to synchronizing selected module data directly between their devices, through self-hosted storage or through a provider they trust. Keep local use and encrypted transfers available without an official Grid account. Explore how to handle conflicting offline changes and revoke a device’s access.

## Future · Alternative backup destinations

Let users choose an external drive or another configured storage provider when local storage is insufficient. Verify the snapshot at the chosen destination before proceeding with the update.

## Future · Efficient snapshot storage

Explore incremental snapshots, deduplication of identical content and cleanup based on available disk space. Preserve the data needed to restore retained snapshots, including any shared content or earlier data they depend on.

## Future · Transactional module updates

Stage the new release in isolation with a working copy of managed data. Validate migrations and startup before committing code and data together. If validation fails or the update is interrupted, automatically return to the previous working version and data. Keep external writes outside the staging process.

## Future · Optional archival restoration

Offer a separate opt-in archive of the module’s exact version, executable package and associated data where permitted. Let users review the archive contents and restore data separately. Before running archived code, check integrity, compatibility and current security advisories and ask for approval.

## Future · Automatic package delivery with shared spaces

Allow a shared space to deliver eligible module packages alongside its content. Check redistribution permission for each module and dependency separately. Fall back to authorized links for packages that cannot be shared. Respect the recipient’s download preferences and keep installation subject to the shared-space review prompt. Receiving a package never authorizes code execution.

## Future · Portable fallback representations

Let authors supply a portable 3D model, interface or simplified behavior built with standard Grid components. A visitor without a synthesizer module could still see its keys and controls. Keep the original configuration alongside the fallback so the full instrument can work again when the module is available.

## Future · Temporary sandboxed modules for shared spaces

Explore running a module in an isolated sandbox for the duration of a visit without a permanent installation. Define how visitors grant capabilities, how the runtime isolates each space’s data and how it stops temporary code and releases its permissions when the visitor leaves. Keep the option to continue without the module.

## Future · Merge into an existing profile

Let temporary guests unlock an existing profile and choose which spaces, modules, settings and saved data to transfer. Preview conflicts and let the user resolve duplicates before writing changes. Preserve the destination identity and review permissions separately.

## Future · Guest policies

Let the machine owner configure guest installation permissions, storage quotas, network access and approved module lists. Show guests which restrictions apply before they install a module.

## Future · Administrator-managed installation

Allow administrators in managed environments such as schools and labs to install and configure modules across profiles. Make managed settings visible and keep personal data and recovery snapshots separate.

## Future · Side-by-side module versions

Allow multiple versions of the same module to stay installed within a single profile at once. Explore how a saved space can select its compatible version, how dependencies resolve to the intended release and how to prevent incompatible versions from overwriting each other’s data.

## Future · Featured collections and community discovery

Explore curated collections and lists that people can create, share and follow. Show who selected each collection and why. Keep discovery useful without tracking browsing or installation activity. Users should still be able to browse the full alphabetical catalog.

## Future · Richer listings

Show optional screenshots, demonstrations, tutorials, documentation, changelogs, discussions, support, project websites and donation links in Module Hub. Keep listings usable when these materials are absent.

## Future · Decentralized reviews

Explore reviews signed with portable Grid identities. Let independent registries choose which reviews to aggregate and how to moderate them. Consider how readers can distinguish reviews of older versions from those of the current release.

## Alpha · Developer workspaces

Let developers link a local module directory in the Cyberdeck and clearly label the development version. Offer automatic reload on source changes, manual reload, manifest and compatibility validation, and module-specific logs and errors. Keep the workspace separate from registry installations. Unlinking stops the watcher and leaves the source files intact.

When ready, let developers prepare a draft registry submission from the workspace. Verify the published client and its integrity pin before submission. Keep local paths and logs out of the listing.

## Alpha · Development sessions

[Grid Zero 0.0.42 already supports multiple windows and profiles](https://github.com/TheCuriousNerd/grid/blob/v0.0.42/docs/PROFILES.md). Use **File → New Window** to test interactions between different profiles on the same local server. Those windows share server state.

For linked modules, offer an isolated development session by default, a temporary copy of the current space or explicit use of the current profile and space. Keep test writes separate from live data in the isolated and copy modes. Explain which data and services each mode shares before launch. Provide controls for live reload, the developer console and network connections. Default to live reload and console on, external networking off.

## Alpha · Interactive submission wizard

The [submission helper](CONTRIBUTING.md#generate-a-draft) resolves GitHub revisions, reads add-on manifests and calculates integrity pins. The [terminal wizard](CONTRIBUTING.md#guided-submission) walks developers through the remaining questions in plain language, validates their answers and previews the listing and pull request description. Keep the existing JSON and individual commands available for automation. Developers review and certify their own submissions.

From an existing registry checkout, the wizard offers to create a local branch and prepare the catalog changes. It shows the diff, destination and proposed pull request before submission. It requires explicit confirmation before committing, pushing or opening a pull request. Developers can stop at any step and finish manually. Leave the certification checkbox for the developer to complete.

### Adaptive privacy questions

Ask developers to select all applicable [privacy categories](CATALOG.md#compatibility-and-privacy) or explicitly choose “None of the above.” Ask for details only where applicable. Ask separately whether execution is sandboxed or unrestricted. Show the complete disclosure and require confirmation before recording unselected categories as `none`. An unanswered checklist stays incomplete.

### Incremental listing updates

Start from the current listing, preserve its ID and publisher, and refresh the version, source revision and integrity pin. Ask what changed and collect release notes. Let developers review unchanged answers together and edit affected sections, including permissions, privacy, licensing, external service charges, dependencies, compatibility and saved data. Show the differences and require confirmation that the whole listing remains accurate before submission.

### Metadata corrections

Allow anyone to propose [reviewed presentation corrections](CONTRIBUTING.md#correct-listing-metadata) to active listings without a rebuild or version bump. Keep the audit trail in Git and pull requests. Require maintainer approval and verify publisher authorization for sensitive changes, including support and donation links.

### Streamlined release reviews

Review initial submissions in full. For each update, automate validation and summarize differences from the last approved release. Highlight changes to permissions, licensing, dependencies and publisher identity for closer review. Require maintainer approval for each official catalog release. Publishers may distribute nightly builds directly between reviewed releases.

### Testing checklist

Ask developers to report the Grid version and platforms tested for this release. Include installation, startup, basic functionality, disabling and re-enabling, removal and upgrades from a previous version where applicable. Record each result as passed, failed, untested or not applicable. Include known issues and untested platforms in the pull request. Developers can submit without access to every platform.

## Future · Automated compatibility testing

Provide an isolated Grid environment that developers and reviewers can use to test installation, module lifecycle, dependencies and runtime errors. Report the exact module version, Grid version and platform exercised so reviewers can see what still needs manual testing.

## Future · Source-assisted privacy review

Explore analyzing module source without running it to suggest capabilities and flag possible omissions. Explain each suggestion so developers can confirm or correct it. Keep the developer responsible for the final disclosures even when analysis finds nothing.

## Future · Automated repository setup

Let developers start with their module repository and a GitHub sign-in. Offer to fork and clone the registry, prepare a branch and submit a pull request after review, without requiring manual Git setup. Keep personal certification and maintainer approval in place.

## Future · Multi-instance development testing

Build on the existing multi-window profile workflow. Let developers launch coordinated test instances with independent servers and data directories where needed, choose profiles, permissions and core images, and simulate network conditions. Support repeatable multiplayer and federation tests on one computer.

## Future · Module development in Grid Editor

Connect Grid Editor to developer workspaces so authors can create, edit, debug and test modules, then review and submit a listing from inside Grid. Reuse the submission wizard’s validation and personal certification steps.

## Future · Graphical submission tool

Explore a form in Grid or on the web with a live preview of how the module will appear in Browse. Use the same listing format, validation rules and maintainer review process as the terminal wizard.

## Future · Trusted publisher automation

Explore explicit, revocable authorization for qualifying publishers to distribute signed updates automatically within maintainer-defined limits. Verify signatures and run automated checks for every release. Route changes outside the authorized scope to manual review.

## Future · Publisher-recommended migration paths

Let publishers recommend a successor channel, specify compatible source and destination releases and provide migration instructions. Show these recommendations during retirement review. Keep the decision with the user and retain normal compatibility, integrity and saved-data checks.

## Future · Release channel preferences

Let users choose a preferred channel across modules and override it per module. Keep explicit subscriptions and version pins intact when publisher defaults change. Require explicit opt-in for Nightly.

## Future · Structured changelogs

Support categorized changes, security fixes, breaking changes, migrations and deprecations. Let clients combine notes for skipped versions along the user’s update path, keeping important warnings and release boundaries visible.

## Future · Automated promotion pipelines

Allow publishers to define minimum testing periods, required test results and automated compatibility checks before proposing a promotion. Attach the results to the review and preserve the exact tested release.

## Future · Custom release channels

Let publishers define additional named channels for long-term support, legacy hardware, development branches or specialized editions. Explain the purpose of each channel before users opt in and preserve the single default listing for older clients.

## Future · Configurable automatic installation

Offer global and per-module choices for manual checks, notifications only, automatic patch updates or automatic compatible releases. Respect version pins and skipped releases. Always require explicit review and confirmation for permission, publisher identity or license changes and significant data migrations. Preserve source verification and compatibility safeguards in every mode.

## Future · Publisher release detection

Offer an optional GitHub Action that publishers can install in their module repositories. When a publisher releases a new version, prepare a registry update pull request with the proposed changes. The developer still reviews and personally certifies the submission, and the maintainer reviews and approves it before merge.

## Future · Optional automatic revocation

Let users choose which advisory providers they trust, including independent registries. Offer advisory-only, ask-first and automatic modes. Automatic disabling requires explicit opt-in and a verified, signed revocation from a trusted provider that matches the installed release. Preserve local data, explain what was disabled and provide a recovery path if the advisory is withdrawn or a fix becomes available.

## Future · Automated registry signing

Explore an isolated signing service that verifies approval of the exact batch, signs it with both algorithms and records an audit trail. Keep private signing keys out of GitHub Actions. Retain a manual path for urgent removals and recovery.

## Future · Distributed signing authority

Support multiple trusted maintainers, threshold approval, key rotation, recovery and revocable delegation for independent registry operators. Keep each registry’s authority separate from module publisher identity.

## Future · Cryptographic publisher identities

Explore portable publisher keys so users can verify continuity across repository moves, self-hosted distribution and independent registries. Design for key rotation, recovery and revocation. Keep publisher identity separate from a registry’s review of a particular release.

## Future · Automated module health monitoring

Periodically check source and download availability, repository archival status, compatibility and known security advisories. Send findings to the maintainer for review before changing a listing. A failed check alone never establishes abandonment.

## Future · Cryptographic namespaces

Explore binding module namespaces to publisher keys so independent registries can distinguish identical names without relying on GitHub usernames or domain ownership. Retain readable names and plan for key rotation, recovery and verified transfers while preserving existing references.

## Future · Signed publisher transfers

Let both publishers sign a handoff binding the module ID, outgoing and incoming publisher identities and effective release. Independent registries can verify the handoff with publisher keys while retaining their own review policies. Keep user confirmation for the first update from the new publisher.

## Future · Advanced dependency resolution

Explore how to resolve nested dependencies, detect cycles and find versions that satisfy several modules at once. When requirements conflict, explain which modules need incompatible versions and let the user review possible solutions before changing an existing installation.

## Future · Interchangeable module providers

Let developers declare the versioned interfaces their modules implement. Allow dependent modules and spaces to request an interface and users to choose a compatible provider. Check interface requirements and permissions before switching. For example, two independent file managers could provide the same file selection interface without sharing a module ID.

## Future · Granular capability detection

Evaluate declared requirements against the current hardware, input devices, client APIs and server capabilities. Show which requirements are missing or unknown and which features remain usable. Keep publisher platform guidance visible alongside the result.

Let modules declare individual APIs, interface versions and device capabilities. Clients should check what the running environment provides, including replacements supplied by custom core images and independent clients. For example, a drawing module could require spatial rendering and optionally use pressure input. A compatible implementation should be able to satisfy those requirements under its own name.

## Future · Offline registry mirrors

Let users opt in to downloading a complete catalog and all packages permitted for redistribution. Support offline installation, LAN distribution and self-hosted mirrors. Identify entries whose files are unavailable or excluded. Show the snapshot date and apply the [archival mirror safeguards](#future--optional-archival-mirrors) to each included release. Verify package integrity before offline installation.

## Future · Optional archival mirrors

Explore preserving the exact files needed to install accepted releases when the original host is unavailable. A mirror would serve the reviewed release files without copying the publisher’s entire Git history.

Before enabling mirrors:

- Establish redistribution rights for each release, including proprietary and commercial modules. A listing alone grants no permission to mirror files.
- Preserve license notices, attribution and applicable source obligations.
- Verify mirrored files against the original pins and reject mismatches.
- Define how publishers opt in, how long files remain available and how withdrawals and security incidents are handled.

Independent registries can choose their own distribution policies.
