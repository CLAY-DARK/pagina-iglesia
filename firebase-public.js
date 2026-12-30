import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD78Ng04iACIPpdWIS-v-HB7ghWcvSlBrE",
  authDomain: "iglesia-85904.firebaseapp.com",
  projectId: "iglesia-85904",
  storageBucket: "iglesia-85904.firebasestorage.app",
  messagingSenderId: "847682760100",
  appId: "1:847682760100:web:4a22f96cc56a9e7100e531"
};

const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/@ALTOREFUGIOINTERNACIONALCOMALC';
const FACEBOOK_PAGE_URL = 'https://www.facebook.com/p/Alto-Refugio-Internacional-Comalcalco-61572669266019/';

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// ==========================================================================
// Sanitización segura de URLs y conversor de embeds YouTube / Facebook
// ==========================================================================
function sanitizeUrl(raw, { allowRelative = false, allowDataImage = false } = {}) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (allowDataImage && /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (allowRelative && !trimmed.includes(':') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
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
      id: videoId,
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
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    const allowed = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch']);
    if (!allowed.has(host)) return null;

    const cleanHref = `https://${host === 'fb.watch' ? 'fb.watch' : 'www.facebook.com'}${parsed.pathname}${parsed.search}`;
    return {
      platform: 'facebook',
      id: cleanHref,
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanHref)}&show_text=false&width=560`,
      watchUrl: cleanHref,
      thumbnailUrl: ''
    };
  } catch {
    return null;
  }
}

function parseVideoEmbed(rawUrl, preferredPlatform = '') {
  if (preferredPlatform === 'youtube') return parseYouTubeEmbed(rawUrl);
  if (preferredPlatform === 'facebook') return parseFacebookEmbed(rawUrl);
  return parseYouTubeEmbed(rawUrl) || parseFacebookEmbed(rawUrl);
}

// ==========================================================================
// 1. Banner EN VIVO + WhatsApp flotante opcional (configuracion/bannerVivo)
// ==========================================================================
const liveBanner = document.getElementById('liveBanner');
const liveBannerText = document.getElementById('liveBannerText');
const liveBannerLink = document.getElementById('liveBannerLink');
const fabWhatsapp = document.getElementById('fabWhatsapp');

let featuredLiveConfig = {
  activo: false,
  mensaje: '',
  enlace: YOUTUBE_CHANNEL_URL,
  fbEnlace: ''
};

onSnapshot(
  doc(db, "configuracion", "bannerVivo"),
  (snap) => {
    if (snap.exists()) {
      const d = snap.data();
      featuredLiveConfig = {
        activo: Boolean(d.activo),
        mensaje: typeof d.mensaje === 'string' ? d.mensaje.trim() : '',
        enlace: sanitizeUrl(d.enlace) || YOUTUBE_CHANNEL_URL,
        fbEnlace: sanitizeUrl(d.fbEnlace) || ''
      };

      // WhatsApp flotante opcional (solo aparece si el pastor configuró un número real)
      if (fabWhatsapp) {
        const rawPhone = typeof d.whatsapp === 'string' ? d.whatsapp.replace(/\D/g, '') : '';
        if (rawPhone.length >= 10 && rawPhone.length <= 15) {
          const msg = encodeURIComponent('Hola, me gustaría recibir información sobre Alto Refugio Comalcalco.');
          fabWhatsapp.href = `https://wa.me/${rawPhone}?text=${msg}`;
          fabWhatsapp.classList.remove('hidden');
        } else {
          fabWhatsapp.classList.add('hidden');
        }
      }

      if (liveBanner && featuredLiveConfig.activo) {
        if (liveBannerText) {
          liveBannerText.textContent = featuredLiveConfig.mensaje || '¡Estamos EN VIVO! Únete a nuestra transmisión ahora.';
        }
        if (liveBannerLink) {
          liveBannerLink.href = featuredLiveConfig.enlace;
        }
        liveBanner.classList.remove('hidden');
        document.documentElement.style.setProperty('--live-banner-height', `${liveBanner.offsetHeight || 44}px`);
      } else if (liveBanner) {
        liveBanner.classList.add('hidden');
        document.documentElement.style.setProperty('--live-banner-height', '0px');
      }
    } else if (liveBanner) {
      liveBanner.classList.add('hidden');
      document.documentElement.style.setProperty('--live-banner-height', '0px');
    }

    renderStreamSection();
  },
  () => {
    if (liveBanner) {
      liveBanner.classList.add('hidden');
      document.documentElement.style.setProperty('--live-banner-height', '0px');
    }
    renderStreamSection();
  }
);

