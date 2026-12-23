/* ════════════════════════════════════════════
   Movaix Studio — main.js
   KOTA + Lusion + Fantasy interactions
════════════════════════════════════════════ */

// ── Blob cursor (disabled on homepage — SplashCursor WebGL handles it) ────────
const touchScreen = matchMedia('(hover: none) and (pointer: coarse)');
const compactLayout = matchMedia('(max-width: 900px)');

const blob = document.getElementById('cursorBlob');
if (!touchScreen.matches && blob) {
  let bx = window.innerWidth / 2, by = window.innerHeight / 2;
  let tx = bx, ty = by;

  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    tx = e.clientX; ty = e.clientY;
  });

  (function animBlob() {
    bx += (tx - bx) * 0.28;
    by += (ty - by) * 0.28;
    blob.style.left = bx + 'px';
    blob.style.top  = by + 'px';
    requestAnimationFrame(animBlob);
  })();

  document.querySelectorAll('a,button,.svc-card,.proj-item,.plan-card').forEach(el => {
    el.addEventListener('mouseenter', () => blob.classList.add('hov'));
    el.addEventListener('mouseleave', () => blob.classList.remove('hov'));
  });
}

// ── Canvas cursor glow on hero background ────────────────────────────────────
const glowCanvas = document.getElementById('glowCanvas');
let gCtx, gW, gH;
if (!touchScreen.matches && glowCanvas) {
  gCtx = glowCanvas.getContext('2d');
  let glowFrame = 0;
  function queueGlow() {
    if (!glowFrame) glowFrame = requestAnimationFrame(drawGlow);
  }
  function resizeGlow() {
    gW = glowCanvas.width  = window.innerWidth;
    gH = glowCanvas.height = window.innerHeight;
    queueGlow();
  }
  resizeGlow();
  window.addEventListener('resize', resizeGlow);

  const glowOrbs = [
    { x: 400, y: 300, tx: 400, ty: 300, r: 480, color: '255,60,172', speed: .04, alpha: .10 },
    { x: 400, y: 300, tx: 400, ty: 300, r: 340, color: '14,165,233', speed: .07, alpha: .08 },
    { x: 400, y: 300, tx: 400, ty: 300, r: 220, color: '139,92,255', speed: .11, alpha: .06 },
  ];

  let mx = gW / 2, my = gH / 2;
  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX; my = e.clientY;
    glowOrbs[0].tx = mx;       glowOrbs[0].ty = my;
    glowOrbs[1].tx = mx + 60;  glowOrbs[1].ty = my - 40;
    glowOrbs[2].tx = mx - 50;  glowOrbs[2].ty = my + 30;
    queueGlow();
  });

  function drawGlow() {
    glowFrame = 0;
    gCtx.clearRect(0, 0, gW, gH);
    glowOrbs.forEach(o => {
      o.x += (o.tx - o.x) * o.speed;
      o.y += (o.ty - o.y) * o.speed;
      const g = gCtx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r);
      g.addColorStop(0, `rgba(${o.color},${o.alpha})`);
      g.addColorStop(.5, `rgba(${o.color},${o.alpha * .3})`);
      g.addColorStop(1, `rgba(${o.color},0)`);
      gCtx.fillStyle = g;
      gCtx.beginPath();
      gCtx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      gCtx.fill();
    });
    if (glowOrbs.some(o => Math.abs(o.tx-o.x) + Math.abs(o.ty-o.y) > 0.5)) queueGlow();
  }
}

// ── Magnetic pull on .mag elements ─────────────────────────────────────────
document.querySelectorAll('.mag').forEach(el => {
  el.addEventListener('pointermove', e => {
    if (compactLayout.matches || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) * .32;
    const dy = (e.clientY - (r.top + r.height / 2)) * .32;
    el.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const reset = () => el.style.transform = '';
  el.addEventListener('pointerleave', reset);
  compactLayout.addEventListener('change', reset);
});

// ── Fullscreen menu ─────────────────────────────────────────────────────────
const menuBtn     = document.getElementById('menuBtn');
const menuOverlay = document.getElementById('menuOverlay');

if (menuBtn && menuOverlay) {
  menuBtn.addEventListener('click', () => {
    const isOpen = menuOverlay.classList.toggle('open');
    menuBtn.classList.toggle('open', isOpen);
    document.body.style.overflow = isOpen ? 'hidden' : '';
  });
  document.querySelectorAll('[data-close]').forEach(el =>
    el.addEventListener('click', () => {
      menuOverlay.classList.remove('open');
      menuBtn.classList.remove('open');
      document.body.style.overflow = '';
    })
  );
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    menuOverlay.classList.remove('open');
    menuBtn.classList.remove('open');
    document.body.style.overflow = '';
  });
}

