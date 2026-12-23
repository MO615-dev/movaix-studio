/* ============================================================
   COPY IMAGES — run this once in browser console or manually
   copy images from artifacts dir to project dir
   ============================================================ */

// ═══ CURSOR ═══
const cursor = document.getElementById('cursor');
const follower = document.getElementById('cursorFollower');
let mx = 0, my = 0, fx = 0, fy = 0;

document.addEventListener('mousemove', e => {
  mx = e.clientX; my = e.clientY;
  cursor.style.left = mx + 'px';
  cursor.style.top = my + 'px';
});

function animFollower() {
  fx += (mx - fx) * 0.12;
  fy += (my - fy) * 0.12;
  follower.style.left = fx + 'px';
  follower.style.top = fy + 'px';
  requestAnimationFrame(animFollower);
}
animFollower();

document.querySelectorAll('a,button,input,select,.room-card,.spa-card').forEach(el => {
  el.addEventListener('mouseenter', () => {
    cursor.style.transform = 'translate(-50%,-50%) scale(2.5)';
    cursor.style.background = '#E8CC7A';
    follower.style.width = '60px';
    follower.style.height = '60px';
    follower.style.borderColor = 'rgba(232,204,122,0.6)';
  });
  el.addEventListener('mouseleave', () => {
    cursor.style.transform = 'translate(-50%,-50%) scale(1)';
    cursor.style.background = '#C9A84C';
    follower.style.width = '36px';
    follower.style.height = '36px';
    follower.style.borderColor = 'rgba(201,168,76,0.5)';
  });
});

// ═══ LOADER ═══
const loader = document.getElementById('loader');
const loaderBar = document.getElementById('loaderBar');
let progress = 0;

const loaderInterval = setInterval(() => {
  progress += Math.random() * 18;
  if (progress >= 100) {
    progress = 100;
    clearInterval(loaderInterval);
    setTimeout(() => {
      loader.classList.add('done');
      document.body.style.overflow = '';
      triggerHeroAnimations();
    }, 400);
  }
  loaderBar.style.width = progress + '%';
}, 120);

document.body.style.overflow = 'hidden';

function triggerHeroAnimations() {
  const els = document.querySelectorAll('#heroEye, #heroTitle, #heroSub, #heroActions, #heroScroll');
  els.forEach((el, i) => {
    setTimeout(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    }, i * 150);
  });
}

// Hero elements start hidden
['heroEye','heroTitle','heroSub','heroActions','heroScroll'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.style.opacity = '0';
    el.style.transform = 'translateY(30px)';
    el.style.transition = 'opacity 0.9s cubic-bezier(0.16,1,0.3,1), transform 0.9s cubic-bezier(0.16,1,0.3,1)';
  }
});

// ═══ NAV SCROLL ═══
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 60);
});

// ═══ MOBILE MENU ═══
const hamburger = document.getElementById('navHamburger');
const mobileMenu = document.getElementById('mobileMenu');
const menuClose = document.getElementById('mobileMenuClose');

hamburger?.addEventListener('click', () => mobileMenu.classList.add('open'));
menuClose?.addEventListener('click', () => mobileMenu.classList.remove('open'));
mobileMenu?.querySelectorAll('.mobile-link').forEach(link => {
  link.addEventListener('click', () => mobileMenu.classList.remove('open'));
});

// ═══ SCROLL REVEAL ═══
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry, i) => {
    if (entry.isIntersecting) {
      // stagger siblings
      const siblings = entry.target.parentElement.querySelectorAll('.reveal-up, .reveal-right');
      siblings.forEach((sib, idx) => {
        setTimeout(() => sib.classList.add('visible'), idx * 120);
      });
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });

document.querySelectorAll('.reveal-up, .reveal-right').forEach(el => revealObserver.observe(el));

// ═══ TESTIMONIALS SLIDER ═══
const track = document.getElementById('testimonialTrack');
const dots = document.querySelectorAll('.t-dot');
let current = 0;
const total = document.querySelectorAll('.testimonial-slide').length;

function goTo(n) {
  current = (n + total) % total;
  track.style.transform = `translateX(-${current * 100}%)`;
  dots.forEach((d, i) => d.classList.toggle('active', i === current));
}

document.getElementById('tPrev')?.addEventListener('click', () => goTo(current - 1));
document.getElementById('tNext')?.addEventListener('click', () => goTo(current + 1));
dots.forEach((dot, i) => dot.addEventListener('click', () => goTo(i)));

// Auto-advance
setInterval(() => goTo(current + 1), 6000);

// ═══ BOOKING FORM ═══
document.getElementById('bookingForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const btn = document.getElementById('bookSubmitBtn');
  const orig = btn.textContent;
  btn.textContent = 'Checking Availability...';
  btn.style.opacity = '.7';
  setTimeout(() => {
    btn.textContent = '✓ Request Received';
    btn.style.background = '#2d5a3d';
    setTimeout(() => {
      btn.textContent = orig;
      btn.style.opacity = '1';
      btn.style.background = '';
    }, 3000);
  }, 1800);
});

// Set default dates
const today = new Date();
const tomorrow = new Date(today);
tomorrow.setDate(tomorrow.getDate() + 1);
const nextWeek = new Date(today);
nextWeek.setDate(nextWeek.getDate() + 7);

const fmt = d => d.toISOString().split('T')[0];
const checkinEl = document.getElementById('checkin');
const checkoutEl = document.getElementById('checkout');
if (checkinEl) checkinEl.value = fmt(tomorrow);
if (checkoutEl) checkoutEl.value = fmt(nextWeek);
if (checkinEl) checkinEl.min = fmt(today);

checkinEl?.addEventListener('change', () => {
  const ci = new Date(checkinEl.value);
  const minCo = new Date(ci);
  minCo.setDate(minCo.getDate() + 1);
  checkoutEl.min = fmt(minCo);
  if (new Date(checkoutEl.value) <= ci) checkoutEl.value = fmt(minCo);
});

// ═══ NEWSLETTER ═══
document.getElementById('newsletterForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const btn = document.getElementById('newsletterSubmit');
  btn.textContent = '✓';
  btn.style.background = '#2d5a3d';
  setTimeout(() => {
    btn.textContent = '→';
    btn.style.background = '';
    document.getElementById('newsletterEmail').value = '';
  }, 3000);
});

// ═══ PARALLAX HERO ═══
const heroVideo = document.getElementById('heroVideo');
window.addEventListener('scroll', () => {
  const scrolled = window.scrollY;
  if (heroVideo && scrolled < window.innerHeight) {
    heroVideo.style.transform = `scale(1.05) translateY(${scrolled * 0.2}px)`;
  }
});

// ═══ ROOM CARD TILT ═══
document.querySelectorAll('.room-card').forEach(card => {
  card.addEventListener('mousemove', e => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `perspective(800px) rotateX(${-y * 4}deg) rotateY(${x * 4}deg) translateY(-8px)`;
  });
  card.addEventListener('mouseleave', () => {
    card.style.transform = '';
    card.style.transition = 'transform 0.5s cubic-bezier(0.16,1,0.3,1)';
  });
});
