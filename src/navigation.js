const pages = new Map([
  ['/', { name: 'Home', section: 'home' }],
  ['/lab', { name: 'AES Lab', section: 'showcase' }],
  ['/academy', { name: 'Academy', section: 'academy' }],
  ['/playground', { name: 'Playground', section: 'playground' }],
  ['/baesball', { name: 'BAESBALL', section: 'baesball' }],
  ['/protect', { name: 'Encrypt & Open', section: 'protect' }],
  ['/saved', { name: 'Saved files', section: 'saved' }],
  ['/keys', { name: 'Keys', section: 'keys' }],
  ['/help', { name: 'Help', section: 'about' }],
  ['/connected', { name: 'Connected', section: 'connected' }],
]);
const aliases = new Map([['/index.html', '/'], ['/showcase', '/lab'], ['/explore', '/lab']]);
export const appPagePaths = [...pages.keys(), ...aliases.keys()];
export const appBasePath = new URL('../', import.meta.url).pathname;

function hostedPath(path) {
  return appBasePath + path.slice(1);
}

function pagePath(pathname) {
  if (!pathname.startsWith(appBasePath)) return null;
  const path = ('/' + pathname.slice(appBasePath.length)).replace(/\/index\.html$/, '').replace(/\/$/, '') || '/';
  return aliases.get(path) ?? path;
}

function fragmentTarget(hash) {
  try {
    return hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  } catch {
    return null;
  }
}

export function pageLink(id) {
  const path = document.getElementById(id)?.closest('[data-page]')?.dataset.page;
  if (!path) return '#' + id;
  return hostedPath(path) + (pages.get(path).section === id ? '' : '#' + id);
}

let currentPage;
let onPageChange;
function showPage({ focus = false, focusTarget } = {}) {
  const anchor = fragmentTarget(location.hash);
  const path = anchor?.closest('[data-page]')?.dataset.page ?? pagePath(location.pathname);
  const page = pages.get(path);
  if (!page) return;
  if (pagePath(location.pathname) !== path) {
    history.replaceState(history.state, '', hostedPath(path) + location.search + location.hash);
  }

  for (const section of document.querySelectorAll('main > section[data-page]')) {
    section.classList.toggle('active-page', section.dataset.page === path);
  }
  document.title = path === '/' ? 'HEXFIELD' : page.name + ' · HEXFIELD';
  document.querySelector('.skip-link').href = hostedPath(path) + '#' + page.section;
  const mainPath = path === '/saved' || path === '/keys' ? '/protect' : path;
  for (const nav of document.querySelectorAll('header nav, .mobile-nav')) {
    const links = Array.from(nav.querySelectorAll('a'));
    const selected = links.find(link => link.hash && link.hash === location.hash && pagePath(link.pathname) === path)
      ?? links.find(link => !link.hash && pagePath(link.pathname) === mainPath);
    for (const link of links) {
      if (link === selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  if (currentPage !== path) {
    currentPage = path;
    onPageChange?.(path);
  }

  window.dispatchEvent(new CustomEvent('hexfield:navigation', { detail: { path, hash: location.hash } }));
  const target = focusTarget ?? anchor ?? document.getElementById(page.section);
  if (focus) {
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  if (target !== document.getElementById(page.section)) {
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  } else if (focus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function openPage(url, focusTarget) {
  if (url.href !== location.href) history.pushState(null, '', url);
  showPage({ focus: true, focusTarget });
}

export function navigateTo(id, focusTarget) {
  openPage(new URL(pageLink(id), location.origin), focusTarget);
}

export function initializeNavigation(pageChanged) {
  onPageChange = pageChanged;
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    const target = fragmentTarget(link.hash);
    if (target) link.href = pageLink(target.id);
  }
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || !pages.has(pagePath(url.pathname))) return;
    event.preventDefault();
    const menu = link.closest('.mobile-nav details');
    if (menu) menu.open = false;
    openPage(url);
  });
  window.addEventListener('popstate', () => showPage({ focus: true }));
  window.addEventListener('hashchange', () => showPage({ focus: true }));
  showPage({ focusTarget: location.pathname.replace(/\/$/, '') === hostedPath('/explore') && !location.hash ? document.getElementById('round-label') : undefined });
}
