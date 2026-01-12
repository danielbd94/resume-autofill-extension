// Job Autofill - content script
// Provides page-side heuristics to fill common job-application fields and
// optionally attach a saved CV. This script runs in the page context and
// performs DOM interactions that emulate user input where possible.

// Set the "native" value of an input/select/textarea and dispatch
// relevant events so frameworks/listeners on the page react to the change.
function setNativeValue(el,val){
  try{
    // Special handling for <select> elements: try to match option by value
    // first, then fall back to matching option text (some sites use text-only).
    if(el.tagName === "SELECT"){
      const v = String(val);
      const optByValue = Array.from(el.options).find(o => o.value === v);
      if(optByValue){ el.value = v; }
      else{
        const optByText = Array.from(el.options).find(o => (o.textContent||"").trim() === v);
        if(optByText) el.value = optByText.value;
      }
      // Changing select value should trigger a change event.
      el.dispatchEvent(new Event("change",{bubbles:true}));
      return;
    }

    // For regular inputs we try to use the native setter if available
    // (preserves React/Vue internal wiring). Otherwise fall back to direct assignment.
    const p = Object.getPrototypeOf(el);
    const s = Object.getOwnPropertyDescriptor(p, "value")?.set;
    s ? s.call(el, val) : el.value = val;

    // Dispatch both input and change so most listeners notice the update.
    el.dispatchEvent(new Event("input", {bubbles:true}));
    el.dispatchEvent(new Event("change", {bubbles:true}));
  }catch(e){
    // Swallow errors: best-effort filling should not break the page.
  }
}

// Quick helper: fill an input found by exact `name` attribute.
function fillByNameAttr(name,val){
  if(!val) return;
  const el = document.querySelector(`input[name="${CSS.escape(name)}"]`);
  if(el) setNativeValue(el, val);
}

// Convert base64 string to a File object so it can be assigned to a file input.
function b64ToFile(b64,name,type){
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: type || "application/octet-stream" });
}

// Visibility heuristic used to avoid filling hidden/offscreen inputs.
function isVisible(el){
  if(!el) return false;
  const r = el.getBoundingClientRect();
  if(r.width === 0 || r.height === 0) return false;
  const style = getComputedStyle(el);
  if(style.visibility === "hidden" || style.display === "none" || style.opacity === "0") return false;
  return true;
}

// Normalise text for comparisons.
function norm(s){ return (s||"").toString().toLowerCase(); }

// Build a sensible label text for an input by checking common locations
// (label[for], wrapping <label>, aria-label, placeholder, autocomplete, etc.).
function getLabelText(el){
  const parts = [];
  const id = el.getAttribute("id");
  if(id){
    const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if(lbl) parts.push(lbl.textContent);
  }
  const wrapLabel = el.closest("label");
  if(wrapLabel) parts.push(wrapLabel.textContent);
  parts.push(el.getAttribute("aria-label"));
  parts.push(el.getAttribute("placeholder"));
  parts.push(el.getAttribute("name"));
  parts.push(el.getAttribute("id"));
  // Some sites use `autocomplete` or other attributes as hints.
  parts.push(el.getAttribute("autocomplete"));
  return norm(parts.filter(Boolean).join(" "));
}

// Simple scoring: each keyword match adds weight. This could be improved
// later with fuzzy matching or weights per keyword.
function score(label, keywords){
  let s = 0;
  for(const k of keywords){
    if(label.includes(k)) s += 2;
  }
  return s;
}

// Choose the best candidate input from a list using visibility, type filters
// and label/autocomplete scoring. `typeHint` allows preferring email/tel fields.
function pickBestInput(cands, keywords, typeHint = null){
  let best = null, bestScore = 0;
  for(const el of cands){
    if(!isVisible(el)) continue;
    if(el.disabled) continue;
    const t = norm(el.getAttribute("type"));
    if(t === "hidden" || t === "submit" || t === "button" || t === "checkbox" || t === "radio" || t === "file") continue;

    // Allow some flexibility: sites sometimes mark email/phone as "text".
    if(typeHint && t && t !== typeHint) {
      if(!(typeHint === "email" && t === "text")) {
        if(!(typeHint === "tel" && t === "text")) continue;
      }
    }

    const l = getLabelText(el);
    const sc = score(l, keywords);

    // Autocomplete could further influence scoring in the future.
    const ac = norm(el.getAttribute("autocomplete"));
    if(ac){
      if(typeHint === "email" && ac.includes("email")) bestScore += 0; // placeholder for future boosts
    }

    if(sc > bestScore){
      bestScore = sc; best = el;
    }
  }
  return best;
}