// ==========================================================================
// 2. Transmisiones y Prédicas (YouTube + Facebook)
// ==========================================================================
const streamTabs = document.querySelectorAll('.stream-tab[data-platform]');
const featuredFrame = document.getElementById('featuredPlayerFrame');
const featuredTitle = document.getElementById('featuredPlayerTitle');
const featuredDesc = document.getElementById('featuredPlayerDesc');
const featuredOpenLink = document.getElementById('featuredPlayerOpen');
const featuredAltLink = document.getElementById('featuredPlayerAlt');
const featuredShareBtn = document.getElementById('featuredPlayerShare');
const featuredPlatformNote = document.getElementById('featuredPlatformNote');
const videosGrid = document.getElementById('videos-container');
const videoSearchInput = document.getElementById('videoSearchInput');

let allVideos = [];
let activePlatform = 'todos';
let videoSearchQuery = '';
let selectedVideoId = null;

if (featuredShareBtn) {
  featuredShareBtn.addEventListener('click', async () => {
    const videoUrl = featuredOpenLink?.href || YOUTUBE_CHANNEL_URL;
    const videoTitle = featuredTitle?.textContent?.trim() || 'Transmisión Alto Refugio Comalcalco';
    const text = `Mira "${videoTitle}" de Iglesia Alto Refugio Internacional Comalcalco: ${videoUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: videoTitle, text, url: videoUrl });
        return;
      } catch { /* usuario canceló */ }
    }
    try {
      await navigator.clipboard.writeText(videoUrl);
      if (window.mostrarToast) window.mostrarToast('Enlace de la prédica copiado', 'success');
    } catch {
      if (window.mostrarToast) window.mostrarToast('No se pudo copiar el enlace', 'error');
    }
  });
}

if (videoSearchInput) {
  videoSearchInput.addEventListener('input', () => {
    videoSearchQuery = videoSearchInput.value.trim().toLowerCase();
    renderStreamSection();
  });
}

streamTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    activePlatform = tab.getAttribute('data-platform') || 'todos';
    selectedVideoId = null;
    streamTabs.forEach((t) => {
      const isAct = t === tab;
      t.classList.toggle('active', isAct);
      t.setAttribute('aria-selected', String(isAct));
    });
    renderStreamSection();
  });
});

function renderPlaceholder(platform) {
  if (!featuredFrame) return;
  featuredFrame.innerHTML = '';

  const box = document.createElement('div');
  box.className = 'video-embed-placeholder';

  const icon = document.createElement('i');
  const h3 = document.createElement('h3');
  const p = document.createElement('p');
  const cta = document.createElement('a');
  cta.className = 'btn-primary btn-sm';
  cta.target = '_blank';
  cta.rel = 'noopener noreferrer';

  if (platform === 'facebook') {
    icon.className = 'fa-brands fa-facebook';
    icon.style.color = '#3b82f6';
    h3.textContent = 'Transmisiones en Facebook Live';
    p.textContent = 'Mira nuestras reuniones en vivo y videos anteriores en la página oficial de Facebook. Cuando el equipo pastoral agregue un enlace de video, se reproducirá aquí mismo.';
    cta.href = FACEBOOK_PAGE_URL;
    const i2 = document.createElement('i');
    i2.className = 'fa-brands fa-facebook-f';
    cta.append(i2, document.createTextNode(' Ir a Facebook Live'));
  } else {
    icon.className = 'fa-brands fa-youtube';
    icon.style.color = '#ef4444';
    h3.textContent = 'Transmisiones en YouTube';
    p.textContent = 'Suscríbete al canal oficial de Alto Refugio Internacional Comalcalco para ver cada predicación y transmisión en vivo.';
    cta.href = YOUTUBE_CHANNEL_URL;
    const i2 = document.createElement('i');
    i2.className = 'fa-brands fa-youtube';
    cta.append(i2, document.createTextNode(' Ir al Canal de YouTube'));
  }

  box.append(icon, h3, p, cta);
  featuredFrame.appendChild(box);
}

function renderStreamSection() {
  if (!featuredFrame) return;

  // Filtrar videos guardados en Firestore según pestaña activa y búsqueda
  const filtered = allVideos.filter((v) => {
    const matchesPlatform = activePlatform === 'todos' || v.parsed?.platform === activePlatform;
    if (!matchesPlatform) return false;
    if (!videoSearchQuery) return true;
    return [v.titulo, v.predicador, v.fecha]
      .some((field) => String(field || '').toLowerCase().includes(videoSearchQuery));
  });

  // Elegir video destacado en el reproductor principal
  let current = null;
  if (selectedVideoId) {
    current = filtered.find((v) => v.id === selectedVideoId) || null;
  }

  // Si no hay uno seleccionado manualmente, intenta usar el enlace del Banner En Vivo si coincide con la pestaña
  if (!current && featuredLiveConfig.activo) {
    const liveCandidates = [];
    const liveMainParsed = parseVideoEmbed(featuredLiveConfig.enlace);
    const liveFbParsed = parseFacebookEmbed(featuredLiveConfig.fbEnlace);
    if (liveMainParsed) {
      liveCandidates.push({
        id: '__live_main__',
        titulo: featuredLiveConfig.mensaje || 'Transmisión EN VIVO',
        predicador: 'En vivo ahora · Alto Refugio Comalcalco',
        fecha: 'EN VIVO',
        parsed: liveMainParsed
      });
    }
    if (liveFbParsed) {
      liveCandidates.push({
        id: '__live_fb__',
        titulo: featuredLiveConfig.mensaje || 'Transmisión EN VIVO en Facebook',
        predicador: 'En vivo ahora · Facebook Live',
        fecha: 'EN VIVO',
        parsed: liveFbParsed
      });
    }
    current = liveCandidates.find((c) => activePlatform === 'todos' || c.parsed.platform === activePlatform) || null;
  }

  // Si sigue sin haber, toma el primer video disponible
  if (!current && filtered.length > 0) {
    current = filtered[0];
  }

  // Renderizar reproductor principal
  featuredFrame.innerHTML = '';
  if (current && current.parsed) {
    const iframe = document.createElement('iframe');
    iframe.src = current.parsed.embedUrl;
    iframe.title = current.titulo || 'Video de Alto Refugio Comalcalco';
    iframe.loading = 'lazy';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    featuredFrame.appendChild(iframe);

    if (featuredTitle) featuredTitle.textContent = current.titulo || 'Prédica destacada';
    if (featuredDesc) {
      const meta = [current.predicador, current.fecha].filter(Boolean).join(' · ');
      featuredDesc.textContent = meta || (current.parsed.platform === 'facebook' ? 'Video desde Facebook Live' : 'Video desde YouTube');
    }
    if (featuredOpenLink) {
      featuredOpenLink.href = current.parsed.watchUrl;
      featuredOpenLink.textContent = '';
      const i = document.createElement('i');
      i.className = current.parsed.platform === 'facebook' ? 'fa-brands fa-facebook-f' : 'fa-brands fa-youtube';
      featuredOpenLink.append(i, document.createTextNode(current.parsed.platform === 'facebook' ? ' Abrir en Facebook' : ' Abrir en YouTube'));
    }
    if (featuredAltLink) {
      const isFb = current.parsed.platform === 'facebook';
      featuredAltLink.href = isFb ? YOUTUBE_CHANNEL_URL : FACEBOOK_PAGE_URL;
      featuredAltLink.textContent = '';
      const i = document.createElement('i');
      i.className = isFb ? 'fa-brands fa-youtube' : 'fa-brands fa-facebook-f';
      featuredAltLink.append(i, document.createTextNode(isFb ? ' Canal YouTube' : ' Página Facebook'));
    }
    if (featuredPlatformNote) {
      featuredPlatformNote.classList.toggle('hidden', current.parsed.platform !== 'facebook');
    }
  } else {
    renderPlaceholder(activePlatform === 'facebook' ? 'facebook' : 'youtube');
    if (featuredTitle) {
      featuredTitle.textContent = activePlatform === 'facebook'
        ? 'Alto Refugio en Facebook Live'
        : 'Alto Refugio en YouTube';
    }
    if (featuredDesc) {
      featuredDesc.textContent = 'Domingos 10:00 AM y Miércoles 7:00 PM · Síguenos para recibir aviso de cada transmisión.';
    }
    if (featuredOpenLink) {
      featuredOpenLink.href = activePlatform === 'facebook' ? FACEBOOK_PAGE_URL : YOUTUBE_CHANNEL_URL;
      featuredOpenLink.textContent = '';
      const i = document.createElement('i');
      i.className = activePlatform === 'facebook' ? 'fa-brands fa-facebook-f' : 'fa-brands fa-youtube';
      featuredOpenLink.append(i, document.createTextNode(activePlatform === 'facebook' ? ' Ver en Facebook' : ' Ver en YouTube'));
    }
    if (featuredAltLink) {
      const isFb = activePlatform === 'facebook';
      featuredAltLink.href = isFb ? YOUTUBE_CHANNEL_URL : FACEBOOK_PAGE_URL;
      featuredAltLink.textContent = '';
      const i = document.createElement('i');
      i.className = isFb ? 'fa-brands fa-youtube' : 'fa-brands fa-facebook-f';
      featuredAltLink.append(i, document.createTextNode(isFb ? ' Canal YouTube' : ' Página Facebook'));
    }
    if (featuredPlatformNote) featuredPlatformNote.classList.add('hidden');
  }

  // Renderizar tarjetas de videos recientes
  if (!videosGrid) return;
  videosGrid.innerHTML = '';

  if (filtered.length === 0) {
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((video) => {
    const card = document.createElement('article');
    card.className = 'card video-card';
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Reproducir ${video.titulo}`);

    const thumb = document.createElement('div');
    thumb.className = 'video-card-thumb';

    const thumbSrc = video.parsed.thumbnailUrl || 'principal.jpg';
    const img = document.createElement('img');
    img.src = thumbSrc;
    img.alt = video.titulo;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    thumb.appendChild(img);

    const pill = document.createElement('span');
    pill.className = `video-platform-pill ${video.parsed.platform}`;
    const pIcon = document.createElement('i');
    pIcon.className = video.parsed.platform === 'facebook' ? 'fa-brands fa-facebook-f' : 'fa-brands fa-youtube';
    pill.append(pIcon, document.createTextNode(video.parsed.platform === 'facebook' ? 'Facebook' : 'YouTube'));
    thumb.appendChild(pill);

    const play = document.createElement('div');
    play.className = 'video-play-overlay';
    const playIcon = document.createElement('i');
    playIcon.className = 'fa-solid fa-play';
    play.appendChild(playIcon);
    thumb.appendChild(play);

    const body = document.createElement('div');
    body.className = 'video-card-body';

    const h4 = document.createElement('h4');
    h4.textContent = video.titulo;

    const meta = document.createElement('p');
    meta.className = 'video-card-meta';
    meta.textContent = [video.predicador, video.fecha].filter(Boolean).join(' · ') || 'Predicación / Transmisión';

    body.append(h4, meta);
    card.append(thumb, body);

    const selectVideo = () => {
      selectedVideoId = video.id;
      renderStreamSection();
      featuredFrame.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    card.addEventListener('click', selectVideo);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectVideo();
      }
    });

    fragment.appendChild(card);
  });

  videosGrid.appendChild(fragment);
}

