# Aaiyra AI — Native Android Studio Companion (`com.prince.aaiyra`)

Owner: **Prince** | Developer Credit: **Made by Sudhanshu**

## Architecture & Native Scope

This Kotlin + Jetpack Compose MVVM Android project complements the Aaiyra web console for capabilities that require native Android OS APIs (`PackageManager`, `ContactsContract`, `ACTION_DIAL`, `AudioRecord`/`AudioTrack`, `FOREGROUND_SERVICE_MICROPHONE`).

### Module Map
- `ai/LiveSessionManager.kt` & `ai/GeminiClient.kt` — TLS WebSocket client connecting to the Aaiyra backend `/ws/live` relay (no Gemini API keys are stored inside the APK).
- `audio/AudioInputManager.kt` & `audio/AudioOutputManager.kt` — Thread-safe 16kHz PCM16 capture + 24kHz PCM16 streaming playback with barge-in flush.
- `audio/WakeWordManager.kt` — Local-only `"Aaiyra"` speech trigger; never streams continuous background audio to Gemini.
- `service/BackgroundAudioService.kt` — Compliant `microphone` Foreground Service with persistent notification and Stop action.
- `tools/ToolExecutionEngine.kt` — Function calling bridge for `openApp`, `searchContact`, `requestCall`, `prepareWhatsAppMessage`, `prepareGmail`, `getDeviceStatus`, `getLocalTime`, and `requestCamera`.
- `ui/components/AaiyraOrb.kt` — Jetpack Compose `Canvas` + `Animatable` orb supporting `IDLE`, `LISTENING`, `THINKING`, `SPEAKING`, `EXECUTING`, and `ERROR`.

## Android Platform Limitations (Disclosed)
- Android 14+ requires an active visible notification for microphone foreground services and restricts silent background mic start when the screen is locked or under OEM battery savers.
- Wake-word listening increases battery draw and can be disabled anytime in **Settings**.
- Calls and messages always prompt Prince for explicit confirmation before launching the dialer or composer.

## Build & APK Instructions
1. Open `android-app/` in Android Studio Ladybug (2024.2+) with JDK 17.
2. Update `AAIYRA_WS_URL` in `app/build.gradle.kts` to your deployed Aaiyra server `wss://<host>/ws/live`.
3. Sync Gradle and build debug APK:
   ```bash
   ./gradlew assembleDebug
   ```
4. Output APK: `app/build/outputs/apk/debug/app-debug.apk`.
