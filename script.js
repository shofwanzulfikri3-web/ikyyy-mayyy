/* ============================================================
   Ikyyy ❤️ Mayyy — app logic (versi Supabase)
   Data tersimpan permanen di Supabase (Postgres + Storage),
   bisa diakses dari device manapun. Auto-refresh tiap 5 detik
   biar terasa hampir real-time tanpa setup tambahan.
   ============================================================ */

const AUTH_USER = "ikyyy";
const AUTH_PASS = "mayyy123";
const PHOTOS_BUCKET = "photos";
const POLL_INTERVAL_MS = 5000;

let pollTimer = null;

/* ---------- helpers ---------- */
function showToast(msg){
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(()=> toast.classList.remove("show"), 2200);
}

function setLoading(isLoading, text){
  const overlay = document.getElementById("loadingOverlay");
  if(text) overlay.querySelector("p").textContent = text;
  overlay.classList.toggle("show", isLoading);
}

/* ============================================================
   Floating background hearts
   ============================================================ */
function spawnBgHearts(){
  const wrap = document.getElementById("bgHearts");
  const symbols = ["❤️","💗","💕","💖"];
  const count = 14;
  for(let i=0;i<count;i++){
    const span = document.createElement("span");
    span.textContent = symbols[Math.floor(Math.random()*symbols.length)];
    span.style.left = Math.random()*100 + "%";
    span.style.fontSize = (0.9 + Math.random()*1.3) + "rem";
    const duration = 10 + Math.random()*14;
    span.style.animationDuration = duration + "s";
    span.style.animationDelay = (Math.random()*duration) + "s";
    wrap.appendChild(span);
  }
}

/* ============================================================
   Auth
   - login "ikyyy"/"mayyy123" cuma gerbang tampilan di browser ini.
   - Supabase pakai anon key + RLS policy "allow all" (lihat
     PANDUAN_SETUP.md), jadi gak perlu login terpisah ke Supabase.
   ============================================================ */
function login(){
  const u = document.getElementById("username").value.trim();
  const p = document.getElementById("password").value.trim();
  const errEl = document.getElementById("loginError");

  if(u === AUTH_USER && p === AUTH_PASS){
    errEl.textContent = "";
    sessionStorage.setItem("im_session", "1");
    enterApp();
  } else {
    errEl.textContent = "Username atau password salah, coba lagi ya 💔";
  }
}

function logout(){
  sessionStorage.removeItem("im_session");
  if(pollTimer) clearInterval(pollTimer);
  document.getElementById("app").style.display = "none";
  document.getElementById("loginPage").style.display = "flex";
  document.getElementById("username").value = "";
  document.getElementById("password").value = "";
}

async function enterApp(){
  document.getElementById("loginPage").style.display = "none";
  document.getElementById("app").style.display = "flex";

  setLoading(true, "Menghubungkan ke server...");
  try{
    await refreshAll();
    if(!pollTimer){
      pollTimer = setInterval(refreshAll, POLL_INTERVAL_MS);
    }
  }catch(e){
    console.error(e);
    showToast("Gagal konek ke server, cek koneksi / config Supabase 😢");
  }finally{
    setLoading(false);
  }
}

async function refreshAll(){
  await Promise.all([
    loadLove(),
    loadComments(),
    loadDiary(),
    loadGallery()
  ]);
}

/* ============================================================
   Gallery / upload foto  (Supabase Storage)
   ============================================================ */
