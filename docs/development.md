# Desenvolvimento local

## 1. Dependências

- Node.js 20+
- npm 10+
- Rust stable (target `x86_64-pc-windows-msvc`)
- Visual Studio 2022 Build Tools — workload **Desktop development with C++**
- WebView2 Runtime
- Android Studio (SDK + um tablet físico)

Confira:

```bash
node -v
rustc -V
cargo -V
```

## 2. Instalar o monorepo

Na raiz `RiscoMyScreen/`:

```bash
npm install
npm run shared:test
```

## 3. Desktop

```bash
npm run desktop:dev
```

O Vite sobe em `http://localhost:1420` e o Tauri abre em segundo plano. O ícone aparece na bandeja. Clique → Configurações.

Se o Firewall do Windows perguntar, permita **redes privadas**. Sem isso o tablet não conecta.

Logs: terminal do `tauri dev`.

## 4. Android

O tablet precisa de **development build** ou **APK release**. Expo Go não serve (Skia + HTTP na LAN).

O projeto deve estar num caminho **sem acento** (ex.: `C:\RiscoMyScreen`). `E:\Usuários\...` quebra o Gradle.

Use **JDK 17**, não o Java 25 do Android Studio (`jbr`). Sem o 17, o CMake (Skia/screens) falha.

```powershell
cd C:\RiscoMyScreen
. .\scripts\android-env.ps1
adb devices
```

Development build (USB):

```powershell
npm run mobile:android
```

APK de instalação (JS empacotado, sem Metro):

```powershell
cd C:\RiscoMyScreen
. .\scripts\android-env.ps1
cd apps\mobile
npx expo prebuild --platform android
cd android
.\gradlew.bat assembleRelease
```

APK em:

```text
apps\mobile\android\app\build\outputs\apk\release\app-release.apk
```

```powershell
adb install -r "C:\RiscoMyScreen\apps\mobile\android\app\build\outputs\apk\release\app-release.apk"
```

Não use o emulador para descoberta LAN. Informe o IP do PC na conexão manual se a varredura falhar.

## 5. Testes

```bash
npm test
```

Cobre parse do protocolo, header binário do JPEG, letterbox e reconstrução de strokes.

## 6. Problemas comuns

| Sintoma | Causa provável |
| --- | --- |
| Nenhum PC na lista | Firewall, Wi-Fi diferente, AP isolation |
| `usesCleartextTraffic` | Precisa do development build, não Expo Go |
| Overlay invisível | Monitor errado nas configurações |
| Traço duplicado no tablet | Captura incluindo a overlay — o PC tenta `WDA_EXCLUDEFROMCAPTURE` |
| `Unable to resolve ./constants.js` | Imports `.js` no Metro — já ajustado no `shared` |
| CMake / `Filename longer than 260 characters` | Cache Gradle longo; use `. .\scripts\android-env.ps1` (`C:\gradle-cache`) |
| `SDK location not found` | Defina `ANDROID_HOME` ou `android/local.properties` |
| `different roots: C:\` e `E:\` | `node_modules` antigo; apague e rode `npm install` só em `C:\RiscoMyScreen` |
| Caminho com `Usuários` | Mova o repo para `C:\RiscoMyScreen` |
