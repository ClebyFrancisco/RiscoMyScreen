# RiscoMyScreen

Mesa digitalizadora sem fio para Windows. Um tablet Android vira camada de desenho sobre a tela do computador — pensado para professores em sala de aula.

```text
Professor conecta o notebook ao projetor
        ↓
RiscoMyScreen fica na bandeja do Windows
        ↓
Tablet encontra o PC no mesmo Wi-Fi
        ↓
Tablet mostra uma cópia da tela escolhida
        ↓
O professor desenha com caneta ou dedo
        ↓
O traço aparece na overlay transparente do Windows
```

Isto **não** é um app de videoconferência nem de streaming tradicional. A tela vai ao tablet só como mira. O desenho viaja como coordenadas, não como vídeo.

## Arquitetura

Monorepo npm workspaces:

- `apps/desktop` — Tauri 2 + React (configurações/tray) + Rust (captura, rede, overlay)
- `apps/mobile` — Expo + TypeScript (Android)
- `packages/shared` — protocolo `RISCOSCREEN/1`, tipos, coordenadas, testes

Comunicação **somente na LAN**. Sem nuvem, conta, Firebase ou internet pública.

```text
UDP 45679   descoberta (beacon)
TCP 45678   HTTP /hello + WebSocket /ws
            JSON  → hello, pointer_*, ping
            binário → JPEG da tela (RSF1)
```

## Decisões técnicas

| Escolha | Por quê |
| --- | --- |
| **Tauri 2 + Rust**, não Electron | Overlay e captura nativos, pouca RAM junto do PowerPoint |
| **Overlay Win32 click-through** | O mouse do PC precisa continuar funcionando; o desenho vem do tablet |
| **JPEG ~8 fps**, não WebRTC/H.264 | Mira para desenhar, não videoconferência |
| **Coordenadas 0..1** | Independente da resolução do tablet e do monitor |
| **HTTP scan de subnet + IP manual** | Funciona quando multicast/UDP é filtrado; o PC ainda emite beacon UDP |
| **Development build no Android** | Tráfego HTTP claro na LAN (`usesCleartextTraffic`) e módulos nativos (Skia) |

Detalhes: [docs/architecture.md](docs/architecture.md), [docs/protocol.md](docs/protocol.md), [docs/mvp.md](docs/mvp.md).

## Pré-requisitos

- Windows 10 2004+ / Windows 11
- Node.js 20+
- [Rust](https://www.rust-lang.org/tools/install) (MSVC) e [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) com workload C++
- WebView2 (já vem no Windows 10/11 atuais)
- Para o tablet: Android SDK / Android Studio, tablet físico no mesmo Wi-Fi

## Executar

Na raiz:

```bash
npm install
npm run shared:test
```

Desktop (ícone na bandeja, janela oculta):

```bash
npm run desktop:dev
```

Abra **Configurações** pelo ícone da bandeja. Permita o app no Firewall do Windows quando pedir.

Android (development build — Expo Go não basta para Skia/HTTP claro):

```bash
npm run mobile:android
```

Ou `npx expo start` em `apps/mobile` depois de um `expo run:android`.

### Como testar o MVP

1. PC e tablet no mesmo Wi-Fi (internet desligada continua válido).
2. RiscoMyScreen na bandeja; escolha o monitor do projetor.
3. No tablet, aguarde a lista ou informe o IP manualmente.
4. A tela do PC deve aparecer no tablet.
5. Desenhe: o traço no tablet e na overlay do Windows.
6. O mouse do PC ainda clica em PowerPoint, PDF, navegador.

## Limitações conhecidas (fase 1–3)

- Um tablet por PC
- JPEG ~8 fps, não vídeo fluido
- Sem cores avançadas, borracha, undo, páginas ou PNG (fases 4–6)
- Sem iniciar com o Windows (fase 7)
- Redes com *AP isolation* bloqueiam o produto — use o hotspot do notebook
- Emulador Android em geral não enxerga a LAN
- Alguns modos fullscreen exclusivos podem cobrir a overlay TOPMOST

## Próximo passo

Fase 4: cores, espessura, borracha, undo/redo e limpar página.