async function loadGallery(){
  const { data, error } = await sb.storage.from(PHOTOS_BUCKET).list("", {
    sortBy: { column: "created_at", order: "desc" }
  });
  if(error){ console.error(error); return; }

  const gallery = document.getElementById("gallery");
  const empty = document.getElementById("galleryEmpty");
  const files = (data || []).filter(f => f.name !== ".emptyFolderPlaceholder");

  // hindari re-render kalau jumlah file sama (kurangi flicker)
  if(gallery.dataset.count === String(files.length) && gallery.children.length){
    return;
  }
  gallery.dataset.count = String(files.length);
  gallery.innerHTML = "";
  empty.style.display = files.length ? "none" : "block";

  files.forEach((file, idx)=>{
    const { data: urlData } = sb.storage.from(PHOTOS_BUCKET).getPublicUrl(file.name);

    const card = document.createElement("div");
    card.className = "photo-card";
    card.style.setProperty("--tilt", (idx % 2 === 0 ? "-2deg" : "2deg"));

    const img = document.createElement("img");
    img.src = urlData.publicUrl;
    img.alt = "Kenangan foto";

    const del = document.createElement("button");
    del.className = "photo-remove";
    del.textContent = "✕";
    del.setAttribute("aria-label","Hapus foto");
    del.onclick = ()=> removePhoto(file.name);

    card.appendChild(img);
    card.appendChild(del);
    gallery.appendChild(card);
  });

  document.getElementById("statPhotos").textContent = files.length;
}

document.addEventListener("DOMContentLoaded", ()=>{
  const photoInput = document.getElementById("photoInput");
  if(photoInput){
    photoInput.addEventListener("change", async (e)=>{
      const files = Array.from(e.target.files || []);
      if(!files.length) return;

      showToast("Mengupload foto...");
      for(const file of files){
        try{
          const path = `${Date.now()}_${file.name}`;
          const { error } = await sb.storage.from(PHOTOS_BUCKET).upload(path, file);
          if(error) throw error;
        }catch(err){
          console.error(err);
          showToast("Gagal upload salah satu foto 😢");
        }
      }
      document.getElementById("gallery").dataset.count = "";
      await loadGallery();
      showToast("Foto berhasil diupload 📸");
      photoInput.value = "";
    });
  }
});

async function removePhoto(fileName){
  try{
    const { error } = await sb.storage.from(PHOTOS_BUCKET).remove([fileName]);
    if(error) throw error;
    document.getElementById("gallery").dataset.count = "";
    await loadGallery();
    showToast("Foto dihapus");
  }catch(e){
    console.error(e);
    showToast("Gagal hapus foto 😢");
  }
}

/* ============================================================
   Love counter (Postgres table: love)
   ============================================================ */
async function loadLove(){
  const { data, error } = await sb.from("love").select("count").eq("id", 1).single();
  if(error){ console.error(error); return; }
  const love = data ? data.count : 0;
  document.getElementById("loveCount").textContent = love;
  document.getElementById("statLove").textContent = love;
}

async function addLove(){
  burstMiniHeart();
  const heart = document.getElementById("loveHeart");
  heart.style.transform = "scale(0.8)";
  setTimeout(()=>{ heart.style.transform = ""; }, 140);

  try{
    const { data } = await sb.from("love").select("count").eq("id", 1).single();
    const current = data ? data.count : 0;
    const { error } = await sb.from("love").update({ count: current + 1 }).eq("id", 1);
    if(error) throw error;
    await loadLove();
  }catch(e){
    console.error(e);
    showToast("Gagal menyimpan love 😢");
  }
}

function burstMiniHeart(){
  const heart = document.getElementById("loveHeart");
  const rect = heart.getBoundingClientRect();
  const mini = document.createElement("span");
  mini.className = "mini-heart";
  mini.textContent = "❤️";
  mini.style.left = (rect.left + rect.width/2 - 10 + (Math.random()*40-20)) + "px";
  mini.style.top = (rect.top) + "px";
  document.body.appendChild(mini);
  setTimeout(()=> mini.remove(), 1000);
}

/* ============================================================
   Komentar (Postgres table: comments)
   ============================================================ */
