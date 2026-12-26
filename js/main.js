// Finding Home — nav, motion layer (rising text, hero slide, page transition), carousels, filters
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- sticky/solid nav ---------- */
  var header = document.getElementById('header');
  if (header) {
    var alwaysSolid = header.classList.contains('is-inner');
    var updateHdr = function () { header.classList.toggle('is-solid', alwaysSolid || window.scrollY > 40); };
    updateHdr();
    window.addEventListener('scroll', updateHdr, { passive: true });
  }

  /* ---------- PAGE TRANSITION (black wipe) ---------- */
  (function () {
    var pt = document.getElementById('pageTransition');
    if (!pt) return;
    // reveal current page (slide the cover up and away) — robust against paused rAF in hidden tabs
    function reveal() { pt.classList.add('pt-hidden'); }
    requestAnimationFrame(function () { requestAnimationFrame(reveal); });
    setTimeout(reveal, 80);
    window.addEventListener('load', reveal);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) reveal(); });
    if (reduce) return;
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href) return;
      if (a.target === '_blank' || a.hasAttribute('download')) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (/^(mailto:|tel:|javascript:|#)/i.test(href)) return;
      var url;
      try { url = new URL(a.href, location.href); } catch (_) { return; }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return; // same page (anchors etc.)
      e.preventDefault();
      pt.style.transition = 'none';
      pt.style.transform = 'translateY(100%)';
      pt.classList.remove('pt-hidden');
      void pt.offsetWidth;               // reflow
      pt.style.transition = '';
      pt.style.transform = '';           // -> cover (translateY 0)
      setTimeout(function () { window.location.href = a.href; }, 560);
    });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) {                 // restored from bfcache — re-reveal
        pt.style.transition = 'none'; pt.style.transform = ''; pt.classList.remove('pt-hidden');
        void pt.offsetWidth; pt.style.transition = '';
        requestAnimationFrame(function () { pt.classList.add('pt-hidden'); });
      }
    });
  })();

  /* ---------- RISING TEXT (word-mask reveal) ---------- */
  function splitRise(el) {
    if (el.dataset.rise) return;
    el.dataset.rise = '1';
    var words = el.textContent.split(/(\s+)/);
    el.textContent = '';
    var wi = 0;
    words.forEach(function (w) {
      if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(' ')); return; }
      if (!w) return;
      var mask = document.createElement('span'); mask.className = 'r-word';
      var inner = document.createElement('span'); inner.textContent = w;
      inner.style.transitionDelay = (wi * 0.045) + 's';
      mask.appendChild(inner); el.appendChild(mask); wi++;
    });
    el.classList.add('rise');
  }

  if (!reduce) {
    // only pure-text headings (no child elements) get the word split
    document.querySelectorAll('h1, h2, .section-title, .display, .lets-talk').forEach(function (el) {
      if (el.closest('.hero-split') || el.closest('.no-rise')) return;  // hero handled separately; .no-rise opts out (long-read articles)
      if (el.children.length === 0 && el.textContent.trim()) splitRise(el);
    });
  }

  /* ---------- generic reveal + form rise ---------- */
  // opt extra blocks into the rise-in system
  document.querySelectorAll('.footer-email, .footer-section, .footer-bottom').forEach(function (el) { el.classList.add('reveal'); });

  var io = null;
  if ('IntersectionObserver' in window && !reduce) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var t = e.target;
        if (t.classList.contains('rise')) t.classList.add('in');
        else if (t.classList.contains('contact-form') || t.classList.contains('contact-block')) t.classList.add('in');
        else t.classList.add('in-view');
        io.unobserve(t);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal, .rise, .contact-form, .contact-block').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in-view'); });
    document.querySelectorAll('.rise').forEach(function (el) { el.classList.add('in'); });
    document.querySelectorAll('.contact-form, .contact-block').forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- HERO split words: slide in from sides, scroll back out ---------- */
  (function () {
    var hero = document.querySelector('.hero');
    var left = document.querySelector('.hero-split .is-left');
    var right = document.querySelector('.hero-split .is-right');
    if (!hero || !left || !right) return;
    if (reduce) { left.style.transform = right.style.transform = 'none'; return; }
    var introStart = null, introDur = 1000, introDone = false, ticking = false;
    function apply(base) {
      var h = hero.offsetHeight || 1;
      var sp = Math.min(Math.max(window.scrollY / h, 0), 1);
      var lx = -118 * (1 - base) - 118 * sp * base;
      var rx = 118 * (1 - base) + 118 * sp * base;
      left.style.transform = 'translateX(' + lx.toFixed(2) + '%)';
      right.style.transform = 'translateX(' + rx.toFixed(2) + '%)';
      var op = (base * (1 - sp * 0.85)).toFixed(3);
      left.style.opacity = right.style.opacity = op;
    }
    function intro(ts) {
      if (introStart === null) introStart = ts;
      var ip = Math.min((ts - introStart) / introDur, 1);
      apply(1 - Math.pow(1 - ip, 3));
      if (ip < 1) requestAnimationFrame(intro); else introDone = true;
    }
    apply(0);
    requestAnimationFrame(intro);
    window.addEventListener('scroll', function () {
      if (!introDone || ticking) return;
      if (window.scrollY > hero.offsetHeight + 40) return;
      ticking = true;
      requestAnimationFrame(function () { apply(1); ticking = false; });
    }, { passive: true });
  })();

  /* ---------- contact panel: full-bleed → floating rounded rectangle on scroll ---------- */
  document.querySelectorAll('.contact-block').forEach(function (block) {
    if (reduce) return;
    var raf = false;
    var update = function () {
      var r = block.getBoundingClientRect();
      var vh = window.innerHeight || 800;
      var p = (vh - r.top) / (vh * 0.72);          // 0 = just entering bottom, 1 = well into view
      p = Math.min(Math.max(p, 0), 1);
      var maxInset = Math.min(window.innerWidth * 0.045, 60);
      block.style.marginInline = (p * maxInset).toFixed(1) + 'px';   // sharp edges — no radius
    };
    update();
    window.addEventListener('scroll', function () { if (raf) return; raf = true; requestAnimationFrame(function () { update(); raf = false; }); }, { passive: true });
    window.addEventListener('resize', update);
  });

  /* ---------- animated counters ---------- */
  var counters = document.querySelectorAll('.stat-number[data-target]');
  if ('IntersectionObserver' in window && counters.length) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        cio.unobserve(entry.target);
        var el = entry.target;
        var target = parseInt(el.getAttribute('data-target'), 10) || 0;
        var suffix = el.getAttribute('data-suffix') || '';
        if (reduce) { el.textContent = target + suffix; return; }
        var start = null, dur = 1400;
        function stepc(ts) {
          if (!start) start = ts;
          var p = Math.min((ts - start) / dur, 1);
          el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix;
          if (p < 1) requestAnimationFrame(stepc);
        }
        requestAnimationFrame(stepc);
      });
    }, { threshold: 0.4 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  /* ---------- drag-to-scroll carousels ---------- */
  // NOTE: no custom mouse drag-scroll — the cards are plain links so clicks always navigate.
  // Horizontal scrolling works via touch-swipe, trackpad, and the ‹ › buttons; the arc updates on native scroll.
  document.querySelectorAll('.carousel').forEach(function (track) {
    // center-focus arc: card nearest the middle lifts up, side cards drop down
    if (!reduce) {
      var cards = track.querySelectorAll('.deal-card');
      var arc = function () {
        var vpC = track.clientWidth / 2;
        if (vpC <= 0) return;                         // skip while zero-width (avoids NaN → all cards stuck down)
        cards.forEach(function (card) {
          var cx = card.offsetLeft + card.offsetWidth / 2 - track.scrollLeft;
          var d = Math.min(Math.abs(cx - vpC) / vpC, 1);      // 0 = centered, 1 = edge
          var y = -28 * (1 - d) + 20 * d;                     // up when centered, down at edges
          card.style.transform = 'translateY(' + y.toFixed(1) + 'px) scale(' + (1 - 0.05 * d).toFixed(3) + ')';
          card.style.zIndex = String(100 - Math.round(d * 100));
          var img = card.querySelector('img');               // centered card zooms in for depth
          if (img) img.style.transform = 'scale(' + (1 + 0.12 * (1 - d)).toFixed(3) + ')';
        });
      };
      var raf = false;
      var onScroll = function () { if (raf) return; raf = true; requestAnimationFrame(function () { arc(); raf = false; }); };
      track.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', arc);
      window.addEventListener('load', arc);
      requestAnimationFrame(arc);
    }
  });
  function carStep(id, dir) {
    var track = document.getElementById(id);
    if (!track) return;
    var card = track.querySelector('.deal-card');
    var amount = card ? card.offsetWidth + 20 : track.clientWidth * 0.8;
    track.scrollBy({ left: dir * amount, behavior: 'smooth' });
  }
  document.querySelectorAll('[data-carousel-next]').forEach(function (b) { b.addEventListener('click', function () { carStep(b.getAttribute('data-carousel-next'), 1); }); });
  document.querySelectorAll('[data-carousel-prev]').forEach(function (b) { b.addEventListener('click', function () { carStep(b.getAttribute('data-carousel-prev'), -1); }); });

  /* ---------- listing filter chips: a tile shows only if it matches every bar (city, type) ---------- */
  var filterGrid = document.getElementById('projectGrid');
  var filterBars = document.querySelectorAll('.filter-bar');
  if (filterGrid && filterBars.length) {
    var applyFilters = function () {
      var visible = 0;
      filterGrid.querySelectorAll('.project-tile').forEach(function (tile) {
        var show = true;
        filterBars.forEach(function (bar) {
          var chip = bar.querySelector('.filter-chip.active');
          var f = chip ? chip.getAttribute('data-filter') : 'all';
          var key = 'data-' + (bar.getAttribute('data-group') || 'cat');
          if (f !== 'all' && (tile.getAttribute(key) || '') !== f) show = false;
        });
        tile.classList.toggle('is-hidden', !show);
        if (show) visible++;
      });
      var empty = document.getElementById('filterEmpty');
      if (empty) empty.hidden = visible > 0;
    };
    filterBars.forEach(function (bar) {
      bar.addEventListener('click', function (e) {
        var chip = e.target.closest('.filter-chip');
        if (!chip) return;
        bar.querySelectorAll('.filter-chip').forEach(function (c) { c.classList.remove('active'); c.setAttribute('aria-pressed', 'false'); });
        chip.classList.add('active');
        chip.setAttribute('aria-pressed', 'true');
        applyFilters();
      });
    });
  }

  /* ---------- gated floor plans: blurred until the visitor submits the page enquiry form ---------- */
  document.querySelectorAll('.fp-gate').forEach(function (gate) {
    var slug = gate.getAttribute('data-slug') || location.pathname;
    var key = 'fh_fp_unlocked_' + slug;
    function unlock() { gate.classList.remove('is-locked'); try { localStorage.setItem(key, '1'); } catch (e) {} }
    var already = false; try { already = localStorage.getItem(key) === '1'; } catch (e) {}
    if (already) { gate.classList.remove('is-locked'); return; }
    // the "Enquire to View Floor Plans" button is a plain #enquiry anchor (native smooth scroll).
    // Unlock once the main enquiry form on the page is submitted with a valid name + 10-digit phone.
    var mainForm = document.getElementById('viewingForm');
    if (mainForm) {
      mainForm.addEventListener('submit', function () {
        var nm = ((mainForm.querySelector('[name="full_name"]') || {}).value || '').trim();
        var ph = ((mainForm.querySelector('[name="phone"]') || {}).value || '').replace(/\D/g, '');
        if (nm.length >= 2 && ph.length === 10) unlock();
      });
    }
  });

  /* ---------- nav dropdown close (native <details> otherwise stays open after a click) ---------- */
  var dropdowns = document.querySelectorAll(".nav-dropdown");
  if (dropdowns.length) {
    var hoverNav = window.matchMedia("(hover: hover) and (min-width: 993px)");
    var closeAll = function (except) { dropdowns.forEach(function (d) { if (d !== except) d.open = false; }); };
    dropdowns.forEach(function (d) {
      d.addEventListener("toggle", function () { if (d.open) closeAll(d); });
      d.addEventListener("mouseleave", function () { if (hoverNav.matches) d.open = false; });
      d.querySelectorAll(".dropdown-menu a").forEach(function (a) { a.addEventListener("click", function () { d.open = false; }); });
    });
    document.addEventListener("click", function (e) { dropdowns.forEach(function (d) { if (d.open && !d.contains(e.target)) d.open = false; }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeAll(null); });
    window.addEventListener("pageshow", function () { closeAll(null); });
  }

  /* ---------- legacy success modal ---------- */
  var modal = document.getElementById('successModal');
  var modalClose = document.getElementById('modalClose');
  if (modal && modalClose) modalClose.addEventListener('click', function () { modal.style.display = 'none'; });
})();
