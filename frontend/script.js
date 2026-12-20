const API = "/api";
const editor = document.getElementById("editor");
const titleInput = document.getElementById("docTitle");
const tagsInput = document.getElementById("tagsInput");
const docList = document.getElementById("documentList");
const saveStatus = document.getElementById("saveStatus");
let currentId = null;
let saveTimer = null;
let toastTimer = null;
let isLoading = false;
let allDocuments = [];

async function request(path, options={}) {
  const response = await fetch(API + path, {
    headers: {"Content-Type":"application/json", ...(options.headers || {})},
    ...options
  });
  if (!response.ok) {
    const detail = await response.json().catch(()=>({detail:"Request failed"}));
    throw new Error(detail.detail || "Request failed");
  }
  return response.status === 204 ? null : response.json();
}
function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>el.classList.remove("show"),2200);
}
function setStatus(text, busy=false) {
  saveStatus.innerHTML = `<i style="background:${busy ? "#e4a64d" : "#49bd91"}"></i> ${text}`;
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function wordCount() {
  const text = editor.innerText.trim();
  const words = text ? text.split(/\s+/).length : 0;
  document.getElementById("wordCount").textContent = `${words} ${words===1?"word":"words"}`;
}
function renderList(docs) {
  allDocuments = docs;
  docList.innerHTML = "";
  document.getElementById("docCount").textContent = docs.length;
  const query = (document.getElementById("searchDocs")?.value || "").trim().toLowerCase();
  docs.filter(doc => (doc.title || "").toLowerCase().includes(query) || (doc.tags || "").toLowerCase().includes(query)).forEach(doc => {
    const button = document.createElement("button");
    button.className = "doc-item" + (doc.id === currentId ? " selected" : "");
    button.innerHTML = `<span class="doc-icon">▤</span><span class="doc-name">${escapeHTML(doc.title || "Untitled document")}</span>`;
    button.title = doc.title;
    button.addEventListener("click", () => openDocument(doc.id));
    docList.appendChild(button);
  });
}
async function refreshList() {
  const docs = await request("/documents");
  renderList(docs);
  return docs;
}
async function openDocument(id) {
  try {
    isLoading = true;
    const doc = await request(`/documents/${id}`);
    currentId = doc.id;
    titleInput.value = doc.title;
    document.getElementById("crumbTitle").textContent = doc.title;
    editor.innerHTML = doc.content || "";
    tagsInput.value = doc.tags || "";
    document.getElementById("lastEdited").textContent = "Last edited " + new Date(doc.updated_at).toLocaleString();
    wordCount(); await refreshList(); setStatus("All changes saved");
  } catch (e) { toast(e.message); }
  finally { isLoading = false; }
}
async function createDocument() {
  try {
    const doc = await request("/documents", {method:"POST", body:JSON.stringify({title:"Untitled document",content:"<h1></h1><p></p>",tags:""})});
    await openDocument(doc.id);
    titleInput.focus(); titleInput.select();
  } catch(e) { toast("Could not create document: " + e.message); }
}
async function saveDocument() {
  if (!currentId || isLoading) return;
  setStatus("Saving…", true);
  try {
    const doc = await request(`/documents/${currentId}`, {
      method:"PUT",
      body:JSON.stringify({title:titleInput.value.trim() || "Untitled document",content:editor.innerHTML,tags:tagsInput.value.trim()})
    });
    document.getElementById("crumbTitle").textContent = doc.title;
    document.getElementById("lastEdited").textContent = "Last edited " + new Date(doc.updated_at).toLocaleString();
    setStatus("All changes saved");
    await refreshList();
  } catch(e) { setStatus("Save failed"); toast(e.message); }
}
function scheduleSave() {
  if (isLoading) return;
  setStatus("Unsaved changes", true);
  clearTimeout(saveTimer); saveTimer = setTimeout(saveDocument, 650);
}
function command(name, value=null) {
  editor.focus();
  document.execCommand(name, false, value);
  scheduleSave();
}
document.querySelectorAll("[data-command]").forEach(btn => btn.addEventListener("click", ()=>command(btn.dataset.command)));
document.getElementById("fontSize").addEventListener("change", e=>command("fontSize",e.target.value));
document.getElementById("textColor").addEventListener("input", e=>command("foreColor",e.target.value));
document.getElementById("highlightColor").addEventListener("input", e=>command("hiliteColor",e.target.value));
document.getElementById("clearFormat").addEventListener("click", ()=>command("removeFormat"));
document.getElementById("linkBtn").addEventListener("click", ()=>{
  const url = prompt("Enter a URL (include https://):");
  if (url) command("createLink", url);
});
document.getElementById("imageBtn").addEventListener("click", ()=>document.getElementById("imageInput").click());
document.getElementById("imageInput").addEventListener("change", e=>{
  const file = e.target.files[0]; if (!file) return;
  if (file.size > 2*1024*1024) { toast("Please choose an image smaller than 2 MB."); e.target.value=""; return; }
  const reader = new FileReader();
  reader.onload = ()=>{ editor.focus(); document.execCommand("insertImage",false,reader.result); scheduleSave(); };
  reader.readAsDataURL(file); e.target.value="";
});
titleInput.addEventListener("input", scheduleSave);
tagsInput.addEventListener("input", scheduleSave);
editor.addEventListener("input", ()=>{wordCount();scheduleSave();});
document.getElementById("newDocBtn").addEventListener("click", createDocument);
document.getElementById("searchDocs").addEventListener("input", () => renderList(allDocuments));
document.getElementById("deleteBtn").addEventListener("click", async () => {
  if (!currentId) return;
  if (!confirm("Delete this document permanently?")) return;
  try {
    await request(`/documents/${currentId}`, {method:"DELETE"});
    const docs = await refreshList();
    if (docs.length) await openDocument(docs[0].id);
    else {
      currentId = null;
      await createDocument();
    }
    toast("Document deleted");
  } catch (e) { toast("Could not delete document: " + e.message); }
});
document.getElementById("focusTags").addEventListener("click", ()=>tagsInput.focus());
document.getElementById("themeToggle").addEventListener("click", ()=>{
  const next = document.body.dataset.theme === "light" ? "dark" : "light";
  document.body.dataset.theme = next;
  localStorage.setItem("draft-theme", next);
  document.getElementById("themeToggle").textContent = next === "light" ? "☾" : "☀";
});
document.getElementById("exportBtn").addEventListener("click", ()=>{
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHTML(titleInput.value)}</title></head><body><h1>${escapeHTML(titleInput.value)}</h1>${editor.innerHTML}</body></html>`;
  const blob = new Blob([html],{type:"text/html"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download=(titleInput.value.trim() || "document")+".html"; a.click();
  URL.revokeObjectURL(url); toast("HTML document exported");
});
document.addEventListener("keydown", e=>{
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="s") {e.preventDefault();clearTimeout(saveTimer);saveDocument();}
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="n") {e.preventDefault();createDocument();}
});
window.addEventListener("beforeunload", e=>{
  if (saveStatus.textContent.includes("Unsaved")) { e.preventDefault(); e.returnValue=""; }
});
async function init() {
  const theme = localStorage.getItem("draft-theme") || "light";
  document.body.dataset.theme = theme;
  document.getElementById("themeToggle").textContent = theme === "light" ? "☾" : "☀";
  try {
    const docs = await refreshList();
    if (docs.length) await openDocument(docs[0].id);
    else {
      const doc = await request("/documents",{method:"POST",body:JSON.stringify({title:"Untitled document",content:"<h1>Welcome to Draft.</h1><p>A clean space for your thoughts, ideas and notes.</p><p>Click here and start writing. Your changes are saved automatically.</p>",tags:""})});
      await openDocument(doc.id);
    }
  } catch(e) { toast("Backend connection failed. Start the FastAPI server."); setStatus("Offline"); }
}
init();
