// ==========================================================================
// Alto Refugio Internacional Comalcalco — Interactive Client Script
// ==========================================================================

const VERSICULOS_ES = [
  { texto: "Dios es nuestro amparo y fortaleza, nuestro pronto auxilio en las tribulaciones.", cita: "Salmos 46:1" },
  { texto: "Jehová es mi pastor; nada me faltará. En lugares de delicados pastos me hará descansar.", cita: "Salmos 23:1-2" },
  { texto: "Todo lo puedo en Cristo que me fortalece.", cita: "Filipenses 4:13" },
  { texto: "Porque yo sé los pensamientos que tengo acerca de vosotros, dice Jehová, pensamientos de paz, y no de mal, para daros el fin que esperáis.", cita: "Jeremías 29:11" },
  { texto: "Mira que te mando que te esfuerces y seas valiente; no temas ni desmayes, porque Jehová tu Dios estará contigo en dondequiera que vayas.", cita: "Josué 1:9" },
  { texto: "Venid a mí todos los que estáis trabajados y cargados, y yo os haré descansar.", cita: "Mateo 11:28" },
  { texto: "El Señor es mi luz y mi salvación; ¿de quién temeré? Jehová es la fortaleza de mi vida; ¿de quién he de atemorizarme?", cita: "Salmos 27:1" },
  { texto: "Fíate de Jehová de todo tu corazón, y no te apoyes en tu propia prudencia. Reconócelo en todos tus caminos, y él enderezará tus veredas.", cita: "Proverbios 3:5-6" },
  { texto: "Encomienda a Jehová tu camino, y confía en él; y él hará.", cita: "Salmos 37:5" },
  { texto: "Clama a mí, y yo te responderé, y te enseñaré cosas grandes y ocultas que tú no conoces.", cita: "Jeremías 33:3" },
  { texto: "La paz os dejo, mi paz os doy; yo no os la doy como el mundo la da. No se turbe vuestro corazón, ni tenga miedo.", cita: "Juan 14:27" },
  { texto: "Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.", cita: "Juan 3:16" }
];

document.addEventListener('DOMContentLoaded', () => {
  inicializarTema();
  inicializarMenuMovil();
  inicializarNavbarScroll();
  inicializarCarrusel();
  inicializarProximaReunion();
  inicializarVersiculo();
  inicializarGaleria();
  inicializarCalendario();
  inicializarMinisterios();
  inicializarCopiarDireccion();
  inicializarCompartirSitio();
  inicializarBarraProgreso();
  inicializarBotonSubir();
  inicializarReveal();
  actualizarAnioFooter();
});

