const http = require("node:http");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;
const NESTED_PUBLIC_DIR = path.join(ROOT, "public");
const PUBLIC_DIR = fsSync.existsSync(path.join(NESTED_PUBLIC_DIR, "index.html")) ? NESTED_PUBLIC_DIR : ROOT;
const ROOT_STATIC_FILES = new Set(["index.html", "admin.html", "styles.css", "brand.css", "app.js", "admin.js", "admin.css", "favicon.svg"]);
const DATA_DIR = process.env.VUATAZAYA_DATA_DIR
  ? path.resolve(process.env.VUATAZAYA_DATA_DIR)
  : process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Vuatazaya")
    : path.join(ROOT, "data");
const ORDER_FILE = path.join(DATA_DIR, "orders.jsonl");
const NEWSLETTER_FILE = path.join(DATA_DIR, "newsletter.jsonl");

const brandMedia = {
  logo: "vuatazaya-logo.jpg",
  promo: "vuatazaya-promo.jpg",
  pretaRetrato: "t-shirt-preta-retrato.jpg",
  pretaLeao: "t-shirt-preta-leao.jpg",
  brancaRisos: "t-shirt-branca-risos.jpg",
  brancaRetrato: "t-shirt-branca-retrato.jpg",
  lifestyle: "vuatazaya-lifestyle.jpg"
};

const brandAssetDirectories = [path.join(PUBLIC_DIR, "assets"), path.join(ROOT, "assets"), path.join(NESTED_PUBLIC_DIR, "assets")];
const BRAND_MEDIA_DIR = brandAssetDirectories.find((directory) => fsSync.existsSync(path.join(directory, brandMedia.logo)))
  || brandAssetDirectories.find((directory) => fsSync.existsSync(directory))
  || path.join(PUBLIC_DIR, "assets");

let products = [
  { id: "camiseta-preta-retrato", name: "T-shirt Preta — Retrato", category: "Vestuário", price: 0, description: "T-shirt preta com retrato artístico colorido e assinatura da coleção.", image: "/media/preta-retrato", sizes: ["S", "M", "L", "XL"], tag: "Arte na rua" },
  { id: "camiseta-preta-leao", name: "T-shirt Preta — Leão", category: "Vestuário", price: 0, description: "Uma composição de cruz, leão e luz sobre algodão preto.", image: "/media/preta-leao", sizes: ["S", "M", "L", "XL"], tag: "Veste identidade" },
  { id: "camiseta-branca-risos", name: "T-shirt Branca — Risos", category: "Vestuário", price: 0, description: "Retratos vibrantes celebram as histórias que passam de geração em geração.", image: "/media/branca-risos", sizes: ["S", "M", "L", "XL"], tag: "A tua história" },
  { id: "camiseta-branca-rasto", name: "T-shirt Branca — Retrato", category: "Vestuário", price: 0, description: "Uma peça branca com retrato artístico e grafismo Vuatazaya.", image: "/media/branca-retrato", sizes: ["S", "M", "L", "XL"], tag: "Vive atitude" }
];

const money = (value) => value > 0 ? `${new Intl.NumberFormat("pt-AO").format(value)} Kz` : "Sob consulta";
const PRODUCT_FILE = path.join(DATA_DIR, "products.json");
const ADMIN_FILE = path.join(DATA_DIR, "admin.json");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const sessions = new Map();
const loginAttempts = new Map();
let adminConfigured = false;

function hashPassword(password, salt) {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash: derived };
}

