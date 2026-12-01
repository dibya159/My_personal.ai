const BRIDGE_CONFIG = {
  apiKey: "AQ.Ab8RN6Luq_-f7FLSivQoHSK_6kB6kPQAa1_OHRFKz0keM_jlrg",
  model: "gemini-2.5-flash"
};

async function loadJSON(path) {
  const res = await fetch(`${path}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load ${path} (${res.status})`);
  return res.json();
}

export async function startBridge({ hostSelector = "#featureHost", getUser = null, on = null, config = {} } = {}) {
  const host = document.querySelector(hostSelector);
  if (!host) return;

  const cleanups = [];
  const bridge = {
    register(id, fn) {
      if (typeof fn === "function") cleanups.push(() => fn(id));
    }
  };

  try {
    const data = await loadJSON("./features.json");
    const list = Array.isArray(data) ? data : (data.features || []);

    for (const item of list) {
      if (!item || item.enabled === false || !item.module) continue;
      const mod = await import(item.module);
      if (typeof mod.default === "function") {
        const cleanup = await mod.default({
          root: host,
          bridge,
          getUser,
          on,
          config: { ...BRIDGE_CONFIG, ...config, ...(item.config || {}) }
        });
        if (typeof cleanup === "function") cleanups.push(cleanup);
      }
    }
  } catch (err) {
    host.innerHTML = `<div style="padding:12px;border:1px solid #f55;border-radius:10px;color:#faa">Bridge error: ${err?.message || err}</div>`;
  }

  return () => {
    while (cleanups.length) {
      try { cleanups.pop()(); } catch {}
    }
  };
}
