# @gearlivo/email: How it works

Versioned notice templates and the Resend adapter. Outbound only. The full explainer is [`docs/explainers/email-templates.md`](../../docs/explainers/email-templates.md).

Imports `contracts`, `domain`, `i18n` and `tokens`; never `db` or `sdk` (boundary rule `email-imports-contracts-domain-tokens-i18n-only`).

`build` fails if an org notice type has no `en-IN` template. `check:release` is the full NTF-012 gate; it fails on known gaps and is not part of the build.
