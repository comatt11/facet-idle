# Release checklist: what Dallas provides, and where it goes

Everything in this repo builds without any of this. Debug APKs and unsigned iOS archives come
out of the `Native builds` workflow on every push to `main` (Actions > Native builds > run >
Artifacts). Signed builds start once the items below exist.

## 1. Decide before creating any store record

- [ ] **App id / bundle id.** Currently `dev.facet.idle`. It cannot be changed after the first
      upload to either store. Alternative if you prefer a namespace you control:
      `io.github.comatt11.facet`. To change it, edit `appId` in `capacitor.config.ts`,
      `namespace` and `applicationId` in `android/app/build.gradle`, the Java package folder
      under `android/app/src/main/java/`, `PRODUCT_BUNDLE_IDENTIFIER` in
      `ios/App/App.xcodeproj/project.pbxproj`, and `package_name`/`custom_url_scheme` in
      `android/app/src/main/res/values/strings.xml`.
- [ ] **Store name.** "Facet" on the App Store must be unique; check when creating the record.
- [ ] **iPhone only.** The iOS build targets iPhone only (`TARGETED_DEVICE_FAMILY = 1`), which
      removes the iPad screenshot requirement. iPads can still run it in compatibility mode.

## 2. Accounts (Dallas, own identity)

- [ ] **Apple Developer Program**, 99 USD/year: https://developer.apple.com/programs/enroll/
      Enrol as an individual (seller name = your legal name) or as an organisation (needs a
      D-U-N-S number). Approval can take 1–2 days.
- [ ] **Google Play Console**, 25 USD once: https://play.google.com/console/signup
      Personal accounts created after Nov 2023 must run a **closed test with at least 12
      testers for 14 consecutive days** before production access is granted. Start this early.
- [ ] Identity verification for both (government ID; Google also verifies a phone number and,
      for personal accounts, a physical device via the Play Console app).

## 3. Store records

- [ ] **App Store Connect** > Apps > + > New App: platform iOS, name, primary language English,
      bundle id (register it first in Certificates, Identifiers & Profiles > Identifiers >
      App IDs, matching the app id above), SKU `facet-idle`.
- [ ] **Play Console** > Create app: name, default language, Game, Free. Then complete
      App content (privacy policy, ads, data safety, content rating, target audience) with the
      answers in [privacy.md](privacy.md) and [listing.md](listing.md).
- [ ] Enable **Play App Signing** (default for new apps). Google holds the app signing key; you
      only keep the upload key below.

## 4. Signing material

### Android upload keystore

Create once, keep two offline backups. Losing it means a key reset request to Google.

```sh
keytool -genkeypair -v -keystore facet-upload.jks -alias facet-upload \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 facet-upload.jks > facet-upload.jks.b64   # macOS: base64 -i facet-upload.jks -o facet-upload.jks.b64
```

Local release builds: create `android/keystore.properties` (gitignored):

```properties
storeFile=/absolute/path/to/facet-upload.jks
storePassword=...
keyAlias=facet-upload
keyPassword=...
```

### Apple signing

No certificate or profile files needed. CI uses Xcode automatic signing with an
**App Store Connect API key**, and Apple's cloud manages the distribution certificate.

- [ ] App Store Connect > Users and Access > Integrations > App Store Connect API >
      Team Keys > Generate. Role: **Admin** (required for cloud-managed signing).
      Download the `.p8` (only downloadable once). Note the **Key ID** and **Issuer ID**.
- [ ] Team ID: developer.apple.com > Account > Membership details.

## 5. GitHub secrets (exact names)

Repo > Settings > Secrets and variables > Actions >
[New repository secret](https://github.com/comatt11/facet-idle/settings/secrets/actions/new).

| Secret                      | Value                                                         |
| --------------------------- | ------------------------------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | contents of `facet-upload.jks.b64` (one line)                 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password                                             |
| `ANDROID_KEY_ALIAS`         | `facet-upload` (or the alias you chose)                       |
| `ANDROID_KEY_PASSWORD`      | key password (same as keystore password if you pressed Enter) |
| `APPLE_TEAM_ID`             | 10-character Team ID                                          |
| `ASC_KEY_ID`                | API key ID                                                    |
| `ASC_ISSUER_ID`             | API issuer ID (UUID)                                          |
| `ASC_KEY_P8`                | full text of the `.p8` file, including the BEGIN/END lines    |

Optional repository **variable** (Variables tab, not Secrets): `IOS_UPLOAD_TO_TESTFLIGHT` =
`true` makes tag builds upload the IPA to TestFlight automatically.

Never commit any of these. `android/.gitignore` already excludes `keystore.properties`,
`*.jks` and `*.keystore`.

## 6. Cutting a release

1. Bump `version` in `package.json` (semver). That is the user-visible version on both stores.
   The build number (Android `versionCode`, iOS `CFBundleVersion`) is the workflow run number,
   so it always increases.
2. Merge to `main`, then tag: `git tag v0.1.0 && git push origin v0.1.0`.
3. Actions > Native builds > the tag run > Artifacts: `facet-android-release-aab`,
   `facet-ios-signed-ipa`. Steps without secrets are skipped with a notice, not failed.
4. Android: Play Console > Testing > Internal testing > Create release > upload the AAB. (The
   first upload must be manual in any case; later uploads can be automated.)
5. iOS: with `IOS_UPLOAD_TO_TESTFLIGHT=true` the build lands in TestFlight; otherwise upload
   the IPA with Apple's Transporter app. Then add it to a TestFlight group, and later submit for
   review from the app's version page.

## 7. Store assets

- [x] App icon 1024 (App Store) and 512 (Play): [assets/](assets/)
- [x] Play feature graphic 1024x500: [assets/](assets/)
- [x] Launcher icons, adaptive icon, splash: generated into `ios/` and `android/` by
      `npm run assets:native`
- [x] Screenshots, 6 per store, in [screenshots/](screenshots/): `ios/` 1320x2868 (iPhone 6.9"
      display, upload to the 6.9" slot; Apple scales for smaller iPhones) and `android/`
      1080x1920 (Play phone). Order: Mythic reveal, bulk open, collection, mine, upgrades, Refine.
      Regenerate after UI changes: `npm run build`, `npx vite preview --port 4173`, then
      `npm run screenshots:store` (uses a simulated 3 h save, seed 11, not yet refined).
- [ ] Listing text: drafts in [listing.md](listing.md), paste into each console.
- [ ] Privacy policy URL live: needs GitHub Pages enabled (Settings > Pages > Source: GitHub
      Actions). The page is `public/privacy.html` →
      https://comatt11.github.io/facet-idle/privacy.html

## Not verified yet

- The tag-only signed steps (Android `bundleRelease` with a keystore, iOS automatic signing
  with an API key, TestFlight upload) cannot run until the secrets exist. Expect one round of
  fixes on the first tag.
- Device testing of splash timing, status bar style and Android back button needs a phone:
  install the debug APK from the Actions artifact, or run from Xcode on an iPhone.
