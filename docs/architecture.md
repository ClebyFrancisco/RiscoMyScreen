# Arquitetura

```text
PC
 ├── Screen Capture   (monitor selecionado → JPEG)
 ├── Network Server   (UDP 45679 + HTTP/WS 45678)
 ├── Drawing Overlay  (Win32 transparente, click-through, Direct2D)
 ├── Session Manager  (página única em memória no MVP)
 └── System Tray      (status, monitor, configurações)

Tablet
 ├── Screen Viewer    (JPEG contain / letterbox)
 ├── Drawing Engine   (Skia local + eventos pointer_*)
 ├── Network Client   (descoberta HTTP + WebSocket)
 ├── Toolbar          (status, caneta, ocultar)
 └── Page Manager     (reservado; página 1 no MVP)
```

## Fluxos

### Descoberta

1. O PC anuncia `RISCOSCREEN/1` em UDP broadcast `255.255.255.255:45679`.
2. O tablet obtém o IPv4 local (`expo-network`) e sonda `http://x.x.x.1-254:45678/hello`.
3. Fallback: IP digitado manualmente.
4. Se há Wi-Fi, IP local, e zero respostas, o app sugere isolamento de clientes (AP isolation). Workaround: hotspot do Windows.

### Sessão

```text
Tablet  --connect-->  PC
PC      --hello-->    Tablet
PC      --screen_info + JPEG--> Tablet
Tablet  --pointer_down/move/up--> PC overlay
```

O traço **não** recaptura a tela. A overlay é excluída da captura com `WDA_EXCLUDEFROMCAPTURE` para o tablet não ver o desenho duplicado no JPEG.

### Coordenadas

Toques são mapeados para o retângulo *contain* da imagem (letterbox). Pontos fora da imagem são ignorados. `x,y ∈ [0,1]` relativos ao monitor selecionado.

### Overlay Windows

Estilos: `WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW`.

A overlay cobre só o monitor escolhido, não recebe foco e não intercepta mouse/teclado.

## Por que Tauri

O app permanece aberto junto de PowerPoint/PDF. Electron carregaria Chromium numa overlay fullscreen. Rust trata captura, WebSocket e Direct2D no mesmo processo, com a UI React só na janela de configurações.
