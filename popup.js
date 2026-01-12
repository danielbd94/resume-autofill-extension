
// Popup script for the extension. Handles reading/writing the small user
// profile stored in `chrome.storage.local` and triggers the content script
// to perform autofill on the active tab.

// Tiny DOM helper to grab elements by id.
const $ = id => document.getElementById(id);

// Convert a File object to a base64 string. Uses ArrayBuffer->Uint8Array
// then encodes using `btoa`. Returns a promise that resolves to the base64.
async function fileToB64(f){
    const r = new FileReader();
    return new Promise((res, rej) => {
        r.onload = () => res(btoa(String.fromCharCode(...new Uint8Array(r.result))));
        r.onerror = rej;
        r.readAsArrayBuffer(f);
    });
}

// Read form values from the popup and persist them in chrome.storage.local.
// If a CV file is provided, convert it to base64 and store a small object
// containing its name/type/b64 so the content script can re-create a File.
async function save(){
    const data = {
        firstName: $("firstName").value || "",
        lastName: $("lastName").value || "",
        id: $("id").value || "",
        email: $("email").value || "",
        phone: $("phone").value || ""
    };
    const f = $("cvFile").files[0];
    if(f) data.cv = { name: f.name, type: f.type, b64: await fileToB64(f) };
    await chrome.storage.local.set(data);
    // Small UX feedback in the popup
    $("status").textContent = "נשמר";
}

// Load stored profile values into the popup's form fields. Safe-checks
// elements because the popup HTML might be changed in the future.
async function load(){
    const d = await chrome.storage.local.get(null);
    ["firstName","lastName","id","email","phone"].forEach(k => { if($(k)) $(k).value = d[k] || "" });
    const cvStatus = $("cvStatus");
    if(cvStatus){
        if(d.cv && d.cv.name) cvStatus.textContent = `נשמר: ${d.cv.name}`;
        else cvStatus.textContent = "";
    }
}

// Tell the content script in the active tab to run its fill routine.
async function fill(){
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(t.id, { type: "RAF_FILL_NOW" });
}

// Wire up UI events.
$("save").onclick = save;
$("fillNow").onclick = fill;

// Initialise popup values on open.
load();
