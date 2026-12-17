// ADR-0016, rn-reusables-cli spike S-12: Hermes on Android has no Intl.PluralRules and no
// Intl.RelativeTimeFormat. Each formatjs polyfill installs itself only when the engine lacks the
// feature, so importing this file first thing in the mobile entry is safe on every engine.
// Order matters: the polyfill, then its locale data (en and hi only, to keep the bundle small).
import '@formatjs/intl-pluralrules/polyfill.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/hi.js';
import '@formatjs/intl-relativetimeformat/polyfill.js';
import '@formatjs/intl-relativetimeformat/locale-data/en.js';
import '@formatjs/intl-relativetimeformat/locale-data/hi.js';
