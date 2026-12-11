import { supabase } from "./supabase.js";

const form = document.querySelector("#auth-form");
const message = document.querySelector("#auth-message");
const title = document.querySelector("#auth-title");
const subtitle = document.querySelector("#auth-subtitle");
const submit = document.querySelector("#submit-auth");
const nameWrap = document.querySelector("#name-wrap");
const loginMeta = document.querySelector("#login-meta");
const password = document.querySelector("#password");
let mode = new URLSearchParams(location.search).get("mode") === "signup" ? "signup" : "login";

function setMessage(text, kind = "") {
  message.textContent = text;
  message.className = `form-message ${kind}`;
}
function setMode(next) {
  mode = next;
  document.querySelectorAll("[data-auth-mode]").forEach(b => b.classList.toggle("active", b.dataset.authMode === mode));
  const signup = mode === "signup";
  nameWrap.classList.toggle("hidden", !signup);
  loginMeta.classList.toggle("hidden", signup);
  title.textContent = signup ? "Créez votre espace." : "Heureux de vous revoir.";
  subtitle.textContent = signup ? "Votre espace de travail sera créé automatiquement." : "Connectez-vous pour accéder à votre espace.";
  submit.innerHTML = signup ? "Créer mon compte <span>→</span>" : "Se connecter <span>→</span>";
  password.autocomplete = signup ? "new-password" : "current-password";
  setMessage("");
}
document.querySelectorAll("[data-auth-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.authMode)));
setMode(mode);

const { data: { session } } = await supabase.auth.getSession();
if (session) location.replace("app.html");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submit.disabled = true;
  setMessage(mode === "signup" ? "Création de votre compte…" : "Connexion en cours…");
  const email = document.querySelector("#email").value.trim();
  const pass = password.value;
  try {
    if (mode === "signup") {
      const fullName = document.querySelector("#full-name").value.trim();
      const { data, error } = await supabase.auth.signUp({
        email, password: pass,
        options: { data: { full_name: fullName, locale: "fr" }, emailRedirectTo: `${location.origin}/app.html` }
      });
      if (error) throw error;
      if (data.session) location.replace("app.html");
      else setMessage("Compte créé. Vérifiez votre boîte e-mail pour confirmer votre adresse avant de vous connecter.", "success");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
      if (error) throw error;
      location.replace("app.html");
    }
  } catch (error) {
    setMessage(error.message || "Une erreur est survenue.", "error");
  } finally {
    submit.disabled = false;
  }
});

document.querySelector("#forgot").addEventListener("click", async () => {
  const email = document.querySelector("#email").value.trim();
  if (!email) return setMessage("Saisissez votre adresse e-mail d'abord.", "error");
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/login.html` });
  setMessage(error ? error.message : "Si cette adresse existe, un e-mail de réinitialisation vient d'être envoyé.", error ? "error" : "success");
});