// ==========================================================================
// 1. Utilidad global de Toast (notificaciones discretas)
// ==========================================================================
window.mostrarToast = function mostrarToast(mensaje, tipo = 'info') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${tipo}`;

  const icon = document.createElement('i');
  if (tipo === 'success') icon.className = 'fa-solid fa-circle-check';
  else if (tipo === 'error') icon.className = 'fa-solid fa-circle-exclamation';
  else icon.className = 'fa-solid fa-circle-info';

  const span = document.createElement('span');
  span.textContent = mensaje;

  toast.append(icon, span);
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3200);
};

// ==========================================================================
// 2. Tema Claro / Oscuro
// ==========================================================================
function inicializarTema() {
  const btn = document.getElementById('themeToggle');
  const html = document.documentElement;
  const saved = (() => {
    try { return localStorage.getItem('alto-refugio-theme'); } catch { return null; }
  })();

  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initialTheme = saved || (prefersDark ? 'dark' : 'light');
  aplicarTema(initialTheme);

  if (btn) {
    btn.addEventListener('click', () => {
      const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      aplicarTema(next);
      try { localStorage.setItem('alto-refugio-theme', next); } catch { /* noop */ }
    });
  }

  function aplicarTema(theme) {
    html.setAttribute('data-theme', theme);
    if (!btn) return;
    const icon = btn.querySelector('i');
    if (icon) {
      icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }
    btn.setAttribute('aria-label', theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
  }
}

// ==========================================================================
// 3. Menú móvil accesible
// ==========================================================================
function inicializarMenuMovil() {
  const navToggle = document.getElementById('navToggle');
  const navMenu = document.getElementById('navMenu');
  if (!navToggle || !navMenu) return;

  const setOpen = (open) => {
    navMenu.classList.toggle('active', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    const icon = navToggle.querySelector('i');
    if (icon) icon.className = open ? 'fa-solid fa-xmark' : 'fa-solid fa-bars';
  };

  navToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!navMenu.classList.contains('active'));
  });

  navMenu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });

  document.addEventListener('click', (e) => {
    if (!navMenu.contains(e.target) && !navToggle.contains(e.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
}

// ==========================================================================
// 4. Navbar shadow & link activo por sección
// ==========================================================================
function inicializarNavbarScroll() {
  const navbar = document.querySelector('.navbar');
  const sections = document.querySelectorAll('main section[id], section[id]');
  const navLinks = document.querySelectorAll('.nav-menu a[href^="#"]');

  const onScroll = () => {
    if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 24);

    let current = '';
    const offset = window.scrollY + 140;
    sections.forEach((sec) => {
      if (offset >= sec.offsetTop && offset < sec.offsetTop + sec.offsetHeight) {
        current = sec.id;
      }
    });
    navLinks.forEach((link) => {
      const target = link.getAttribute('href').slice(1);
      link.classList.toggle('active-link', target === current && !link.classList.contains('btn-primary'));
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ==========================================================================
// 5. Carrusel Hero con dots dinámicos, swipe y pausa en hover
// ==========================================================================
function inicializarCarrusel() {
  const hero = document.querySelector('.hero');
  const slides = document.querySelectorAll('.slide');
  const dotsContainer = document.getElementById('carouselDots');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');

  if (slides.length === 0) return;

  // Garantiza que solo un slide empiece activo
  slides.forEach((s, i) => s.classList.toggle('active', i === 0));

  // Genera exactamente un botón dot por slide
  let dots = [];
  if (dotsContainer) {
    dotsContainer.innerHTML = '';
    slides.forEach((_, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = idx === 0 ? 'dot active' : 'dot';
      dot.setAttribute('aria-label', `Ir a la imagen ${idx + 1}`);
      dot.setAttribute('aria-current', idx === 0 ? 'true' : 'false');
      dot.addEventListener('click', () => {
        showSlide(idx);
        resetAutoplay();
      });
      dotsContainer.appendChild(dot);
      dots.push(dot);
    });
  }

  let currentSlide = 0;
  let slideInterval = null;
  let touchStartX = 0;

  function showSlide(index) {
    currentSlide = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => slide.classList.toggle('active', i === currentSlide));
    dots.forEach((dot, i) => {
      const isActive = i === currentSlide;
      dot.classList.toggle('active', isActive);
      dot.setAttribute('aria-current', String(isActive));
    });
  }

  function nextSlide() { showSlide(currentSlide + 1); }
  function prevSlide() { showSlide(currentSlide - 1); }

  function startAutoplay() {
    stopAutoplay();
    slideInterval = setInterval(nextSlide, 5500);
  }

  function stopAutoplay() {
    if (slideInterval) {
      clearInterval(slideInterval);
      slideInterval = null;
    }
  }

  function resetAutoplay() {
    startAutoplay();
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => { nextSlide(); resetAutoplay(); });
  }
  if (prevBtn) {
    prevBtn.addEventListener('click', () => { prevSlide(); resetAutoplay(); });
  }

  if (hero) {
    hero.addEventListener('mouseenter', stopAutoplay);
    hero.addEventListener('mouseleave', startAutoplay);
    hero.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });
    hero.addEventListener('touchend', (e) => {
      const diff = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(diff) > 50) {
        if (diff < 0) nextSlide();
        else prevSlide();
        resetAutoplay();
      }
    }, { passive: true });
  }

  startAutoplay();
}

// ==========================================================================
// 6. Indicador dinámico de próxima reunión (hora local Comalcalco / Tabasco)
// ==========================================================================
function inicializarProximaReunion() {
  const pillText = document.getElementById('nextServiceText');
  const scheduleCards = document.querySelectorAll('.schedule-card[data-day]');

  // Horarios: Domingo 10:00 (0), Miércoles 19:00 (3), Viernes 09:00 (5)
  const reuniones = [
    { day: 0, hour: 10, label: 'Reunión Dominical · 10:00 AM', cardId: 'card-domingo' },
    { day: 3, hour: 19, label: 'Oración y Estudio · Miércoles 7:00 PM', cardId: 'card-miercoles' },
    { day: 5, hour: 9, label: 'Oración y Ayuno · Viernes 9:00 AM', cardId: 'card-viernes' }
  ];

  // Obtener día, hora y minuto en zona horaria de Tabasco (America/Mexico_City)
  let nowDay = new Date().getDay();
  let nowHour = new Date().getHours();
  let nowMinute = new Date().getMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Mexico_City',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false
    }).formatToParts(new Date());
    const mapDay = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const wd = parts.find(p => p.type === 'weekday')?.value;
    const hr = parts.find(p => p.type === 'hour')?.value;
    const min = parts.find(p => p.type === 'minute')?.value;
    if (wd && wd in mapDay) nowDay = mapDay[wd];
    if (hr !== undefined) nowHour = parseInt(hr, 10) % 24;
    if (min !== undefined) nowMinute = parseInt(min, 10) || 0;
  } catch { /* fallback a hora del navegador */ }

  let best = reuniones[0];
  let bestDiff = Infinity;
  const nowMinutes = nowDay * 24 * 60 + nowHour * 60 + nowMinute;

  reuniones.forEach((r) => {
    const targetMinutes = r.day * 24 * 60 + r.hour * 60;
    let diff = targetMinutes - nowMinutes;
    if (diff < -120) diff += 7 * 24 * 60; // pasada hace más de 2 h
    if (diff < bestDiff) {
      bestDiff = diff;
      best = r;
    }
  });

  if (pillText) {
    const prefix = best.day === nowDay && bestDiff >= -120 && bestDiff <= 0
      ? 'Hoy en curso: '
      : best.day === nowDay
        ? 'Hoy te esperamos: '
        : 'Próxima reunión: ';
    pillText.textContent = `${prefix}${best.label}`;
  }

  scheduleCards.forEach((card) => {
    if (card.id === best.cardId) {
      card.classList.add('is-next');
      if (!card.querySelector('.schedule-next-badge')) {
        const badge = document.createElement('span');
        badge.className = 'schedule-next-badge';
        badge.textContent = 'Próxima';
        card.appendChild(badge);
      }
    }
  });

  // Cuenta regresiva en tiempo real (hora local de Tabasco)
  const cdDays = document.getElementById('cdDays');
  const cdHours = document.getElementById('cdHours');
  const cdMins = document.getElementById('cdMins');
  const cdSecs = document.getElementById('cdSecs');
  if (!cdDays || !cdHours || !cdMins || !cdSecs) return;

  function getComalcalcoNow() {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Mexico_City',
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: false
      }).formatToParts(new Date());
      const mapDay = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const get = (type) => parts.find(p => p.type === type)?.value;
      return {
        day: mapDay[get('weekday')] ?? new Date().getDay(),
        hour: parseInt(get('hour'), 10) % 24,
        minute: parseInt(get('minute'), 10) || 0,
        second: parseInt(get('second'), 10) || 0
      };
    } catch {
      const d = new Date();
      return { day: d.getDay(), hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() };
    }
  }

  function updateCountdown() {
    const now = getComalcalcoNow();
    const nowSec = now.day * 86400 + now.hour * 3600 + now.minute * 60 + now.second;
    const targetSec = best.day * 86400 + best.hour * 3600;
    let diff = targetSec - nowSec;
    if (diff < 0 && diff >= -7200) {
      cdDays.textContent = '00';
      cdHours.textContent = '00';
      cdMins.textContent = '00';
      cdSecs.textContent = '00';
      return;
    }
    if (diff < 0) diff += 7 * 86400;

    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;

    cdDays.textContent = String(d).padStart(2, '0');
    cdHours.textContent = String(h).padStart(2, '0');
    cdMins.textContent = String(m).padStart(2, '0');
    cdSecs.textContent = String(s).padStart(2, '0');
  }

  updateCountdown();
  setInterval(updateCountdown, 1000);
}

// ==========================================================================
// 7. Versículo del Día en Español (instantáneo + rotación + compartir)
// ==========================================================================
function inicializarVersiculo() {
  const verseElement = document.getElementById('bibleVerse');
  const refElement = document.getElementById('verseReference');
  const copyBtn = document.getElementById('copyVerseBtn');
  const shareBtn = document.getElementById('shareVerseBtn');
  const waBtn = document.getElementById('waVerseBtn');
  const nextBtn = document.getElementById('nextVerseBtn');

  if (!verseElement || !refElement) return;

  // Selección inicial determinista por día del año
  const now = new Date();
  const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  let verseIndex = dayOfYear % VERSICULOS_ES.length;
  let textoCompartir = '';

  function mostrarVersiculo(item) {
    verseElement.style.opacity = '0';
    setTimeout(() => {
      verseElement.textContent = `"${item.texto}"`;
      refElement.textContent = `— ${item.cita} (RVR)`;
      verseElement.style.opacity = '1';
    }, 140);

    textoCompartir = `"${item.texto}" — ${item.cita}\n\nIglesia Alto Refugio Internacional Comalcalco`;
    if (waBtn) {
      waBtn.href = `https://wa.me/?text=${encodeURIComponent(textoCompartir)}`;
    }
  }

  mostrarVersiculo(VERSICULOS_ES[verseIndex]);

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      verseIndex = (verseIndex + 1) % VERSICULOS_ES.length;
      mostrarVersiculo(VERSICULOS_ES[verseIndex]);
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(textoCompartir);
        } else {
          const ta = document.createElement('textarea');
          ta.value = textoCompartir;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        window.mostrarToast('Versículo copiado al portapapeles', 'success');
      } catch {
        window.mostrarToast('No se pudo copiar automáticamente', 'error');
      }
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'Alto Refugio Comalcalco',
            text: textoCompartir,
            url: window.location.href
          });
        } catch { /* usuario canceló */ }
      } else if (copyBtn) {
        copyBtn.click();
      }
    });
  }
}

