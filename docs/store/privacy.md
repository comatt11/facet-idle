# Privacy answers (draft)

Facts these answers rest on, verified in the code at the time of writing:

- The app makes no network requests. No analytics, crash reporting, ads or third-party SDKs.
  Capacitor plugins in use: App, Haptics, Preferences, SplashScreen, StatusBar; none send data.
- The save is one JSON blob on the device: Capacitor Preferences (iOS UserDefaults, Android
  SharedPreferences) in the native app, localStorage on the web.
- No account, no sign-in, no identifiers read (no IDFA, no Android advertising ID).
- Android `allowBackup="true"`: the save can be included in the user's own Google device backup.
  That is the user's backup, not developer collection, so it is not declared as collection.

Re-check these if a later change adds a network call, analytics, ads or cloud saves.

## Apple: App Privacy ("nutrition label")

- Do you or your third-party partners collect data from this app? **No, we do not collect data
  from this app.** Result shown on the store: "Data Not Collected".
- App Tracking Transparency prompt: not needed (no tracking, no IDFA).
- Privacy manifest: `ios/App/App/PrivacyInfo.xcprivacy` declares no tracking, no collected data,
  and UserDefaults access with reason CA92.1 (used by @capacitor/preferences for the save; that
  plugin ships no manifest of its own). Add an entry here if a new plugin uses a required-reason API.
- Export compliance: `ITSAppUsesNonExemptEncryption = false` is set in Info.plist (the app uses
  no encryption beyond what iOS provides), so App Store Connect will not ask per build.

## Google Play: Data safety form

- Does your app collect or share any of the required user data types? **No.**
- Is all of the user data collected by your app encrypted in transit? Not applicable (none collected).
- Do you provide a way for users to request that their data is deleted? Not applicable; Settings
  has Hard reset, which deletes the local save.
- Result shown on the store: "No data collected", "No data shared with third parties".

Other Play Console declarations:

- Ads: No. Target audience: 13+ (avoids Families policy requirements; the content itself is
  suitable for everyone and the IARC rating stays Everyone). Government app: No. Financial
  features: None. Health: No. News: No. Account deletion: not applicable (no accounts).

## Privacy policy

Both stores require a policy URL even with no data collected. The text is in
[privacy-policy.md](privacy-policy.md) and is served at
`https://comatt11.github.io/facet-idle/privacy.html` (from `public/privacy.html`) once Pages
is enabled.
