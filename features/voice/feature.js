/**
 * Voice Assistant Module (Mobile-Optimized Clean UI)
 * Dynamic Plug-in for bridge.js
 */

export default function initVoiceFeature(container, config = {}) {
  // Safe container resolver (handles DOM element, CSS selector string, ID string, or fallback)
  if (typeof container === 'string') {
    const trimmed = container.trim();
    container =
      document.querySelector(trimmed) ||
      document.getElementById(trimmed.replace(/^#/, '')) ||
      null;
  }

  if (!container || typeof container.querySelector !== 'function') {
    container =
      document.getElementById('featureHost') ||
      document.querySelector('#featureHost') ||
      document.body;
  }

  const STORAGE_KEY = 'va_mod_api_key_v6';
  const defaultModel = config.model || 'gemini-3.5-flash-lite';

  let currentLang = 'hi-IN';
  let isListening = false;
  let isSpeaking = false;
  let chatHistory = [];

  // 1. Mobile-First Modern Styles Injection
  const styleId = 'va-modern-styles';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      :root {
        --va-bg: #0f172a;
        --va-card: rgba(30, 41, 59, 0.75);
        --va-border: rgba(255, 255, 255, 0.09);
        --va-accent: #38bdf8;
        --va-text: #f8fafc;
        --va-muted: #94a3b8;
        --va-user-bubble: #2563eb;
        --va-bot-bubble: rgba(51, 65, 85, 0.88);
      }

      * { box-sizing: border-box; }

      .va-wrapper {
        display: flex;
        flex-direction: column;
        height: 100dvh;
        max-width: 480px;
        margin: 0 auto;
        background: var(--va-bg);
        color: var(--va-text);
        font-family: system-ui, -apple-system, sans-serif;
        position: relative;
        overflow: hidden;
      }

      .va-header {
        padding: 12px 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: var(--va-card);
        backdrop-filter: blur(12px);
        border-bottom: 1px solid var(--va-border);
        z-index: 10;
      }

      .va-header-info {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .va-status-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #10b981;
        box-shadow: 0 0 8px #10b981;
        transition: all 0.3s ease;
      }

      .va-title {
        font-size: 0.95rem;
        font-weight: 700;
        letter-spacing: 0.3px;
      }

      .va-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .va-chip-btn {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid var(--va-border);
        color: var(--va-text);
        padding: 6px 10px;
        border-radius: 20px;
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
        outline: none;
      }

      .va-chip-btn:active {
        background: rgba(255, 255, 255, 0.15);
      }

      .va-chat-feed {
        flex: 1;
        overflow-y: auto;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        scroll-behavior: smooth;
      }

      .va-msg {
        max-width: 82%;
        padding: 10px 14px;
        border-radius: 16px;
        font-size: 0.9rem;
        line-height: 1.45;
        word-break: break-word;
        animation: fadeIn 0.2s ease-out;
      }

      @keyframes fadeIn {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }

      .va-msg.user {
        align-self: flex-end;
        background: var(--va-user-bubble);
        color: #fff;
        border-bottom-right-radius: 4px;
      }

      .va-msg.bot {
        align-self: flex-start;
        background: var(--va-bot-bubble);
        border: 1px solid var(--va-border);
        border-bottom-left-radius: 4px;
      }

      .va-status-pill {
        align-self: center;
        font-size: 0.75rem;
        padding: 4px 12px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.05);
        color: var(--va-muted);
        border: 1px solid var(--va-border);
        transition: all 0.25s ease;
      }

      .va-bottom-bar {
        padding: 12px 14px;
        background: var(--va-card);
        backdrop-filter: blur(16px);
        border-top: 1px solid var(--va-border);
        display: flex;
        align-items: center;
        gap: 8px;
        z-index: 10;
      }

      .va-input-box {
        flex: 1;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid var(--va-border);
        border-radius: 24px;
        padding: 10px 16px;
        color: #fff;
        font-size: 0.95rem;
        outline: none;
        transition: border-color 0.2s ease;
      }

      .va-input-box:focus {
        border-color: var(--va-accent);
      }

      .va-icon-btn {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.15rem;
        cursor: pointer;
        transition: transform 0.15s ease, background 0.2s ease;
        flex-shrink: 0;
      }

      .va-icon-btn:active {
        transform: scale(0.92);
      }

      .va-mic-btn {
        background: #1e293b;
        color: #fff;
        border: 1px solid var(--va-border);
      }

      .va-mic-btn.active {
        background: #ef4444;
        box-shadow: 0 0 16px rgba(239, 68, 68, 0.5);
        animation: pulse 1.2s infinite;
      }

      @keyframes pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.08); }
      }

      .va-send-btn {
        background: var(--va-accent);
        color: #0f172a;
      }

      .va-modal {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.72);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        z-index: 99;
      }

      .va-modal-card {
        width: 100%;
        max-width: 360px;
        background: #1e293b;
        border: 1px solid var(--va-border);
        border-radius: 20px;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
    `;
    document.head.appendChild(style);
  }

  // 2. DOM Structure
  container.innerHTML = `
    <div class="va-wrapper">
      <div class="va-header">
        <div class="va-header-info">
          <div class="va-status-dot" id="vaStatusDot"></div>
          <span class="va-title">Voice Core</span>
        </div>
        <div class="va-actions">
          <button class="va-chip-btn" id="vaLangToggle">${currentLang === 'hi-IN' ? 'HI' : 'EN'}</button>
          <button class="va-chip-btn" id="vaKeyBtn">🔑 Key</button>
        </div>
      </div>

      <div class="va-chat-feed" id="vaChatFeed">
        <div class="va-status-pill" id="vaStatusPill">Ready</div>
        <div class="va-msg bot">Hello! Kaise madad kar sakta hoon?</div>
      </div>

      <div class="va-bottom-bar">
        <button class="va-icon-btn va-mic-btn" id="vaMicBtn" title="Speak">🎙️</button>
        <input type="text" class="va-input-box" id="vaInput" placeholder="Type or tap mic..." autocomplete="off" />
        <button class="va-icon-btn va-send-btn" id="vaSendBtn" title="Send">➤</button>
      </div>

      <div class="va-modal" id="vaKeyModal" style="display: none;">
        <div class="va-modal-card">
          <h3 style="margin: 0; font-size: 1rem;">Set Gemini API Key</h3>
          <p style="margin: 0; font-size: 0.8rem; color: var(--va-muted);">Google AI Studio se li gayi AIza... wali key paste karein.</p>
          <input type="password" id="vaKeyInput" class="va-input-box" placeholder="AIzaSy..." style="border-radius: 12px; width: 100%;" />
          <div style="display: flex; justify-content: flex-end; gap: 8px;">
            <button class="va-chip-btn" id="vaCloseModal">Cancel</button>
            <button class="va-chip-btn" id="vaSaveKey" style="background: var(--va-accent); color: #000;">Save</button>
          </div>
        </div>
      </div>
    </div>
  `;

  // 3. UI References
  const feed = container.querySelector('#vaChatFeed');
  const input = container.querySelector('#vaInput');
  const sendBtn = container.querySelector('#vaSendBtn');
  const micBtn = container.querySelector('#vaMicBtn');
  const langBtn = container.querySelector('#vaLangToggle');
  const keyBtn = container.querySelector('#vaKeyBtn');
  const statusPill = container.querySelector('#vaStatusPill');
  const statusDot = container.querySelector('#vaStatusDot');
  const keyModal = container.querySelector('#vaKeyModal');
  const keyInput = container.querySelector('#vaKeyInput');
  const saveKeyBtn = container.querySelector('#vaSaveKey');
  const closeModalBtn = container.querySelector('#vaCloseModal');

  let apiKey = localStorage.getItem(STORAGE_KEY) || config.apiKey || '';

  const updateStatus = (text, dotColor = '#10b981') => {
    statusPill.textContent = text;
    statusDot.style.background = dotColor;
    statusDot.style.boxShadow = `0 0 8px ${dotColor}`;
  };

  const addMessage = (role, text) => {
    const bubble = document.createElement('div');
    bubble.className = `va-msg ${role}`;
    bubble.textContent = text;
    feed.appendChild(bubble);
    feed.scrollTop = feed.scrollHeight;
  };

  // 4. Gemini API Logic
  async function askGemini(userText) {
    if (!apiKey) {
      addMessage('bot', 'API Key set nahi hai! Upar 🔑 button daba kar apni AIza... key paste karo.');
      keyModal.style.display = 'flex';
      return;
    }

    updateStatus('Thinking...', '#38bdf8');
    chatHistory.push({ role: 'user', parts: [{ text: userText }] });

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${defaultModel}:generateContent?key=${apiKey}`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: chatHistory,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 500
          }
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || `HTTP ${response.status}`);
      }

      const botText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
      chatHistory.push({ role: 'model', parts: [{ text: botText }] });
      addMessage('bot', botText);
      speakText(botText);
    } catch (err) {
      console.error(err);
      addMessage('bot', `Error: ${err.message}`);
      updateStatus('Error', '#ef4444');
    } finally {
      if (!isSpeaking) updateStatus('Ready', '#10b981');
    }
  }

  // 5. Speech Synthesis & Recognition
  function speakText(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const clean = text.replace(/[*_#`~]/g, '');
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = currentLang;

    utterance.onstart = () => {
      isSpeaking = true;
      updateStatus('Speaking...', '#a855f7');
    };
    utterance.onend = () => {
      isSpeaking = false;
      updateStatus('Ready', '#10b981');
    };
    utterance.onerror = () => {
      isSpeaking = false;
      updateStatus('Ready', '#10b981');
    };

    window.speechSynthesis.speak(utterance);
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;

  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = currentLang;

    recognition.onstart = () => {
      isListening = true;
      micBtn.classList.add('active');
      updateStatus('Listening...', '#ef4444');
    };

    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      if (transcript.trim()) {
        addMessage('user', transcript);
        askGemini(transcript);
      }
    };

    recognition.onerror = () => {
      isListening = false;
      micBtn.classList.remove('active');
      updateStatus('Ready', '#10b981');
    };

    recognition.onend = () => {
      isListening = false;
      micBtn.classList.remove('active');
      if (!isSpeaking) updateStatus('Ready', '#10b981');
    };
  }

  // 6. Event Handlers
  sendBtn.addEventListener('click', () => {
    const txt = input.value.trim();
    if (!txt) return;
    input.value = '';
    addMessage('user', txt);
    askGemini(txt);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendBtn.click();
  });

  micBtn.addEventListener('click', () => {
    if (!recognition) {
      alert('Is browser mein voice recognition supported nahi hai. Chrome ya mobile browser use karein.');
      return;
    }
    if (isListening) {
      recognition.stop();
    } else {
      if (isSpeaking) window.speechSynthesis.cancel();
      recognition.lang = currentLang;
      recognition.start();
    }
  });

  langBtn.addEventListener('click', () => {
    currentLang = currentLang === 'hi-IN' ? 'en-IN' : 'hi-IN';
    langBtn.textContent = currentLang === 'hi-IN' ? 'HI' : 'EN';
    if (recognition) recognition.lang = currentLang;
  });

  keyBtn.addEventListener('click', () => {
    keyInput.value = apiKey;
    keyModal.style.display = 'flex';
  });

  closeModalBtn.addEventListener('click', () => {
    keyModal.style.display = 'none';
  });

  saveKeyBtn.addEventListener('click', () => {
    const val = keyInput.value.trim();
    if (val) {
      apiKey = val;
      localStorage.setItem(STORAGE_KEY, val);
      keyModal.style.display = 'none';
      updateStatus('Key Saved', '#10b981');
      setTimeout(() => updateStatus('Ready', '#10b981'), 1500);
    }
  });
}