// ==========================================================================
// 8. Galería con Lightbox accesible
// ==========================================================================
function inicializarGaleria() {
  const items = Array.from(document.querySelectorAll('.gallery-item'));
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const lightboxCounter = document.getElementById('lightboxCounter');
  const closeBtn = document.getElementById('lightboxClose');
  const prevBtn = document.getElementById('lightboxPrev');
  const nextBtn = document.getElementById('lightboxNext');

  if (!items.length || !lightbox || !lightboxImg) return;

  let current = 0;

  function open(idx) {
    current = (idx + items.length) % items.length;
    const img = items[current].querySelector('img');
    const caption = items[current].getAttribute('data-caption') || img?.alt || '';
    lightboxImg.src = img.src;
    lightboxImg.alt = caption;
    if (lightboxCaption) lightboxCaption.textContent = caption;
    if (lightboxCounter) lightboxCounter.textContent = `${current + 1} / ${items.length}`;
    lightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    if (closeBtn) closeBtn.focus();
  }

  function close() {
    lightbox.classList.add('hidden');
    document.body.style.overflow = '';
  }

  items.forEach((btn, idx) => {
    btn.addEventListener('click', () => open(idx));
  });

  if (closeBtn) closeBtn.addEventListener('click', close);
  if (prevBtn) prevBtn.addEventListener('click', () => open(current - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => open(current + 1));

  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) close();
  });

  document.addEventListener('keydown', (e) => {
    if (lightbox.classList.contains('hidden')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') open(current - 1);
    else if (e.key === 'ArrowRight') open(current + 1);
  });
}

