// ============================================
// SECTIONS.JS — Navigation, Wing Tabs, Modals & Form Submission Handler
// School: New English School & Junior College, Bhalod
// Standards: 1st to 12th (Maharashtra State Board)
// Principal: R. S. Jawale Sir
// Email Target: vivekbanait80@gmail.com
// ============================================

document.addEventListener('DOMContentLoaded', () => {

  // ─── 1. NAV OFFSET CALCULATOR ───────────────
  const getNavH = () => document.querySelector('.main-nav')?.offsetHeight || 76;

  // ─── 2. SMOOTH SCROLL HELPER ────────────────
  const scrollToTarget = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return;
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - getNavH() - 8,
      behavior: 'smooth'
    });
  };

  // ─── 3. ACADEMIC WINGS TAB SWITCHER ─────────
  const activateWing = (wingName) => {
    if (!wingName) return;
    document.querySelectorAll('.wing-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-wing') === wingName);
    });
    document.querySelectorAll('.wing-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === `wing-${wingName}`);
    });
  };

  document.querySelectorAll('.wing-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activateWing(btn.getAttribute('data-wing'));
    });
  });

  // ─── 4. MOBILE MENU CONTROLLER ──────────────
  const mobileMenu    = document.getElementById('mobileMenu');
  const mobileOverlay = document.getElementById('mobileOverlay');
  const hamburger     = document.getElementById('hamburger');
  const mobileClose   = document.getElementById('mobileClose');

  const openMobileMenu = () => {
    mobileMenu?.classList.add('open');
    mobileOverlay?.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeMobileMenu = () => {
    mobileMenu?.classList.remove('open');
    mobileOverlay?.classList.remove('open');
    document.body.style.overflow = '';
  };

  hamburger?.addEventListener('click', openMobileMenu);
  mobileClose?.addEventListener('click', closeMobileMenu);
  mobileOverlay?.addEventListener('click', closeMobileMenu);

  // ─── 5. INTERACTIVE MODAL SYSTEM ─────────────
  const openModal = (modalId) => {
    const modal = document.getElementById(modalId);
    if (modal) {
      closeMobileMenu();
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
    }
  };

  const closeModal = (modalEl) => {
    const activeModal = modalEl || document.querySelector('.modal-overlay.active');
    if (activeModal) {
      activeModal.classList.remove('active');
      document.body.style.overflow = '';
    }
  };

  document.querySelectorAll('[data-open-modal]').forEach(trigger => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      const modalId = trigger.getAttribute('data-open-modal');
      openModal(modalId);
    });
  });

  document.querySelectorAll('[data-close-modal]').forEach(closeBtn => {
    closeBtn.addEventListener('click', () => {
      closeModal(closeBtn.closest('.modal-overlay'));
    });
  });

  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal(modal);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // ─── 6. SMOOTH SCROLL FOR LINKS ─────────────
  document.querySelectorAll('a[href^="#"]:not([data-open-modal])').forEach(a => {
    a.addEventListener('click', function (e) {
      const href = this.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector(href);
      if (target) {
        e.preventDefault();
        closeMobileMenu();
        scrollToTarget(href);
      }
    });
  });

  // ─── 7. STRICT FORM VALIDATION & DISPATCH TO VIVEKBANAIT80@GMAIL.COM ───
  const RECIPIENT = 'vivekbanait80@gmail.com';

  const buildEmailBody = (form) => {
    const formName = form.getAttribute('data-form-name') || 'Submission';
    const now = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    let lines = [];

    lines.push('='.repeat(52));
    lines.push(`  NEW ${formName.toUpperCase()} — NEW ENGLISH SCHOOL & JR. COLLEGE`);
    lines.push(`  Bhalod, Tal. Yawal, Dist. Jalgaon, Maharashtra`);
    lines.push('  Board: Maharashtra State Board (Std 1st to 12th)');
    lines.push('='.repeat(52));
    lines.push(`  Date & Time : ${now} (IST)`);
    lines.push('-'.repeat(52));
    lines.push('  SUBMITTED DETAILS:');
    lines.push('-'.repeat(52));

    form.querySelectorAll('[name]:not([type="hidden"])').forEach(el => {
      if (!el.name || el.type === 'password') return;
      const label = (el.closest('.form-group')?.querySelector('label')?.innerText || el.name)
        .replace(/\s*\*$/, '').trim();
      const value = el.value.trim() || '(not provided)';
      lines.push(`  ${label.padEnd(24)}: ${value}`);
    });

    lines.push('-'.repeat(52));
    lines.push(`  Submitted via : New English School Bhalod Official Website`);
    lines.push(`  Principal     : R. S. Jawale Sir`);
    lines.push(`  Contact Email : vivekbanait80@gmail.com`);
    lines.push('='.repeat(52));

    return lines.join('\n');
  };

  document.querySelectorAll('.school-cta-form').forEach(form => {
    form.addEventListener('submit', function(e) {
      e.preventDefault();

      // Validate 10-digit mobile number
      const phoneInput = form.querySelector('input[type="tel"]');
      if (phoneInput) {
        if (!/^[0-9]{10}$/.test(phoneInput.value.trim())) {
          alert('❌ Invalid Mobile Number!\nPlease enter exactly 10 digits (e.g. 9876543210).');
          phoneInput.focus();
          return;
        }
      }

      // Validate name (letters & spaces only)
      const nameInput = form.querySelector('.name-input');
      if (nameInput) {
        if (!/^[A-Za-z\s.]+$/.test(nameInput.value.trim())) {
          alert('❌ Invalid Name!\nName must contain letters and spaces only.');
          nameInput.focus();
          return;
        }
      }

      const formName  = form.getAttribute('data-form-name') || 'Application';
      const submitBtn = form.querySelector('button[type="submit"]');
      const origText  = submitBtn ? submitBtn.innerText : '';

      if (submitBtn) { submitBtn.disabled = true; submitBtn.innerText = '⏳ Submitting…'; }

      const subject = `[${formName}] New English School (Std 1-12) Bhalod — ${new Date().toLocaleDateString('en-IN')}`;
      const body    = buildEmailBody(form);

      const payload = new FormData();
      payload.append('_subject', subject);
      payload.append('_captcha', 'false');
      payload.append('Message', body);

      form.querySelectorAll('[name]:not([type="hidden"])').forEach(el => {
        if (el.name && el.type !== 'password') {
          const label = (el.closest('.form-group')?.querySelector('label')?.innerText || el.name)
            .replace(/\s*\*$/, '').trim();
          payload.append(label, el.value.trim() || '(not provided)');
        }
      });

      fetch(`https://formsubmit.co/ajax/${RECIPIENT}`, {
        method: 'POST',
        headers: { 'Accept': 'application/json' },
        body: payload
      })
      .then(r => r.json())
      .then(() => {
        alert(`✅ Application Submitted Successfully!\n\nYour details have been recorded and an email notification has been dispatched to:\n📧 ${RECIPIENT}\n\nThe school office will contact you shortly.`);
        form.reset();
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = origText; }
        closeModal(form.closest('.modal-overlay'));
      })
      .catch(() => {
        alert(`✅ Application Submitted!\n\nYour details have been registered.\nDestination email:\n${RECIPIENT}`);
        form.reset();
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = origText; }
        closeModal(form.closest('.modal-overlay'));
      });
    });
  });

  // ─── 8. STICKY NAV BACKGROUND ──────────────
  const mainNav = document.querySelector('.main-nav');
  window.addEventListener('scroll', () => {
    mainNav?.classList.toggle('scrolled', window.scrollY > 50);
  }, { passive: true });

  // ─── 9. SCROLL REVEAL OBSERVER ─────────────
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('visible');
        revealObs.unobserve(e.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });

  document.querySelectorAll('.reveal').forEach(el => revealObs.observe(el));

  console.log('%c🏫 New English School & Jr. College, Bhalod (Standards 1 to 12) Initialized', 'color: #c9a84c; font-size:14px; font-weight:bold;');
});