async function initializeAdminAndProducts() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const storedProducts = JSON.parse(await fs.readFile(PRODUCT_FILE, "utf8"));
    if (Array.isArray(storedProducts)) products = storedProducts;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  try {
    await fs.readFile(ADMIN_FILE, "utf8");
    adminConfigured = true;
  } catch (error) {
    if (error.code === "ENOENT") {
      const password = process.env.VUATAZAYA_ADMIN_PASSWORD;
      if (!password || password.length < 12) {
        console.error("Painel administrativo desativado: defina VUATAZAYA_ADMIN_PASSWORD (mínimo 12 caracteres) no ambiente do serviço.");
        return;
      }
      const credentials = hashPassword(password);
      await fs.writeFile(ADMIN_FILE, JSON.stringify({
        email: process.env.VUATAZAYA_ADMIN_EMAIL || "vuatazaya@gmail.com",
        ...credentials,
        createdAt: new Date().toISOString()
      }, null, 2), { encoding: "utf8", mode: 0o600 });
      adminConfigured = true;
    } else throw error;
  }
}

function cookieValue(request, name) {
  const cookie = String(request.headers.cookie || "").split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

async function requireAdmin(request, response) {
  const token = cookieValue(request, "vz_session");
  const session = token && sessions.get(token);
  if (!session || Date.now() - session.createdAt > 8 * 60 * 60 * 1000) {
    if (token) sessions.delete(token);
    jsonResponse(response, 401, { error: "Sessão de administrador necessária." });
    return false;
  }
  return true;
}

async function saveProducts() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(PRODUCT_FILE, JSON.stringify(products, null, 2), { encoding: "utf8", mode: 0o600 });
}

async function readLines(filePath) {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return content.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function serveUpload(response, pathname) {
  const filename = path.basename(pathname);
  const filePath = path.join(UPLOAD_DIR, filename);
  try {
    const data = await fs.readFile(filePath);
    const extension = path.extname(filename).toLowerCase();
    const types = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
    response.writeHead(200, { "Content-Type": types[extension] || "application/octet-stream", "Cache-Control": "public, max-age=86400" });
    response.end(data);
  } catch (error) {
    if (error.code === "ENOENT") return jsonResponse(response, 404, { error: "Imagem não encontrada." });
    throw error;
  }
}

function jsonResponse(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 8 * 1024 * 1024) {
        reject(new Error("Pedido demasiado grande."));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("O conteúdo enviado não é válido."));
      }
    });
    request.on("error", reject);
  });
}

