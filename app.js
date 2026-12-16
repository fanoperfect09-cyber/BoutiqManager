import { supabase } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);
const money = (amount, currency = "EUR") => new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount || 0));
const date = (value) => value ? new Date(value).toLocaleDateString("fr-FR") : "—";
let user, workspaceId, workspaceRole, profile;

function toast(text, kind = "") {
  const el = $("#toast"); el.textContent = text; el.className = `toast show ${kind}`;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
}
function setRows(id, rows, empty, render) {
  const body = $(id);
  body.innerHTML = rows.length ? rows.map(render).join("") : `<tr><td colspan="6" class="table-empty">${empty}</td></tr>`;
}
function esc(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
async function query(table, columns = "*", extra = (q) => q) {
  let q = supabase.from(table).select(columns);
  q = extra(q);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
async function loadContext() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { location.replace("login.html"); return false; }
  user = session.user;
  const memberships = await query("workspace_members", "workspace_id,role,workspaces(name)", q => q.eq("user_id", user.id).limit(1));
  if (!memberships.length) throw new Error("Aucun espace de travail n'est associé à ce compte.");
  workspaceId = memberships[0].workspace_id;
  workspaceRole = memberships[0].role;
  $("#workspace-name").textContent = memberships[0].workspaces?.name || "Mon espace";
  const profiles = await query("profiles", "*", q => q.eq("id", user.id).limit(1));
  profile = profiles[0] || {};
  const displayName = profile.full_name || user.email?.split("@")[0] || "Utilisateur";
  $("#user-name").textContent = displayName;
  $("#user-email").textContent = user.email || "";
  $("#user-avatar").textContent = displayName.slice(0,1).toUpperCase();
  $("#top-avatar").textContent = displayName.slice(0,1).toUpperCase();
  $("#setting-name").value = profile.full_name || "";
  $("#setting-locale").value = profile.locale || "fr";
  $("#setting-currency").value = profile.display_currency || "EUR";
  return true;
}
async function count(table) {
  const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId);
  if (error) throw error;
  return count || 0;
}
async function loadOverview() {
  const [products, orders, customers, stores] = await Promise.all(["products","orders","customers","stores"].map(count));
  $("#stat-products").textContent = products;
  $("#stat-orders").textContent = orders;
  $("#stat-customers").textContent = customers;
  $("#stat-stores").textContent = stores;
  const logs = await query("activity_logs", "action,entity,created_at", q => q.eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(6));
  $("#activity-list").innerHTML = logs.length ? logs.map(x => `<div class="activity-row"><span class="activity-dot"></span><span><b>${esc(x.action.replaceAll(".", " "))}</b><small>${esc(x.entity || "Activité")} · ${date(x.created_at)}</small></span></div>`).join("") : `<span class="empty-icon">◷</span><b>Votre activité apparaîtra ici</b><p>Ajoutez votre premier produit pour commencer.</p>`;
}
async function loadProducts() {
  const rows = await query("products", "id,name,type,price,currency,status,created_at", q => q.eq("workspace_id", workspaceId).order("created_at", { ascending: false }));
  const search = ($("#product-search")?.value || "").toLowerCase();
  const filtered = rows.filter(x => x.name.toLowerCase().includes(search));
  $("#product-count").textContent = `${rows.length} produit${rows.length > 1 ? "s" : ""}`;
  setRows("#products-body", filtered, "Aucun produit. Ajoutez votre premier produit.", x => `<tr><td><b class="product-title">${esc(x.name)}</b><small class="table-sub">${date(x.created_at)}</small></td><td>${esc(x.type.replaceAll("_"," "))}</td><td><b>${money(x.price,x.currency)}</b></td><td><span class="status-pill ${x.status}">${x.status === "published" ? "Publié" : x.status === "archived" ? "Archivé" : "Brouillon"}</span></td><td class="row-actions">${x.status !== "archived" ? `<button class="table-action" data-archive="${x.id}">Archiver</button>` : ""}</td></tr>`);
}
async function loadOrders() {
  const rows = await query("orders", "id,number,external_id,amount,currency,payment_status,ordered_at,stores(name)", q => q.eq("workspace_id", workspaceId).order("ordered_at", { ascending: false }).limit(100));
  setRows("#orders-body", rows, "Aucune commande importée pour le moment.", x => `<tr><td><b>${esc(x.number || x.external_id)}</b></td><td>${esc(x.stores?.name || "Boutique")}</td><td>${date(x.ordered_at)}</td><td>${money(x.amount,x.currency || "EUR")}</td><td><span class="status-pill ${esc(x.payment_status || "pending")}">${esc(x.payment_status || "Inconnu")}</span></td></tr>`);
}
async function loadCustomers() {
  const rows = await query("customers", "id,name,email,country,orders_count,total_spent,currency", q => q.eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(100));
  setRows("#customers-body", rows, "Aucun client synchronisé pour le moment.", x => `<tr><td><b>${esc(x.name || "Client")}</b></td><td>${esc(x.email || "—")}</td><td>${esc(x.country || "—")}</td><td>${x.orders_count || 0}</td><td>${money(x.total_spent,x.currency || "EUR")}</td></tr>`);
}
async function loadStores() {
  const rows = await query("stores", "id,name,platform,status,products_count,orders_count", q => q.eq("workspace_id", workspaceId).order("created_at", { ascending: false }));
  $("#stores-list").className = rows.length ? "store-list" : "empty-state compact";
  $("#stores-list").innerHTML = rows.length ? rows.map(x => `<div class="store-row"><span class="store-badge">${x.platform === "shopify" ? "S" : "C"}</span><span><b>${esc(x.name)}</b><small>${esc(x.platform)} · ${x.products_count || 0} produits · ${x.orders_count || 0} commandes</small></span><span class="status-pill ${esc(x.status)}">${esc(x.status)}</span></div>`).join("") : "Aucune boutique connectée. Les connexions Chariow et Shopify nécessitent leurs clés et routes serveur.";
}
async function loadFiles() {
  const rows = await query("files", "id,name,mime_type,size_bytes,created_at", q => q.eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(100));
  setRows("#files-body", rows, "Aucun fichier dans votre espace.", x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.mime_type || "Fichier")}</td><td>${(Number(x.size_bytes || 0)/1024/1024).toFixed(2)} Mo</td><td>${date(x.created_at)}</td></tr>`);
}
async function loadEbooks() {
  const rows = await query("ebooks", "id,title,author,language,updated_at", q => q.eq("workspace_id", workspaceId).order("updated_at", { ascending: false }));
  setRows("#ebooks-body", rows, "Aucun ebook créé pour le moment.", x => `<tr><td><b>${esc(x.title)}</b></td><td>${esc(x.author || "—")}</td><td>${esc(x.language)}</td><td>${date(x.updated_at)}</td></tr>`);
}
async function loadAutomations() {
  const rows = await query("automations", "id,key,enabled,last_status,last_run_at", q => q.eq("workspace_id", workspaceId).order("key"));
  $("#automations-list").innerHTML = rows.length ? rows.map(x => `<div class="automation-row"><span><b>${esc(x.key.replaceAll("_"," "))}</b><small>${x.last_run_at ? "Dernière exécution : "+date(x.last_run_at) : "Aucune exécution enregistrée"}</small></span><label class="toggle"><input type="checkbox" data-automation="${x.id}" ${x.enabled ? "checked" : ""}><i></i></label></div>`).join("") : `<div class="table-empty">Aucune automatisation configurée.</div>`;
}
async function loadTeam() {
  const rows = await query("workspace_members", "user_id,role,created_at", q => q.eq("workspace_id", workspaceId).order("created_at"));
  const ids = rows.map(x => x.user_id);
  const profiles = ids.length ? await query("profiles", "id,email,full_name", q => q.in("id", ids)) : [];
  const byId = Object.fromEntries(profiles.map(x => [x.id,x]));
  setRows("#team-body", rows, "Aucun membre.", x => `<tr><td><b>${esc(byId[x.user_id]?.full_name || byId[x.user_id]?.email || "Membre")}</b><small class="table-sub">${esc(byId[x.user_id]?.email || "")}</small></td><td>${esc(x.role)}</td><td>${date(x.created_at)}</td></tr>`);
}
const loaders = { overview:loadOverview, products:loadProducts, orders:loadOrders, customers:loadCustomers, stores:loadStores, files:loadFiles, ebooks:loadEbooks, automations:loadAutomations, team:loadTeam };
async function showView(view) {
  document.querySelectorAll(".view").forEach(el => el.classList.toggle("active", el.id === `view-${view}`));
  document.querySelectorAll("[data-view].side-link").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  $("#page-crumb").textContent = ({overview:"Vue d'ensemble",products:"Produits",orders:"Commandes",customers:"Clients",stores:"Boutiques",files:"Fichiers",ebooks:"Ebooks",automations:"Automatisations",team:"Équipe",settings:"Paramètres",subscription:"Abonnement"})[view] || view;
  $("#sidebar").classList.remove("open");
  try { if (loaders[view]) await loaders[view](); } catch (e) { toast(e.message || "Impossible de charger ces données.", "error"); }
}
document.querySelectorAll("[data-view]").forEach(el => el.addEventListener("click", () => showView(el.dataset.view)));
$("#mobile-menu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
$("#signout").addEventListener("click", async () => { await supabase.auth.signOut(); location.replace("login.html"); });
$("#new-product").addEventListener("click", () => $("#product-dialog").showModal());
$("#new-ebook").addEventListener("click", () => $("#ebook-dialog").showModal());
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => $("#"+b.dataset.close).close()));
$("#product-search").addEventListener("input", () => loadProducts().catch(e => toast(e.message,"error")));
$("#products-body").addEventListener("click", async e => {
  const id = e.target.dataset.archive; if (!id) return;
  const { error } = await supabase.from("products").update({ status:"archived" }).eq("id",id).eq("workspace_id",workspaceId);
  if (error) return toast(error.message,"error");
  toast("Produit archivé."); loadProducts(); loadOverview();
});
$("#product-form").addEventListener("submit", async e => {
  e.preventDefault();
  const payload = { workspace_id:workspaceId, created_by:user.id, name:$("#product-name").value.trim(), description:$("#product-description").value.trim() || null, price:Number($("#product-price").value), currency:$("#product-currency").value, type:$("#product-type").value, status:"draft" };
  const { error } = await supabase.from("products").insert(payload);
  if (error) { $("#product-message").textContent = error.message; $("#product-message").className = "form-message error"; return; }
  $("#product-dialog").close(); e.target.reset(); toast("Produit ajouté au catalogue."); loadProducts(); loadOverview();
});
$("#ebook-form").addEventListener("submit", async e => {
  e.preventDefault();
  const { error } = await supabase.from("ebooks").insert({ workspace_id:workspaceId, created_by:user.id, title:$("#ebook-title").value.trim(), author:$("#ebook-author").value.trim() || null, language:$("#ebook-language").value, description:$("#ebook-description").value.trim() || null, content:{chapters:[{title:"Chapitre 1",body:$("#ebook-first-chapter").value.trim()}]} });
  if (error) { $("#ebook-message").textContent = error.message; $("#ebook-message").className = "form-message error"; return; }
  $("#ebook-dialog").close(); e.target.reset(); toast("Ebook créé."); loadEbooks();
});
$("#automations-list").addEventListener("change", async e => {
  const id = e.target.dataset.automation; if (!id) return;
  const { error } = await supabase.from("automations").update({ enabled:e.target.checked }).eq("id",id).eq("workspace_id",workspaceId);
  if (error) { e.target.checked = !e.target.checked; return toast(error.message,"error"); }
  toast("Préférence enregistrée. L'exécution planifiée reste à configurer.");
});
$("#settings-form").addEventListener("submit", async e => {
  e.preventDefault();
  const { error } = await supabase.from("profiles").update({ full_name:$("#setting-name").value.trim(), locale:$("#setting-locale").value, display_currency:$("#setting-currency").value }).eq("id",user.id);
  const msg = $("#settings-message");
  msg.textContent = error ? error.message : "Paramètres enregistrés.";
  msg.className = `form-message ${error ? "error" : "success"}`;
  if (!error) { $("#user-name").textContent = $("#setting-name").value.trim() || user.email; toast("Profil mis à jour."); }
});
try {
  if (await loadContext()) {
    document.querySelectorAll(".plan-mini button").forEach(b => b.addEventListener("click", () => showView("subscription")));
    await showView("overview");
  }
} catch (error) {
  document.querySelector(".page-content").innerHTML = `<div class="panel error-panel"><h2>Impossible de charger votre espace</h2><p>${esc(error.message)}</p><button class="btn btn-ghost" onclick="location.reload()">Réessayer</button></div>`;
}
