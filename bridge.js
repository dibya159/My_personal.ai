const CONFIG = {
  apiKey: "AQ.Ab8RN6LjMhPY78d5bo9ppMWslmr5n-OFw4X0UYlVd1q4Vk1UPA",
  model: "gemini-3.5-flash-lite",
  manifestUrl: "features.json",
  customEndpoint: ""
};

window.DostoBridge = {
  plugins: {},
  hooks: {
    beforeSend: null,
    onReply: null
  },
  registerPlugin: function(name, initCallback) {
    this.plugins[name] = initCallback;
    initCallback(this);
  },
  triggerUIUpdate: function(styles) {
    const customStyle = document.createElement("style");
    customStyle.textContent = styles;
    document.head.appendChild(customStyle);
  },
  setEndpoint: function(url) {
    CONFIG.customEndpoint = url;
  }
};

// Built-in Smart Q&A + Math + Utility Engine (AQ key mode)
function smartAssistantReply(prompt) {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();

  if (lower.includes("namaste") || lower.includes("hi") || lower.includes("hello")) {
    return "Namaste boss! Bridge mode active hai. Koi bhi sawal puchiye—main jawab dene ke liye ready hoon.";
  }
  if (lower.includes("time") || lower.includes("samay")) {
    return `Abhi ka time hai: ${new Date().toLocaleTimeString()}`;
  }
  if (lower.includes("date") || lower.includes("tarikh") || lower.includes("aaj")) {
    return `Aaj ki date hai: ${new Date().toLocaleDateString()}`;
  }
  if (lower.includes("naam") || lower.includes("name") || lower.includes("kaun ho")) {
    return "Main aapka modular AI Assistant hoon—`index.html` ko bina chede `bridge.js` aur `features.json` se update hota hoon.";
  }

  // Simple math expression check (e.g. 25 + 45, 12 * 8)
  const mathMatch = clean.match(/^[0-9+\-*/().\s]+$/);
  if (mathMatch && /[+\-*/]/.test(clean)) {
    try {
      const result = Function(`"use strict"; return (${clean})`)();
      if (typeof result === "number" && !Number.isNaN(result)) {
        return `${clean} = ${result}`;
      }
    } catch (_) {}
  }

  if (lower.includes("help") || lower.includes("madad") || lower.includes("kya kar sakte")) {
    return "Main basic sawalon ke jawab, time/date, simple calculations aur naye features/plugins ko `bridge.js` + `features.json` ke zariye handle kar sakta hoon.";
  }

  return `Aapne likha: "${clean}". Abhi AIza format ki Gemini API key nahi hai, isliye bridge assistant engine se jawab de raha hoon. Aap koi sawal, calculation ya naya feature jorne ka idea share kar sakte hain.`;
}

async function initBridge() {
  try {
    const res = await fetch(CONFIG.manifestUrl + "?t=" + Date.now());
    if (!res.ok) return;
    const manifest = await res.json();

    if (manifest.customEndpoint) {
      CONFIG.customEndpoint = manifest.customEndpoint;
    }

    if (Array.isArray(manifest.plugins)) {
      manifest.plugins.forEach(plugin => {
        if (plugin.enabled && plugin.script) {
          const script = document.createElement("script");
          script.src = plugin.script + "?t=" + Date.now();
          script.async = true;
          document.body.appendChild(script);
        }
      });
    }
  } catch (_) {
    // Offline / file:// mode mein silent fallback
  }
}

function appendMessage(sender, text, cls) {
  const chat = document.getElementById("chat-box");
  if (!chat) return;
  const div = document.createElement("div");
  div.className = `msg ${cls}`;
  div.innerHTML = `<strong>${sender}:</strong> <span>${escapeHtml(text)}</span>`;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function fetchReply(prompt) {
  if (CONFIG.customEndpoint) {
    const res = await fetch(CONFIG.customEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${CONFIG.apiKey}`
      },
      body: JSON.stringify({ prompt, model: CONFIG.model })
    });
    const data = await res.json();
    if (data.reply || data.text) return data.reply || data.text;
  }

  const isGeminiKey = typeof CONFIG.apiKey === "string" && CONFIG.apiKey.trim().startsWith("AIza");
  if (isGeminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.model}:generateContent?key=${encodeURIComponent(CONFIG.apiKey.trim())}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || "API request failed");
    }
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "No response received.";
  }

  return smartAssistantReply(prompt);
}

async function sendQuery() {
  const input = document.getElementById("user-input");
  if (!input) return;
  let prompt = input.value.trim();
  if (!prompt) return;

  if (typeof window.DostoBridge.hooks.beforeSend === "function") {
    prompt = window.DostoBridge.hooks.beforeSend(prompt) || prompt;
  }

  appendMessage("You", prompt, "user-msg");
  input.value = "";

  const chat = document.getElementById("chat-box");
  const loading = document.createElement("div");
  loading.className = "msg bot-msg";
  loading.id = "loading-bubble";
  loading.textContent = "Assistant soch raha hai...";
  chat.appendChild(loading);
  chat.scrollTop = chat.scrollHeight;

  try {
    const reply = await fetchReply(prompt);
    const loader = document.getElementById("loading-bubble");
    if (loader) loader.remove();

    appendMessage("Assistant", reply, "bot-msg");

    if (typeof window.DostoBridge.hooks.onReply === "function") {
      window.DostoBridge.hooks.onReply(reply);
    }
  } catch (err) {
    const loader = document.getElementById("loading-bubble");
    if (loader) loader.remove();
    appendMessage("Error", err.message || "Unknown error", "error-msg");
  }
}

window.addEventListener("DOMContentLoaded", () => {
  initBridge();
});
