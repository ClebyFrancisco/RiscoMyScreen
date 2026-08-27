# Protocolo RISCOSCREEN/1

Versão atual: `RISCOSCREEN/1`.

Portas:

- `45678` TCP — `GET /hello` e WebSocket `ws://<ip>:45678/ws`
- `45679` UDP — beacon e resposta a probes

Mensagens de texto são JSON UTF-8. O quadro da tela vai como JSON (`screen_frame` + JPEG em base64). O tablet ainda aceita o binário legado `RSF1`.

## Hello (HTTP e WS)

`GET /hello` e a primeira mensagem WS do PC:

```json
{
  "type": "hello",
  "protocol": "RISCOSCREEN/1",
  "deviceName": "PC-CLEBY",
  "deviceType": "desktop",
  "appVersion": "0.1.0",
  "port": 45678,
  "os": "Windows 10+"
}
```

## Discover (UDP)

```json
{
  "type": "discover",
  "protocol": "RISCOSCREEN/1",
  "deviceName": "PC-CLEBY",
  "service": "RiscoMyScreen",
  "port": 45678,
  "version": "0.1.0",
  "ip": "192.168.1.20",
  "os": "Windows 10+"
}
```

## Connect (tablet → PC)

```json
{
  "type": "connect",
  "protocol": "RISCOSCREEN/1",
  "deviceName": "Galaxy Tab",
  "deviceType": "tablet"
}
```

## Screen info

```json
{
  "type": "screen_info",
  "monitorId": "\\\\.\\DISPLAY1:0:0",
  "width": 1920,
  "height": 1080,
  "aspectRatio": 1.777...
}
```

## Screen frame (JSON, preferido no tablet Android)

```json
{
  "type": "screen_frame",
  "width": 1280,
  "height": 720,
  "mime": "image/jpeg",
  "data": "<jpeg em base64>"
}
```

O lado maior é limitado a 1280 px. Cerca de 8 fps, qualidade JPEG 65.

O PC ainda pode enviar o formato binário legado (`RSF1` + width/height u32 LE + JPEG). O tablet aceita os dois.

## Ponteiro

Coordenadas normalizadas `0..1` relativas ao monitor capturado.

```json
{
  "type": "pointer_down",
  "pageId": "page-1",
  "strokeId": "s1",
  "x": 0.42,
  "y": 0.33,
  "timestamp": 1710000000000,
  "color": "#1A1A1A",
  "width": 0.004,
  "tool": "pen",
  "pointerType": "pen"
}
```

`pointer_move` e `pointer_up` usam o mesmo corpo. `width` é fração de `min(largura, altura)` do monitor.

## Controle

```json
{ "type": "ping", "timestamp": 1 }
{ "type": "pong", "timestamp": 1 }
{ "type": "disconnect", "reason": "optional" }
{ "type": "error", "code": "protocol_mismatch", "message": "..." }
```

## Ferramentas, páginas e PNG

Tablet → PC:

```json
{ "type": "erase", "pageId": "page-1", "strokeId": "s1" }
{ "type": "clear", "pageId": "page-1" }
{ "type": "new_page", "pageId": "page-2" }
{ "type": "change_page", "pageId": "page-1" }
{ "type": "select", "pageId": "page-1", "strokeId": "s1" }
{ "type": "save", "pageId": "page-1" }
```

`select` com `strokeId: null` desmarca. `stroke` substitui os pontos de um traço (mover/redimensionar):

```json
{
  "type": "stroke",
  "pageId": "page-1",
  "strokeId": "s1",
  "color": "#E05A4F",
  "width": 0.004,
  "points": [{ "x": 0.1, "y": 0.2 }, { "x": 0.3, "y": 0.4 }]
}
```

PC → tablet após `save`:

```json
{ "type": "saved", "path": "C:\\Users\\...\\Documents\\RiscoMyScreen\\RiscoMyScreen-20260826-160000-page-1.png" }
```

Falha no PNG reutiliza `error`. `undo` e `redo` continuam reservados.

Tipos canônicos: `packages/shared/src/protocol.ts`. O desktop espelha os campos em `apps/desktop/src-tauri/src/protocol.rs`.