// ── Navbar scroll ────────────────────────────────────────────────────────────
const navbar = document.getElementById('navbar');
if (navbar) {
  window.addEventListener('scroll', () => navbar.classList.toggle('scrolled', scrollY > 40), { passive: true });
}

// ── Floating WhatsApp button appears after the hero CTA ──────────────────────
const waFloat = document.getElementById('waFloat');
const contactSec = document.getElementById('contact');
if (waFloat) {
  const toggleWaFloat = () => {
    waFloat.classList.toggle('visible', window.scrollY > window.innerHeight * 0.55);
  };
  toggleWaFloat();
  window.addEventListener('scroll', toggleWaFloat, { passive: true });
  if (contactSec) {
    new IntersectionObserver(([entry]) => {
      waFloat.classList.toggle('over-contact', entry.isIntersecting);
    }).observe(contactSec);
  }
}

// ── Scroll reveal ────────────────────────────────────────────────────────────
const revealTargets = [
  '.svc-card', '.proj-item', '.plan-card',
  '.about-p', '.sec-label', '.sec-title',
  '.footer-cta', '.footer-top .cta-pill'
];
document.querySelectorAll(revealTargets.join(',')).forEach(el => el.classList.add('reveal'));

const revealIO = new IntersectionObserver(entries => {
  entries.forEach((e, i) => {
    if (!e.isIntersecting) return;
    setTimeout(() => e.target.classList.add('visible'), i * 85);
    revealIO.unobserve(e.target);
  });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => revealIO.observe(el));

// ── Project card reveal mask ──────────────────────────────────────────────────
const projIO = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    setTimeout(() => e.target.classList.add('visible'), 100);
    projIO.unobserve(e.target);
  });
}, { threshold: 0.15 });
document.querySelectorAll('.proj-item').forEach(c => projIO.observe(c));

// ── Parallax hero heading on scroll ────────────────────────────────────────
const heroH1 = document.querySelector('.hero-h1');
if (heroH1) {
  const updateHero = () => {
    const parallax = !compactLayout.matches && !touchScreen.matches;
    heroH1.style.transform = parallax ? `translateY(${scrollY * 0.18}px)` : '';
    heroH1.style.opacity = parallax ? Math.max(0, 1 - scrollY / 600) : '';
  };
  window.addEventListener('scroll', updateHero, { passive: true });
  compactLayout.addEventListener('change', updateHero);
  touchScreen.addEventListener('change', updateHero);
}

// ── Ticker: pause on hover ────────────────────────────────────────────────
const ticker = document.querySelector('.ticker');
if (ticker) {
  ticker.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse') ticker.style.animationPlayState = 'paused';
  });
  ticker.addEventListener('pointerleave', () => ticker.style.animationPlayState = 'running');
}