// ==========================================================================
// 9. Animaciones de aparición al hacer scroll
// ==========================================================================
function inicializarReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!els.length) return;

  if (!('IntersectionObserver' in window)) {
    els.forEach(el => el.classList.add('visible'));
    return;
  }

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        obs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  els.forEach(el => observer.observe(el));
}

// ==========================================================================
// 10. Descargar evento .ics para agregar reunión al calendario
// ==========================================================================
function inicializarCalendario() {
  const buttons = document.querySelectorAll('.btn-calendar[data-ics-title]');
  if (!buttons.length) return;

  function pad(n) { return String(n).padStart(2, '0'); }

  function nextOccurrence(targetDay, hour, minute) {
    const d = new Date();
    const diff = (targetDay - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + (diff === 0 && d.getHours() >= hour ? 7 : diff));
    d.setHours(hour, minute, 0, 0);
    return d;
  }

  function toIcsLocal(d) {
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  }

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const title = btn.getAttribute('data-ics-title') || 'Reunión Alto Refugio';
      const day = Number(btn.getAttribute('data-ics-day') || 0);
      const hour = Number(btn.getAttribute('data-ics-hour') || 10);
      const durationHours = Number(btn.getAttribute('data-ics-duration') || 2);
      const dayCode = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][day] || 'SU';

      const start = nextOccurrence(day, hour, 0);
      const end = new Date(start.getTime() + durationHours * 3600000);

      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Alto Refugio Comalcalco//ES',
        'CALSCALE:GREGORIAN',
        'BEGIN:VEVENT',
        `UID:${Date.now()}-${day}@altorefugiocomalcalco.site`,
        `DTSTAMP:${toIcsLocal(new Date())}`,
        `DTSTART;TZID=America/Mexico_City:${toIcsLocal(start)}`,
        `DTEND;TZID=America/Mexico_City:${toIcsLocal(end)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${dayCode}`,
        `SUMMARY:${title} - Alto Refugio Comalcalco`,
        'LOCATION:Reforma Norte #508, Comalcalco, Tabasco, MX',
        'DESCRIPTION:Te esperamos en Iglesia Alto Refugio Internacional Comalcalco.',
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n');

      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (window.mostrarToast) {
        window.mostrarToast('Recordatorio descargado para tu calendario', 'success');
      }
    });
  });
}

