export default async function initVoice({ root, bridge, getUser, on, config } = {}) {
  if (!root) return;

  const PREFIX = "va_mod_";
  const getVal = (k) => {
    try { return localStorage.getItem(PREFIX + k) || ""; }
    catch { return ""; }
  };
  const setVal = (k, v) => {
    try { localStorage.setItem(PREFIX + k, v); }
    catch {}
  };

  let lang = getVal("lang") || "hi-IN";
  let history = [];
  let recognition = null;
  let listening = false;
  let closed = false;

  root.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:16px;background:#121622;color:#f4f6fb;border:1px solid rgba(255,255,255,.12)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span data-va-status style="font-size:12px;opacity:.85">Ready</span>
        <div style="display:flex;gap:6px">
          <button type="button" data-va-lang="hi-IN" style="padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:12px">hi-IN</button>
          <button type="button" data-va-lang="en-IN" style="padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:12px">en-IN</button>
          <button type="button" data-va-setup style="padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:12px">API Key</button>
        </div>
      </div>

      <div data-va-feed style="min-height:140px;max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;font-size:14px"></div>

      <div style="display:flex;gap:8px;align-items:center">
        <input type="text" data-va-input placeholder="Bolo ya type karo..." style="flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.28);color:inherit">
        <button type="button" data-va-send style="padding:10px 14px;border-radius:10px;border:0;background:#4da3ff;color:#061220;font-weight:700">Send</button>
        <button type="button" data-va-mic style="width:40px;height:40px;border-radius:50%;border:0;background:#8a63ff;color:#fff;font-size:17px">🎤</button>
      </div>
    </div>
  `;

  const statusEl = root.querySelector("[data-va-status]");
  const feedEl = root.querySelector("[data-va-feed]");
  const inputEl = root.querySelector("[data-va-input]");
  const sendBtn = root.querySelector("[data-va-send]");
  const micBtn = root.querySelector("[data-va-mic]");
  const setupBtn = root.querySelector("[data-va-setup]");
  const langBtns = [...root.querySelectorAll("[data-va-lang]")];

  function setStatus(t) {
    if (statusEl) statusEl.textContent = t;
  }

  function addLine(sender, text) {
    if (!feedEl) return;
    const div = document.createElement("div");
    div.style.cssText = "padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.06)";
    const b = document.createElement("strong");
    b.textContent = sender + ": ";
    const s = document.createElement("span");
    s.textContent = text;
    div.append(b, s);
    feedEl.appendChild(div);
    feedEl.scrollTop = feedEl.scrollHeight;
  }

  function speak(text) {
    if (!("speechSynthesis" in window) || closed) return;
    try { speechSynthesis.cancel(); } catch {}
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.onstart = () => setStatus("Speaking...");
    u.onend = u.onerror = () => setStatus("Ready");
    speechSynthesis.speak(u);
  }

  async function tryRequest(url, headers, payload) {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload)
    });
    const rawText = await res.text();
    let data = null;
    try { data = rawText ? JSON.parse(rawText) : null; } catch {}

    if (!res.ok) {
      const apiMsg = data?.error?.message || rawText.slice(0, 140) || `HTTP ${res.status}`;
      return { ok: false, status: res.status, message: apiMsg };
    }

    const reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!reply) {
      return { ok: false, status: res.status, message: "Empty response" };
    }
    return { ok: true, reply };
  }

  async function askGemini(promptText) {
    const apiKey = (getVal("api_key") || config?.apiKey || "").trim();
    const model = (config?.model || getVal("model") || "gemini-3.8-flash").trim();
    if (!apiKey) throw new Error("API Key button se key set karo.");

    const u = typeof getUser === "function" ? getUser() : null;
    const sys = `${u?.username ? `User: ${u.username}. ` : ""}Tum ek helpful voice assistant ho. Short aur clear jawab do.`;

    const payload = {
      systemInstruction: { parts: [{ text: sys }] },
      contents: [...history.slice(-6), { role: "user", parts: [{ text: promptText }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 250 }
    };

    const baseV1Beta = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const baseV1 = `https://generativelanguage.googleapis.com/v1/models/${encodeURIComponent(model)}:generateContent`;

    const attempts = [
      {
        url: baseV1Beta,
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }
      },
      {
        url: `${baseV1Beta}?key=${encodeURIComponent(apiKey)}`,
        headers: { "Content-Type": "application/json" }
      },
      {
        url: baseV1Beta,
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` }
      },
      {
        url: baseV1,
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }
      }
    ];

    let lastFail = null;
    for (const att of attempts) {
      const result = await tryRequest(att.url, att.headers, payload);
      if (result.ok) {
        history.push({ role: "user", parts: [{ text: promptText }] }, { role: "model", parts: [{ text: result.reply }] });
        history = history.slice(-12);
        return result.reply;
      }
      lastFail = result;
      if (result.status !== 401 && result.status !== 403 && result.status !== 404) {
        break;
      }
    }

    throw new Error(`API error (${lastFail?.status || "?"}): ${lastFail?.message || "Unauthorized"}`);
  }

  async function handleText(raw) {
    const text = (raw || "").trim();
    if (!text) return;
    addLine("You", text);
    setStatus("Thinking...");
    try {
      const reply = await askGemini(text);
      addLine("Assistant", reply);
      speak(reply);
    } catch (err) {
      addLine("Error", err?.message || "Failed");
      setStatus("Ready");
    }
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  function toggleMic() {
    if (!SpeechRec) {
      addLine("Error", "SpeechRecognition support nahi hai.");
      return;
    }
    if (listening && recognition) {
      recognition.stop();
      return;
    }
    try { speechSynthesis.cancel(); } catch {}
    recognition = new SpeechRec();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
      listening = true;
      setStatus("Listening...");
    };
    recognition.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || "";
      if (spoken) handleText(spoken);
    };
    recognition.onerror = (e) => {
      addLine("Mic Error", e.error || "Failed");
      setStatus("Ready");
    };
    recognition.onend = () => {
      listening = false;
      if (statusEl?.textContent === "Listening...") setStatus("Ready");
    };
    recognition.start();
  }

  function paintLang() {
    langBtns.forEach(btn => {
      btn.style.borderColor = btn.dataset.vaLang === lang ? "#4da3ff" : "rgba(255,255,255,.2)";
    });
  }

  langBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      lang = btn.dataset.vaLang;
      setVal("lang", lang);
      paintLang();
    });
  });

  setupBtn?.addEventListener("click", () => {
    const nextKey = window.prompt("API Key:", getVal("api_key") || config?.apiKey || "");
    if (nextKey !== null) setVal("api_key", nextKey.trim());
  });

  sendBtn?.addEventListener("click", () => {
    const val = inputEl.value;
    inputEl.value = "";
    handleText(val);
  });

  inputEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      sendBtn.click();
    }
  });

  micBtn?.addEventListener("click", toggleMic);
  paintLang();

  const offLogin = typeof on === "function" ? on("login", (u) => {
    if (u?.username) setStatus(`Ready (${u.username})`);
  }) : () => {};

  const cleanup = () => {
    closed = true;
    try { recognition?.stop(); } catch {}
    try { speechSynthesis?.cancel(); } catch {}
    if (typeof offLogin === "function") offLogin();
  };

  if (bridge?.register) bridge.register("voice", cleanup);
  return cleanup;
}
