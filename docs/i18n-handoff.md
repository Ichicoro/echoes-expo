# Handoff: Expo app localization (EN + IT, with grammatical gender)

You are implementing localization in an Expo / React Native app. This document
describes a setup that was built and verified in another app (`echoes-expo`,
Expo SDK 57 / RN 0.86 / expo-router / zustand). Follow the method; adapt the
app-specific parts.

**Scope:** English + Italian, device-locale detection with an in-app override,
locale-aware date and number formatting, and grammatical-gender agreement driven
by the OS preference where one exists.

Read the whole document before starting. Section 9 lists mistakes that are easy
to make and annoying to find.

---

## 0. Survey first

Do not start editing. Establish these facts about the target app and report them
back before writing code:

```bash
# String surface — how big is this job?
grep -rEoh ">[A-Z][a-zA-Z',.!? ]{3,}<" src --include="*.tsx" | sort -u | wc -l
grep -rEoh '(title|label|placeholder|message|accessibilityLabel)=\{?"[^"]{2,}"' src --include="*.tsx" | sort -u | wc -l
grep -rn "Alert.alert" src | wc -l

# Existing formatting that will need locale awareness
grep -rn "toLocaleDateString\|toLocaleString\|Intl\.\|toFixed(" src
grep -rn "date-fns\|dayjs\|moment" src

# Composed sentences — these are the real work (see §9.1)
grep -rn '{`[^`]*\${' src --include="*.tsx" | grep -vE "className|style|http"

# Package manager: check for bun.lock / pnpm-lock.yaml / yarn.lock before installing
ls *.lock* *.yaml 2>/dev/null
```

Two questions you must answer before designing anything:

1. **Are any RTL languages in scope?** If yes, the job is much larger — every
   `flex-row`, `ml-`/`mr-`, and absolute position needs auditing for logical
   properties, plus `I18nManager.forceRTL`. EN+IT alone is LTR, so this is a no.
2. **Does the backend render user-facing strings?** Push notification bodies,
   DRF validation errors, emails. Client-side i18n cannot reach any of these.
   Grep the API layer for where server text surfaces in the UI. Report it as
   out of scope for the client work rather than silently leaving it broken.

---

## 1. Dependencies

```bash
<pm> add i18next react-i18next expo-localization
```

Use the app's existing package manager. `expo-localization` only reports the
device locale; it has no translation machinery and **does not expose grammatical
gender** — that needs the native module in §6.

If the app formats dates with `date-fns`, its locales ship with the package
(`date-fns/locale`), no extra install.

---

## 2. i18n scaffold

`src/i18n/index.ts` — copy this, changing only the language list:

```ts
import { getLocales } from 'expo-localization';
import i18next, { changeLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import it from './locales/it.json';

export const SUPPORTED_LANGUAGES = ['en', 'it'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Shown in the settings language picker; each label is in its own language. */
export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  it: 'Italiano',
};

export const FALLBACK_LANGUAGE: Language = 'en';

const resources = { en, it } as const;

export function isSupportedLanguage(value: string | null | undefined): value is Language {
  return !!value && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/**
 * First device locale we actually ship, matched on the base language so that
 * regional tags (it-CH, en-GB) resolve instead of silently falling back.
 */
export function deviceLanguage(): Language {
  for (const locale of getLocales()) {
    if (isSupportedLanguage(locale.languageCode)) return locale.languageCode;
  }
  return FALLBACK_LANGUAGE;
}

/**
 * `stored` is the user's explicit override from settings, or null to follow the
 * device. Called once at startup, before the splash screen hides.
 */
export function initI18n(stored?: string | null) {
  if (i18next.isInitialized) return i18next;

  i18next.use(initReactI18next);
  i18next.init({
    resources,
    lng: isSupportedLanguage(stored) ? stored : deviceLanguage(),
    fallbackLng: FALLBACK_LANGUAGE,
    defaultNS: 'common',
    // React already escapes everything it renders.
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  return i18next;
}

export function setLanguage(language: Language) {
  return changeLanguage(language);
}

export default i18next;
```

**Mount it synchronously at module scope** in the root layout, *not* in an
effect:

```ts
SplashScreen.preventAutoHideAsync();

// Synchronous so the first render already has strings. The stored override (if
// any) is applied by the settings store once AsyncStorage resolves, while the
// splash screen is still up.
initI18n();
```

Reading the stored override requires async storage, which cannot block the first
render. Init from the device locale immediately, then correct it when settings
load. Components render before storage resolves even with a splash covering
them, so a `t()` call against an uninitialized i18next would return raw keys.

---

## 3. Catalogs

`src/i18n/locales/{en,it}.json`. One file per language, top-level keys are
namespaces:

```json
{
  "common":   { "cancel": "Cancel", "save": "Save", "delete": "Delete" },
  "auth":     { "signIn": "Sign In" },
  "settings": { "title": "Settings", "theme": { "label": "Theme" } }
}
```

Rules:

- **Namespaces mirror route groups.** If the app has `app/(settings)/`,
  `app/(stats)/`, make `settings` and `stats` namespaces. Shared verbs
  (Cancel/Save/Delete/Close/Continue) go in `common`.
- **`useTranslation('ns')` per file**, then `t('key')` for own-namespace keys and
  `t('common:cancel')` for cross-namespace.
- **Never concatenate.** Interpolate: `"greeting": "Welcome to {{appName}}"`.
- **Never compose a sentence from parts.** See §9.1.
- **Branding stays literal.** App name, product-specific currency symbols and
  units are not translated — reference the existing constant (`APP_NAME`) rather
  than hardcoding, and pass it as an interpolation value so translations can
  reorder around it: `"title": "Help Improve {{appName}}"`.
- **Dev-only screens can be English-only.** Give them keys, omit the namespace
  from `it.json`, and let `fallbackLng` serve English. Keeps the lint rule in §8
  clean without wasting translation effort.

---

## 4. Settings store

Add two persisted preferences. This example is zustand + AsyncStorage; adapt to
whatever the app uses.

```ts
interface SettingsState {
  /** Explicit language override, or null to follow the device locale. */
  language: Language | null;
  /** Grammatical form used for agreement; 'system' defers to the OS setting. */
  grammaticalGender: GrammaticalGenderSetting;
}
```

In the store's `load()`:

```ts
// i18n is initialized synchronously at startup from the device locale, so
// this only has to correct it when the user has picked something else.
if (isSupportedLanguage(language)) await setLanguage(language);
```

Setters:

```ts
setLanguage: async (language) => {
  set((s) => { s.language = language; });
  await setLanguage(language ?? deviceLanguage());
  if (language) await AsyncStorage.setItem(LANGUAGE_KEY, language);
  else await AsyncStorage.removeItem(LANGUAGE_KEY);
},

setGrammaticalGender: async (gender) => {
  set((s) => { s.grammaticalGender = gender; });
  // Android stores this app-scoped value itself; on iOS the setter is a
  // no-op and the AsyncStorage copy below is the only record.
  setPreferredGrammaticalGender(gender === 'system' ? null : gender);
  await AsyncStorage.setItem(GRAMMATICAL_GENDER_KEY, gender);
},
```

`react-i18next` re-renders subscribed components on `changeLanguage`, so no
manual invalidation is needed — with one exception, §9.3.

---

## 5. Locale-aware formatting

### Dates

Replace fixed field-order patterns with locale-defined ones. `'EEE, MMM d, yyyy'`
is US ordering hardcoded; `'PPP'` rearranges per language. `'HH:mm'` forces
24-hour; `'p'` follows the locale.

```ts
import type { Language } from '@/i18n';
import i18next from '@/i18n';
import { format, parseISO } from 'date-fns';
import { enUS, it } from 'date-fns/locale';
import type { Locale } from 'date-fns/locale';

const LOCALES: Record<Language, Locale> = { en: enUS, it };

function activeLocale(): Locale {
  // i18next resolves regional tags (it-CH) to the base language we ship.
  return LOCALES[i18next.resolvedLanguage as Language] ?? enUS;
}

function toDate(value: Date | string): Date {
  return typeof value === 'string' ? parseISO(value) : value;
}

export function formatLongDate(value: Date | string): string {
  return format(toDate(value), 'PPP', { locale: activeLocale() });
}

export function formatDateTime(value: Date | string): string {
  return format(toDate(value), 'PP p', { locale: activeLocale() });
}

/** Wire format for the API — must stay ISO regardless of locale. */
export function formatDateForApi(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}
```

**Do not localize wire formats.** Anything sent to an API stays ISO.

### Numbers

`toFixed(2)` always renders `1234.56`; Italian wants `1.234,56`. Hermes on
RN 0.86 ships full ICU, so `Intl` is available on both platforms.

```ts
export function formatAmount(amount: number): string {
  return new Intl.NumberFormat(i18next.resolvedLanguage, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatPercent(fraction: number): string {
  return new Intl.NumberFormat(i18next.resolvedLanguage, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(fraction);
}
```

If the app has a **branded** currency symbol rendered separately from the digits,
use `style: 'decimal'` as above and leave the symbol alone. Use
`style: 'currency'` only when the symbol should itself localize.

⚠️ **Numeric input is the mirror problem and is easy to miss.** If a text input
parses user-typed decimals, check whether its sanitizer accepts `,` as a decimal
separator. Italian keyboards produce commas. Report this if you find it; fixing
input parsing is a separate change from output formatting.

### API errors

If there's a helper that extracts server error messages, localize only its own
fallbacks and comment the boundary clearly:

```ts
export function parseApiError(error: unknown): string {
  // Note: anything extracted from `detail` or a field-error array below is
  // server-rendered English. Only these fallbacks are localized client-side.
  const unknown = () => i18next.t('common:unknownError');
  ...
}
```

---

## 6. Grammatical gender — native module

### Platform reality

| | Where it lives | Who sets it | API |
|---|---|---|---|
| **iOS 17+** | Settings → General → Language & Region → **Term of Address** | User, system-wide | `Morphology.user.grammaticalGender` (read-only) |
| **Android 14+** | Per-app | **The app** | `GrammaticalInflectionManager` (get + set) |
| Older OSes | — | — | No signal |

Three consequences that shape the design:

1. **`expo-localization` does not expose either.** A native module is required.
2. **Apple's automatic inflection is unusable here.** The
   `^[testo](inflect: true)` markup only runs through Apple's own
   `.strings`/`.stringsdict` pipeline. A JSON catalog read by i18next never
   touches it. Bridge the raw enum into i18next `context` instead.
3. **Android needs an in-app picker regardless**, since the OS has no global
   setting. Offer the same picker on iOS for users who never found the system one.

### Module source (reusable verbatim)

Create `modules/expo-grammatical-gender/`. Expo autolinking discovers local
modules under `modules/` with no extra config. Verify with:

```bash
<pm>x expo-modules-autolinking search | grep -A3 grammatical
```

**`expo-module.config.json`**
```json
{
  "platforms": ["apple", "android"],
  "apple":   { "modules": ["ExpoGrammaticalGenderModule"] },
  "android": { "modules": ["expo.modules.grammaticalgender.ExpoGrammaticalGenderModule"] }
}
```

**`package.json`**
```json
{
  "name": "expo-grammatical-gender",
  "version": "1.0.0",
  "description": "Reads the user's preferred grammatical gender.",
  "main": "index.ts",
  "private": true
}
```

**`ios/ExpoGrammaticalGender.podspec`**
```ruby
Pod::Spec.new do |s|
  s.name           = 'ExpoGrammaticalGender'
  s.version        = '1.0.0'
  s.summary        = "Reads the system's preferred grammatical gender."
  s.description    = s.summary
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
```

**`ios/ExpoGrammaticalGenderModule.swift`**
```swift
import ExpoModulesCore
import Foundation

public class ExpoGrammaticalGenderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoGrammaticalGender")

    Function("getPreferred") { () -> String? in
      switch Morphology.user.grammaticalGender {
      case .feminine:  return "feminine"
      case .masculine: return "masculine"
      case .neuter:    return "neutral"
      default:         return nil
      }
    }

    // Android-only: iOS has no setter for the system Term of Address.
    Function("setPreferred") { (_: String?) -> Void in }
  }
}
```

> `Morphology` is iOS 17+. If the app's deployment target is below 17, wrap the
> switch in `if #available(iOS 17.0, *) { ... } else { return nil }`. Check
> `ios/Podfile.properties.json` → `ios.deploymentTarget` before deciding.

**`android/build.gradle`**
```gradle
plugins {
  id 'com.android.library'
  id 'expo-module-gradle-plugin'
}

group = 'expo.modules.grammaticalgender'
version = '1.0.0'

android {
  namespace "expo.modules.grammaticalgender"
  defaultConfig {
    versionCode 1
    versionName "1.0.0"
  }
}
```

**`android/src/main/AndroidManifest.xml`**
```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android" />
```

**`android/src/main/java/expo/modules/grammaticalgender/ExpoGrammaticalGenderModule.kt`**
```kotlin
package expo.modules.grammaticalgender

import android.app.GrammaticalInflectionManager
import android.content.res.Configuration
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ExpoGrammaticalGenderModule : Module() {
  private val manager: GrammaticalInflectionManager?
    get() {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return null
      return appContext.reactContext?.getSystemService(GrammaticalInflectionManager::class.java)
    }

  override fun definition() = ModuleDefinition {
    Name("ExpoGrammaticalGender")

    Function("getPreferred") {
      when (manager?.applicationGrammaticalGender) {
        Configuration.GRAMMATICAL_GENDER_FEMININE  -> "feminine"
        Configuration.GRAMMATICAL_GENDER_MASCULINE -> "masculine"
        Configuration.GRAMMATICAL_GENDER_NEUTRAL   -> "neutral"
        else -> null
      }
    }

    Function("setPreferred") { gender: String? ->
      val value = when (gender) {
        "feminine"  -> Configuration.GRAMMATICAL_GENDER_FEMININE
        "masculine" -> Configuration.GRAMMATICAL_GENDER_MASCULINE
        "neutral"   -> Configuration.GRAMMATICAL_GENDER_NEUTRAL
        else -> Configuration.GRAMMATICAL_GENDER_NOT_SPECIFIED
      }
      manager?.setRequestedApplicationGrammaticalGender(value)
    }
  }
}
```

**`index.ts`**
```ts
import { requireOptionalNativeModule } from 'expo';

export type GrammaticalGender = 'feminine' | 'masculine' | 'neutral';

interface ExpoGrammaticalGenderModule {
  getPreferred(): GrammaticalGender | null;
  setPreferred(gender: GrammaticalGender | null): void;
}

// Optional so the JS bundle still runs against a dev build that predates this
// module (and on web, where there's no native side at all) instead of throwing
// at import time.
const native = requireOptionalNativeModule<ExpoGrammaticalGenderModule>('ExpoGrammaticalGender');

export function getPreferredGrammaticalGender(): GrammaticalGender | null {
  return native?.getPreferred() ?? null;
}

/** Android only — iOS exposes no setter for the system Term of Address. */
export function setPreferredGrammaticalGender(gender: GrammaticalGender | null): void {
  native?.setPreferred(gender);
}

export const isGrammaticalGenderAvailable = native != null;
```

Use `requireOptionalNativeModule`, not `requireNativeModule`. Autolinking only
covers the native side; a JS bundle loaded into a dev build made *before* this
module existed will otherwise throw at import.

### Wiring the bare specifier

Native autolinking does not make `import ... from 'expo-grammatical-gender'`
resolve in JS. Two places:

**`metro.config.js`**
```js
const path = require('path');
// ...
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'expo-grammatical-gender': path.resolve(__dirname, 'modules/expo-grammatical-gender'),
};
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, 'modules'),
];
```

**`tsconfig.json`** → `compilerOptions.paths`
```json
"expo-grammatical-gender": ["./modules/expo-grammatical-gender"]
```

Alternatively import by relative path and skip both. The alias is nicer at ~5
call sites and up.

### Consuming it

`src/i18n/gender.ts`:

```ts
import { getPreferredGrammaticalGender, type GrammaticalGender } from 'expo-grammatical-gender';

export type { GrammaticalGender };

/** What the user picked in Settings; `system` defers to the OS preference. */
export type GrammaticalGenderSetting = 'system' | GrammaticalGender;

export const GRAMMATICAL_GENDERS: GrammaticalGender[] = ['neutral', 'feminine', 'masculine'];

export function isGrammaticalGenderSetting(
  value: string | null | undefined,
): value is GrammaticalGenderSetting {
  return value === 'system' || GRAMMATICAL_GENDERS.includes(value as GrammaticalGender);
}

/**
 * Returns undefined for neutral and for an unset system preference — both mean
 * "use the base key", which is written neutrally. Passing `undefined` (rather
 * than the string 'neutral') keeps i18next from hunting for a `_neutral`
 * variant that deliberately doesn't exist.
 */
export function resolveGenderContext(
  setting: GrammaticalGenderSetting,
): GrammaticalGender | undefined {
  const resolved = setting === 'system' ? getPreferredGrammaticalGender() : setting;
  return resolved === 'feminine' || resolved === 'masculine' ? resolved : undefined;
}
```

`src/hooks/use-gender-context.ts`:

```ts
export function useGenderContext(): GrammaticalGender | undefined {
  const setting = useSettingsStore((s) => s.grammaticalGender);
  return resolveGenderContext(setting);
}
```

Then at the call sites that need agreement:

```ts
const genderContext = useGenderContext();
// ...
t('areYouSure', { context: genderContext })
```

**Pass `context` explicitly; do not make it global.** i18next has no
"default context" option, and the count of keys that actually inflect is small
(4 out of 229 in the reference app). Four visible call sites beat an invisible
transform over every key. Remember to add `genderContext` to the dependency
array of any `useCallback`/`useEffect` that closes over it.

---

## 7. Writing gendered Italian

This is the part that needs judgment, not mechanics.

### The distinction that matters

The OS preference describes **the device owner**. It says nothing about anyone
else. So sort every agreeing string into:

**Second person — the reader.** Solvable with `context`. Write a neutral base
key plus `_feminine` / `_masculine` variants:

```json
"areYouSure":            "Vuoi continuare?",
"areYouSure_feminine":   "Sei sicura?",
"areYouSure_masculine":  "Sei sicuro?"
```

**Third person — another user.** *Not* solvable. You have no gender data for
other people, and inferring it from a name would be worse than not trying. These
must be rewritten gender-free, with no variants:

| Before | Problem | After |
|---|---|---|
| `gli spettano` / `deve` | masculine pronoun for an arbitrary person | `in credito` / `in debito` |
| `{{userName}} è stato rimosso` | participle agrees with that person | `Hai rimosso {{userName}}` |

Note the second technique: moving the sentence to the second person relocates
the agreement onto someone whose preference you may actually know.

### Neutral is the base, not a variant

The base key must read well on its own. It is what ships to: iOS < 17,
Android < 14, every user who never touched the setting (the majority), and every
third-person string. `_feminine` / `_masculine` are refinements layered on top.

Do **not** use schwa (`sicurə`) or asterisk (`sicur*`) forms as the default —
they read poorly with screen readers and are contested among native speakers.
Rephrasing to avoid agreement is almost always available and always safer.

### False positives

Many Italian past participles agree with the **grammatical gender of their own
noun**, not with a person. Leave these alone:

> "Spesa eliminata", "Categoria creata", "Dispositivo registrato", "Non connesso"

Only flag a string when the thing being agreed with is a *person*.

### Finding candidates

```bash
python3 - <<'PY'
import json, re
d = json.load(open('src/i18n/locales/it.json'))
def flat(x, p=''):
    o = {}
    for k, v in x.items():
        key = f"{p}{k}"
        o.update(flat(v, key + '.')) if isinstance(v, dict) else o.update({key: v})
    return o
pat = re.compile(r'\b(sicuro|unito|rimosso|stato|pronto|registrato|benvenuto|gli)\b', re.I)
for k, v in flat(d).items():
    if pat.search(v): print(f"{k}\n    {v}\n")
PY
```

Then read each hit and classify it by hand. The regex over-reports on purpose.

### Settings picker strings

```json
"grammaticalGender": {
  "label": "Grammatical Form",
  "hint": "Used by languages that inflect for gender. Follows your device Term of Address by default.",
  "system": "System", "neutral": "Neutral", "feminine": "Feminine", "masculine": "Masculine"
}
```

Place the row next to Language in Settings — it modifies how the language reads.

---

## 8. Guard rail

Add to the ESLint config so new hardcoded copy is caught:

```js
{
  // Catch hardcoded user-facing text before it ships untranslated. Only the
  // screens and components render copy — stores, lib and constants are free
  // to hold string literals.
  files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
  rules: {
    "react/jsx-no-literals": ["warn", {
      noStrings: true,
      allowedStrings: ["·", "–", "—", "%", "✓", "+", "&nbsp;"],
      ignoreProps: true,
    }],
  },
}
```

`ignoreProps: true` keeps it to JSX text nodes. It caught two genuinely missed
strings in the reference app after a full manual pass.

---

## 9. Known traps

### 9.1 Sentences built by concatenation

The single most important refactor. Code like this bakes English grammar into
string math:

```ts
Alert.alert(`${actionLabel} Board?`, ...);
{ text: `Yes, ${actionLabel.toLowerCase()}` }
```

"Sì, abbandona" cannot be derived from "Abbandona" that way. Rewrite the helper
to take **fully-formed strings**:

```ts
interface ConfirmTwiceStrings {
  cancel: string; title: string; message: string; confirm: string;
  secondTitle: string; secondMessage: string; secondConfirm: string;
}
function confirmTwice(s: ConfirmTwiceStrings, onConfirm: () => void) { ... }
```

Find these with the template-literal grep in §0. Do this refactor *before*
extracting the surrounding strings.

### 9.2 Nested components need their own hook

When replacing a string, check that `t` is in scope. Files often hold several
components (`SwipeActions`, `ParticipantRow`, `HideKeyboardAccessory`), and only
the default export got `useTranslation`. `tsc` catches it — run it.

### 9.3 Memoized values derived from locale-formatted strings

If a `useMemo` groups or keys on formatted output, it must depend on the
language or it goes stale on switch:

```ts
// i18n.language is load-bearing: groupByDay keys sections on the
// locale-formatted date, so a language switch has to regroup them. The lint
// rule can't see the dependency through the i18next singleton.
// eslint-disable-next-line react-hooks/exhaustive-deps
const sections = useMemo(() => groupByDay(items), [items, i18n.language]);
```

`exhaustive-deps` will call this dependency unnecessary. It is not. Keep it and
explain why.

### 9.4 Screen titles

`options={{ title: t('...') }}` inside a component body re-renders correctly on
language change. Do **not** hoist those to module constants — they'd freeze at
the startup language. Same for any `Record<K, string>` label map: build it inside
the component from `t`, not at module scope.

### 9.5 `import { use } from 'i18next'`

Tempting for the `import/no-named-as-default-member` warning on `i18next.use()`.
It trips `react-hooks/rules-of-hooks`, which reads `use` as a React hook. Keep
`i18next.use(...)` and accept the warning; it's the lesser problem.

### 9.6 Rich text inside a sentence

For bold or links mid-sentence, use `<Trans>` rather than splitting the string:

```tsx
<Trans i18nKey="crash.body" ns="consent" values={{ appName: APP_NAME }}
       components={{ strong: <Text className="font-bold" /> }} />
```
```json
"body": "... reliability. <strong>This never includes your financial data.</strong> You can ..."
```

### 9.7 Native module = new build

Adding the module means `npx expo prebuild` and a fresh dev build on both
platforms. It is **not** OTA-updatable. Say so explicitly when reporting done —
until the rebuild happens, `isGrammaticalGenderAvailable` is `false` and
everything falls back to neutral (which is why the fallback must be good).

Expect a `No such module 'ExpoModulesCore'` editor diagnostic on the Swift file
until pods are installed. That one is noise.

---

## 10. Verification

Run all three before reporting done.

**Typecheck and lint.** Capture the lint baseline *before* starting so you can
prove you added no new warnings:

```bash
git stash -u && <pm>x eslint src | tail -3 && git stash pop
```

**Key coverage** — every `t()` call resolves, and the catalogs agree. This
script is scope-aware (nearest preceding `useTranslation` wins) and skips doc
comments; a naive version reports false positives on files with several
components:

```bash
python3 - <<'PY'
import json, re, os
en = json.load(open('src/i18n/locales/en.json'))
it = json.load(open('src/i18n/locales/it.json'))
def flat(d, p=''):
    o = {}
    for k, v in d.items():
        key = f"{p}{k}"
        o.update(flat(v, key + '.')) if isinstance(v, dict) else o.update({key: v})
    return o
fen, fit = flat(en), flat(it)

missing = []
for root, dirs, files in os.walk('src'):
    dirs[:] = [d for d in dirs if d != 'node_modules']
    for f in files:
        if not f.endswith(('.ts', '.tsx')): continue
        path = os.path.join(root, f)
        ns, in_comment = None, False
        for i, line in enumerate(open(path).read().split('\n'), 1):
            if '/*' in line: in_comment = True
            if in_comment:
                if '*/' in line: in_comment = False
                continue
            if line.strip().startswith('//'): continue
            m = re.search(r"useTranslation\('([^']+)'\)", line)
            if m: ns = m.group(1)
            for c in re.finditer(r"\bt\(\s*'([^']+)'", line):
                key = c.group(1)
                full = (key if ':' in key else (f"{ns}.{key}" if ns else key)).replace(':', '.')
                if full not in fen: missing.append((full, f"{path}:{i}"))

print("unresolved keys:", len(missing))
for m in missing: print("   ", m)

base = lambda ks: {k for k in ks if not re.search(r'_(feminine|masculine)$', k)}
print("en-only (expect: dev-only namespaces):", sorted(base(fen) - base(fit)))
print("it-only (expect: empty):", sorted(base(fit) - base(fen)))
PY
```

**Runtime resolution.** Write a temporary `_smoke.mjs` **in the project root**
(node needs to resolve `i18next` from `node_modules`), run it, delete it:

```js
import i18next from 'i18next';
import en from './src/i18n/locales/en.json' with { type: 'json' };
import it from './src/i18n/locales/it.json' with { type: 'json' };

await i18next.init({ resources: { en, it }, lng: 'it', fallbackLng: 'en',
  defaultNS: 'common', interpolation: { escapeValue: false }, returnNull: false });

for (const ctx of [undefined, 'feminine', 'masculine'])
  console.log(ctx, '->', i18next.t('common:areYouSure', { context: ctx }));

// third-person strings must be identical at every context
for (const ctx of [undefined, 'feminine', 'masculine'])
  console.log(ctx, '->', i18next.t('stats:isOwed', { context: ctx }));
```

Assert: variants differ for second person, are **identical** for third person,
English ignores context entirely, and an English-only namespace falls back
rather than rendering a raw key.

**On device.** Neither the OS read nor the layout can be verified from a
terminal. Flag both as untested unless you actually run the app:

- Flip iOS Settings → General → Language & Region → Term of Address and confirm
  the affected alerts change.
- Italian runs noticeably longer than English. Check centered/fixed-width
  layouts, onboarding and consent screens especially, for wrapping and clipping.

---

## 11. Report honestly

When done, state plainly: what you localized, what you deliberately left in
English (dev-only screens, branding, server-rendered text) and why, that the
native module needs a rebuild, and that on-device behaviour is unverified if you
did not run it. Do not describe the work as complete if the server still sends
English push notifications — name it as a separate, remaining piece of work.
