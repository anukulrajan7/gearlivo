# e2e-mobile tests: How it works

Maestro flows (selected by label or text, STD-RN-30) and adb scripts (deep links, raw file scans of the app sandbox) for the Android emulator, run on the `e2e` variant (release JS, debuggable).

State of this package: skeleton only (client slice 1, task T0). The flows and scripts come in T12, T13 and T15. iOS is parked.

It has no `test` script on purpose: `turbo run test` must not start the Docker stack or an emulator. The run script (`e2e`) is added with the first spec.
