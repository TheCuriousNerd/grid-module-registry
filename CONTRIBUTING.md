# Submit a Grid module

A listing points to your independently hosted client. You can also distribute a module directly or run your own registry. No promotional materials or registry account are required.

Check the [listing eligibility rules](GOVERNANCE.md#listing-eligibility) before you submit. Describe what the module actually does, including any data it collects and how it affects other users or systems.

To flag a problem without submitting a correction, [choose a reporting route](README.md#report-a-problem).

## Nominate a module

If someone else publishes a module you would like to see listed, search the catalog and existing issues first. Open a [module nomination](https://github.com/TheCuriousNerd/grid-module-registry/issues/new?template=nominate.yml) with the module name, a public project link and a short description in your own words. No fork, code upload or contributor certification is needed to nominate a module.

The maintainer invites the publisher to confirm interest. The publisher can open the listing PR or authorize someone to submit it. Link the nomination and confirmation in the PR. The submitter certifies their own contribution. The publisher continues hosting the module and controlling distribution. See [how nominations are reviewed](GOVERNANCE.md#community-nominations).

## Guided submission

Start with an up-to-date clone of your fork of this **registry**. Keep your module in its own repository. In the registry root, use Node.js 22 or newer. No package installation is needed.

```sh
node scripts/submit.mjs
```

1. Choose **new**, **update**, **correct**, **promote**, **withdraw** or **draft**. Draft loads a completed JSON file. Type `:quit` at any prompt to stop.
2. Paste a GitHub release URL such as `https://github.com/example/sketchbook/releases/tag/v1.0.0`. A repository URL uses HEAD and the root add-on. You can also paste a GitHub folder or file URL, or type `guided` for separate project, path and revision questions. For direct HTTPS hosting, supply the public URL, source commit and a local copy of the exact JS file to hash. Local paths stay out of the listing.
3. Review GitHub’s suggested repository license at the pinned commit. Choose redistribution rights explicitly or select **edit** for different module terms. If detection fails, enter the terms manually. Enter a category and optional tags together, for example `3, drawing, sketching`. Use the customization checklist to change the suggested settings. Choose applicable privacy topics or explicitly select none. Review the complete disclosure. Updates carry forward the previous answers and let you select changed sections.
4. Review the proposed changes and report your test results. You can report untested platforms. Leave private information out of your answers. The wizard previews a PR and saves the draft files in a temporary directory outside Git. Copy them elsewhere if you need longer storage.
5. Stop there to [submit manually](#check-and-submit), or approve a new branch and inspect the Git diff. Commit, push and opening a draft PR each require separate confirmation. Declining a later action keeps earlier local work. The wizard commits only the changed index and history files.
6. Read the proposed PR and personally complete the [certification](#contribution-terms) on GitHub. Mark the draft ready when you are satisfied. The maintainer handles catalog signing.

**Editing answers.** Before saving, type `:back` to return one question or `:answers` to view numbered answers. Enter `:edit 5` to revisit question 5. Earlier answers stay in place. The wizard asks the following questions again because they may depend on the change. Git approvals always require separate confirmation.

**Testing.** Select the platforms actually tested or choose 0 if untested. For tested releases, give the Grid version and one result for each of the six checks in order. Use P for passed, F for failed, U for untested and N for not applicable. For example, `PPPPPN` records five passes and no applicable upgrade. Explain any failures when prompted.

The assisted path requires a clean checkout at the current upstream main commit. For pushing, configure a single GitHub `origin` pointing to your fork or the registry and authenticate the GitHub CLI. The wizard checks the destination before pushing. It never signs, merges or publishes the catalog.

## Generate a draft

Work in a branch of this registry with Node.js 22 or newer. Run commands from the repository root. No package installation is needed. Choose a new filename outside the checkout for your draft.

For a public GitHub repository, replace the owner, project, path and release ref below. Use a folder containing addon.json, a single JavaScript file or an empty path for a root add-on. Omit the ref for HEAD. For branches with slashes, use a full commit ID.

```sh
node scripts/submit.mjs init https://github.com/owner/project modules/sketchbook v1.0.0 > ../listing.json
```

The generator uses anonymous GitHub requests, resolves the commit, reads add-on metadata when present and hashes the client without executing it. A single JS file needs its identity and version filled in manually. Treat downloaded metadata as untrusted. A private repository, rate limit or oversized response can prevent generation.

For offline preparation or a direct HTTPS file, copy [the example](examples/listing.json) to your draft instead. All example values are illustrative. Calculate the pin over the exact distributed UTF-8 JavaScript file, preserving line endings.

```sh
node scripts/catalog.mjs --pin /path/to/client.js
```

## What to provide

- Give the external ID, literal module version, name and short description. Bundle dependencies required by the client into one self-contained JS file. List any Grid module dependencies separately.
- Identify the publisher, explain your connection to the source and link the applicable license. Free proprietary modules can retain redistribution restrictions. Browse requires a publicly accessible client entry.
- Keep all module features free on every listed channel. Exclude trials, paid upgrades and subscription gates. Use `links.donate` only for voluntary contributions.
- In `privacy.subscriptions`, describe independent paid services, whether they are required and what works without them. For example, “Local inference is free. Optional hosted inference requires a separate API key and the provider charges per request.” Use `none` if no paid services apply. Mention required paid services in the description so Grid 0.0.42 users see them before installation.
- Declare the supported runtime range, required and optional dependencies and which features need them.
- Complete every privacy declaration. Use **none** when something does not apply. Describe actual data use, permissions, services and retention. Do not assume a sandbox based on the listing alone.
- Choose a maturity level, maintenance status and [platform support](CATALOG.md#platforms-and-relationships). Report actual test results separately.
- Choose one category. Tags, media, documentation, support and funding links are optional.

See the [field reference](CATALOG.md) for accepted values and source formats.

## Release notes

Add a short `releaseNotes` line for each new version of an already listed module, including new channels and relistings. First submissions can omit it. An exact promotion keeps the approved release unchanged. One sentence is enough for a small fix.

```json
{ "releaseNotes": "Fixed a crash when reopening a sketch." }
```

Mention breaking changes, new permissions and saved-data migrations when relevant. Update the corresponding disclosures. Provide a full changelog through `links.changelog` if useful.

When you run `init` with an explicit GitHub release tag, the helper checks that the tag resolves to the pinned commit and suggests a line from the release body plus a changelog link when available. Review and edit the draft before submission. Use your own wording if you lack permission to contribute the upstream text under the registry terms. For missing or unsuitable notes, write the summary yourself.

## Categories and tags

Choose the main task people will use the module for. Use **Other** if none fits.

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

A synthesizer could use **Audio & Music** with the tags **MIDI** and **VR**.

## Check and submit

```sh
node scripts/submit.mjs check ../listing.json
node scripts/submit.mjs verify ../listing.json
node scripts/submit.mjs summary ../listing.json > ../submission.md
node scripts/submit.mjs apply ../listing.json
node scripts/catalog.mjs
node --test scripts/*.test.mjs
git diff -- index.json history.json
```

**check** previews validation locally. **verify** is an explicit online GitHub source check. For direct sources, compare the locally calculated pin with the draft instead. **summary** writes a suggested PR description. Review it, fill in the test results and complete the personal certification yourself. **apply** edits local JSON only. Review the diff and submit the listing in a pull request. These individual commands never commit, publish, sign or certify for you.

For an update, start from the current listing, keep its publisher and ID, and supply a new version, revision and pin. Describe changes to privileges and saved data. The helper archives the previous listing.

## Withdraw a module

Publishers can request voluntary withdrawal in an issue or submit a PR. Give the module ID and a public way to verify publisher control. No personal explanation is required. Report suspected compromise privately to grid@thecuriousnerd.com.

To prepare the PR, replace the example ID and run

```sh
node scripts/submit.mjs remove ext.example.sketchbook
node scripts/catalog.mjs
git diff -- index.json history.json
```

Confirm every channel has left the index and the previous releases are archived. The registry stops offering discovery and updates for the module. Existing installations, local data and independently hosted files stay untouched. The [withdrawal policy](GOVERNANCE.md#voluntary-withdrawal) preserves the publisher’s ability to return. For relisting, submit a new version under the same publisher and ID with release notes and link the withdrawal PR.

## Correct listing metadata

Anyone can propose a correction. Identify yourself as a community contributor if you have no publisher affiliation. Cite the source for the correction, such as the project README. You can fix typos, descriptions, categories, tags and documentation links without publisher approval. For screenshots, link to material you have permission to share, explain the rights and check for personal information.

Adding, replacing or removing donation or support destinations requires publisher authorization. Link to confirmation from the publisher or ask them to confirm the exact change in the PR. The maintainer verifies it before merging. Other sensitive changes, including identity or access changes, require publisher authorization and the applicable separate review. Publisher ID changes remain blocked.

Copy the current complete listing from `index.json`, including all channels. You can correct the description, category, tags, documentation, screenshots, support and donation links without rebuilding. The publisher can also update maintenance status through a reviewed correction. Keep the version and original release notes. Follow [Check and submit](#check-and-submit) and explain the correction in the PR. Reviewers check the wording and link destinations. The Git diff and PR record the correction without adding a release to `history.json`.

For example, to fix a broken guide link, edit only `links.documentation`. Keep the source, integrity pin, permissions, license and dependencies unchanged. Submit promotions separately from corrections to the promoted release.

## Add or update a channel

Prefer ordinary version numbers on every channel. In the [example](examples/channels.json), Sketchbook 1.0.0 is Stable and 1.1.0 is in Beta. Promote the same 1.1.0 to Stable if testing passes. If you change the client, use a new version such as 1.1.1. Traditional versions such as `1.1.0-beta.1` also work.

For one release, use the ordinary listing. Prefer Stable when available. Set `channel` to `alpha` or `beta` for an early default, even if it is the only release. Keep Nightly under `channels.nightly` for explicit opt-in. If you only publish nightly builds, distribute them directly until you have a recommended release. For multiple releases, see the [complete example](examples/channels.json) and [channel rules](CATALOG.md#release-channels). The default is the only version offered to Grid Zero 0.0.42.

For an existing listing, generate and complete a single release draft as above, without channel fields. From a current branch, combine it with the existing releases. For example, to add or replace a beta, run

```sh
node scripts/submit.mjs channel beta ../beta.json > ../listing.json
```

Use the [check and submit](#check-and-submit) steps on the resulting file. The same command with `stable`, `alpha` or `nightly` updates just that channel. Verify checks every GitHub release. For direct files it reports the channels needing manual pin checks. Review any other failures before submitting.

A complete draft replaces the whole listing. To retire a channel, remove its key, omit the map if empty and explicitly state the remaining default in `channel`. Check that history archives only the intended releases. The `remove` command delists **all** channels. Explain retirements and default switches in the PR, including any risks to saved data when changing channels.

## Promote a tested release

From the current approved catalog, generate a draft by moving an existing release toward Stable. For example, to promote Sketchbook from Beta to Stable, run

```sh
node scripts/submit.mjs promote ext.example.sketchbook beta stable > ../listing.json
```

Follow [Check and submit](#check-and-submit) with the draft. Link the previous review in your PR, confirm the source pin again, retest compatibility and confirm all disclosures. Explain the effect on the default and on subscribers to the former channel. Maintainer approval is required.

Promotion preserves the exact release, including any prerelease suffix in its manifest. For presentation changes, use a [metadata correction](#correct-listing-metadata). Changes to the client or its disclosures require a new release. The former channel closes unless you include another release for it in the same draft.

## Review

We [review every module by the same standards](GOVERNANCE.md#development-tools-and-review). No AI development disclosure is required. If your module uses AI at runtime, apply the usual privacy and service disclosures. For example, if a user can send a drawing to a hosted model, explain what leaves the device, which service receives it, what permissions it needs and any account or usage costs. Distinguish local processing from optional online features.

New and relisted modules receive a full review. For an update, explain what changed, how you tested it and any impact on saved data. You may distribute nightly builds directly between approved registry releases.

Open **Check catalog → Summary** on the pull request to compare the proposed listings with the approved catalog. The comparison highlights changes to publisher identity, license, declared access and privacy, runtime and dependencies, source location and signature metadata. Investigate each flag and inspect the source even when declarations are unchanged. Publisher ID changes remain blocked. The maintainer approves every official catalog change.

To reproduce the report locally, run `node scripts/review.mjs /path/to/approved-registry` from the proposed registry checkout using trusted tooling. The command validates the proposed catalog and its history offline. It compares metadata and cannot detect undeclared code changes.

The maintainer reviews eligibility and checks publisher control, license and redistribution terms, source revision and integrity, literal JS manifest, required services, dependency ranges and privacy declarations. Check anonymous browser access including CORS, redirects and size limits. Inspect source before testing it in an isolated profile. Try installation, launch, disable, re-enable, removal and, where applicable, an upgrade. Record what you could not test. Automation does not establish ownership, runtime safety or legal rights.

## Request reconsideration

If you disagree with a rejection, delisting or ownership decision, follow the [appeals process](GOVERNANCE.md#appeals). Reply on the original discussion with your proposed correction or send sensitive evidence privately to [grid@thecuriousnerd.com](mailto:grid@thecuriousnerd.com).

## Contribution terms

By submitting a change for inclusion, you confirm that you have the right to contribute it under the [registry licenses](LICENSE.md). You dedicate original catalog metadata under CC0 1.0, license tooling changes under MIT and license documentation changes under CC BY 4.0.

Write your own description or obtain permission to dedicate it under CC0. Link to third-party documentation and media. The module itself keeps its own license.

Check the certification at the end of the PR description when ready. Keep the wording and link intact. Edit the description to rerun a failed certification. No per-commit sign-off is required. See [governance](GOVERNANCE.md).