function assistantReply(message) {
  const query = String(message || "").trim().toLocaleLowerCase("pt");
  if (!query || query.length > 500) return { reply: "Escreva uma pergunta curta para eu ajudar.", products: [] };

  const ignoredTerms = new Set(["para", "com", "uma", "uns", "que", "por", "quero", "procuro", "ideia", "visual", "look", "imagem", "imagina", "cria", "combina", "inspiracao", "inspirar", "encontrar"]);
  const terms = query.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !ignoredTerms.has(word));
  const matches = products
    .map((product) => ({ product, score: terms.reduce((score, term) => score + (product.name.toLocaleLowerCase("pt").includes(term) ? 3 : 0) + (product.category.toLocaleLowerCase("pt").includes(term) ? 2 : 0) + (product.description.toLocaleLowerCase("pt").includes(term) ? 1 : 0), 0) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.product);

  if (/(ideia|imagina|cria|combina|look|visual|inspir)/.test(query)) {
    const outfit = matches.length
      ? `A sua ideia combina com ${matches.map((product) => product.name).join(" e ")}.`
      : "Para um visual com atitude, escolha uma T-shirt preta artística; para um toque mais luminoso, veja os modelos brancos.";
    const featured = matches.length ? matches.map((product) => product.name).join(", ") : "T-shirts artísticas Vuatazaya";
    const imagePrompt = `Editorial de moda angolana contemporânea com ${featured}; pessoa adulta em pose natural, cenário inspirado em Luanda, luz dourada de fim de tarde, cores e texturas reais, fotografia de campanha elegante e realista, composição vertical. Sem logótipos inventados.`;
    return {
      reply: `${outfit} Preparei também uma ideia visual que pode copiar e adaptar num gerador de imagens.`,
      products: matches.map(({ id, name, price }) => ({ id, name, price: money(price) })),
      imagePrompt
    };
  }

  if (/(tamanho|medida|guia)/.test(query)) {
    return { reply: "Os tamanhos disponíveis aparecem no carrinho para cada peça. Ainda não temos medidas oficiais da coleção; se tiver dúvidas sobre o caimento, confirme com a equipa antes de encomendar.", products: [] };
  }
  if (/(entrega|envio|prazo|levantamento)/.test(query)) {
    return { reply: "A disponibilidade e o prazo de entrega dependem da sua zona. A equipa confirma consigo os detalhes após a encomenda e antes de qualquer pagamento.", products: [] };
  }
  if (/(pagamento|cart[aã]o|multicaixa|visa|mastercard)/.test(query)) {
    return { reply: "Pode escolher cartão, transferência ou pagamento na entrega. O pagamento com cartão requer a confirmação segura no gateway da loja — nunca partilhe os dados do seu cartão no chat.", products: [] };
  }

  return matches.length
    ? { reply: `Encontrei ${matches.length} ${matches.length > 1 ? "sugestões" : "sugestão"} que podem combinar consigo:`, products: matches.map(({ id, name, price }) => ({ id, name, price: money(price) })) }
    : { reply: "Posso ajudar a encontrar peças, sugerir um visual, esclarecer tamanhos ou explicar as opções de pagamento. O que procura?", products: [] };
}

async function handleCheckout(request, response) {
  const order = await readJson(request);
  const name = String(order.name || "").trim();
  const email = String(order.email || "").trim();
  const phone = String(order.phone || "").trim();
  const address = String(order.address || "").trim();
  const method = String(order.method || "");
  if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 6 || phone.length > 30 || address.length < 5 || address.length > 250) {
    return jsonResponse(response, 400, { error: "Verifique o nome, email, telefone e morada antes de continuar." });
  }
  if (!["card", "transfer", "delivery"].includes(method)) return jsonResponse(response, 400, { error: "Escolha uma forma de pagamento válida." });
  if (!Array.isArray(order.items) || order.items.length < 1 || order.items.length > 20) return jsonResponse(response, 400, { error: "O seu carrinho não contém artigos válidos." });

  const items = [];
  for (const item of order.items) {
    const product = products.find((candidate) => candidate.id === item.id);
    const quantity = Number(item.quantity);
    const size = String(item.size || "");
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || !product.sizes.includes(size)) {
      return jsonResponse(response, 400, { error: "Um dos artigos ou tamanhos do carrinho já não está disponível. Reveja a sua encomenda." });
    }
    items.push({ id: product.id, name: product.name, size, quantity, unitPrice: product.price });
  }
  const awaitingPrice = items.some((item) => item.unitPrice === 0);

  const savedOrder = {
    reference: `VZ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    createdAt: new Date().toISOString(),
    customer: { name, email, phone, address },
    items,
    total: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    method: awaitingPrice ? "quote" : method,
    status: "pending",
    paymentStatus: awaitingPrice ? "awaiting_price" : "pending"
  };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.appendFile(ORDER_FILE, `${JSON.stringify(savedOrder)}\n`, { encoding: "utf8", mode: 0o600 });
  const paymentMessage = awaitingPrice
    ? "Recebemos o seu pedido de consulta. A equipa confirmará o preço e a disponibilidade antes de qualquer pagamento."
    : method === "card"
    ? "A sua encomenda foi registada. O pagamento por cartão ainda precisa de ser ligado a um gateway seguro; a equipa confirmará consigo os próximos passos."
    : "A sua encomenda foi registada. A equipa confirmará consigo os detalhes da entrega e do pagamento antes de finalizar.";
  return jsonResponse(response, 201, { reference: savedOrder.reference, total: money(savedOrder.total), message: paymentMessage });
}

async function handleNewsletter(request, response) {
  const body = await readJson(request);
  const email = String(body.email || "").trim().toLocaleLowerCase("pt");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || body.consent !== true) {
    return jsonResponse(response, 400, { error: "Indique um email válido e confirme que aceita receber novidades." });
  }

  let existing = "";
  try {
    existing = await fs.readFile(NEWSLETTER_FILE, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (existing.split(/\r?\n/).some((line) => line && JSON.parse(line).email === email)) {
    return jsonResponse(response, 200, { message: "Este email já está inscrito para receber novidades." });
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.appendFile(NEWSLETTER_FILE, `${JSON.stringify({ email, consentedAt: new Date().toISOString() })}\n`, { encoding: "utf8", mode: 0o600 });
  return jsonResponse(response, 201, { message: "Inscrição registada. Obrigado pelo seu interesse." });
}

async function handleAdminLogin(request, response) {
  if (!adminConfigured) {
    return jsonResponse(response, 503, { error: "Painel administrativo indisponível. Configure VUATAZAYA_ADMIN_PASSWORD no serviço." });
  }
  const ip = request.socket.remoteAddress || "unknown";
  const attempts = loginAttempts.get(ip);
  if (attempts && attempts.blockedUntil > Date.now()) {
    return jsonResponse(response, 429, { error: "Demasiadas tentativas. Aguarde 15 minutos e tente novamente." });
  }

  const body = await readJson(request);
  const email = String(body.email || "").trim().toLocaleLowerCase("pt");
  const password = String(body.password || "");
  const admin = JSON.parse(await fs.readFile(ADMIN_FILE, "utf8"));
  const candidate = hashPassword(password, admin.salt).hash;
  const validEmail = email === String(admin.email).toLocaleLowerCase("pt");
  const validPassword = candidate.length === admin.hash.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(admin.hash));
  if (!validEmail || !validPassword) {
    const failures = (attempts?.failures || 0) + 1;
    loginAttempts.set(ip, {
      failures,
      blockedUntil: failures >= 5 ? Date.now() + 15 * 60 * 1000 : 0
    });
    return jsonResponse(response, 401, { error: "Email ou senha incorretos." });
  }
  loginAttempts.delete(ip);

  const now = Date.now();
  for (const [sessionToken, session] of sessions) {
    if (now - session.createdAt > 8 * 60 * 60 * 1000) sessions.delete(sessionToken);
  }
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { email: admin.email, createdAt: now });
  const secureCookie = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Set-Cookie": `vz_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie}`
  });
  response.end(JSON.stringify({ email: admin.email }));
}

async function handleAdminProductWrite(request, response, pathname) {
  if (!await requireAdmin(request, response)) return;
  const method = request.method;
  if (method === "POST") {
    const body = await readJson(request);
    const name = String(body.name || "").trim();
    const price = Number(body.price);
    if (!name || name.length > 120 || !Number.isFinite(price) || price < 0) {
      return jsonResponse(response, 400, { error: "Nome e preço são obrigatórios." });
    }
    const id = String(body.id || name).toLocaleLowerCase("pt").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `produto-${Date.now()}`;
    const product = {
      id,
      name,
      category: String(body.category || "Vestuário"),
      price,
      description: String(body.description || ""),
      image: String(body.image || "/media/promo"),
      sizes: Array.isArray(body.sizes) ? body.sizes.map((size) => String(size)).filter(Boolean) : ["S", "M", "L", "XL"],
      tag: String(body.tag || "Nova coleção")
    };
    if (products.some((item) => item.id === id)) return jsonResponse(response, 409, { error: "Já existe um produto com esta referência." });
    products.push(product);
    await saveProducts();
    return jsonResponse(response, 201, { product });
  }

  if (method === "PUT") {
    const id = decodeURIComponent(pathname.split("/").pop());
    const index = products.findIndex((item) => item.id === id);
    if (index < 0) return jsonResponse(response, 404, { error: "Produto não encontrado." });
    const body = await readJson(request);
    const name = String(body.name || products[index].name).trim();
    const price = body.price === undefined ? products[index].price : Number(body.price);
    if (!name || name.length > 120 || !Number.isFinite(price) || price < 0) return jsonResponse(response, 400, { error: "Nome e preço são obrigatórios." });
    products[index] = {
      ...products[index],
      name,
      category: String(body.category || products[index].category),
      price,
      description: String(body.description ?? products[index].description),
      image: String(body.image || products[index].image),
      sizes: Array.isArray(body.sizes) ? body.sizes.map((size) => String(size)).filter(Boolean) : products[index].sizes,
      tag: String(body.tag || products[index].tag)
    };
    await saveProducts();
    return jsonResponse(response, 200, { product: products[index] });
  }

  if (method === "DELETE") {
    const id = decodeURIComponent(pathname.split("/").pop());
    const index = products.findIndex((item) => item.id === id);
    if (index < 0) return jsonResponse(response, 404, { error: "Produto não encontrado." });
    const removed = products.splice(index, 1)[0];
    await saveProducts();
    return jsonResponse(response, 200, { product: removed });
  }
}

async function handleAdminUpload(request, response) {
  if (!await requireAdmin(request, response)) return;
  const body = await readJson(request);
  const dataUrl = String(body.dataUrl || "");
  const match = dataUrl.match(/^data:(image\/jpeg|image\/png|image\/webp);base64,(.+)$/s);
  if (!match) return jsonResponse(response, 400, { error: "Envie uma imagem JPG, PNG ou WebP." });
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > 5 * 1024 * 1024) return jsonResponse(response, 400, { error: "A imagem excede 5 MB." });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const extension = match[1] === "image/png" ? ".png" : match[1] === "image/webp" ? ".webp" : ".jpg";
  const filename = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${extension}`;
  await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer, { mode: 0o600 });
  return jsonResponse(response, 201, { url: `/media/upload/${filename}` });
}

