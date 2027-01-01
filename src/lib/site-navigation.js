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

  function updateProfileDock() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const threshold = Math.min(88, scrollable);
    const docked = window.scrollY > 0 && window.scrollY >= threshold - 1 && !hero.contains(document.activeElement);
    stage.toggleAttribute('data-profile-docked', docked);
    hero.inert = docked;
    dock.inert = !docked;
  }

  window.addEventListener('scroll', updateProfileDock, { passive: true });
  window.addEventListener('resize', updateProfileDock);
  window.addEventListener('pageshow', updateProfileDock);
  updateProfileDock();
}