// ==========================================================================
// 11. Botones "Quiero participar" en Ministerios
// ==========================================================================
function inicializarMinisterios() {
  const buttons = document.querySelectorAll('.ministry-join-btn[data-ministry]');
  const tipoSelect = document.getElementById('tipoMensaje');
  const msgTextarea = document.getElementById('mensaje');
  const nombreInput = document.getElementById('nombre');
  const contactSection = document.getElementById('contacto');

  if (!buttons.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const ministry = btn.getAttribute('data-ministry') || '';
      if (tipoSelect) {
        tipoSelect.value = 'Unirme a un ministerio';
      }
      if (msgTextarea) {
        msgTextarea.value = `Hola, me gustaría recibir información para participar en el ministerio de ${ministry}.`;
      }
      if (contactSection) {
        contactSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (nombreInput) {
        setTimeout(() => nombreInput.focus({ preventScroll: true }), 450);
      }
      if (window.mostrarToast) {
        window.mostrarToast(`Completa tus datos para unirte a ${ministry}`, 'info');
      }
    });
  });
}

// ==========================================================================
// 13. Copiar dirección de la iglesia
// ==========================================================================
function inicializarCopiarDireccion() {
  const btn = document.getElementById('copyAddressBtn');
  if (!btn) return;
  const address = 'Reforma Norte #508 (a un costado de la Clínica Los Ángeles), Comalcalco, Tabasco, MX';

  btn.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(address);
      } else {
        const ta = document.createElement('textarea');
        ta.value = address;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      if (window.mostrarToast) {
        window.mostrarToast('Dirección copiada al portapapeles', 'success');
      }
    } catch {
      if (window.mostrarToast) {
        window.mostrarToast('No se pudo copiar la dirección', 'error');
      }
    }
  });
}

// ==========================================================================
// 13b. Compartir página web
// ==========================================================================
function inicializarCompartirSitio() {
  const btn = document.getElementById('shareSiteBtn');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    const shareUrl = 'https://altorefugiocomalcalco.site/';
    const shareData = {
      title: 'Iglesia Alto Refugio Internacional Comalcalco',
      text: 'Te invito a conocer Iglesia Alto Refugio Comalcalco: horarios, transmisiones en vivo y eventos.',
      url: shareUrl
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch { /* usuario canceló */ }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (window.mostrarToast) window.mostrarToast('Enlace de la página copiado', 'success');
    } catch {
      if (window.mostrarToast) window.mostrarToast('No se pudo copiar el enlace', 'error');
    }
  });
}

// ==========================================================================
// 14. Barra de progreso de lectura
// ==========================================================================
function inicializarBarraProgreso() {
  const bar = document.getElementById('scrollProgress');
  if (!bar) return;

  const update = () => {
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
    bar.style.width = `${pct}%`;
  };

  window.addEventListener('scroll', update, { passive: true });
  update();
}

// ==========================================================================
// 15. Botón flotante para volver arriba
// ==========================================================================
function inicializarBotonSubir() {
  const btn = document.getElementById('scrollTopBtn');
  if (!btn) return;

  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 520);
  }, { passive: true });

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// ==========================================================================
// 12. Año dinámico en footer
// ==========================================================================
function actualizarAnioFooter() {
  const yearEl = document.getElementById('footerYear');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
}
