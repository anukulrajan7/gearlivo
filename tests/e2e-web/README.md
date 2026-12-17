# e2e-web tests: How it works

Playwright tests (`getByRole` selectors, STD-TEST-41) for the admin web app against the Docker stack, reading sign-in codes from Mailpit.

State of this package: skeleton only (client slice 1, task T0). The Playwright setup and the first spec come in T10 and T15.

It has no `test` script on purpose: `turbo run test` must not start the Docker stack or an emulator. The run script (`e2e`) is added with the first spec.