async function loadComments(){
  const { data, error } = await sb.from("comments")
    .select("id, text, created_at")
    .order("created_at", { ascending: false });
  if(error){ console.error(error); return; }

  const list = document.getElementById("comments");
  const empty = document.getElementById("commentsEmpty");
  list.innerHTML = "";
  empty.style.display = data.length ? "none" : "block";

  data.forEach(c=>{
    const li = document.createElement("li");

    const textWrap = document.createElement("div");
    const textEl = document.createElement("span");
    textEl.textContent = c.text;
    const meta = document.createElement("span");
    meta.className = "comment-meta";
    meta.textContent = new Date(c.created_at).toLocaleString("id-ID", { dateStyle:"medium", timeStyle:"short" });
    textWrap.appendChild(textEl);
    textWrap.appendChild(meta);

    const del = document.createElement("button");
    del.className = "comment-del";
    del.textContent = "✕";
    del.setAttribute("aria-label","Hapus komentar");
    del.onclick = ()=> removeComment(c.id);

    li.appendChild(textWrap);
    li.appendChild(del);
    list.appendChild(li);
  });

  document.getElementById("statComments").textContent = data.length;
}

async function addComment(){
  const input = document.getElementById("commentInput");
  const text = input.value.trim();
  if(!text) return;

  input.value = "";
  try{
    const { error } = await sb.from("comments").insert({ text });
    if(error) throw error;
    await loadComments();
  }catch(e){
    console.error(e);
    showToast("Gagal kirim komentar 😢");
  }
}

async function removeComment(id){
  try{
    const { error } = await sb.from("comments").delete().eq("id", id);
    if(error) throw error;
    await loadComments();
  }catch(e){
    console.error(e);
    showToast("Gagal hapus komentar 😢");
  }
}

/* ============================================================
   Diary (Postgres table: diary, satu baris bersama)
   ============================================================ */
async function loadDiary(){
  const { data, error } = await sb.from("diary").select("text").eq("id", 1).single();
  if(error){ console.error(error); return; }

  const textarea = document.getElementById("diaryText");
  // jangan menimpa kalau lagi fokus diketik
  if(document.activeElement !== textarea){
    textarea.value = data ? (data.text || "") : "";
  }
}

async function saveDiary(){
  const text = document.getElementById("diaryText").value;
  try{
    const { error } = await sb.from("diary")
      .update({ text, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if(error) throw error;

    const saved = document.getElementById("diarySaved");
    saved.classList.add("show");
    setTimeout(()=> saved.classList.remove("show"), 1800);
    showToast("Diary tersimpan 💾");
  }catch(e){
    console.error(e);
    showToast("Gagal menyimpan diary 😢");
  }
}

/* ============================================================
   Sidebar navigation (active link + smooth scroll + mobile toggle)
   ============================================================ */
document.addEventListener("DOMContentLoaded", ()=>{
  const navLinks = document.querySelectorAll(".nav-link");
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");
  const hamburger = document.getElementById("hamburgerBtn");

  navLinks.forEach(link=>{
    link.addEventListener("click", (e)=>{
      e.preventDefault();
      const target = document.getElementById(link.dataset.target);
      if(target) target.scrollIntoView({ behavior:"smooth", block:"start" });
      navLinks.forEach(l=> l.classList.remove("active"));
      link.classList.add("active");
      closeSidebar();
    });
  });

  function openSidebar(){
    sidebar.classList.add("open");
    overlay.classList.add("show");
  }
  function closeSidebar(){
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  }
  if(hamburger){
    hamburger.addEventListener("click", ()=>{
      sidebar.classList.contains("open") ? closeSidebar() : openSidebar();
    });
  }
  if(overlay){
    overlay.addEventListener("click", closeSidebar);
  }

  const sections = document.querySelectorAll(".main section[id]");
  const observer = new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        navLinks.forEach(l=>{
          l.classList.toggle("active", l.dataset.target === entry.target.id);
        });
      }
    });
  }, { rootMargin: "-30% 0px -55% 0px" });
  sections.forEach(s=> observer.observe(s));
});

/* ============================================================
   Init
   ============================================================ */
document.addEventListener("DOMContentLoaded", ()=>{
  spawnBgHearts();
  if(sessionStorage.getItem("im_session") === "1"){
    enterApp();
  }
});
