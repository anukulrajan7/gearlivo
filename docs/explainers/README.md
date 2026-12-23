# Explainers

One explainer per feature, each with the seven sections of [`_template.md`](_template.md): what it does, requirement IDs, flow, where the data lives, known failure modes, local debugging, official docs used (STD-DOC-03). Add a line here when you add an explainer. The sweep of 2026-12-18 (S2-T20, H-30) checked every slice-2 explainer for the seven sections.

## Slice 2: the rental golden path

- [rentals](rentals.md): rental drafts, reserve with no double booking, cancel with approval (server)
- [rentals-web](rentals-web.md): rates screen, new-rental wizard, rental list and detail (web)
- [handover](handover.md): scan out, accessories, evidence, signature or link acknowledgement, custody move (server)
- [counter-flows](counter-flows.md): web counter screens for handover, return and inspection
- [return-inspection](return-inspection.md): scan in, discrepancies, inspection, mark ready (server)
- [deposits](deposits.md): deposit record, release and the approved-deduction path
- [notices](notices.md): three fixed receipt emails through the outbox
- [notifications](notifications.md): the notice catalogue and pure rules (nothing sends through them yet)
- [email-templates](email-templates.md): the versioned notice templates and the Resend adapter (nothing sends through them yet)
- [comms-tables](comms-tables.md): the tables behind notices, delivery attempts and the send queue, and the ID-only lookups
- [contract-pdf](contract-pdf.md): the contract PDF rendered by the worker, with its terms version
- [secure-links](secure-links.md): tokens, OTP step-up and the recipient link pages (handover_ack)
- [customers](customers.md): customers, recipients, versioned contacts and email verification
- [smart-actions](smart-actions.md): typed jobs (DELIVER, RETURN, COLLECT, INSPECT), lifecycle and screens
- [sdk-commands-and-sync](sdk-commands-and-sync.md): command pipeline, sync, replica reads and the slice-2 hooks
- [evidence](evidence.md): photo upload with a presigned PUT, hash check in the worker, immutability
- [slice-2-schema](slice-2-schema.md): the slice-2 tables, RLS and publications

## Slice 1 and platform

- [client-account-reads](client-account-reads.md): The web app is like a guest who must not carry the room key in a pocket that scripts can read.
- [i18n](i18n.md): Think of a phrasebook with one booklet per topic.
- [rental-finance](rental-finance.md): A price policy says "this laptop model costs this much per day (or week), from this date".
- [sync-streams](sync-streams.md): Think of a mail room.
- [tokens](tokens.md): Think of a paint catalogue.
- [ui-native](ui-native.md): Think of a set of labelled stamps and stencils.
- [ui-web](ui-web.md): Think of a set of ready-made forms at a government office.
- [web-app](web-app.md): The web app is the office floor of Gearlivo.
- [workbench](workbench.md): A test kitchen for the web composites.
- [worker](worker.md): A command in the API never sends an email or calls a provider.
- [workspace-and-team](workspace-and-team.md): An owner creates a workspace, invites people by email link, changes roles, removes members and ends their sessions.
