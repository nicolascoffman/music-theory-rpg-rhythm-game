// Chord Crew network client (reference). Browser ES module; also runs in Node 22+.
// Implements the protocol in docs/development-spec.md: hello, ping/pong clock sync (the tactus message shape),
// shared start, per-note hit reports and team results. Judging stays on this device.
// The clock is the server's, shared by ping/pong: a "server clock". It is not Ableton Link.

// How good is the server clock? best = {rtt, offset, jitter}. The shared start can be off by up to rtt/2 (a one-way delay we
// cannot see), so a slow round trip means an unfair Harmony window (30 ms). Thresholds are conservative and unproven on school Wi-Fi.
export function clockQuality({ rtt, offset, jitter = 0 }) {
  const grade = rtt > 50 || jitter > 25 ? 'poor' : rtt > 20 || jitter > 10 ? 'fair' : 'good';
  const warn = grade === 'poor' ? `The clock is poor: a shared start can be off by up to ${Math.round(rtt / 2)} ms and Harmony may be unfair. Try a wired link or a closer access point. Judging on each laptop is unaffected.`
    : grade === 'fair' ? `The clock is fair: a shared start can be off by up to ${Math.round(rtt / 2)} ms.` : '';
  return { grade, rtt, offset, jitter, warn };
}

export function connect(url, { party, role, calib = 0, viewer = false }) {   // `name` is accepted by old callers and ignored
  const ws = new WebSocket(url);
  const handlers = {};
  const net = {
    ws,
    offset: 0, // server clock minus local clock, in ms
    rtt: Infinity,
    on(type, fn) { (handlers[type] ||= []).push(fn); return net; },
    send(msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); },
    serverNow() { return Date.now() + net.offset; },

    // Ping 10 times, 50 ms apart (the tactus ping/pong shape); keep the offset from the fastest round trip.
    // jitter = standard deviation of the round trips: a steady link is a trustworthy clock.
    async syncClock(samples = 10) {
      let best = { rtt: Infinity, offset: 0 }; const rtts = [];
      for (let i = 0; i < samples; i++) {
        const c0 = Date.now();
        const s = await new Promise(res => { pending.set(c0, res); net.send({ t: 'ping', c0 }); });
        const c1 = Date.now(), rtt = c1 - c0, offset = s - (c0 + c1) / 2;
        rtts.push(rtt); if (rtt < best.rtt) best = { rtt, offset };
        await new Promise(r => setTimeout(r, 50));
      }
      const m = rtts.reduce((a, b) => a + b, 0) / rtts.length;
      best.jitter = Math.sqrt(rtts.reduce((a, b) => a + (b - m) ** 2, 0) / rtts.length);
      net.offset = best.offset; net.rtt = best.rtt; net.jitter = best.jitter;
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
  // no name is sent: a party is a team label and a role is a part
  ws.onopen = () => { net.send({ t: 'hello', party, role, calib, viewer }); (handlers.open || []).forEach(f => f()); };
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'pong' && pending.has(m.c0)) { pending.get(m.c0)(m.s); pending.delete(m.c0); return; }
    (handlers[m.t] || []).forEach(f => f(m));
    (handlers['*'] || []).forEach(f => f(m));
  };
  ws.onclose = () => (handlers.close || []).forEach(f => f());
  return net;
}
