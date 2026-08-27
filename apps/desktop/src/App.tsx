import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type MonitorInfo = {
  id: string;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  isPrimary: boolean;
};

type Snapshot = {
  deviceName: string;
  osName: string;
  status: string;
  tabletName?: string | null;
  ip?: string | null;
  port: number;
  monitors: MonitorInfo[];
  selectedMonitorId: string;
  savePath: string;
};

const empty: Snapshot = {
  deviceName: "—",
  osName: "Windows",
  status: "disconnected",
  tabletName: null,
  ip: null,
  port: 45678,
  monitors: [],
  selectedMonitorId: "",
  savePath: "",
};

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>(empty);

  const refresh = useCallback(async () => {
    try {
      const next = await invoke<Snapshot>("get_snapshot");
      setSnapshot(next);
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const unlisten = listen<Snapshot>("status-changed", (event) => {
      setSnapshot(event.payload);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [refresh]);

  const connected = snapshot.status === "connected";

  return (
    <main className="shell">
      <header className="hero">
        <div className="mark" aria-hidden="true">
          <span className="mark-screen" />
          <span className="mark-pen" />
        </div>
        <div>
          <p className="eyebrow">Mesa digitalizadora sem fio</p>
          <h1>RiscoMyScreen</h1>
        </div>
      </header>

      <section className="card">
        <h2>Dispositivo</h2>
        <dl>
          <div>
            <dt>Nome</dt>
            <dd>{snapshot.deviceName}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className={`dot ${connected ? "on" : "off"}`} />
              {connected ? "Tablet conectado" : "Aguardando tablet"}
            </dd>
          </div>
          <div>
            <dt>Tablet</dt>
            <dd>{snapshot.tabletName || "Nenhum"}</dd>
          </div>
          <div>
            <dt>IP local</dt>
            <dd>{snapshot.ip || "Não detectado"}</dd>
          </div>
          <div>
            <dt>Porta</dt>
            <dd>{snapshot.port}</dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <h2>Monitor</h2>
        <p className="hint">Somente a tela escolhida é enviada ao tablet.</p>
        <div className="monitors">
          {snapshot.monitors.length === 0 ? (
            <p className="hint">Nenhum monitor detectado.</p>
          ) : (
            snapshot.monitors.map((monitor, index) => (
              <label key={monitor.id} className="choice">
                <input
                  type="radio"
                  name="monitor"
                  checked={snapshot.selectedMonitorId === monitor.id}
                  onChange={() => {
                    void invoke("set_monitor", { id: monitor.id });
                  }}
                />
                <span>
                  <strong>
                    {monitor.isPrimary
                      ? `Monitor ${index + 1} — principal`
                      : `Monitor ${index + 1}`}
                  </strong>
                  <small>
                    {monitor.name} · {monitor.width}×{monitor.height}
                  </small>
                </span>
              </label>
            ))
          )}
        </div>
      </section>

      <section className="card">
        <h2>Salvamento</h2>
        <p className="path">{snapshot.savePath || "Documentos\\RiscoMyScreen"}</p>
        <p className="hint">A pasta é criada automaticamente ao salvar um PNG da tela com os desenhos.</p>
      </section>

      <section className="card">
        <h2>Inicialização</h2>
        <label className="choice disabled">
          <input type="checkbox" disabled />
          <span>Iniciar RiscoMyScreen com o Windows (em breve)</span>
        </label>
      </section>

      <footer className="actions">
        <button
          type="button"
          className="ghost"
          disabled={!connected}
          onClick={() => {
            void invoke("disconnect_tablet");
          }}
        >
          Desconectar tablet
        </button>
      </footer>
    </main>
  );
}
