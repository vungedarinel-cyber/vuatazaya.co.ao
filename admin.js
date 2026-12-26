const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");

async function api(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Não foi possível concluir a operação.");
  return body;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "A validar sessão…";
  try {
    await api("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: document.querySelector("#login-email").value, password: document.querySelector("#login-password").value }) });
    loginView.hidden = true;
    dashboardView.hidden = false;
    await loadDashboard();
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

async function checkSession() {
  try {
    const me = await api("/api/admin/me");
    loginView.hidden = true;
    dashboardView.hidden = false;
    document.querySelector("#admin-email").textContent = me.email;
    await loadDashboard();
  } catch (_) {
    loginView.hidden = false;
    dashboardView.hidden = true;
  }
}

document.querySelector("#logout-button").addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" });
  location.reload();
});

const tabs = document.querySelectorAll(".admin-tab");
tabs.forEach((tab) => tab.addEventListener("click", () => {
  tabs.forEach((item) => item.classList.remove("active"));
  tab.classList.add("active");
  document.querySelectorAll(".admin-panel").forEach((panel) => panel.classList.remove("active"));
  document.querySelector(`#${tab.dataset.tab}-panel`).classList.add("active");
  document.querySelector("#admin-title").textContent = tab.textContent;
}));

function formatMoney(value) {
  return value > 0 ? `${new Intl.NumberFormat("pt-AO").format(value)} Kz` : "Sob consulta";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
}

async function loadDashboard() {
  await Promise.all([loadProducts(), loadOrders(), loadNewsletter()]);
}

async function loadProducts() {
  const data = await api("/api/admin/products");
  const list = document.querySelector("#product-list");
  document.querySelector("#stat-products").textContent = String(data.products.length);
  list.innerHTML = data.products.map((product) => `
    <article class="admin-product-card">
      <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
      <div><strong>${escapeHtml(product.name)}</strong><small>${formatMoney(product.price)} · ${product.sizes.map(escapeHtml).join(", ")}</small></div>
      <div class="admin-product-actions"><button data-edit="${escapeHtml(product.id)}">Editar</button><button data-delete="${escapeHtml(product.id)}">Eliminar</button></div>
    </article>`).join("");
}

async function loadOrders() {
  const data = await api("/api/admin/orders");
  const body = document.querySelector("#orders-body");
  document.querySelector("#stat-orders").textContent = String(data.orders.length);
  document.querySelector("#stat-pending").textContent = String(data.orders.filter((order) => (order.status || "pending") === "pending").length);
  body.innerHTML = data.orders.slice().reverse().map((order) => `
    <tr>
      <td><strong>${escapeHtml(order.reference)}</strong></td>
      <td>${escapeHtml(order.customer.name)}<br><small>${escapeHtml(order.customer.phone)}</small></td>
      <td>${formatMoney(order.total)}</td>
      <td>${escapeHtml(order.method)}</td>
      <td><select data-order-status="${escapeHtml(order.reference)}">${["pending","confirmed","preparing","sent","delivered","cancelled"].map((value) => `<option ${order.status === value ? "selected" : ""}>${value}</option>`).join("")}</select></td>
      <td><select data-payment-status="${escapeHtml(order.reference)}">${["awaiting_price","pending","paid","transfer","delivery","refunded","cancelled"].map((value) => `<option ${order.paymentStatus === value ? "selected" : ""}>${value}</option>`).join("")}</select></td>
      <td><button data-save-order="${escapeHtml(order.reference)}">Guardar</button></td>
    </tr>`).join("");
}

async function loadNewsletter() {
  const data = await api("/api/admin/newsletter");
  document.querySelector("#stat-newsletter").textContent = String(data.subscribers.length);
  document.querySelector("#newsletter-list").innerHTML = data.subscribers.length
    ? data.subscribers.slice().reverse().map((subscriber) => `<div class="admin-newsletter-row"><span>${escapeHtml(subscriber.email)}</span><small>${escapeHtml(subscriber.consentedAt || "")}</small></div>`).join("")
    : '<p class="loading">Ainda não existem inscrições.</p>';
}

const productForm = document.querySelector("#product-form");
document.querySelector("#new-product").addEventListener("click", () => {
  productForm.reset();
  productForm.elements.id.value = "";
  productForm.elements.price.value = "0";
  productForm.elements.sizes.value = "S,M,L,XL";
  productForm.elements.tag.value = "Nova coleção";
  productForm.hidden = false;
});
document.querySelector("#cancel-product").addEventListener("click", () => { productForm.hidden = true; });

document.querySelector("#product-image-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const message = document.querySelector("#product-message");
  message.textContent = "A enviar imagem…";
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const result = await api("/api/admin/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataUrl: reader.result }) });
      productForm.elements.image.value = result.url;
      message.textContent = "Imagem enviada e pronta para o produto.";
    } catch (error) {
      message.textContent = error.message;
    }
  };
  reader.readAsDataURL(file);
});

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(productForm);
  const id = String(form.get("id") || "");
  const body = {
    name: form.get("name"),
    price: Number(form.get("price") || 0),
    category: form.get("category"),
    sizes: String(form.get("sizes") || "").split(",").map((size) => size.trim()).filter(Boolean),
    tag: form.get("tag"),
    image: form.get("image"),
    description: form.get("description")
  };
  try {
    if (id) await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    else await api("/api/admin/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    productForm.hidden = true;
    await loadProducts();
  } catch (error) {
    document.querySelector("#product-message").textContent = error.message;
  }
});

document.querySelector("#product-list").addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit]");
  const remove = event.target.closest("[data-delete]");
  if (edit) {
    try {
      const data = await api("/api/admin/products");
      const product = data.products.find((item) => item.id === edit.dataset.edit);
      if (!product) return;
      productForm.hidden = false;
      productForm.elements.id.value = product.id;
      productForm.elements.name.value = product.name;
      productForm.elements.price.value = product.price;
      productForm.elements.category.value = product.category;
      productForm.elements.sizes.value = product.sizes.join(",");
      productForm.elements.tag.value = product.tag;
      productForm.elements.image.value = product.image;
      productForm.elements.description.value = product.description;
    } catch (error) {
      document.querySelector("#product-message").textContent = error.message;
    }
  }
  if (remove && confirm("Eliminar este produto da loja?")) {
    try {
      await api(`/api/admin/products/${encodeURIComponent(remove.dataset.delete)}`, { method: "DELETE" });
      await loadProducts();
    } catch (error) {
      document.querySelector("#product-message").textContent = error.message;
    }
  }
});

document.querySelector("#orders-body").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-save-order]");
  if (!button) return;
  const reference = button.dataset.saveOrder;
  const status = document.querySelector(`[data-order-status="${CSS.escape(reference)}"]`).value;
  const paymentStatus = document.querySelector(`[data-payment-status="${CSS.escape(reference)}"]`).value;
  try {
    await api(`/api/admin/orders/${encodeURIComponent(reference)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, paymentStatus }) });
    await loadOrders();
  } catch (error) {
    window.alert(error.message);
  }
});

document.querySelector("#reload-orders").addEventListener("click", loadOrders);
document.querySelector("#reload-newsletter").addEventListener("click", loadNewsletter);

checkSession();
