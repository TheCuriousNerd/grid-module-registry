# Grid Zero Module Registry governance

Anyone with repository access can nominate modules, test changes, discuss policy and review pull requests. Alexander Strupinski (TheCuriousNerd) maintains the official catalog and is the only person authorized to merge into main. Community reviews inform that decision. No additional approving review is required.

## Listing eligibility

The official registry welcomes experimental, commercial, unconventional and controversial modules that meet the submission requirements. These rules apply to listings in this catalog. Developers can distribute modules directly and independent registries can set their own policies.

### Grounds for declining or removing a listing

- Malware, credential theft or deliberately destructive behavior.
- Undisclosed surveillance or data collection.
- Fraud, impersonation or deceptive functionality.
- Deliberate interference with other users or systems without authorization.
- Unlawful content or functionality.

The maintainer reviews the listing and the behavior of the submitted release. If a release violates these rules, the maintainer may decline or remove it and explain the applicable rule without exposing sensitive information. Report suspected security incidents privately to [grid@thecuriousnerd.com](mailto:grid@thecuriousnerd.com).

## Community nominations

Anyone can [nominate a publicly available module](CONTRIBUTING.md#nominate-a-module). Check for duplicates, identify the original publisher and invite them to participate. Verify agreement through an established publisher account or the source repository before accepting a submission from a representative. A publisher’s own listing PR can serve as confirmation. Record the outcome without exposing private correspondence.

A nomination never adds a module to the catalog. Silence leaves it unlisted. Close declined nominations and respect the publisher’s choice. After confirmation, follow the normal full review and maintainer approval process. Only reuse nomination text or media when the submitter has the necessary rights.

## How a listing is accepted

1. Open a pull request using the [submission guide](CONTRIBUTING.md). The submitter checks the certification in the PR description. A maintainer cannot certify for someone else.
2. Keep the branch current with main. The catalog and certification checks must pass. The checkbox records a declaration. The maintainer still reviews the submitter’s authority, source, license, integrity pin and disclosures.
3. Address review feedback and resolve all review conversations. The maintainer reviews the final changes, verifies the certification and merges or explains what needs to change.

First listings and relistings require full review. For updates, use the automated comparison to focus additional scrutiny on sensitive changes. Passing checks never approves a release automatically.

## Community corrections

Anyone can propose a [listing correction](CONTRIBUTING.md#correct-listing-metadata) through a certified PR. The maintainer checks accuracy, link destinations and media rights. Before accepting changes to funding, support contacts or other sensitive information, verify the publisher’s authorization for the exact change through an established publisher account or source repository. Record the decision in the PR without exposing private evidence. Keep disputed changes pending. A contributor’s certification alone cannot establish publisher consent. The existing restrictions on ownership changes still apply.

## Voluntary withdrawal

Publishers can [request delisting](CONTRIBUTING.md#withdraw-a-module) at any time. Verify the request through the established publisher account or source repository. Identify the module and record the voluntary withdrawal in the removal PR. Confirm that all active channels leave the index and their exact records are preserved in history. The maintainer reviews and merges the change.

Withdrawal alone carries no security finding. Handle suspected compromise privately and separately. A returning publisher can request relisting under the same ID through full review. Keep archived records intact.

## Branch protection

Only the maintainer is exempt from the restriction on who may update main. The normal merge path requires both checks and resolved conversations. Force pushes and branch deletion are prohibited.

## Reports and disputes

Use the [public issue forms](README.md#report-a-problem) for broken downloads, listing errors and compatibility problems. Email [grid@thecuriousnerd.com](mailto:grid@thecuriousnerd.com) privately for suspected malware, security concerns, privacy violations and sensitive disputes. The maintainer can reconsider a decision when new evidence becomes available. Keep private evidence out of public discussions and review summaries.

These decisions govern the official registry. Developers can distribute modules directly or maintain independent catalogs.