if (featuredFrame) {
  const videosQuery = query(collection(db, "videos"), orderBy("creadoEn", "desc"));
  onSnapshot(
    videosQuery,
    (snapshot) => {
      allVideos = snapshot.docs
        .map((d) => {
          const data = d.data();
          const parsed = parseVideoEmbed(data.url, data.plataforma);
          if (!parsed) return null;
          return {
            id: d.id,
            titulo: typeof data.titulo === 'string' && data.titulo.trim() ? data.titulo.trim() : 'Transmisión',
            predicador: typeof data.predicador === 'string' ? data.predicador.trim() : '',
            fecha: typeof data.fecha === 'string' ? data.fecha.trim() : '',
            parsed
          };
        })
        .filter(Boolean);
      renderStreamSection();
    },
    () => {
      // Fallback sin orderBy si aún no existe índice o docs viejos sin creadoEn
      onSnapshot(
        collection(db, "videos"),
        (snapshot) => {
          allVideos = snapshot.docs
            .map((d) => {
              const data = d.data();
              const parsed = parseVideoEmbed(data.url, data.plataforma);
              if (!parsed) return null;
              return {
                id: d.id,
                titulo: typeof data.titulo === 'string' && data.titulo.trim() ? data.titulo.trim() : 'Transmisión',
                predicador: typeof data.predicador === 'string' ? data.predicador.trim() : '',
                fecha: typeof data.fecha === 'string' ? data.fecha.trim() : '',
                parsed
              };
            })
            .filter(Boolean);
          renderStreamSection();
        },
        () => {
          renderStreamSection();
        }
      );
    }
  );
}

