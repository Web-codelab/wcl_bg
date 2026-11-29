# WCl BG PLAY (Native Kotlin Android App)

- **App Name**: `WCl BG PLAY`
- **Package Name**: `com.wclbg.app`
- **Signing Keystore**: `app/wcl-debug.p12` (Type: PKCS12, Alias: `wcldebug`, Password: `android`)
- **SHA-1 Certificate Fingerprint**: `6E:6C:74:51:4B:03:C8:82:02:FD:20:0B:84:C1:C3:FB:7D:03:C0:F6`
- **SHA-256 Certificate Fingerprint**: `BD:98:17:B3:93:98:0C:70:B2:BD:F2:3C:F8:50:06:24:AB:D5:65:27:65:AC:90:A2:4E:85:8F:AE:96:11:6F:A3`

## Setup in Android Studio

1. Open the `android-app` folder in **Android Studio**.
2. Create `android-app/local.properties` (alongside your `sdk.dir=...` line) and add:
   ```properties
   YOUTUBE_API_KEY=YOUR_API_KEY_HERE
   ```
3. In Google Cloud Console, restrict your **YouTube Data API v3** key to **Android apps** with:
   - Package name: `com.wclbg.app`
   - SHA-1 fingerprint: `6E:6C:74:51:4B:03:C8:82:02:FD:20:0B:84:C1:C3:FB:7D:03:C0:F6`
4. Build and run on your Android device (`Run > Run 'app'`). `YouTubeRepository` automatically attaches `X-Android-Package` and `X-Android-Cert` headers, and `BackgroundPlaybackService` keeps audio playing in the background and with the screen turned off.
