import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyD78Ng04iACIPpdWIS-v-HB7ghWcvSlBrE",
  authDomain: "iglesia-85904.firebaseapp.com",
  projectId: "iglesia-85904",
  storageBucket: "iglesia-85904.firebasestorage.app",
  messagingSenderId: "847682760100",
  appId: "1:847682760100:web:4a22f96cc56a9e7100e531",
  measurementId: "G-PETMDZBL8W"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

// ==========================================================================
// Utilidades de seguridad y validación de videos (YouTube / Facebook)
// ==========================================================================
function sanitizeUrl(raw, { allowDataImage = false } = {}) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (allowDataImage && /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

/** Comprime una imagen local a WebP/JPEG para guardarla directamente en Firestore sin Storage. */
async function compressImageToDataUrl(file, maxBytes = 320000) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = objectUrl;
    });

    const attempts = [
      { maxDim: 900, quality: 0.78 },
      { maxDim: 800, quality: 0.62 },
      { maxDim: 680, quality: 0.5 },
      { maxDim: 520, quality: 0.42 },
    ];

    for (const { maxDim, quality } of attempts) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      let dataUrl = canvas.toDataURL('image/webp', quality);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length <= maxBytes) {
        return dataUrl;
      }
    }

    throw new Error('La imagen sigue siendo muy pesada después de comprimir.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function parseYouTubeEmbed(rawUrl) {
  const safe = sanitizeUrl(rawUrl);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    const allowed = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com']);
    if (!allowed.has(host)) return null;

    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else {
      const m = parsed.pathname.match(/^\/(?:live|embed|shorts)\/([a-zA-Z0-9_-]{11})/);
      if (m) videoId = m[1];
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
    return {
      platform: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    };
  } catch {
    return null;
  }
}