async function serveBrandMedia(response, mediaKey) {
  if (!brandMedia[mediaKey]) {
    return jsonResponse(response, 404, { error: "Imagem não encontrada." });
  }
  const filePath = path.join(BRAND_MEDIA_DIR, brandMedia[mediaKey]);
  try {
    const data = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(data);
  } catch (error) {
    if (error.code === "ENOENT") return jsonResponse(response, 404, { error: "Imagem da marca não encontrada. Execute scripts/import-brand-assets.ps1 antes de publicar." });
    throw error;
  }
}

async function serveStatic(request, response, pathname) {
  const requested = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  if (PUBLIC_DIR === ROOT && !ROOT_STATIC_FILES.has(requested)) return jsonResponse(response, 404, { error: "Página não encontrada." });
  const filePath = path.resolve(PUBLIC_DIR, requested);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) return jsonResponse(response, 403, { error: "Acesso não permitido." });
  let data;
  try {
    data = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") return jsonResponse(response, 404, { error: "Página não encontrada." });
    throw error;
  }
  const extension = path.extname(filePath);
  const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };
  response.writeHead(200, { "Content-Type": types[extension] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
  response.end(data);
}

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, `http://${request.headers.host || "localhost"}`).pathname;
  try {
    if (request.method === "GET" && pathname === "/api/health") return jsonResponse(response, 200, { status: "ok", service: "Vuatazaya", ai: "keyword-assistant" });
    if (request.method === "GET" && pathname === "/api/products") return jsonResponse(response, 200, { products });
    if (request.method === "POST" && pathname === "/api/chat") {
      const body = await readJson(request);
      return jsonResponse(response, 200, assistantReply(body.message));
    }
    if (request.method === "POST" && pathname === "/api/orders") return await handleCheckout(request, response);
    if (request.method === "POST" && pathname === "/api/newsletter") return await handleNewsletter(request, response);
    if (request.method === "POST" && pathname === "/api/admin/login") return await handleAdminLogin(request, response);
    if (request.method === "POST" && pathname === "/api/admin/logout") {
      sessions.delete(cookieValue(request, "vz_session") || "");
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Set-Cookie": "vz_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
      return response.end(JSON.stringify({ ok: true }));
    }
    if (request.method === "GET" && pathname === "/api/admin/me") {
      if (!await requireAdmin(request, response)) return;
      const admin = JSON.parse(await fs.readFile(ADMIN_FILE, "utf8"));
      return jsonResponse(response, 200, { email: admin.email });
    }
    if ((request.method === "GET" || request.method === "POST") && pathname === "/api/admin/products") {
      if (request.method === "GET") {
        if (!await requireAdmin(request, response)) return;
        return jsonResponse(response, 200, { products });
      }
      return await handleAdminProductWrite(request, response, pathname);
    }
    if (/^\/api\/admin\/products\/[^/]+$/.test(pathname) && ["PUT", "DELETE"].includes(request.method)) {
      return await handleAdminProductWrite(request, response, pathname);
    }
    if (request.method === "POST" && pathname === "/api/admin/upload") return await handleAdminUpload(request, response);
    if (request.method === "GET" && pathname === "/api/admin/orders") {
      if (!await requireAdmin(request, response)) return;
      return jsonResponse(response, 200, { orders: await readLines(ORDER_FILE) });
    }
    if (request.method === "PATCH" && /^\/api\/admin\/orders\/[^/]+$/.test(pathname)) {
      if (!await requireAdmin(request, response)) return;
      const reference = decodeURIComponent(pathname.split("/").pop());
      const orders = await readLines(ORDER_FILE);
      const index = orders.findIndex((order) => order.reference === reference);
      if (index < 0) return jsonResponse(response, 404, { error: "Encomenda não encontrada." });
      const body = await readJson(request);
      if (body.paymentStatus) orders[index].paymentStatus = String(body.paymentStatus).slice(0, 30);
      if (body.status) orders[index].status = String(body.status).slice(0, 30);
      await fs.writeFile(ORDER_FILE, `${orders.map((order) => JSON.stringify(order)).join("\n")}${orders.length ? "\n" : ""}`, { encoding: "utf8", mode: 0o600 });
      return jsonResponse(response, 200, { order: orders[index] });
    }
    if (request.method === "GET" && pathname === "/api/admin/newsletter") {
      if (!await requireAdmin(request, response)) return;
      return jsonResponse(response, 200, { subscribers: await readLines(NEWSLETTER_FILE) });
    }
    if (request.method === "GET" && pathname.startsWith("/media/upload/")) return await serveUpload(response, pathname);
    if (request.method === "GET" && pathname === "/media/logo") return await serveBrandMedia(response, "logo");
    if (request.method === "GET" && pathname === "/media/promo") return await serveBrandMedia(response, "promo");
    if (request.method === "GET" && pathname === "/media/preta-retrato") return await serveBrandMedia(response, "pretaRetrato");
    if (request.method === "GET" && pathname === "/media/preta-leao") return await serveBrandMedia(response, "pretaLeao");
    if (request.method === "GET" && pathname === "/media/branca-risos") return await serveBrandMedia(response, "brancaRisos");
    if (request.method === "GET" && pathname === "/media/branca-retrato") return await serveBrandMedia(response, "brancaRetrato");
    if (request.method === "GET" && pathname === "/media/lifestyle") return await serveBrandMedia(response, "lifestyle");
    if (request.method === "GET") return await serveStatic(request, response, pathname);
    return jsonResponse(response, 405, { error: "Método não permitido." });
  } catch (error) {
    if (error.message === "O conteúdo enviado não é válido." || error.message === "Pedido demasiado grande.") {
      return jsonResponse(response, 400, { error: error.message });
    }
    console.error("Falha no pedido:", error);
    if (!response.headersSent) return jsonResponse(response, 500, { error: "Não foi possível concluir o pedido. Tente novamente." });
    response.destroy(error);
  }
});

initializeAdminAndProducts()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`Vuatazaya disponível em http://localhost:${PORT}`);
      console.log(`Rede local: http://<IP-do-PC>:${PORT}`);
      console.log(`Painel administrativo: http://localhost:${PORT}/admin.html`);
    });
  })
  .catch((error) => {
    console.error("Falha ao inicializar Vuatazaya:", error);
    process.exitCode = 1;
  });
