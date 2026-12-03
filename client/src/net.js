// Conexão WebSocket com reconexão automática
export class Net {
  constructor() {
    this.ws = null;
    this.handlers = new Set();
    this.hello = null;
    this.connected = false;
    this.closedByUser = false;
  }
  connect(hello) {
    this.hello = hello;
    this.closedByUser = false;
    this.open();
  }
  open() {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => { this.connected = true; ws.send(JSON.stringify(this.hello)); this.emit({ t: '_open' }); };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } this.emit(m); };
    ws.onclose = () => {
      this.connected = false;
      this.emit({ t: '_close' });
      if (!this.closedByUser) setTimeout(() => this.open(), 1500);
    };
  }
  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  emit(m) { for (const h of this.handlers) h(m); }
  close() { this.closedByUser = true; if (this.ws) this.ws.close(); }
}
