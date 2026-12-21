# Grid Zero Module Registry governance

Anyone with repository access can nominate modules, test changes, discuss policy and review pull requests. Alexander Strupinski (TheCuriousNerd) maintains the official catalog and is the only person authorized to merge into main. Community reviews inform that decision. No additional approving review is required.

## Listing eligibility

The official registry lists modules that are free to download and use. Both open-source and proprietary modules qualify, including software developed by companies. Experimental, unconventional and controversial modules are welcome under the same rules.

Every listed release must make all its module features available without a purchase, subscription, time limit or paid unlock. Donations are welcome when entirely optional and confer no additional module features.

A free module may connect to an independent service that charges for access or usage. Disclose which service costs money, which features use it and whether it is required or optional. A payment that unlocks module functionality through an external checkout still counts as a paid unlock.

This policy applies only to the official catalog. Developers can distribute paid modules directly or through independent registries under their own policies.

### Development tools and review

The same eligibility, quality, security and licensing standards apply to every module, including AI-assisted and AI-generated work. Developers do not need to disclose whether they used AI to build a module. The submitter remains responsible for the contribution and the accuracy of its disclosures.

Reviewers consider how well the module serves its stated purpose, how it handles errors and how easily others can test and maintain it. Community members are encouraged to reproduce issues and suggest improvements. Report sensitive findings through the [private reporting route](README.md#report-a-problem).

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
3. Address review feedback and resolve all review conversations. The maintainer reviews the final changes, verifies the certification and approves the submission for a [signed catalog batch](SIGNING.md#batch-approved-changes) or explains what needs to change. Approval can precede publication. Urgent security removals can be processed immediately.

First listings and relistings require full review. For updates, use the automated comparison to focus additional scrutiny on sensitive changes. Passing checks never approves a release automatically.

## Community corrections

Anyone can propose a [listing correction](CONTRIBUTING.md#correct-listing-metadata) through a certified PR. The maintainer checks accuracy, link destinations and media rights. Before accepting changes to maintenance status, funding, support contacts or other sensitive information, verify the publisher’s authorization for the exact change through an established publisher account or source repository. Record the decision in the PR without exposing private evidence. Keep disputed changes pending. A contributor’s certification alone cannot establish publisher consent. The existing restrictions on ownership changes still apply.

## Voluntary withdrawal

Publishers can [request delisting](CONTRIBUTING.md#withdraw-a-module) at any time. Verify the request through the established publisher account or source repository. Identify the module and record the voluntary withdrawal in the removal PR. Confirm that all active channels leave the index and their exact records are preserved in history. The maintainer reviews the change and includes it in a signed catalog batch.

Withdrawal alone carries no security finding. Handle suspected compromise privately and separately. A returning publisher can request relisting under the same ID through full review. Keep archived records intact.

## Branch protection

Only the maintainer is exempt from the restriction on who may update main. The normal merge path requires both checks and resolved conversations. Force pushes and branch deletion are prohibited.

## Reports and disputes

Use the [public issue forms](README.md#report-a-problem) for broken downloads, listing errors and compatibility problems. Email [grid@thecuriousnerd.com](mailto:grid@thecuriousnerd.com) privately for suspected malware, security concerns, privacy violations and sensitive disputes. Keep private evidence out of public discussions and review summaries.

## Appeals

When declining a submission, removing a listing or deciding a publisher ownership dispute, the maintainer explains the reason and identifies the applicable policy.

1. To request reconsideration, reply on the original PR or issue, or open an issue linking to the decision. For sensitive disputes, email [grid@thecuriousnerd.com](mailto:grid@thecuriousnerd.com) privately.
2. Identify the module and affected version, explain what you believe should change, and include any corrections, supporting evidence or changed circumstances.
3. The maintainer reviews the request and records the outcome and reasoning in the original discussion or private correspondence. Share only a summary safe for public view when updating a public record.

The maintainer makes the final decision. You can request another review if new evidence emerges or circumstances change. There is no fixed response deadline.

These decisions govern the official registry. Developers can distribute modules directly or maintain independent catalogs.
