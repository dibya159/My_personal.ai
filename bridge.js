// Bridge System Configuration
const CONFIG = {
  apiKey: "AQ.Ab8RN6LjMhPY78d5bo9ppMWslmr5n-OFw4X0UYlVd1q4Vk1UPA",
  model: "gemini-3.5-flash-lite",
  manifestUrl: "features.json"
};

// Global Bridge Registry
window.DostoBridge = {
  plugins: {},
  registerPlugin: function(name, initCallback) {
    this.plugins[name] = initCallback;
    initCallback(this);
  },
  triggerUIUpdate: function(styles) {
    const customStyle = document.createElement("style");
    customStyle.textContent = styles;
    document.head.appendChild(customStyle);
  }
};

// 1. Initialize and Load Manifest Features Dynamically
async function initBridge() {
  try {
    const res = await fetch(CONFIG.manifestUrl);
    if (!res.ok) return;
    const manifest = await res.json();

    // Load active feature scripts without touching HTML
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
    console.warn("Bridge: Manifest file not loaded yet or running on file:// protocol.", err);
  }
}

// 2. Chat Message Appender
function appendMessage(sender, text, cls) {
  const chat = document.getElementById("chat-box");
  const div = document.createElement("div");
  div.className = `msg ${cls}`;
  div.innerHTML = `<strong>${sender}:</strong> <span>${text}</span>`;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

// 3. Gemini API Caller (gemini-3.5-flash-lite updated)
async function sendQuery() {
  const input = document.getElementById("user-input");
  const prompt = input.value.trim();
  if (!prompt) return;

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
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.model}:generateContent?key=${encodeURIComponent(CONFIG.apiKey)}`;
    
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });

    const data = await response.json();
    const loaderElem = document.getElementById("loading-bubble");
    if (loaderElem) loaderElem.remove();

    if (!response.ok) {
      appendMessage("Error", data.error?.message || "Request fail ho gayi.", "error-msg");
      return;
    }

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "Koi response nahi mila.";
    appendMessage("Assistant", reply, "bot-msg");

  } catch (err) {
    const loaderElem = document.getElementById("loading-bubble");
    if (loaderElem) loaderElem.remove();
    appendMessage("Error", err.message, "error-msg");
  }
}

// Global UI Hook Trigger on Load
window.addEventListener("DOMContentLoaded", () => {
  initBridge();
});