function parseFacebookEmbed(rawUrl) {
  const safe = sanitizeUrl(rawUrl);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    const allowed = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch']);
    if (!allowed.has(host)) return null;

    const cleanHref = `https://${host === 'fb.watch' ? 'fb.watch' : 'www.facebook.com'}${parsed.pathname}${parsed.search}`;
    return {
      platform: 'facebook',
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanHref)}&show_text=false&width=560`,
      watchUrl: cleanHref,
      thumbnailUrl: ''
    };
  } catch {
    return null;
  }
}

function detectVideo(rawUrl) {
  return parseYouTubeEmbed(rawUrl) || parseFacebookEmbed(rawUrl);
}

function sanitizeFileName(name) {
  return String(name || 'imagen')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
}

function showToast(message, type = 'info') {
  if (window.mostrarToast) {
    window.mostrarToast(message, type);
    return;
  }
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

// ==========================================================================
// Referencias DOM
// ==========================================================================
const loginForm = document.getElementById('loginForm');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');
const loginSection = document.getElementById('loginSection');
const adminPanel = document.getElementById('adminPanel');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const newEventForm = document.getElementById('newEventForm');
const eventFormTitle = document.getElementById('eventFormTitle');
const cancelEditEventBtn = document.getElementById('cancelEditEventBtn');
const eventImageFile = document.getElementById('eventImageFile');
const eventImageUrl = document.getElementById('eventImageUrl');
const imagePreview = document.getElementById('imagePreview');
const submitBtn = document.getElementById('submitBtn');
const eventsList = document.getElementById('eventsList');
const eventsCount = document.getElementById('eventsCount');
const newVideoForm = document.getElementById('newVideoForm');
const videoUrlInput = document.getElementById('videoUrl');
const videoSubmitBtn = document.getElementById('videoSubmitBtn');
const videoPreviewBox = document.getElementById('videoPreviewBox');
const videosListAdmin = document.getElementById('videosListAdmin');
const videosCount = document.getElementById('videosCount');
const messagesList = document.getElementById('messagesList');
const messagesCount = document.getElementById('messagesCount');
const msgSearch = document.getElementById('msgSearch');
const msgFilterStatus = document.getElementById('msgFilterStatus');
const liveConfigForm = document.getElementById('liveConfigForm');
const liveSaveStatus = document.getElementById('liveSaveStatus');
const statEvents = document.getElementById('statEvents');
const statVideos = document.getElementById('statVideos');
const statPendingMsgs = document.getElementById('statPendingMsgs');
const statLiveState = document.getElementById('statLiveState');

let unsubEventos = null;
let unsubVideos = null;
let unsubMensajes = null;
let cachedMessages = [];
let currentPreviewObjectUrl = null;
let editingEventId = null;
let editingEventOriginalImage = '';

function cleanupListeners() {
  if (typeof unsubEventos === 'function') { unsubEventos(); unsubEventos = null; }
  if (typeof unsubVideos === 'function') { unsubVideos(); unsubVideos = null; }
  if (typeof unsubMensajes === 'function') { unsubMensajes(); unsubMensajes = null; }
}

// ==========================================================================
// Pestañas del panel
// ==========================================================================
document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.add('hidden'));
    btn.classList.add('active');
    const target = document.getElementById(btn.getAttribute('data-tab'));
    if (target) target.classList.remove('hidden');
  });
});

// ==========================================================================
// Vista previa de imagen de evento
// ==========================================================================
function clearPreview() {
  if (currentPreviewObjectUrl) {
    URL.revokeObjectURL(currentPreviewObjectUrl);
    currentPreviewObjectUrl = null;
  }
  if (imagePreview) {
    imagePreview.src = '';
    imagePreview.classList.add('hidden');
  }
}

if (eventImageFile && imagePreview) {
  eventImageFile.addEventListener('change', () => {
    const file = eventImageFile.files[0];
    if (!file) { clearPreview(); return; }

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      showToast('Solo se permiten imágenes JPG, PNG, WebP o GIF.', 'error');
      eventImageFile.value = '';
      clearPreview();
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast('La imagen no debe superar los 5 MB.', 'error');
      eventImageFile.value = '';
      clearPreview();
      return;
    }

    if (currentPreviewObjectUrl) URL.revokeObjectURL(currentPreviewObjectUrl);
    currentPreviewObjectUrl = URL.createObjectURL(file);
    imagePreview.src = currentPreviewObjectUrl;
    imagePreview.classList.remove('hidden');
  });
}

if (eventImageUrl && imagePreview) {
  eventImageUrl.addEventListener('input', () => {
    if (eventImageFile && eventImageFile.files[0]) return;
    const safe = sanitizeUrl(eventImageUrl.value);
    if (safe) {
      imagePreview.src = safe;
      imagePreview.classList.remove('hidden');
    } else {
      clearPreview();
    }
  });
}

// ==========================================================================
// Vista previa de video YouTube / Facebook en el admin
// ==========================================================================
if (videoUrlInput && videoPreviewBox) {
  videoUrlInput.addEventListener('input', () => {
    const parsed = detectVideo(videoUrlInput.value);
    videoPreviewBox.innerHTML = '';
    if (!parsed) {
      videoPreviewBox.classList.add('hidden');
      return;
    }
    const badge = document.createElement('div');
    badge.className = 'video-preview-label';
    badge.textContent = parsed.platform === 'facebook'
      ? 'Video detectado: Facebook Live / Video'
      : 'Video detectado: YouTube';
    const iframe = document.createElement('iframe');
    iframe.src = parsed.embedUrl;
    iframe.title = 'Vista previa del video';
    iframe.allowFullscreen = true;
    iframe.style.width = '100%';
    iframe.style.aspectRatio = '16 / 9';
    iframe.style.border = '0';
    iframe.style.borderRadius = '10px';
    videoPreviewBox.append(badge, iframe);
    videoPreviewBox.classList.remove('hidden');
  });
}

// ==========================================================================
// Autenticación
// ==========================================================================
onAuthStateChanged(auth, (user) => {
  cleanupListeners();
  if (user) {
    loginSection.classList.add('hidden');
    adminPanel.classList.remove('hidden');
    const adminEmailBadge = document.getElementById('adminEmailBadge');
    if (adminEmailBadge) adminEmailBadge.textContent = user.email || 'Administrador';
    cargarEventosAdmin();
    cargarVideosAdmin();
    cargarConfigVivo();
    cargarMensajesAdmin();
  } else {
    adminPanel.classList.add('hidden');
    loginSection.classList.remove('hidden');
    cachedMessages = [];
  }
});

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.textContent = '';
    if (loginSubmitBtn) {
      loginSubmitBtn.disabled = true;
      loginSubmitBtn.textContent = 'Verificando...';
    }
    try {
      await signInWithEmailAndPassword(
        auth,
        document.getElementById('adminUser').value.trim(),
        document.getElementById('adminPass').value
      );
      showToast('Sesión iniciada correctamente', 'success');
    } catch {
      loginError.textContent = 'Datos incorrectos. Verifica tu correo y contraseña.';
    } finally {
      if (loginSubmitBtn) {
        loginSubmitBtn.disabled = false;
        loginSubmitBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Ingresar al Panel';
      }
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    cleanupListeners();
    try {
      await signOut(auth);
      showToast('Sesión cerrada', 'info');
    } catch {
      showToast('Error al cerrar sesión', 'error');
    }
  });
}

// ==========================================================================
// Gestión de Eventos (Crear, Editar y Eliminar + limpieza en Storage)
// ==========================================================================
function resetEventFormMode() {
  editingEventId = null;
  editingEventOriginalImage = '';
  if (newEventForm) newEventForm.reset();
  clearPreview();
  if (eventFormTitle) eventFormTitle.textContent = 'Publicar Nuevo Evento';
  if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Publicar Evento';
  if (cancelEditEventBtn) cancelEditEventBtn.classList.add('hidden');
}

if (cancelEditEventBtn) {
  cancelEditEventBtn.addEventListener('click', resetEventFormMode);
}

async function deleteStorageImageIfOwned(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (!imageUrl.includes('firebasestorage.googleapis.com') && !imageUrl.includes('firebasestorage.app')) return;
  try {
    const fileRef = ref(storage, imageUrl);
    await deleteObject(fileRef);
  } catch {
    // Si ya no existe o no es una ruta válida del bucket, ignorar silenciosamente
  }
}

if (newEventForm) {
  newEventForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = eventImageFile.files[0];
    const urlInput = eventImageUrl.value.trim();
    let imageUrl = editingEventId ? editingEventOriginalImage : '';

    const titulo = document.getElementById('eventTitle').value.trim();
    const fecha = document.getElementById('eventDate').value.trim();
    const horario = document.getElementById('eventTime').value.trim();
    const descripcion = document.getElementById('eventDesc').value.trim();

    if (!titulo || !fecha || !horario || !descripcion) {
      showToast('Completa todos los campos obligatorios.', 'error');
      return;
    }

    if (file) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        showToast('Formato de imagen no permitido.', 'error');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        showToast('La imagen supera el límite de 5 MB.', 'error');
        return;
      }
    } else if (urlInput !== '') {
      const safeExternal = sanitizeUrl(urlInput);
      if (!safeExternal) {
        showToast('La URL de imagen debe iniciar con https:// o http://', 'error');
        return;
      }
      if (safeExternal.length > 1000) {
        showToast('La URL de imagen es demasiado larga (máximo 1000 caracteres).', 'error');
        return;
      }
      imageUrl = safeExternal;
    } else if (editingEventId && urlInput === '' && !editingEventOriginalImage.startsWith('data:')) {
      imageUrl = '';
    }

    submitBtn.disabled = true;
    submitBtn.textContent = editingEventId ? 'Guardando...' : 'Publicando...';

    try {
      if (file) {
        try {
          imageUrl = await compressImageToDataUrl(file);
        } catch (imgErr) {
          console.error('Error al comprimir imagen:', imgErr);
          showToast(imgErr?.message || 'No se pudo procesar la imagen seleccionada.', 'error');
          return;
        }
      }

      if (editingEventId) {
        await updateDoc(doc(db, "eventos", editingEventId), {
          titulo,
          fecha,
          horario,
          imagen: imageUrl,
          descripcion,
          actualizadoEn: serverTimestamp()
        });
        showToast('¡Evento actualizado con éxito!', 'success');
      } else {
        await addDoc(collection(db, "eventos"), {
          titulo,
          fecha,
          horario,
          imagen: imageUrl,
          descripcion,
          creadoEn: serverTimestamp()
        });
        showToast('¡Evento publicado con éxito!', 'success');
      }

      resetEventFormMode();
    } catch (err) {
      console.error('Error al guardar evento en Firestore:', err);
      const code = err?.code || '';
      if (code === 'permission-denied') {
        showToast('Permiso denegado en Firestore. Revisa tu sesión o las reglas de firestore.rules.', 'error');
      } else {
        showToast(`No se pudo guardar el evento (${code || 'error de conexión'}).`, 'error');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = editingEventId
        ? '<i class="fa-solid fa-floppy-disk"></i> Guardar Cambios'
        : '<i class="fa-solid fa-plus"></i> Publicar Evento';
    }
  });
}

function cargarEventosAdmin() {
  unsubEventos = onSnapshot(
    collection(db, "eventos"),
    (snapshot) => {
      eventsList.innerHTML = '';
      if (eventsCount) eventsCount.textContent = String(snapshot.size);
      if (statEvents) statEvents.textContent = String(snapshot.size);

      if (snapshot.empty) {
        const empty = document.createElement('p');
        empty.style.color = 'var(--text-light)';
        empty.textContent = 'No hay eventos registrados actualmente.';
        eventsList.appendChild(empty);
        return;
      }

      const fragment = document.createDocumentFragment();
      snapshot.forEach((docSnap) => {
        const ev = docSnap.data();
        const row = document.createElement('div');
        row.className = 'event-row';

        const info = document.createElement('div');
        info.className = 'event-info';

        const safeImg = sanitizeUrl(ev.imagen, { allowDataImage: true });
        if (safeImg) {
          const img = document.createElement('img');
          img.src = safeImg;
          img.className = 'event-thumb';
          img.alt = typeof ev.titulo === 'string' ? ev.titulo : 'Evento';
          img.referrerPolicy = 'no-referrer';
          info.appendChild(img);
        } else {
          const ph = document.createElement('div');
          ph.className = 'event-thumb event-thumb-empty';
          const icon = document.createElement('i');
          icon.className = 'fa-regular fa-image';
          ph.appendChild(icon);
          info.appendChild(ph);
        }

        const textWrap = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = typeof ev.titulo === 'string' ? ev.titulo : 'Sin título';
        const meta = document.createElement('div');
        meta.className = 'event-meta';
        meta.textContent = `${ev.fecha || ''} — ${ev.horario || ''}`;
        textWrap.append(title, meta);
        info.appendChild(textWrap);

        const actions = document.createElement('div');
        actions.className = 'row-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-edit';
        const editIcon = document.createElement('i');
        editIcon.className = 'fa-solid fa-pen-to-square';
        editBtn.append(editIcon, document.createTextNode(' Editar'));
        editBtn.addEventListener('click', () => {
          editingEventId = docSnap.id;
          editingEventOriginalImage = safeImg || '';
          document.getElementById('eventTitle').value = typeof ev.titulo === 'string' ? ev.titulo : '';
          document.getElementById('eventDate').value = typeof ev.fecha === 'string' ? ev.fecha : '';
          document.getElementById('eventTime').value = typeof ev.horario === 'string' ? ev.horario : '';
          document.getElementById('eventDesc').value = typeof ev.descripcion === 'string' ? ev.descripcion : '';
          if (eventImageFile) eventImageFile.value = '';
          if (eventImageUrl) eventImageUrl.value = safeImg.startsWith('data:') ? '' : (safeImg || '');
          if (safeImg && imagePreview) {
            imagePreview.src = safeImg;
            imagePreview.classList.remove('hidden');
          } else {
            clearPreview();
          }
          if (eventFormTitle) eventFormTitle.textContent = 'Editar Evento';
          if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Cambios';
          if (cancelEditEventBtn) cancelEditEventBtn.classList.remove('hidden');
          newEventForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-delete';
        const trash = document.createElement('i');
        trash.className = 'fa-solid fa-trash-can';
        delBtn.append(trash, document.createTextNode(' Eliminar'));
        delBtn.addEventListener('click', async () => {
          if (!confirm(`¿Eliminar el evento "${title.textContent}"?`)) return;
          try {
            await deleteDoc(doc(db, "eventos", docSnap.id));
            await deleteStorageImageIfOwned(ev.imagen);
            if (editingEventId === docSnap.id) resetEventFormMode();
            showToast('Evento eliminado', 'success');
          } catch {
            showToast('Error al eliminar el evento.', 'error');
          }
        });

        actions.append(editBtn, delBtn);
        row.append(info, actions);
        fragment.appendChild(row);
      });
      eventsList.appendChild(fragment);
    },
    () => {
      eventsList.innerHTML = '';
      const p = document.createElement('p');
      p.textContent = 'No se pudieron cargar los eventos. Revisa las reglas de Firestore.';
      eventsList.appendChild(p);
    }
  );
}

// ==========================================================================
// Gestión de Transmisiones y Prédicas (YouTube + Facebook)
// ==========================================================================
if (newVideoForm) {
  newVideoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const titulo = document.getElementById('videoTitle').value.trim();
    const predicador = document.getElementById('videoSpeaker').value.trim();
    const fecha = document.getElementById('videoDate').value.trim();
    const rawUrl = videoUrlInput.value.trim();
    const parsed = detectVideo(rawUrl);

    if (!titulo) {
      showToast('Escribe un título para el video.', 'error');
      return;
    }
    if (!parsed) {
      showToast('Pega un enlace válido de YouTube o Facebook Live/Video.', 'error');
      return;
    }

    videoSubmitBtn.disabled = true;
    videoSubmitBtn.textContent = 'Guardando...';

    try {
      await addDoc(collection(db, "videos"), {
        titulo: titulo.slice(0, 120),
        predicador: predicador.slice(0, 80),
        fecha: fecha.slice(0, 40),
        plataforma: parsed.platform,
        url: parsed.watchUrl,
        creadoEn: serverTimestamp()
      });

      newVideoForm.reset();
      if (videoPreviewBox) {
        videoPreviewBox.innerHTML = '';
        videoPreviewBox.classList.add('hidden');
      }
      showToast('¡Video agregado a Transmisiones!', 'success');
    } catch {
      showToast('No se pudo guardar el video. Revisa tus reglas de Firestore.', 'error');
    } finally {
      videoSubmitBtn.disabled = false;
      videoSubmitBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Agregar Video';
    }
  });
}

function renderVideosAdminList(docs) {
  if (!videosListAdmin) return;
  videosListAdmin.innerHTML = '';
  if (videosCount) videosCount.textContent = String(docs.length);
  if (statVideos) statVideos.textContent = String(docs.length);

  if (docs.length === 0) {
    const p = document.createElement('p');
    p.style.color = 'var(--text-light)';
    p.textContent = 'Aún no has agregado videos de YouTube o Facebook.';
    videosListAdmin.appendChild(p);
    return;
  }

  const fragment = document.createDocumentFragment();
  docs.forEach((docSnap) => {
    const v = docSnap.data();
    const isFb = v.plataforma === 'facebook';
    const row = document.createElement('div');
    row.className = 'event-row';

    const info = document.createElement('div');
    info.className = 'event-info';

    const badge = document.createElement('div');
    badge.className = `event-thumb video-badge-thumb ${isFb ? 'fb' : 'yt'}`;
    const icon = document.createElement('i');
    icon.className = isFb ? 'fa-brands fa-facebook-f' : 'fa-brands fa-youtube';
    badge.appendChild(icon);

    const textWrap = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = typeof v.titulo === 'string' ? v.titulo : 'Sin título';
    const meta = document.createElement('div');
    meta.className = 'event-meta';
    meta.textContent = [isFb ? 'Facebook' : 'YouTube', v.predicador, v.fecha].filter(Boolean).join(' · ');
    textWrap.append(title, meta);

    info.append(badge, textWrap);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-delete';
    const trash = document.createElement('i');
    trash.className = 'fa-solid fa-trash-can';
    delBtn.append(trash, document.createTextNode(' Eliminar'));
    delBtn.addEventListener('click', async () => {
      if (!confirm(`¿Eliminar el video "${title.textContent}"?`)) return;
      try {
        await deleteDoc(doc(db, "videos", docSnap.id));
        showToast('Video eliminado', 'success');
      } catch {
        showToast('No se pudo eliminar el video.', 'error');
      }
    });

    row.append(info, delBtn);
    fragment.appendChild(row);
  });

  videosListAdmin.appendChild(fragment);
}

function cargarVideosAdmin() {
  if (!videosListAdmin) return;
  const q = query(collection(db, "videos"), orderBy("creadoEn", "desc"));
  unsubVideos = onSnapshot(
    q,
    (snapshot) => renderVideosAdminList(snapshot.docs),
    () => {
      unsubVideos = onSnapshot(
        collection(db, "videos"),
        (snap) => renderVideosAdminList(snap.docs),
        () => {
          videosListAdmin.innerHTML = '';
          const p = document.createElement('p');
          p.textContent = 'No se pudieron cargar los videos. Asegúrate de aplicar las reglas actualizadas de firestore.rules.';
          videosListAdmin.appendChild(p);
        }
      );
    }
  );
}

// ==========================================================================
// Banner EN VIVO + Enlace Facebook Live + WhatsApp opcional
// ==========================================================================
async function cargarConfigVivo() {
  try {
    const snap = await getDoc(doc(db, "configuracion", "bannerVivo"));
    if (snap.exists()) {
      const d = snap.data();
      const isLive = Boolean(d.activo);
      document.getElementById('liveActivo').checked = isLive;
      document.getElementById('liveMensaje').value = typeof d.mensaje === 'string' ? d.mensaje : '';
      document.getElementById('liveEnlace').value = sanitizeUrl(d.enlace) || 'https://www.youtube.com/@ALTOREFUGIOINTERNACIONALCOMALC';
      const fbEl = document.getElementById('liveFbEnlace');
      if (fbEl) fbEl.value = sanitizeUrl(d.fbEnlace) || '';
      const waEl = document.getElementById('churchWhatsapp');
      if (waEl) waEl.value = typeof d.whatsapp === 'string' ? d.whatsapp : '';
      if (statLiveState) {
        statLiveState.textContent = isLive ? 'EN VIVO' : 'Apagado';
        statLiveState.style.color = isLive ? 'var(--rose-600)' : 'var(--text-light)';
      }
    }
  } catch {
    showToast('No se pudo leer la configuración del banner en vivo.', 'error');
  }
}

if (liveConfigForm) {
  liveConfigForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawLink = document.getElementById('liveEnlace').value.trim();
    const safeLink = sanitizeUrl(rawLink);
    const rawFb = document.getElementById('liveFbEnlace')?.value.trim() || '';
    const safeFb = rawFb ? parseFacebookEmbed(rawFb)?.watchUrl || '' : '';
    const whatsappClean = (document.getElementById('churchWhatsapp')?.value || '').replace(/\D/g, '').slice(0, 15);
    const isLive = document.getElementById('liveActivo').checked;

    if (rawLink !== '' && !safeLink) {
      showToast('El enlace principal debe ser una URL válida (https://...).', 'error');
      return;
    }
    if (rawFb !== '' && !safeFb) {
      showToast('El enlace de Facebook debe ser de facebook.com o fb.watch.', 'error');
      return;
    }

    try {
      await setDoc(doc(db, "configuracion", "bannerVivo"), {
        activo: isLive,
        mensaje: document.getElementById('liveMensaje').value.trim().slice(0, 180),
        enlace: safeLink || 'https://www.youtube.com/@ALTOREFUGIOINTERNACIONALCOMALC',
        fbEnlace: safeFb,
        whatsapp: whatsappClean,
        actualizadoEn: serverTimestamp()
      });
      if (statLiveState) {
        statLiveState.textContent = isLive ? 'EN VIVO' : 'Apagado';
        statLiveState.style.color = isLive ? 'var(--rose-600)' : 'var(--text-light)';
      }
      liveSaveStatus.className = 'form-status success';
      liveSaveStatus.textContent = '¡Configuración actualizada en tiempo real!';
      showToast('Configuración guardada', 'success');
      setTimeout(() => { liveSaveStatus.textContent = ''; }, 3000);
    } catch {
      liveSaveStatus.className = 'form-status error';
      liveSaveStatus.textContent = 'No se pudo guardar. Verifica permisos en Firestore.';
    }
  });
}

// ==========================================================================
// Mensajes y Peticiones de Oración
// ==========================================================================
function renderMessages() {
  const filter = (msgSearch?.value || '').trim().toLowerCase();
  const statusFilter = msgFilterStatus?.value || 'all';
  const pendingCount = cachedMessages.filter((m) => !m.atendido).length;

  const filtered = cachedMessages.filter((item) => {
    if (statusFilter === 'pending' && item.atendido) return false;
    if (statusFilter === 'attended' && !item.atendido) return false;
    if (!filter) return true;
    return [item.nombre, item.contacto, item.tipo, item.mensaje]
      .some((v) => String(v || '').toLowerCase().includes(filter));
  });

  messagesList.innerHTML = '';
  if (messagesCount) messagesCount.textContent = String(cachedMessages.length);
  if (statPendingMsgs) statPendingMsgs.textContent = String(pendingCount);

  if (filtered.length === 0) {
    const p = document.createElement('p');
    p.style.color = 'var(--text-light)';
    p.textContent = cachedMessages.length === 0
      ? 'Aún no has recibido mensajes desde la página.'
      : 'Ningún mensaje coincide con tu búsqueda o filtro.';
    messagesList.appendChild(p);
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((m) => {
    const card = document.createElement('article');
    card.className = m.atendido ? 'msg-card attended' : 'msg-card';

    const header = document.createElement('div');
    header.className = 'msg-header';

    const sender = document.createElement('div');
    const nameEl = document.createElement('strong');
    nameEl.textContent = typeof m.nombre === 'string' ? m.nombre : 'Visitante';
    const sep = document.createTextNode(' • ');
    const contactEl = document.createElement('span');
    contactEl.className = 'msg-contact';
    contactEl.textContent = typeof m.contacto === 'string' ? m.contacto : '';
    sender.append(nameEl, sep, contactEl);

    const tag = document.createElement('span');
    tag.className = 'msg-tag';
    tag.textContent = typeof m.tipo === 'string' && m.tipo ? m.tipo : 'Mensaje';

    header.append(sender, tag);

    const body = document.createElement('p');
    body.className = 'msg-body';
    body.textContent = typeof m.mensaje === 'string' ? m.mensaje : '';

    const footer = document.createElement('div');
    footer.className = 'msg-footer';

    const dateEl = document.createElement('small');
    dateEl.className = 'msg-date';
    dateEl.textContent = `${typeof m.fecha === 'string' ? m.fecha : ''} ${m.atendido ? '· Atendido' : ''}`.trim();

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn-status';
    const checkIcon = document.createElement('i');
    checkIcon.className = m.atendido ? 'fa-solid fa-rotate-left' : 'fa-solid fa-check';
    toggleBtn.append(checkIcon, document.createTextNode(m.atendido ? ' Marcar pendiente' : ' Marcar atendido'));
    toggleBtn.addEventListener('click', async () => {
      try {
        await updateDoc(doc(db, "mensajes", m.id), { atendido: !m.atendido });
        showToast(m.atendido ? 'Mensaje marcado como pendiente' : 'Mensaje marcado como atendido', 'success');
      } catch {
        showToast('No se pudo actualizar el estado del mensaje.', 'error');
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-delete';
    const trash = document.createElement('i');
    trash.className = 'fa-solid fa-trash';
    delBtn.append(trash, document.createTextNode(' Borrar'));
    delBtn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este mensaje?')) return;
      try {
        await deleteDoc(doc(db, "mensajes", m.id));
        showToast('Mensaje eliminado', 'success');
      } catch {
        showToast('No se pudo eliminar el mensaje.', 'error');
      }
    });

    actions.append(toggleBtn, delBtn);
    footer.append(dateEl, actions);
    card.append(header, body, footer);
    fragment.appendChild(card);
  });

  messagesList.appendChild(fragment);
}

if (msgSearch) {
  msgSearch.addEventListener('input', renderMessages);
}
if (msgFilterStatus) {
  msgFilterStatus.addEventListener('change', renderMessages);
}

function notifyIncomingMessages(snapshot, knownIds, isInitialLoad) {
  if (!isInitialLoad) {
    snapshot.docChanges().forEach((change) => {
      if (change.type !== 'added' || knownIds.has(change.doc.id)) return;
      const data = change.doc.data() || {};
      const nombre = data.nombre || 'Visitante';
      const tipo = data.tipo || 'Mensaje';
      const resumen = String(data.mensaje || '').slice(0, 120);
      const title = `Nuevo mensaje de ${nombre}`;
      const body = resumen ? `${tipo}: ${resumen}` : tipo;

      showToast(title, 'info');
      if (window.AndroidAdmin && typeof window.AndroidAdmin.notifyNewMessage === 'function') {
        try {
          window.AndroidAdmin.notifyNewMessage(title, body);
        } catch { /* puente no disponible */ }
      }
    });
  }
  snapshot.docs.forEach((d) => knownIds.add(d.id));
}

function cargarMensajesAdmin() {
  const knownMessageIds = new Set();
  let initialMessagesLoaded = false;

  const q = query(collection(db, "mensajes"), orderBy("creadoEn", "desc"));
  unsubMensajes = onSnapshot(
    q,
    (snapshot) => {
      notifyIncomingMessages(snapshot, knownMessageIds, !initialMessagesLoaded);
      initialMessagesLoaded = true;
      cachedMessages = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderMessages();
    },
    () => {
      unsubMensajes = onSnapshot(
        collection(db, "mensajes"),
        (snap) => {
          notifyIncomingMessages(snap, knownMessageIds, !initialMessagesLoaded);
          initialMessagesLoaded = true;
          cachedMessages = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          renderMessages();
        },
        () => {
          messagesList.innerHTML = '';
          const p = document.createElement('p');
          p.textContent = 'No se pudieron cargar los mensajes. Revisa permisos en Firestore.';
          messagesList.appendChild(p);
        }
      );
    }
  );
}
