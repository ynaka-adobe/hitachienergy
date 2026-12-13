/*
 * ALM Courses: Adobe Learning Manager course cards, fetched headlessly from the
 * App Builder `alm-catalog` action (the ALM token stays server-side).
 *
 * Authoring (config rows are key | value, all optional):
 * | ALM Courses |                                   |
 * | limit       | 8                                 |
 * | ids         | course:123, course:456            |
 * | catalogIds  | 789                               |
 * | endpoint    | override for the action URL       |
 * Every other row is a fallback course, shown when the action is not 200 or
 * returns no courses:
 * | image | title | description | duration | link to the course |
 *
 * The block gets data-source="live" or "fallback" once it has rendered.
 */
const ENDPOINT = 'https://332794-perusermetadata.adobeioruntime.net/api/v1/web/per-user-metadata/alm-catalog';
const CONFIG_KEYS = ['limit', 'ids', 'catalogids', 'endpoint'];
const TIMEOUT_MS = 6000;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  node.append(...children);
  return node;
}

function readBlock(block) {
  const config = {};
  const fallback = [];
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    const key = cells[0]?.textContent.trim().toLowerCase().replace(/[\s-]/g, '');
    if (cells.length === 2 && CONFIG_KEYS.includes(key)) {
      config[key] = cells[1].textContent.trim();
      return;
    }
    const text = (i) => cells[i]?.textContent.trim() || '';
    const title = text(1);
    if (!title) return;
    const link = cells.slice(1).map((c) => c.querySelector('a[href]')).find(Boolean);
    fallback.push({
      title,
      description: text(2),
      duration: text(3),
      courseUrl: link?.href || '',
      picture: cells[0]?.querySelector('picture') || null,
    });
  });
  return { config, fallback };
}

async function fetchCourses(config) {
  const url = new URL(config.endpoint || ENDPOINT);
  const limit = parseInt(config.limit, 10);
  if (limit > 0) url.searchParams.set('limit', String(limit));
  if (config.ids) url.searchParams.set('ids', config.ids.replace(/\s+/g, ''));
  if (config.catalogids) url.searchParams.set('catalogIds', config.catalogids.replace(/\s+/g, ''));
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!resp.ok) return [];
    const json = await resp.json();
    return Array.isArray(json.courses) ? json.courses.filter((c) => c?.title) : [];
  } catch {
    return [];
  }
}

function image(course) {
  let pic = course.picture;
  if (!pic && course.imageUrl) {
    pic = el('picture', {}, el('img', { src: course.imageUrl, alt: '', loading: 'lazy' }));
  }
  if (!pic) return el('div', { class: 'alm-courses-image alm-courses-image-empty' });
  pic.querySelector('img')?.setAttribute('loading', 'lazy');
  return el('div', { class: 'alm-courses-image' }, pic);
}

function card(course) {
  const body = el('div', { class: 'alm-courses-body' }, el('h3', {}, course.title));
  if (course.description) body.append(el('p', { class: 'alm-courses-description' }, course.description));
  const footer = el('div', { class: 'alm-courses-footer' });
  if (course.duration) footer.append(el('span', { class: 'alm-courses-duration' }, course.duration));
  if (course.courseUrl) {
    footer.append(el(
      'a',
      {
        class: 'alm-courses-link', href: course.courseUrl, target: '_blank', rel: 'noopener noreferrer',
      },
      'View course',
      el('span', { class: 'alm-courses-sr-only' }, `: ${course.title} (opens in a new tab)`),
    ));
  }
  if (footer.children.length) body.append(footer);
  return el('li', { class: 'alm-courses-card' }, image(course), body);
}

function skeleton(count) {
  return [...Array(count)].map(() => el(
    'li',
    { class: 'alm-courses-card alm-courses-skeleton', 'aria-hidden': 'true' },
    el('div', { class: 'alm-courses-image' }),
    el('div', { class: 'alm-courses-body' }, el('span'), el('span'), el('span')),
  ));
}

export default async function decorate(block) {
  const { config, fallback } = readBlock(block);
  const list = el('ul', { class: 'alm-courses-list' });
  list.append(...skeleton(Math.min(parseInt(config.limit, 10) || 4, 4)));
  block.replaceChildren(list);
  block.setAttribute('aria-busy', 'true');

  const live = await fetchCourses(config);
  const courses = live.length ? live : fallback;
  block.removeAttribute('aria-busy');
  block.dataset.source = live.length ? 'live' : 'fallback';

  if (!courses.length) {
    block.replaceChildren(el('p', { class: 'alm-courses-empty' }, 'No courses are available right now. Please check back soon.'));
    return;
  }
  list.replaceChildren(...courses.map(card));
}