// ==========================================================================
// 3. Eventos en tiempo real (100% libre de XSS + Buscador)
// ==========================================================================
const eventsContainer = document.getElementById('eventos-container');
const eventSearchInput = document.getElementById('eventSearchInput');
let allEvents = [];
let eventSearchQuery = '';

function renderEventsEmpty(title, subtitle, showSocial = true) {
  eventsContainer.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'events-empty';

  const icon = document.createElement('i');
  icon.className = 'fa-regular fa-calendar-check';

  const h3 = document.createElement('h3');
  h3.textContent = title;

  const p = document.createElement('p');
  p.textContent = subtitle;

  box.append(icon, h3, p);

  if (showSocial) {
    const link = document.createElement('a');
    link.href = FACEBOOK_PAGE_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'btn-primary btn-sm';
    const fbIcon = document.createElement('i');
    fbIcon.className = 'fa-brands fa-facebook-f';
    link.append(fbIcon, document.createTextNode(' Síguenos en Facebook'));
    box.appendChild(link);
  }

  eventsContainer.appendChild(box);
}

function createEventCard(evento) {
  const card = document.createElement('article');
  card.className = 'card event-card';

  const media = document.createElement('div');
  media.className = 'event-media';

  const safeImg = sanitizeUrl(evento.imagen, { allowRelative: true, allowDataImage: true });
  const titleText = typeof evento.titulo === 'string' && evento.titulo.trim()
    ? evento.titulo.trim()
    : 'Evento especial';

  if (safeImg) {
    const img = document.createElement('img');
    img.src = safeImg;
    img.alt = titleText;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      img.remove();
      const ph = document.createElement('i');
      ph.className = 'fa-solid fa-calendar-days event-media-placeholder';
      media.prepend(ph);
    }, { once: true });
    media.appendChild(img);
  } else {
    const ph = document.createElement('i');
    ph.className = 'fa-solid fa-calendar-days event-media-placeholder';
    media.appendChild(ph);
  }

  const dateBadge = document.createElement('span');
  dateBadge.className = 'event-date';
  dateBadge.textContent = typeof evento.fecha === 'string' && evento.fecha.trim()
    ? evento.fecha.trim()
    : 'PRÓXIMAMENTE';
  media.appendChild(dateBadge);

  const body = document.createElement('div');
  body.className = 'event-body';

  const h3 = document.createElement('h3');
  h3.textContent = titleText;

  const desc = document.createElement('p');
  desc.textContent = typeof evento.descripcion === 'string' ? evento.descripcion.trim() : '';

  body.append(h3, desc);

  const footerRow = document.createElement('div');
  footerRow.className = 'event-footer-row';

  if (typeof evento.horario === 'string' && evento.horario.trim()) {
    const timeBadge = document.createElement('span');
    timeBadge.className = 'badge';
    const clockIcon = document.createElement('i');
    clockIcon.className = 'fa-regular fa-clock';
    timeBadge.append(clockIcon, document.createTextNode(` ${evento.horario.trim()}`));
    footerRow.appendChild(timeBadge);
  }

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'btn-event-share';
  const shareIcon = document.createElement('i');
  shareIcon.className = 'fa-solid fa-share-nodes';
  shareBtn.append(shareIcon, document.createTextNode(' Compartir'));
  shareBtn.addEventListener('click', async () => {
    const fechaTxt = typeof evento.fecha === 'string' && evento.fecha.trim() ? ` (${evento.fecha.trim()})` : '';
    const shareText = `Te invito a "${titleText}"${fechaTxt} en Iglesia Alto Refugio Internacional Comalcalco.\n${window.location.origin}/#eventos`;
    if (navigator.share) {
      try {
        await navigator.share({ title: titleText, text: shareText, url: `${window.location.origin}/#eventos` });
        return;
      } catch { /* usuario canceló */ }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      if (window.mostrarToast) window.mostrarToast('Invitación del evento copiada', 'success');
    } catch {
      if (window.mostrarToast) window.mostrarToast('No se pudo compartir automáticamente', 'error');
    }
  });
  footerRow.appendChild(shareBtn);
  body.appendChild(footerRow);

  card.append(media, body);
  return card;
}

