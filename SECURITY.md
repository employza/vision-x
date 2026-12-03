# Security policy

Report suspected vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/employza/vision-x/security/advisories/new). Do not put credentials, account data or exploit details in public issues.

Use the latest published Vision X version. Official npm packages use the `@employza` scope; official downloads come from releases in this repository. Release checksums and GitHub artifact attestations identify reviewed distribution bytes. They do not prove that a third-party client is unmodified or authorize access to an Employza account.

Full Access intentionally runs commands with the operating-system account's authority. Enable it only for trusted tasks. Local command checks and environment filtering are not a security boundary against arbitrary code running as the same user. Account authentication, subscription checks, spending limits and task ownership are enforced by the Employza backend.

New releases are uploaded as drafts, checked against the reviewed bundle, then published under GitHub's immutable-release policy. The initial 0.1.0 release predates that policy. Publisher certificates and notarization are separate from checksums and GitHub attestations; do not infer an Apple or Microsoft publisher signature from release provenance.
