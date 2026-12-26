const state = { products: [], category: "Todos", cart: readCart(), sound: false, audioContext: null };
const grid = document.querySelector("#product-grid");
const cartCount = document.querySelector("#cart-count");
const cartOverlay = document.querySelector("#cart-overlay");
const checkoutOverlay = document.querySelector("#checkout-overlay");
const euroAO = new Intl.NumberFormat("pt-AO");
const formatMoney = (value) => value > 0 ? `${euroAO.format(value)} Kz` : "Sob consulta";
document.querySelector("#footer-year").textContent = String(new Date().getFullYear());

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
}

function readCart() {
  try {
    const stored = JSON.parse(localStorage.getItem("vuatazaya-cart") || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item && typeof item.id === "string" && Number.isInteger(item.quantity) && item.quantity > 0) : [];
  } catch (error) {
    console.warn("Não foi possível ler o carrinho guardado.", error);
    return [];
  }
}

function saveCart() {
  localStorage.setItem("vuatazaya-cart", JSON.stringify(state.cart));
  cartCount.textContent = String(state.cart.reduce((sum, item) => sum + item.quantity, 0));
}

function renderProducts() {
  const products = state.category === "Todos" ? state.products : state.products.filter((product) => product.category === state.category);
  if (!products.length) {
    grid.innerHTML = '<p class="loading">Não foi possível carregar a coleção. Atualize a página para tentar novamente.</p>';
    return;
  }
  grid.innerHTML = products.map((product) => `
    <article class="product-card">
      <div class="product-image-wrap"><img class="product-image" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy"><span class="product-tag">${escapeHtml(product.tag)}</span><button class="quick-add" data-add="${escapeHtml(product.id)}" aria-label="Adicionar ${escapeHtml(product.name)} ao carrinho">+</button></div>
      <div class="product-meta"><span class="product-name">${escapeHtml(product.name)}</span><span class="product-price">${formatMoney(product.price)}</span></div>
      <p class="product-description">${escapeHtml(product.description)}</p>
    </article>`).join("");
}

async function loadProducts() {
  try {
    const response = await fetch("/api/products");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.products)) throw new Error("Resposta do catálogo inválida.");
    state.products = data.products;
    renderProducts();
    renderCart();
  } catch (error) {
    console.error("Falha ao carregar a coleção.", error);
    grid.innerHTML = '<p class="loading">A coleção não está disponível agora. Atualize a página para tentar novamente.</p>';
  }
}

function addToCart(id) {
  const product = state.products.find((item) => item.id === id);
  if (!product) return;
  const existing = state.cart.find((item) => item.id === id);
  const size = product.sizes[0];
  if (existing && existing.size === size) existing.quantity = Math.min(existing.quantity + 1, 10);
  else state.cart.push({ id, size, quantity: 1 });
  saveCart();
  renderCart();
  playChime();
  cartOverlay.hidden = false;
}

function renderCart() {
  const list = document.querySelector("#cart-items");
  const summary = document.querySelector("#cart-summary");
  const items = state.cart.map((item, index) => ({ ...item, index, product: state.products.find((product) => product.id === item.id) })).filter((item) => item.product);
  list.innerHTML = items.length ? items.map(({ product, size, quantity, index }) => `
    <article class="cart-item"><img src="${escapeHtml(product.image)}" alt=""><div><strong>${escapeHtml(product.name)}</strong><small>${formatMoney(product.price)}</small><label class="sr-only" for="size-${index}">Tamanho de ${escapeHtml(product.name)}</label><select id="size-${index}" data-size="${index}">${product.sizes.map((option) => `<option value="${escapeHtml(option)}" ${option === size ? "selected" : ""}>Tamanho: ${escapeHtml(option)}</option>`).join("")}</select><div class="cart-controls"><button data-quantity="${index}" data-delta="-1" aria-label="Diminuir quantidade">−</button><span>${quantity}</span><button data-quantity="${index}" data-delta="1" aria-label="Aumentar quantidade">+</button><button class="remove-item" data-remove="${index}">Remover</button></div></div><strong>${formatMoney(product.price * quantity)}</strong></article>`).join("") : '<p class="loading">Ainda não escolheu nenhuma peça.</p>';
  const total = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  summary.innerHTML = `<span>Subtotal</span><strong>${formatMoney(total)}</strong>`;
  document.querySelector("#checkout-trigger").disabled = items.length === 0;
  saveCart();
}

grid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (button) addToCart(button.dataset.add);
});

document.querySelectorAll(".category-tab").forEach((tab) => tab.addEventListener("click", () => {
  document.querySelector(".category-tab.active")?.classList.remove("active");
  tab.classList.add("active");
  state.category = tab.dataset.category;
  renderProducts();
}));

document.querySelector("#cart-items").addEventListener("change", (event) => {
  if (event.target.matches("[data-size]")) {
    state.cart[Number(event.target.dataset.size)].size = event.target.value;
    renderCart();
  }
});
document.querySelector("#cart-items").addEventListener("click", (event) => {
  const quantity = event.target.closest("[data-quantity]");
  const remove = event.target.closest("[data-remove]");
  if (quantity) {
    const index = Number(quantity.dataset.quantity);
    state.cart[index].quantity = Math.min(10, state.cart[index].quantity + Number(quantity.dataset.delta));
    if (state.cart[index].quantity < 1) state.cart.splice(index, 1);
  }
  if (remove) state.cart.splice(Number(remove.dataset.remove), 1);
  if (quantity || remove) renderCart();
});

