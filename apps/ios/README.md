# Rumbo for iOS

Native SwiftUI app (iOS 17+) with three widgets:

| Widget | Home Screen | Lock Screen |
| --- | --- | --- |
| **Tu mes:** income and expenses | small, medium | rectangular |
| **Próximos pagos:** installments and recurring payments | small, medium, large | rectangular, inline |
| **Registrar movimiento:** opens the form | small, medium (expense / income) | circular |

## Run it

1. Install Xcode and `brew install xcodegen`.
2. Start the API: `npm run build && npm run start:dev --workspace=@finance-tracker/api` from the repo root.
3. In this folder: `xcodegen && open Rumbo.xcodeproj`, pick a simulator and press Run.
4. Sign in with an email and password account, then add the widgets from the Home Screen.

The Xcode project, `Info.plist` and entitlements are generated from `project.yml` and are not in git. Run `xcodegen` again after adding a file.

**On a real iPhone:** copy `Config/Local.xcconfig.example` to `Config/Local.xcconfig` and set your team and the address of your computer. If the bundle ID is taken, set `RUMBO_BUNDLE_ID` there too.

## How the widgets get data

The app and the widgets share an App Group: the session is in the keychain and the last summary in a file. Each widget asks `GET /analytics/summary` about once an hour (iOS decides the exact time) and falls back to the last summary. Saving a movement refreshes them at once.

Amounts are marked as private, so iOS hides them on a locked phone when the person has that setting on.

## Limits for now

- The API session lasts 7 days and cannot be renewed until PR-4.1 (refresh tokens). After that the widgets keep the last data with a notice, and the app asks to sign in again.
- No sign-in with Google or Apple yet (Phase 4). Transfers, debts and accounts are on the web.
- `Release` has no server address: nothing is deployed.
