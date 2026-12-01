export default async function initVoiceAssistant({ root, bridge, getUser, on, config } = {}) {
  if (!root) return;

  const PREFIX = 'va_bridge_';
  const getVal = (k) => {
    try { return localStorage.getItem(PREFIX + k) || ''; }
    catch { return ''; }
  };
  const setVal = (k, v) => {
    try { localStorage.setItem(PREFIX + k, v); }
    catch {}
  };

  let lang = getVal('lang') || 'hi-IN';
  let history = [];
  let recognition = null;
  let listening = false;
  let closed = false;

  root.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:14px;background:rgba(255,255,255,.04)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span data-va-status style="font-size:12px;opacity:.85">Ready</span>
        <div style="display:flex;gap:6px">
          <button type="button" data-va-lang="hi-IN" style="padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:12px">hi-IN</button>
          <button type="button" data-va-lang="en-IN" style="padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:12px">en-IN</button>
          <button type="button" data-va-setup style="padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:12px">Setup</button>
        </div>
      </div>
      <div data-va-feed style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;font-size:14px"></div>
      <div style="display:flex;gap:8px;align-items:center">
        <input type="text" data-va-input placeholder="Bolo ya type karo..." style="flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.25);color:inherit">
        <button type="button" data-va-send style="padding:10px 14px;border-radius:10px;border:0;background:#4da3ff;color:#05101c;font-weight:600">Send</button>
        <button type="button" data-va-mic style="width:40px;height:40px;border-radius:50%;border:0;background:#9b6bff;color:#fff;font-size:17px">🎤</button>
      </div>
    </div>
  `;

  const statusEl = root.querySelector('[data-va-status]');
  const feedEl = root.querySelector('[data-va-feed]');
  const inputEl = root.querySelector('[data-va-input]');
  const sendBtn = root.querySelector('[data-va-send]');
  const micBtn = root.querySelector('[data-va-mic]');
  const setupBtn = root.querySelector('[data-va-setup]');
  const langBtns = [...root.querySelectorAll('[data-va-lang]')];

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function addLine(label, text, waLink = '') {
    if (!feedEl) return;
    const row = document.createElement('div');
    row.style.cssText = 'padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.05)';
    const strong = document.createElement('strong');
    strong.textContent = label + ': ';
    const span = document.createElement('span');
    span.textContent = text;
    row.append(strong, span);

    if (waLink) {
      const a = document.createElement('a');
      a.href = waLink;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'WhatsApp open karo';
      a.style.cssText = 'display:inline-block;margin-top:6px;padding:5px 10px;border-radius:8px;background:#25d366;color:#04210f;font-weight:600;text-decoration:none;font-size:12px';
      row.append(document.createElement('br'), a);
    }

    feedEl.appendChild(row);
    feedEl.scrollTop = feedEl.scrollHeight;
  }

  function speak(text) {
    if (!('speechSynthesis' in window) || closed) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.onstart = () => setStatus('Speaking...');
    u.onend = u.onerror = () => setStatus('Ready');
    speechSynthesis.speak(u);
  }

  function matchWhatsApp(text) {
    const m = text.match(/(.+?)\s+ko\s+(?:whatsapp\s+|msg\s+|message\s+)(?:karo|kar do|bhejo|bhej do|send karo)\s*(?:ki|ke|that)?\s*(.+)/iu);
    if (!m) return null;
    const name = m[1].trim();
    const msg = m[2].trim();
    let num = '';
    for (const line of getVal('contacts').split('\n')) {
      const [n, p] = line.split('=').map(s => s && s.trim());
      if (n && p && n.toLowerCase() === name.toLowerCase()) {
        num = p.replace(/\D/g, '');
        break;
      }
    }
    return {
      reply: `${name} ke liye message ready hai: "${msg}"`,
      url: `https://wa.me/${num}?text=${encodeURIComponent(msg)}`
    };
  }

  async function askGemini(promptText) {
    const apiKey = (config?.apiKey || getVal('api_key') || '').trim();
    const model = (config?.model || getVal('model') || 'gemini-2.5-flash').trim();
    const proxy = (config?.proxyUrl || getVal('proxy_url') || '').trim();

    if (!apiKey && !proxy) {
      throw new Error('Bridge config ya Setup se Gemini API key set karo.');
    }

    const user = typeof getUser === 'function' ? getUser() : null;
    const sysText = `${user?.username ? `User: ${user.username}. ` : ''}Tum ek concise, helpful voice assistant ho. Chhote aur natural jawab do.`;
    const body = {
      systemInstruction: { parts: [{ text: sysText }] },
      contents: [...history.slice(-6), { role: 'user', parts: [{ text: promptText }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 250 }
    };

    const endpoint = proxy || `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: proxy
        ? { 'Content-Type': 'application/json' }
        : { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(proxy ? { body } : body)
    });

    if (!res.ok) throw new Error(`API error (${res.status})`);
    const data = await res.json();
    const reply = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!reply) throw new Error('Empty response');

    history.push({ role: 'user', parts: [{ text: promptText }] }, { role: 'model', parts: [{ text: reply }] });
    history = history.slice(-12);
    return reply;
  }

  async function handleText(raw) {
    const text = (raw || '').trim();
    if (!text) return;
    addLine('You', text);

    const wa = matchWhatsApp(text);
    if (wa) {
      addLine('Assistant', wa.reply, wa.url);
      speak(wa.reply);
      return;
    }

    setStatus('Thinking...');
    try {
      const reply = await askGemini(text);
      addLine('Assistant', reply);
      speak(reply);
    } catch (err) {
      addLine('Error', err?.message || 'Request failed');
      setStatus('Ready');
    }
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  function toggleMic() {
    if (!SpeechRec) {
      addLine('Error', 'Is browser mein SpeechRecognition available nahi hai.');
      return;
    }
    if (listening && recognition) {
      recognition.stop();
      return;
    }
    speechSynthesis.cancel();
    recognition = new SpeechRec();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
      listening = true;
      setStatus('Listening...');
    };
    recognition.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken) handleText(spoken);
    };
    recognition.onerror = (e) => {
      addLine('Mic Error', e.error || 'Voice input failed');
      setStatus('Ready');
    };
    recognition.onend = () => {
      listening = false;
      if (statusEl?.textContent === 'Listening...') setStatus('Ready');
    };
    recognition.start();
  }

  function paintLang() {
    langBtns.forEach(btn => {
      btn.style.borderColor = btn.dataset.vaLang === lang ? '#4da3ff' : 'rgba(255,255,255,.2)';
    });
  }

  langBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      lang = btn.dataset.vaLang;
      setVal('lang', lang);
      paintLang();
    });
  });

  setupBtn?.addEventListener('click', () => {
    const nextKey = window.prompt('Gemini API Key:', getVal('api_key'));
    if (nextKey !== null) setVal('api_key', nextKey.trim());

    const nextContacts = window.prompt('Contacts (Naam=91number, comma separated):', getVal('contacts'));
    if (nextContacts !== null) setVal('contacts', nextContacts.replace(/,/g, '\n'));
  });

  sendBtn?.addEventListener('click', () => {
    const val = inputEl.value;
    inputEl.value = '';
    handleText(val);
  });

  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendBtn.click();
    }
  });

  micBtn?.addEventListener('click', toggleMic);
  paintLang();

  const offLogin = typeof on === 'function' ? on('login', (u) => {
    if (u?.username) setStatus(`Ready (${u.username})`);
  }) : () => {};

  const cleanup = () => {
    closed = true;
    try { recognition?.stop(); } catch {}
    try { speechSynthesis?.cancel(); } catch {}
    if (typeof offLogin === 'function') offLogin();
  };

  if (bridge?.register) bridge.register('voice-assistant', cleanup);
  return cleanup;
}