// Make the mobile pricing cards easy to explore with swipes or buttons.
const planScroller = document.querySelector('.plans-grid');
const planControls = document.querySelector('.plans-controls');
if (planScroller && planControls) {
  const planCards = [...planScroller.querySelectorAll('.plan-card')];
  const previous = planControls.querySelector('.plans-prev');
  const next = planControls.querySelector('.plans-next');
  const position = planControls.querySelector('.plans-position');
  const mobilePlanQuery = matchMedia('(max-width: 900px)');
  let activePlan = 0;
  function updatePlans() {
    const isMobile = mobilePlanQuery.matches;
    planControls.hidden = !isMobile;
    if (!isMobile) {
      planScroller.scrollLeft = 0;
      return;
    }
    previous.disabled = activePlan === 0;
    next.disabled = activePlan === planCards.length - 1;
    position.textContent = `${activePlan + 1} of ${planCards.length}`;
  }
  function goToPlan(index) {
    activePlan = Math.max(0,Math.min(index,planCards.length-1));
    planCards[activePlan].scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});
    updatePlans();
  }
  previous.addEventListener('click', () => goToPlan(activePlan-1));
  next.addEventListener('click', () => goToPlan(activePlan+1));
  const planObserver = new IntersectionObserver(() => {
    if (!mobilePlanQuery.matches) return;
    const viewport = planScroller.getBoundingClientRect();
    const visibility = planCards.map((card,index) => {
      const rect = card.getBoundingClientRect();
      const width = Math.max(0,Math.min(rect.right,viewport.right)-Math.max(rect.left,viewport.left));
      return {index,ratio:rect.width ? width/rect.width : 0};
    });
    const highest = Math.max(...visibility.map(item=>item.ratio));
    if (highest <= 0) return;
    const tied = visibility.filter(item=>highest-item.ratio < .01);
    activePlan = tied.some(item=>item.index===activePlan) ? activePlan : tied[0].index;
    updatePlans();
  }, {root:planScroller,threshold:[0,.6,1]});
  planCards.forEach(card=>planObserver.observe(card));
  mobilePlanQuery.addEventListener('change', updatePlans);
  updatePlans();
}

// ── Plan Selection & Form Scrolling ──────────────────────────────────────────
const planBtns = document.querySelectorAll('.plan-btn');
const waPlanSelect = document.getElementById('waPlan');

planBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const planName = btn.getAttribute('data-plan');
    if (waPlanSelect && planName) waPlanSelect.value = planName;
    if (contactSec) contactSec.scrollIntoView({ behavior: 'smooth' });
  });
});

// ── Form Submission via Formspree (Silent background email) ───────────────
//
//  HOW TO CONNECT YOUR EMAIL:
//  1. Go to https://formspree.io/register and sign up (Free)
//  2. Click "+ New Form" and name it "Movaix Enquiries"
//  3. It will give you a link like: https://formspree.io/f/xpwzgkqr
//  4. Copy the characters at the end (e.g., xpwzgkqr) and paste them below:
//
const FORMSPREE_ID = 'xaqkwlbo';   // <--- PASTE YOUR ID HERE

const waForm      = document.getElementById('waForm');
const formSuccess = document.getElementById('formSuccess');
const submitBtn   = document.getElementById('submitBtn');

if (waForm) {
  waForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (submitBtn.disabled) return;
    const name    = document.getElementById('waName')?.value.trim();
    const email   = document.getElementById('waEmail')?.value.trim();
    const plan    = document.getElementById('waPlan')?.value;
    const details = document.getElementById('waDetails')?.value.trim();

    if (!name || !email || !plan || !details) {
      alert('Please fill in all fields.');
      return;
    }

    // Show loading state
    submitBtn.classList.add('loading');
    submitBtn.textContent = 'Sending...';

    submitBtn.disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
        method : 'POST',
        signal: controller.signal,
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body   : JSON.stringify({
          Name: name,
          Contact: email || 'Not provided',
          Plan: plan,
          Details: details,
          _subject: `New Movaix Enquiry from ${name}`,
        }),
      });

      if (res.ok) {
        if (!waForm || !formSuccess) return;
        waForm.style.display      = 'none';
        formSuccess.style.display = 'block';
        formSuccess.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        throw new Error('Server error');
      }
    } catch (err) {
      submitBtn.disabled = false;
      submitBtn.classList.remove('loading');
      submitBtn.innerHTML = 'Send Enquiry <span class="arrow">→</span>';
      alert('Something went wrong. Please try again or use the WhatsApp button.');
    } finally {
      clearTimeout(timeout);
    }
  });
}

// Pause offscreen footage on phones. Desktop keeps native looping autoplay.
if (touchScreen.matches) {
  const videoObserver = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) {
        target.pause();
        continue;
      }
      target.muted = true;
      target.play().catch(error => {
        // Provide a fallback only when the browser blocks inline autoplay.
        if (error.name === 'NotAllowedError' && target.closest('.video-reel')) {
          target.controls = true;
        }
      });
    }
  });
  document.querySelectorAll('video').forEach(video => videoObserver.observe(video));
}
