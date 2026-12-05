const CONFIG = {
  apiKey: "AQ.Ab8RN6LjMhPY78d5bo9ppMWslmr5n-OFw4X0UYlVd1q4Vk1UPA",
  model: "gemini-3.5-flash-lite",
  manifestUrl: "features.json",
  customEndpoint: "" // Future mein koi custom API URL yahan ya plugin se set kar sakte hain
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

// Local smart assistant fallback jab AIza key available na ho
function localAssistantEngine(prompt) {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();

  if (lower.includes("namaste") || lower.includes("hi") || lower.includes("hello")) {
    return "Namaste boss! Main abhi local mode mein active hoon. Koi bhi sawal puchiye ya naya feature/plugin jodiye.";
  }
  if (lower.includes("time") || lower.includes("samay")) {
    return `Abhi ka time hai: ${new Date().toLocaleTimeString()}`;
  }
  if (lower.includes("date") || lower.includes("tarikh")) {
    return `Aaj ki date hai: ${new Date().toLocaleDateString()}`;
  }
  if (lower.includes("help") || lower.includes("madad")) {
    return "Main sawalon ke jawab, notes/ideas, aur modular bridge updates ke saath kaam kar sakta hoon. Apna sawal likhiye.";
  }
  if (lower.endsWith("?")) {
    return `Aapne pucha: "${clean}" — Abhi AIza key active nahi hai, isliye offline/bridge engine se jawab de raha hoon. Agar aap iske liye koi custom logic ya API endpoint jorna chahte hain toh bridge.js ke zariye easily add ho jayega.`;
  }

  return `Note mil gaya: "${clean}". (Mode: Bridge Local Fallback — bina index.html badle features.json aur bridge.js se aur smart features jode ja sakte hain.)`;
}

async function initBridge() {
  try {
    const res = await fetch(CONFIG.manifestUrl);
    if (!res.ok) return;
    const manifest = await res.json();

    if (manifest.customEndpoint) {
      CONFIG.customEndpoint = manifest.customEndpoint;
    }

    if (Array.isArray(manifest.plugins)) {
      manifest.plugins.forEach(plugin => {
        if (plugin.enabled && plugin.script) {
          const script = document.createElement("script");
          script.src = plugin.script;
          script.async = true;
          document.body.appendChild(script);
        }
      });
    }
  } catch (err) {
    console.warn("Bridge: Manifest load nahi hua (agar file:// par khola hai toh local server/host use karein).", err);
  }
}

function appendMessage(sender, text, cls) {
  const chat = document.getElementById("chat-box");
  const div = document.createElement("div");
  div.className = `msg ${cls}`;
  div.innerHTML = `<strong>${sender}:</strong> <span>${text}</span>`;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

async function getAssistantReply(prompt) {
  // 1. Agar custom endpoint set hai toh pehle wahan bhejein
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

  // 2. Agar standard AIza key hai toh Gemini API call karein
  if (CONFIG.apiKey && CONFIG.apiKey.startsWith("AIza")) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.model}:generateContent?key=${encodeURIComponent(CONFIG.apiKey)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || "API request fail ho gayi.");
    }
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "Koi response nahi mila.";
  }

  // 3. Warna AQ key / non-AIza key ke saath local smart engine chalayein
  return localAssistantEngine(prompt);
}

async function sendQuery() {
  const input = document.getElementById("user-input");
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
  loading.innerText = "Assistant soch raha hai...";
  chat.appendChild(loading);
  chat.scrollTop = chat.scrollHeight;

  try {
    const reply = await getAssistantReply(prompt);
    const loaderElem = document.getElementById("loading-bubble");
    if (loaderElem) loaderElem.remove();

    appendMessage("Assistant", reply, "bot-msg");

    if (typeof window.DostoBridge.hooks.onReply === "function") {
      window.DostoBridge.hooks.onReply(reply);
    }
  } catch (err) {
    const loaderElem = document.getElementById("loading-bubble");
    if (loaderElem) loaderElem.remove();
    appendMessage("Error", err.message, "error-msg");
  }
}

window.addEventListener("DOMContentLoaded", () => {
  initBridge();
});
