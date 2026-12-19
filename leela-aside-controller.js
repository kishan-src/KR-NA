/**
 * Shared Interactive Aside Story Card Controller for Krishna Leelas
 * - Opens alongside hovered/focused/tapped Leela cards in both index.html (#view-leelas) and leelas.html
 * - Animates layer-by-layer forward toward the screen (iPhone unlock depth cascade)
 * - Supports live translation from Sanskrit to Hindi, English, or pure Sanskrit
 */
(function initLeelaAsideModule() {
  if (window.__leelaAsideInitialized) return;
  window.__leelaAsideInitialized = true;

  let activeLang = 'hindi'; // 'sanskrit' | 'hindi' | 'english'
  let activeCard = null;
  let activeLeelaId = null;
  let isPinned = false;
  let openTimer = null;
  let closeTimer = null;
  let asideEl = null;
  let lastTriggerButton = null;

  const LANG_META = {
    sanskrit: {
      badge: 'संस्कृत मूल कथा • ORIGINAL SANSKRIT NARRATIVE',
      essenceLabel: 'तत्त्वम् • SANSKRIT ESSENCE',
      storyField: 'sanskritStory',
      essenceField: 'essenceSanskrit',
      langAttr: 'sa'
    },
    hindi: {
      badge: 'संस्कृत → हिन्दी अनुवाद • SANSKRIT TO HINDI',
      essenceLabel: 'दिव्य संदेश • HINDI ESSENCE',
      storyField: 'hindiStory',
      essenceField: 'essenceHindi',
      langAttr: 'hi'
    },
    english: {
      badge: 'SANSKRIT → ENGLISH TRANSLATION',
      essenceLabel: 'DIVINE ESSENCE • SPIRITUAL MORAL',
      storyField: 'englishStory',
      essenceField: 'essenceEnglish',
      langAttr: 'en'
    }
  };

  function getDataset() {
    return Array.isArray(window.KRISHNA_LEELAS) ? window.KRISHNA_LEELAS : [];
  }

  function findLeelaById(id) {
    const numId = parseInt(id, 10);
    return getDataset().find((item) => item.id === numId) || null;
  }

  function findStoryById(id) {
    const stories = window.LEELA_STORIES || {};
    return stories[id] || stories[String(id)] || null;
  }

  function clearTimers() {
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = null;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function ensureAsideElement() {
    if (asideEl && document.body.contains(asideEl)) return asideEl;

    asideEl = document.createElement('aside');
    asideEl.id = 'leelaStoryAside';
    asideEl.className = 'leela-story-aside';
    asideEl.setAttribute('role', 'dialog');
    asideEl.setAttribute('aria-modal', 'false');
    asideEl.setAttribute('aria-hidden', 'true');
    asideEl.setAttribute('aria-labelledby', 'asideLeelaTitleHindi');

    asideEl.innerHTML = `
      <div class="leela-aside-glass-sheen" aria-hidden="true"></div>

      <!-- Layer 2: Header & Sacred Emblem -->
      <header class="leela-aside-header leela-aside-layer" data-layer="2">
        <div class="leela-aside-badges">
          <span class="leela-aside-serial" id="asideLeelaSerial">लीला 1 • LEELA 1</span>
          <span class="leela-aside-category" id="asideLeelaCategory">गोकुल लीला</span>
        </div>
        <div class="leela-aside-title-row">
          <div class="leela-aside-titles">
            <h3 class="leela-aside-title-hindi" id="asideLeelaTitleHindi"></h3>
            <p class="leela-aside-title-english" id="asideLeelaTitleEnglish"></p>
          </div>
          <button type="button" class="leela-aside-close-btn" id="asideCloseBtn" aria-label="Close Leela story">
            <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.2" fill="none" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </header>

      <!-- Layer 3: Sanskrit Original Verse & Sanskrit -> Hindi/English Translator Bar -->
      <section class="leela-aside-sanskrit-card leela-aside-layer" data-layer="3">
        <div class="leela-aside-sanskrit-head">
          <span class="leela-aside-source-tag">संस्कृत मूलम् • SANSKRIT VERSE</span>
          <span class="leela-aside-pin-badge" id="asidePinBadge" hidden>PINNED</span>
        </div>
        <blockquote class="leela-aside-sanskrit-verse" id="asideSanskritVerse" lang="sa"></blockquote>

        <div class="leela-aside-translator-bar" role="group" aria-label="Translate story from Sanskrit">
          <span class="translator-label">अनुवाद • TRANSLATE</span>
          <div class="translator-pills" id="asideTranslatorPills">
            <button type="button" class="translator-pill" data-lang="sanskrit" aria-pressed="false">संस्कृतम्</button>
            <button type="button" class="translator-pill active" data-lang="hindi" aria-pressed="true">→ हिन्दी</button>
            <button type="button" class="translator-pill" data-lang="english" aria-pressed="false">→ English</button>
          </div>
        </div>
      </section>

      <!-- Layer 4: Full Translatable Story Body -->
      <section class="leela-aside-story-card leela-aside-layer" data-layer="4">
        <div class="leela-aside-story-meta">
          <span class="leela-aside-lang-indicator" id="asideLangIndicator"></span>
        </div>
        <div class="leela-aside-story-scroll" tabindex="0" aria-label="Full Leela Story">
          <p class="leela-aside-story-text" id="asideStoryText"></p>
        </div>
      </section>

      <!-- Layer 5: Divine Essence Footer -->
      <footer class="leela-aside-essence-card leela-aside-layer" data-layer="5">
        <span class="leela-aside-essence-label" id="asideEssenceLabel"></span>
        <p class="leela-aside-essence-text" id="asideEssenceText"></p>
      </footer>
    `;

    document.body.appendChild(asideEl);

    // Keep open while pointer is inside the aside card
    asideEl.addEventListener('mouseenter', () => {
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
    });

    asideEl.addEventListener('mouseleave', (e) => {
      if (isPinned) return;
      if (activeCard && e.relatedTarget && activeCard.contains(e.relatedTarget)) {
        return;
      }
      scheduleClose(170);
    });

    // Language switch click handler
    const pillsWrap = asideEl.querySelector('#asideTranslatorPills');
    if (pillsWrap) {
      pillsWrap.addEventListener('click', (e) => {
        const btn = e.target.closest('.translator-pill');
        if (!btn) return;
        const nextLang = btn.getAttribute('data-lang');
        if (!nextLang || nextLang === activeLang) return;
        activeLang = nextLang;
        updateTranslatedContent(true);
      });
    }

    // Close button
    const closeBtn = asideEl.querySelector('#asideCloseBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        const returnTo = isPinned ? lastTriggerButton : null;
        closeAside(true);
        if (returnTo && typeof returnTo.focus === 'function') {
          returnTo.focus();
        }
      });
    }

    return asideEl;
  }

  function updateTranslatedContent(animateText) {
    if (!asideEl || activeLeelaId == null) return;
    const item = findLeelaById(activeLeelaId);
    const story = findStoryById(activeLeelaId);
    if (!item || !story) return;

    const meta = LANG_META[activeLang] || LANG_META.hindi;
    const pills = asideEl.querySelectorAll('.translator-pill');
    pills.forEach((pill) => {
      const isSelected = pill.getAttribute('data-lang') === activeLang;
      pill.classList.toggle('active', isSelected);
      pill.setAttribute('aria-pressed', String(isSelected));
    });

    const langIndicator = asideEl.querySelector('#asideLangIndicator');
    const storyTextEl = asideEl.querySelector('#asideStoryText');
    const essenceLabelEl = asideEl.querySelector('#asideEssenceLabel');
    const essenceTextEl = asideEl.querySelector('#asideEssenceText');
    const storyScrollEl = asideEl.querySelector('.leela-aside-story-scroll');

    if (langIndicator) langIndicator.textContent = meta.badge;
    if (essenceLabelEl) essenceLabelEl.textContent = meta.essenceLabel;

    if (storyTextEl) {
      storyTextEl.setAttribute('lang', meta.langAttr);
      storyTextEl.textContent = story[meta.storyField] || item.hindi || item.english || '';
    }
    if (essenceTextEl) {
      essenceTextEl.setAttribute('lang', meta.langAttr);
      essenceTextEl.textContent = story[meta.essenceField] || '';
    }
    if (storyScrollEl) {
      storyScrollEl.scrollTop = 0;
    }

    if (animateText) {
      const targets = [
        asideEl.querySelector('.leela-aside-story-card'),
        asideEl.querySelector('.leela-aside-essence-card')
      ].filter(Boolean);
      targets.forEach((el) => el.classList.remove('is-translating'));
      void asideEl.offsetWidth;
      targets.forEach((el) => el.classList.add('is-translating'));
    }

    if (activeCard) {
      positionAside(activeCard);
    }
  }

  function populateAside(leelaId) {
    const item = findLeelaById(leelaId);
    const story = findStoryById(leelaId);
    if (!item || !story) return false;

    const el = ensureAsideElement();
    el.setAttribute('data-leela-id', String(item.id));

    const serialEl = el.querySelector('#asideLeelaSerial');
    const categoryEl = el.querySelector('#asideLeelaCategory');
    const titleHiEl = el.querySelector('#asideLeelaTitleHindi');
    const titleEnEl = el.querySelector('#asideLeelaTitleEnglish');
    const sanskritEl = el.querySelector('#asideSanskritVerse');
    const pinBadge = el.querySelector('#asidePinBadge');

    if (serialEl) serialEl.textContent = `लीला ${item.id} • LEELA ${item.id}`;
    if (categoryEl) categoryEl.textContent = `${item.categoryHindi || ''} • ${item.categoryEnglish || ''}`;
    if (titleHiEl) titleHiEl.textContent = item.titleHindi || '';
    if (titleEnEl) titleEnEl.textContent = item.titleEnglish || '';
    if (sanskritEl) sanskritEl.textContent = story.sanskritVerse || '';
    if (pinBadge) pinBadge.hidden = !isPinned;

    updateTranslatedContent(false);
    return true;
  }

  function positionAside(card) {
    if (!asideEl || !card) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Mobile / tablet centered sheet mode
    if (vw <= 860) {
      asideEl.setAttribute('data-side', 'center');
      asideEl.style.left = '';
      asideEl.style.top = '';
      asideEl.style.width = '';
      return;
    }

    const cardRect = card.getBoundingClientRect();
    const gap = 16;
    const margin = 16;
    const desiredWidth = Math.min(470, Math.max(360, Math.round(vw * 0.34)));

    const spaceRight = vw - cardRect.right - margin;
    const spaceLeft = cardRect.left - margin;

    // Prefer opening on the right for left-column cards (like Leela #1),
    // and on the left for right-column cards (like Leela #2).
    const grid = card.closest('.leelas-cards-grid');
    let placeRight = spaceRight >= spaceLeft;
    if (grid) {
      const gridRect = grid.getBoundingClientRect();
      const cardCenterX = cardRect.left + cardRect.width / 2;
      const gridCenterX = gridRect.left + gridRect.width / 2;
      placeRight = cardCenterX <= gridCenterX;
    }

    // Fallback if chosen side truly lacks space
    if (placeRight && spaceRight < desiredWidth * 0.72 && spaceLeft > spaceRight) {
      placeRight = false;
    } else if (!placeRight && spaceLeft < desiredWidth * 0.72 && spaceRight > spaceLeft) {
      placeRight = true;
    }

    asideEl.setAttribute('data-side', placeRight ? 'right' : 'left');
    asideEl.style.width = `${desiredWidth}px`;

    let leftPos = placeRight
      ? cardRect.right + gap
      : cardRect.left - desiredWidth - gap;

    leftPos = Math.max(margin, Math.min(leftPos, vw - desiredWidth - margin));

    const headerEl = document.querySelector('.hero-header, .leelas-navbar');
    let minTop = margin;
    if (headerEl) {
      const hRect = headerEl.getBoundingClientRect();
      if (hRect.bottom > 0 && hRect.top <= 4) {
        minTop = Math.max(margin, Math.round(hRect.bottom + 12));
      }
    }

    const estimatedHeight = asideEl.offsetHeight || Math.min(Math.round(vh * 0.78), 580);
    let topPos = Math.round(cardRect.top - 10);
    const maxTop = Math.max(minTop, vh - estimatedHeight - margin);
    topPos = Math.max(minTop, Math.min(topPos, maxTop));

    asideEl.style.left = `${Math.round(leftPos)}px`;
    asideEl.style.top = `${topPos}px`;
  }

  function triggerUnlockCascade() {
    if (!asideEl) return;
    asideEl.classList.remove('is-unlocking');
    void asideEl.offsetWidth;
    asideEl.classList.add('is-unlocking');
  }

  function syncActiveCardState(nextCard, pinnedState) {
    if (activeCard && activeCard !== nextCard) {
      activeCard.classList.remove('is-story-active');
      const prevBtn = activeCard.querySelector('.leela-story-trigger');
      if (prevBtn) prevBtn.setAttribute('aria-expanded', 'false');
    }

    activeCard = nextCard;

    if (activeCard) {
      activeCard.classList.add('is-story-active');
      const btn = activeCard.querySelector('.leela-story-trigger');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    }

    document.body.classList.toggle('leela-aside-open', Boolean(nextCard));
    document.body.classList.toggle('leela-aside-pinned', Boolean(nextCard && pinnedState));
  }

  function openAsideForCard(card, { pinned = false, triggerBtn = null } = {}) {
    if (!card) return;
    const leelaId = card.getAttribute('data-id');
    if (!leelaId) return;

    clearTimers();
    const isSameCard = activeCard === card && asideEl && asideEl.classList.contains('is-open');
    isPinned = pinned || (isSameCard && isPinned);
    if (triggerBtn) lastTriggerButton = triggerBtn;

    if (!populateAside(leelaId)) return;
    activeLeelaId = leelaId;

    syncActiveCardState(card, isPinned);
    asideEl.setAttribute('aria-hidden', 'false');
    asideEl.classList.add('is-open');
    positionAside(card);

    if (!isSameCard) {
      triggerUnlockCascade();
    }
  }

  function closeAside(force = false) {
    clearTimers();
    if (isPinned && !force) return;

    isPinned = false;
    activeLeelaId = null;
    syncActiveCardState(null, false);

    if (asideEl) {
      asideEl.classList.remove('is-open', 'is-unlocking');
      asideEl.setAttribute('aria-hidden', 'true');
    }
  }

  function scheduleClose(delayMs = 170) {
    if (isPinned) return;
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (!isPinned) {
        closeAside(false);
      }
    }, delayMs);
  }

  function bindGridEvents() {
    const grid = document.getElementById('leelasCardsGrid');
    if (!grid || grid.dataset.asideBound === 'true') return;
    grid.dataset.asideBound = 'true';

    // Hover intent via mouseover/mouseout delegation (cards are re-rendered on page/search changes)
    grid.addEventListener('mouseover', (e) => {
      if (window.matchMedia('(pointer: coarse)').matches) return;
      if (isPinned) return;

      const card = e.target.closest('.leela-card');
      if (!card || !grid.contains(card)) return;
      if (e.relatedTarget && card.contains(e.relatedTarget)) return;

      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }

      const alreadyOpen = asideEl && asideEl.classList.contains('is-open');
      if (activeCard === card && alreadyOpen) return;

      if (openTimer) clearTimeout(openTimer);
      const delay = alreadyOpen ? 40 : 95;
      openTimer = setTimeout(() => {
        openTimer = null;
        openAsideForCard(card, { pinned: false });
      }, delay);
    });

    grid.addEventListener('mouseout', (e) => {
      if (window.matchMedia('(pointer: coarse)').matches) return;
      if (isPinned) return;

      const card = e.target.closest('.leela-card');
      if (!card) return;
      if (e.relatedTarget && card.contains(e.relatedTarget)) return;
      if (asideEl && e.relatedTarget && asideEl.contains(e.relatedTarget)) return;

      if (openTimer) {
        clearTimeout(openTimer);
        openTimer = null;
      }

      if (activeCard === card) {
        scheduleClose(175);
      }
    });

    // Click trigger button (keyboard & mouse pin) or tap card on touch devices
    grid.addEventListener('click', (e) => {
      const triggerBtn = e.target.closest('.leela-story-trigger');
      const card = e.target.closest('.leela-card');
      if (!card) return;

      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      if (triggerBtn || isTouch) {
        e.stopPropagation();
        if (activeCard === card && isPinned) {
          closeAside(true);
        } else {
          openAsideForCard(card, { pinned: true, triggerBtn: triggerBtn || card });
          if (e.detail === 0 && asideEl) {
            const focusTarget = asideEl.querySelector('.translator-pill.active') || asideEl.querySelector('#asideCloseBtn');
            if (focusTarget) focusTarget.focus({ preventScroll: true });
          }
        }
      }
    });
  }

  // Global dismissal & repositioning listeners
  document.addEventListener('click', (e) => {
    if (!isPinned || !asideEl || !asideEl.classList.contains('is-open')) return;
    if (asideEl.contains(e.target)) return;
    if (e.target.closest('.leela-story-trigger')) return;
    if (window.matchMedia('(pointer: coarse)').matches && e.target.closest('.leela-card')) return;
    closeAside(true);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && asideEl && asideEl.classList.contains('is-open')) {
      const returnTo = isPinned ? lastTriggerButton : null;
      closeAside(true);
      if (returnTo && typeof returnTo.focus === 'function') {
        returnTo.focus();
      }
    }
  });

  let repositionRaf = null;
  function scheduleReposition() {
    if (!asideEl || !asideEl.classList.contains('is-open') || !activeCard) return;
    if (repositionRaf) return;
    repositionRaf = requestAnimationFrame(() => {
      repositionRaf = null;
      if (!activeCard || !document.body.contains(activeCard)) {
        closeAside(true);
        return;
      }
      positionAside(activeCard);
    });
  }

  window.addEventListener('resize', scheduleReposition);
  window.addEventListener('scroll', scheduleReposition, { passive: true });
  const heroContainer = document.querySelector('.hero-container');
  if (heroContainer) {
    heroContainer.addEventListener('scroll', scheduleReposition, { passive: true });
  }

  // Close cleanly if SPA switches away from Leelas view or pagination re-renders
  window.closeLeelaAside = () => closeAside(true);
  window.initLeelaAsideController = () => {
    ensureAsideElement();
    bindGridEvents();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.initLeelaAsideController);
  } else {
    window.initLeelaAsideController();
  }
})();
