# Publicação (esboço)

O MVP ainda é executado em modo desenvolvimento. O empacotamento entra depois da validação das fases 1–3.

## Windows

Na raiz:

```bash
npm run desktop:build
```

Isso chama `tauri build` em `apps/desktop` e gera instaladores em:

```text
apps/desktop/src-tauri/target/release/bundle/nsis/
apps/desktop/src-tauri/target/release/bundle/msi/
```

O identificador é `com.riscomyscreen.desktop`. Na primeira execução o Windows pode pedir permissão de firewall — necessário para o tablet na LAN.

Não assine o binário nesta fase. Para distribuição escolar, use um certificado Authenticode depois.

## Android (APK / AAB)

```bash
cd apps/mobile
npx expo prebuild --platform android
npx expo run:android --variant release
```

Ou EAS (conta Expo) quando for o caso:

```bash
eas build --platform android --profile preview
```

`usesCleartextTraffic` permanece ligado de propósito: a LAN usa `http://` e `ws://` sem TLS. O app não fala com a internet pública.

Pacote: `com.riscomyscreen.mobile`.

## Checklist antes de uma aula

- Mesmo Wi-Fi, sem isolamento de clientes (ou hotspot do notebook)
- Monitor do projetor selecionado na bandeja
- Tablet em development/release build, não Expo Go
- Firewall permitindo TCP 45678 e UDP 45679 na rede privada