function renderEventsList() {
  if (!eventsContainer) return;
  eventsContainer.innerHTML = '';

  if (allEvents.length === 0) {
    renderEventsEmpty(
      'No hay eventos especiales por ahora',
      'Te esperamos en nuestras reuniones semanales o revisa nuestras redes para próximas actividades.'
    );
    return;
  }

  const filtered = allEvents.filter((ev) => {
    if (!eventSearchQuery) return true;
    return [ev.titulo, ev.fecha, ev.horario, ev.descripcion]
      .some((v) => String(v || '').toLowerCase().includes(eventSearchQuery));
  });

  if (filtered.length === 0) {
    renderEventsEmpty(
      'No se encontraron eventos',
      'Prueba con otra palabra clave o borra el filtro de búsqueda.',
      false
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((ev) => {
    fragment.appendChild(createEventCard(ev));
  });
  eventsContainer.appendChild(fragment);
}

if (eventSearchInput) {
  eventSearchInput.addEventListener('input', () => {
    eventSearchQuery = eventSearchInput.value.trim().toLowerCase();
    renderEventsList();
  });
}

if (eventsContainer) {
  onSnapshot(
    collection(db, "eventos"),
    (snapshot) => {
      allEvents = snapshot.docs.map((docSnap) => docSnap.data());
      renderEventsList();
    },
    () => {
      renderEventsEmpty(
        'No se pudieron cargar los eventos',
        'Intenta recargar la página o consulta nuestras novedades directamente en Facebook.'
      );
    }
  );
}

// ==========================================================================
// 4. Formulario de Contacto / Petición de Oración conectado a Firestore
// ==========================================================================
const contactForm = document.getElementById('contactForm');
const formStatus = document.getElementById('formStatus');
const contactSubmitBtn = document.getElementById('contactSubmitBtn');
const COOLDOWN_KEY = 'alto-refugio-last-msg-ts';
const COOLDOWN_MS = 30000;

if (contactForm && formStatus) {
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const trap = document.getElementById('websiteTrap');
    if (trap && trap.value.trim() !== '') {
      contactForm.reset();
      return;
    }

    try {
      const lastTs = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
      const remaining = COOLDOWN_MS - (Date.now() - lastTs);
      if (remaining > 0) {
        formStatus.className = 'form-status error';
        formStatus.textContent = `Espera ${Math.ceil(remaining / 1000)} segundos antes de enviar otro mensaje.`;
        return;
      }
    } catch { /* storage bloqueado */ }

    const nombre = document.getElementById('nombre').value.trim();
    const contacto = document.getElementById('email').value.trim();
    const tipo = document.getElementById('tipoMensaje')?.value || 'Mensaje';
    const mensaje = document.getElementById('mensaje').value.trim();

    if (nombre.length < 2 || nombre.length > 100) {
      formStatus.className = 'form-status error';
      formStatus.textContent = 'Ingresa un nombre válido (entre 2 y 100 caracteres).';
      return;
    }
    if (contacto.length < 5 || contacto.length > 120) {
      formStatus.className = 'form-status error';
      formStatus.textContent = 'Ingresa un correo o teléfono válido.';
      return;
    }
    if (mensaje.length < 5 || mensaje.length > 1500) {
      formStatus.className = 'form-status error';
      formStatus.textContent = 'Tu mensaje debe tener entre 5 y 1500 caracteres.';
      return;
    }

    if (contactSubmitBtn) {
      contactSubmitBtn.disabled = true;
      contactSubmitBtn.textContent = 'Enviando...';
    }
    formStatus.className = 'form-status';
    formStatus.textContent = '';

    try {
      await addDoc(collection(db, "mensajes"), {
        nombre,
        contacto,
        tipo,
        mensaje,
        atendido: false,
        fecha: new Date().toLocaleString('es-MX', {
          timeZone: 'America/Mexico_City',
          dateStyle: 'medium',
          timeStyle: 'short'
        }),
        creadoEn: serverTimestamp()
      });

      try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())); } catch { /* noop */ }
      contactForm.reset();
      formStatus.className = 'form-status success';
      formStatus.textContent = '¡Gracias por escribirnos! Nuestro equipo pastoral recibirá tu mensaje.';
      if (window.mostrarToast) {
        window.mostrarToast('Mensaje enviado correctamente', 'success');
      }
    } catch {
      formStatus.className = 'form-status error';
      formStatus.textContent = 'No pudimos enviar tu mensaje ahora. Escríbenos a altorefugiocomalcalco@gmail.com.';
      if (window.mostrarToast) {
        window.mostrarToast('Error al enviar el mensaje', 'error');
      }
    } finally {
      if (contactSubmitBtn) {
        contactSubmitBtn.disabled = false;
        contactSubmitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Enviar Mensaje';
      }
    }
  });
}