document.querySelector("#open-cart").addEventListener("click", () => { cartOverlay.hidden = false; });
document.querySelector("[data-close-cart]").addEventListener("click", () => { cartOverlay.hidden = true; });
cartOverlay.addEventListener("click", (event) => { if (event.target === cartOverlay) cartOverlay.hidden = true; });
document.querySelector("#checkout-trigger").addEventListener("click", () => {
  if (state.cart.length) {
    cartOverlay.hidden = true;
    checkoutOverlay.hidden = false;
  }
});
document.querySelector("[data-close-checkout]").addEventListener("click", () => { checkoutOverlay.hidden = true; });
checkoutOverlay.addEventListener("click", (event) => { if (event.target === checkoutOverlay) checkoutOverlay.hidden = true; });

document.querySelector("#checkout-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.querySelector("#checkout-message");
  const button = form.querySelector('button[type="submit"]');
  const fields = Object.fromEntries(new FormData(form));
  button.disabled = true;
  message.textContent = "A registar a sua encomenda…";
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, items: state.cart })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível registar a encomenda.");
    message.textContent = `${result.message} Referência: ${result.reference} · Total: ${result.total}`;
    state.cart = [];
    saveCart();
    renderCart();
    form.reset();
    playChime();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

const chatWidget = document.querySelector("#chat-widget");
function openChat() {
  chatWidget.hidden = false;
  document.querySelector("#chat-fab").hidden = true;
  document.querySelector("#chat-input").focus();
}
function closeChat() {
  chatWidget.hidden = true;
  document.querySelector("#chat-fab").hidden = false;
}
document.querySelector("#chat-fab").addEventListener("click", openChat);
document.querySelector("#open-chat").addEventListener("click", openChat);
document.querySelector("#close-chat").addEventListener("click", closeChat);

function appendMessage(text, sender) {
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${sender}`;
  bubble.textContent = text;
  document.querySelector("#chat-messages").append(bubble);
  bubble.scrollIntoView({ block: "nearest" });
}

async function sendMessage(text) {
  appendMessage(text, "user");
  try {
    const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "O assistente está temporariamente indisponível.");
    appendMessage(result.reply, "assistant");
    if (result.imagePrompt) {
      const promptCard = document.createElement("div");
      promptCard.className = "image-prompt-card";
      const promptText = document.createElement("p");
      promptText.textContent = result.imagePrompt;
      const copyButton = document.createElement("button");
      copyButton.type = "button";
      copyButton.textContent = "Copiar ideia visual";
      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(result.imagePrompt);
          copyButton.textContent = "Ideia copiada";
        } catch (error) {
          console.warn("Não foi possível copiar a ideia visual.", error);
          copyButton.textContent = "Selecione e copie o texto";
        }
      });
      promptCard.append(promptText, copyButton);
      document.querySelector("#chat-messages").append(promptCard);
    }
    if (result.products?.length) {
      const results = document.createElement("div");
      results.className = "chat-results";
      result.products.forEach((product) => {
        const button = document.createElement("button");
        const name = document.createElement("span");
        name.textContent = product.name;
        const price = document.createElement("small");
        price.textContent = `${product.price} · adicionar ao carrinho`;
        button.replaceChildren(name, price);
        button.addEventListener("click", () => addToCart(product.id));
        results.append(button);
      });
      document.querySelector("#chat-messages").append(results);
    }
  } catch (error) {
    appendMessage(error.message, "assistant");
  }
}

document.querySelector("#chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.querySelector("#chat-input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  await sendMessage(text);
});

document.querySelector("#newsletter-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  const message = document.querySelector("#newsletter-message");
  button.disabled = true;
  message.textContent = "A registar a sua inscrição…";
  try {
    const response = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: new FormData(form).get("email"), consent: new FormData(form).has("consent") })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível registar a inscrição.");
    message.textContent = result.message;
    form.reset();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#sound-toggle").addEventListener("click", (event) => {
  state.sound = !state.sound;
  event.currentTarget.setAttribute("aria-pressed", String(state.sound));
  event.currentTarget.setAttribute("aria-label", state.sound ? "Desativar som de notificações" : "Ativar som de notificações");
  event.currentTarget.querySelector("span").textContent = state.sound ? "Som ligado" : "Som desligado";
  if (state.sound) playChime();
});

function playChime() {
  if (!state.sound) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    state.audioContext ||= new AudioContextClass();
    const oscillator = state.audioContext.createOscillator();
    const gain = state.audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(660, state.audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(880, state.audioContext.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, state.audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, state.audioContext.currentTime + 0.22);
    oscillator.connect(gain);
    gain.connect(state.audioContext.destination);
    oscillator.start();
    oscillator.stop(state.audioContext.currentTime + 0.22);
  } catch (error) {
    console.warn("O som de notificação não está disponível neste dispositivo.", error);
  }
}

saveCart();
loadProducts();