// Try to attach a stored CV (base64) to a file input. This is best-effort;
// many sites restrict programmatic file assignment but some will accept it.
async function attachCV(profile){
  const cv = profile?.cv;
  if(!cv || !cv.b64) return;

  const fileInputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(inp => !inp.disabled);
  if(!fileInputs.length) return;

  // Give preference to inputs whose labels/accept hint at CV/resume upload.
  const cvKeywords = ["קורות חיים","cv","resume","résumé","curriculum"];
  const preferred = fileInputs
    .map(inp => ({ inp, sc: score(getLabelText(inp), cvKeywords) + score(norm(inp.getAttribute("accept")), ["pdf","doc","docx"]) }))
    .sort((a,b) => b.sc - a.sc)[0]?.inp;

  const inp = preferred || fileInputs[0];
  try{
    const dt = new DataTransfer();
    dt.items.add(b64ToFile(cv.b64, cv.name || "cv.pdf", cv.type || "application/pdf"));
    inp.files = dt.files;
    inp.dispatchEvent(new Event("input", {bubbles:true}));
    inp.dispatchEvent(new Event("change", {bubbles:true}));
    inp.dispatchEvent(new Event("blur", {bubbles:true}));
  }catch(e){
    // Some sites block programmatic file assignment. That's acceptable - the
    // UI still allows the user to upload manually.
  }
}

// Fill a set of common fields using heuristics. Kept intentionally simple
// so it works across many different forms and frameworks.
function fillCommon(profile){
  const cands = Array.from(document.querySelectorAll("input,textarea,select"));

  const first = pickBestInput(cands, ["שם פרטי","first name","given name","given-name","firstname"], null);
  const last  = pickBestInput(cands, ["שם משפחה","last name","family name","surname","lastname","family-name"], null);
  const email = pickBestInput(cands, ["אימייל","דוא\"ל","email","e-mail"], "email");
  const phone = pickBestInput(cands, ["טלפון","נייד","phone","mobile","cell"], "tel");
  const natid = pickBestInput(cands, ["תעודת זהות","ת\"ז","תז","id number","national id","identity"], null);

  if(first) setNativeValue(first, profile.firstName || "");
  if(last)  setNativeValue(last,  profile.lastName || "");
  if(email) setNativeValue(email, profile.email || "");
  if(phone) setNativeValue(phone, profile.phone || "");
  if(natid) setNativeValue(natid, profile.id || "");
}

// Entry point called from UI (or message). Reads stored profile and applies
// both exact-name mappings and the generic heuristics above.
async function doFill(){
  const profile = await chrome.storage.local.get(null);

  // Keep the original Rafael-specific mappings (still useful on that site)
  fillByNameAttr("firstName", profile.firstName);
  fillByNameAttr("lastName", profile.lastName);
  fillByNameAttr("ID", profile.id);
  fillByNameAttr("email", profile.email);
  fillByNameAttr("phone", profile.phone);
  fillByNameAttr("mobile", profile.phone);

  // Generic heuristics for other sites
  fillCommon(profile);

  // Attempt CV upload if available. Many sites require a user gesture to
  // accept file assignment, so this works best when triggered by a click.
  await attachCV(profile);
}

// Decide whether to show the floating action button based on presence of
// at least a couple of visible form fields (avoid showing on search pages).
function shouldShowFab(){
  const fields = Array.from(document.querySelectorAll("input,textarea,select")).filter(el => {
    if(!isVisible(el) || el.disabled) return false;
    const t = norm(el.getAttribute("type"));
    if(["hidden","submit","button","checkbox","radio"].includes(t)) return false;
    return true;
  });
  return fields.length >= 2; // avoid showing on pages with only a search bar
}

// Create a small floating button that triggers `doFill` when clicked. The
// button is unobtrusive and uses a high z-index to remain on top.
function ensureFab(){
  if(document.getElementById("raf-autofill-fab")) return;
  const btn = document.createElement("button");
  btn.id = "raf-autofill-fab";
  btn.type = "button";
  btn.textContent = "מלא טופס";
  btn.style.cssText = [
    "position:fixed",
    "bottom:20px",
    "right:20px",
    "z-index:2147483647",
    "padding:12px 14px",
    "border-radius:999px",
    "border:0",
    "box-shadow:0 8px 24px rgba(0,0,0,.2)",
    "background:#111827",
    "color:#fff",
    "font:600 14px system-ui, Arial",
    "cursor:pointer"
  ].join(";");
  btn.addEventListener("click", () => {
    // This click acts as a user gesture which may enable certain actions
    // (such as programmatic file assignment) that otherwise would be blocked.
    doFill();
    btn.textContent = "בוצע ✓";
    setTimeout(() => btn.textContent = "מלא טופס", 1200);
  });
  document.documentElement.appendChild(btn);

  // Observe DOM changes so we can hide/show the button when forms appear/disappear.
  const update = () => { btn.style.display = shouldShowFab() ? "block" : "none"; };
  update();
  const obs = new MutationObserver(() => update());
  obs.observe(document.documentElement, { subtree:true, childList:true, attributes:true });
}

// Listen for messages from the extension popup/background and trigger fill.
chrome.runtime.onMessage.addListener(m => {
  if(m?.type === "RAF_FILL_NOW") doFill();
});

// Initialize UI
ensureFab();
