export function bindHeaderCategories() {
  const header = document.querySelector('[data-site-header]');
  const trigger = header.querySelector('[data-header-category-trigger]');
  const menu = header.querySelector('[data-header-category-menu]');
  const links = menu.querySelector('[data-category-links]');
  const scrim = document.querySelector('[data-header-category-scrim]');
  let pinned = false;
  let closeTimer;

  function show(open) {
    clearTimeout(closeTimer);
    trigger.setAttribute('aria-expanded', String(open));
    menu.inert = !open;
    header.toggleAttribute('data-category-menu-open', open);
  }

  function close() {
    pinned = false;
    show(false);
  }

  header.dataset.categoryMenuReady = '';
  trigger.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') show(true);
  });
  trigger.addEventListener('click', (event) => {
    pinned = !pinned;
    show(pinned);
    if (pinned && event.detail === 0) links.querySelector('a')?.focus();
  });
  menu.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  header.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse' && !pinned && !menu.contains(document.activeElement)) {
      closeTimer = setTimeout(close, 100);
    }
  });
  header.addEventListener('focusout', ({ relatedTarget }) => {
    if (relatedTarget && !header.contains(relatedTarget)) close();
  });
  header.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || menu.inert) return;
    event.preventDefault();
    close();
    trigger.focus();
  });
  scrim.addEventListener('click', close);
  window.addEventListener('pageshow', close);

  document.addEventListener('categories-updated', ({ detail: categories }) => {
    links.replaceChildren(...categories.map(({ id, name }) => {
      const link = document.createElement('a');
      link.href = links.dataset.categoryBase + encodeURIComponent(id) + '/';
      const label = document.createElement('span');
      label.textContent = name;
      link.append(label);
      return link;
    }));
  });
}

export function bindHomeProfile() {
  const hero = document.querySelector('[data-home-profile]');
  const dock = document.querySelector('[data-home-sidebar-profile]');
  if (!hero || !dock) return;
  const stage = hero.closest('.stage--home');
  const main = hero.parentElement;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);

  function updateProfileDock() {
    const wasDocked = stage.hasAttribute('data-profile-docked');
    // The gap between the two distances keeps the profile from flickering at the boundary.
    const docked = window.scrollY >= rem() * (wasDocked ? 7 : 11) && !hero.contains(document.activeElement);
    if (docked === wasDocked) return;
    // Cards get shorter beside the docked profile. Keeping the height stops the page from jumping.
    main.style.minHeight = docked ? main.offsetHeight + 'px' : '';
    stage.toggleAttribute('data-profile-docked', docked);
    hero.inert = docked;
    dock.inert = !docked;
  }

  window.addEventListener('scroll', updateProfileDock, { passive: true });
  window.addEventListener('resize', () => {
    main.style.minHeight = '';
    updateProfileDock();
  });
  window.addEventListener('pageshow', updateProfileDock);
  updateProfileDock();
}

export function bindShelves() {
  for (const shelf of document.querySelectorAll('[data-shelf]')) {
    const track = shelf.querySelector('[data-shelf-track]');
    const items = track.querySelectorAll('li:not(:has(li))');
    const buttons = shelf.querySelectorAll('[data-shelf-move]');
    if (!items.length) continue;
    for (const button of buttons) button.addEventListener('click', () => {
      const [first, second] = items;
      const step = second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : track.clientWidth;
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollBy({ left: step * Number(button.dataset.shelfMove), behavior: calm ? 'auto' : 'smooth' });
    });
    if (shelf.dataset.shelf === 'end') track.scrollLeft = track.scrollWidth;
    const update = () => {
      const end = track.scrollWidth - track.clientWidth;
      for (const button of buttons) {
        button.hidden = end <= 1;
        button.toggleAttribute('data-end', button.dataset.shelfMove === '1' ? track.scrollLeft >= end - 1 : track.scrollLeft <= 1);
      }
    };
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);
  }
}
