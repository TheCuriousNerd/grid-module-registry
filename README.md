# Grid Zero Module Registry

This is the default catalog for **Cyberdeck → Modules → Browse** in [Grid Zero](https://github.com/TheCuriousNerd/grid). The catalog lists independently distributed client modules. Hello Grid, Player Stats and AI Dev already ship with Grid and appear separately.

[Browse the catalog](index.json) · [Roadmap](ROADMAP.md) · [Submit a module](CONTRIBUTING.md) · [Registry format](https://github.com/TheCuriousNerd/grid/blob/v0.0.42/docs/module-registry/README.md)

## List a module

Both open-source and proprietary modules are welcome when free to download and use. Optional donations and disclosed integrations with paid external services are allowed. Review the [official registry’s eligibility rules](GOVERNANCE.md#listing-eligibility) before submitting or nominating a module.

From your registry checkout, start the [guided submission](CONTRIBUTING.md#guided-submission) with Node.js 22 or newer.

```sh
node scripts/submit.mjs
```

The wizard prepares a local draft and asks before any Git or GitHub changes. For automation, use the [individual commands](CONTRIBUTING.md#generate-a-draft). Review the [example](examples/listing.json) and [field reference](CATALOG.md). Publisher designations and archived releases live outside the active catalog. Grid 0.0.42 continues to read the v1 fields.

Found someone else's module? [Nominate it for review](CONTRIBUTING.md#nominate-a-module) with a public link and a short description.

## Using the catalog

The registry launched with an empty catalog. If **Registries and GitHub** shows **0 modules** for the default registry, Grid loaded the catalog successfully and there are no external listings yet. The three bundled modules still appear in Browse.

Browse reads the catalog anonymously. If a registry is private, unavailable or rate limited, the bundled modules remain available. You can also add an independent registry or review a module directly from its GitHub URL in **Registries and GitHub**.

Select **Review & install** to inspect the client source before installation. A listing does not guarantee safety. Modules can run with broad access to Grid. A source hash identifies the reviewed code and cannot establish what that code does. Review changes before installing updates.

The catalog does not install server add-ons or replace the Grid runtime.

## Catalog verification

See [registry signatures](SIGNING.md) for public fingerprints, offline verification and compatibility. Grid Zero 0.0.42 does not verify detached registry signatures.

## Maintaining the registry

The root [index.json](index.json) contains one default release per module and optional [nested release channels](CATALOG.md#release-channels). Grid Zero 0.0.42 sees only the default. Its version describes the catalog format. Module releases have their own versions.

Run the checks with Node.js 22 or newer. No package installation is required.

```sh
node scripts/catalog.mjs
node --test scripts/*.test.mjs
```

To exercise the actual Grid loader offline, run `node scripts/check-grid.mjs /path/to/trusted/grid` against a trusted Grid 0.0.42 checkout with its dependencies installed.

GitHub Actions runs both checks on pull requests and pushes to main. The checks validate the index offline. Maintainers separately verify the publisher, license, source, hash and behavior before accepting a listing.

## Report a problem

**Private reports** — Email [grid@thecuriousnerd.com](mailto:grid@thecuriousnerd.com) for suspected malware, security issues, privacy violations or sensitive disputes. Include the module ID, version and source revision if known, plus a short description. Keep sensitive details out of GitHub Issues and pull requests. Never send credentials.

For public reports, choose the form that fits the problem.

- [Broken download](https://github.com/TheCuriousNerd/grid-module-registry/issues/new?template=download.yml)
- [Incorrect listing information](https://github.com/TheCuriousNerd/grid-module-registry/issues/new?template=listing.yml)
- [Compatibility problem](https://github.com/TheCuriousNerd/grid-module-registry/issues/new?template=compatibility.yml)

Check for an existing issue first. Remove personal information, private links and sensitive data from any examples or screenshots.

## Licensing

Catalog metadata is dedicated under CC0 1.0. Tooling uses MIT and documentation uses CC BY 4.0. Each module keeps its own license. See the [registry licenses](LICENSE.md) for reuse, credit and branding details.

## Governance

Community members can submit and review changes. The maintainer makes the final decision on listings. See [how registry decisions are made](GOVERNANCE.md) and [how to appeal a decision](GOVERNANCE.md#appeals).
