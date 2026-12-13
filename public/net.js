// Chord Crew network client (reference). Browser ES module; also runs in Node 22+.
// Implements the protocol in docs/development-spec.md: hello, ping/pong clock sync,
// shared start, and per-note hit reports. Judging stays on this device.

export function connect(url, { name, party, role, calib = 0, viewer = false }) {
  const ws = new WebSocket(url);
  const handlers = {};
  const net = {
    ws,
    offset: 0, // server clock minus local clock, in ms
    rtt: Infinity,
    on(type, fn) { (handlers[type] ||= []).push(fn); return net; },
    send(msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); },
    serverNow() { return Date.now() + net.offset; },

    // Ping 10 times, 50 ms apart; keep the offset from the fastest round trip.
    async syncClock(samples = 10) {
      let best = { rtt: Infinity, offset: 0 };
      for (let i = 0; i < samples; i++) {
        const c0 = Date.now();
        const s = await new Promise(res => { pending.set(c0, res); net.send({ t: 'ping', c0 }); });
        const c1 = Date.now(), rtt = c1 - c0, offset = s - (c0 + c1) / 2;
        if (rtt < best.rtt) best = { rtt, offset };
        await new Promise(r => setTimeout(r, 50));
      }
      net.offset = best.offset; net.rtt = best.rtt;
      return best;
    },

    // Convert a server start time (ms) into an AudioContext time (s).
    toAudioTime(at, ctx) {
      return ctx.currentTime + (at - net.serverNow()) / 1000;
    },

    // One judged note. err = ms relative to the chord's start on the chart (after calibration).
    hit({ ev, part, err, pc, ok = true, held, pat }) {
      net.send({ t: 'hit', party, ev, part, err: Math.round(err), pc, ok, held, pat });
    },
  };
  const pending = new Map();
  ws.onopen = () => { net.send({ t: 'hello', name, party, role, calib, viewer }); (handlers.open || []).forEach(f => f()); };
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'pong' && pending.has(m.c0)) { pending.get(m.c0)(m.s); pending.delete(m.c0); return; }
    (handlers[m.t] || []).forEach(f => f(m));
    (handlers['*'] || []).forEach(f => f(m));
  };
  ws.onclose = () => (handlers.close || []).forEach(f => f());
  return net;
}
