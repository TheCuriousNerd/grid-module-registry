# Submit or update a module

You can distribute modules directly or through your own registry without listing them here. To request a listing in the default catalog, open a pull request changing the root [index.json](index.json). Keep the implementation in its own repository. For an update, edit the existing entry and retain its ID.

## What to provide

For a new listing or update, include the module ID, name, short description, version, source location and integrity hash in the catalog entry. In the pull request, identify the publisher, link the repository, exact revision and license, list supported runtime versions and dependencies, and explain permissions and data handling. One sentence is enough when a module uses no permissions and collects no data.

**Optional extras** include screenshots, demonstration videos, documentation, tutorials, changelogs, discussion and support links, a website and donation links. Share any of these in the pull request or link an existing README. The current Grid browser does not display these as structured fields.

## Categories and tags

Choose one primary category for the catalog entry. Pick the task people will most often use the module for. Use **Other** if none fits.

- Productivity
- Development
- Creativity
- Games & Entertainment
- Communication & Social
- Audio & Music
- Networking
- Hardware & Integrations
- Utilities
- Customization
- Experimental
- Other

Tags are optional. Add short terms that help people find a feature, device or use case. For example, a synthesizer could use **Audio & Music** with the tags **MIDI** and **VR**. Omit the tags field if you have none. Grid Zero 0.0.42 ignores these fields when displaying listings.

## Prepare the client

1. Publish a self-contained UTF-8 JavaScript entry file with a literal module ID and version. Bundle its dependencies. Grid reads up to 1 MiB of source. The entry must be available anonymously without redirects and allow browser access from Grid.
2. Test the module in a separate Grid profile. Check installation, launch, disable, re-enable and removal. For updates, test upgrading from the previous version and describe changes to saved data.
3. Pin the reviewed release. For GitHub repositories, use the full 40-character commit ID in the repository URL. Branches and tags can move. Use the separate path field for the client file or a directory containing addon.json. For a root addon.json, omit path. Grid reads client.entry from that manifest and checks its ID. The catalog only installs the client.
4. Compute the integrity pin from the exact client JavaScript distributed to users. For an add-on directory, hash the client entry, not the manifest. Use the same line endings as the hosted source.

```sh
node scripts/catalog.mjs --pin /path/to/client.js
```

## Add an entry

Here is an illustrative template. Replace all example values and the placeholder pin before submitting.

```json
{
  "id": "ext.example.sketchbook",
  "name": "Sketchbook",
  "category": "Creativity",
  "tags": ["drawing", "sketching"],
  "description": "Draw and organize sketches in a Grid space.",
  "version": "1.0.0",
  "icon": "grid:puzzle",
  "repository": "https://github.com/owner/sketchbook/tree/COMMIT_SHA",
  "path": "dist/client.js",
  "integrity": "sha256-REPLACE_WITH_64_LOWERCASE_HEX_DIGITS"
}
```

- Add the object to the modules array. Use a unique external ID up to 128 characters. The core. prefix is reserved. Avoid IDs already bundled with Grid.
- Use a display name up to 128 characters and a short description up to 1,000. The optional icon is a Grid icon token. The version must match the client manifest.
- For a direct HTTPS file, replace both repository and path with a single url field. Use a release-specific address without credentials, access tokens or expiring query parameters. Include the exact source revision in the PR for review.
- Grid supports unpinned third-party catalogs. This catalog checks for a SHA-256 pin on each entry. Update the version, source revision and pin together when releasing new code.
- Keep the v1 catalog within 200 entries and 512 KiB. Run both [local checks](README.md#maintaining-the-registry) before opening a PR.

## What the reviewer checks

Confirm that the submitter can represent the project, the source has a clear license, and the ID belongs to this module. Check the [release pinning policy](ROADMAP.md), confirm that the source resolves anonymously, recompute its hash, and compare the ID and version with the listing. Read the code and the changes since the previous pin before running it in an isolated test profile. Check network calls, stored data, requested permissions and any additional server requirements. Automated checks do not fetch or execute submitted modules.

For removal, identify the listing, explain why it should be removed and describe any migration advice. Delisting does not uninstall existing copies. Report sensitive issues privately to grid@thecuriousnerd.com.

## Contribution terms

By submitting a change for inclusion, you confirm that you have the right to contribute it under the [registry licenses](LICENSE.md). You dedicate original catalog metadata under CC0 1.0, license tooling changes under MIT and license documentation changes under CC BY 4.0.

Write your own short listing description or obtain permission to dedicate it under CC0. Link to third-party documentation, artwork and videos rather than copying them into the catalog. The module itself keeps its own license. Include a link to that license in your submission.

Check the contributor certification at the end of the PR description when you are ready to certify. Keep the wording and link intact. If the check fails, edit the description and save it to rerun the check. No per-commit sign-off is required. See [governance](GOVERNANCE.md) for review and merge requirements.
