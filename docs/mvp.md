# Primeira entrega — fases 1 a 3

Corte vertical executável: conexão LAN, preview da tela e desenho sobre overlay transparente.

## Implementado

- Monorepo npm workspaces (`apps/desktop`, `apps/mobile`, `packages/shared`)
- Protocolo versionado `RISCOSCREEN/1` (Zod + serde) e testes de coordenadas
- Desktop Tauri 2: bandeja, janela de configurações oculta, servidor UDP+HTTP+WebSocket
- Enumeração e seleção de monitores
- Captura JPEG ~8 fps do monitor escolhido
- Overlay Win32 click-through (Direct2D) no monitor selecionado
- Tablet Expo: descoberta por varredura de subnet + IP manual, preview contain, tinta Skia local, eventos `pointer_*`

## Como executar

```bash
npm install
npm test
npm run desktop:dev
```

No tablet (development build):

```bash
cd apps/mobile
npx expo run:android
```

Abra Configurações pelo ícone da bandeja. Permita o firewall em redes privadas.

## Como testar

1. PC e tablet no mesmo Wi-Fi
2. Tablet lista o PC (ou use o IP mostrado nas configurações)
3. A tela do monitor escolhido aparece no tablet
4. Desenhe: o traço sai no tablet e na overlay do Windows
5. O mouse do PC continua clicando nos aplicativos por baixo

## Arquivos principais

| Área | Caminho |
| --- | --- |
| Protocolo | `packages/shared/src/` |
| Servidor / captura / overlay | `apps/desktop/src-tauri/src/` |
| UI de configurações | `apps/desktop/src/` |
| Telas Android | `apps/mobile/app/` |
| Descoberta / WS | `apps/mobile/src/network/` |
| Docs | `docs/` |

## Limitações desta fase

- Um tablet por PC
- Sem cores avançadas, borracha, undo, páginas ou PNG
- Sem autostart com o Windows
- Expo Go insuficiente (HTTP claro + Skia)
- AP isolation nas redes escolares bloqueia a LAN

## Próximo passo recomendado

Fase 4 — ferramentas: seletor de cores, espessura, borracha, undo/redo e limpar a página atual.
