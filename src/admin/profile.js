import { instagramUrl, solvedAcProfileUrl } from '../lib/profile-social.js';
import { profileFile } from './repository.js';
import { imageUrl, inputImage, publicPath } from './presentation.js';

// Oldest first, like the public page. An activity without a date stays at the end.
const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999');

export function startProfileEditor(root, profile, repo) {
  const form = root.querySelector('.profile-form');
  const fields = Object.fromEntries([...form.querySelectorAll('[data-profile-field]')].map(
    (input) => [input.dataset.profileField, input],
  ));
  const activities = root.querySelector('[data-edit-activities]');
  const template = root.querySelector('[data-activity-template]');
  const icons = root.querySelector('[data-profile-icons]').content;
  const button = root.querySelector('[data-save-profile]');
  const status = root.querySelector('.profile-status');
  const photo = root.querySelector('[data-profile-photo]');
  const removePhoto = root.querySelector('[data-remove-photo]');
  let avatar = profile.avatar;
  let uploaded;
  let uploadedUrl;
  let view = 'home';
  let year;
  let committed = false;
  const originalActivities = new WeakMap();
  const activityDate = (item) => ({ date: item.querySelector('[data-event-field="date"]').value });
  let pressing = false;
  document.addEventListener('mousedown', () => { pressing = true; }, true);
  document.addEventListener('mouseup', () => { pressing = false; }, true);

  // The other rows are already in order, so only the edited one moves, and only after the editor has left it.
  function placeActivity(item) {
    if (!item.isConnected || item.contains(document.activeElement)) return;
    const next = [...activities.children].find((other) => other !== item && byDate(activityDate(other), activityDate(item)) > 0);
    if (item.nextElementSibling !== (next ?? null)) activities.insertBefore(item, next ?? null);
  }

  function addActivity(activity = {}) {
    const item = template.content.firstElementChild.cloneNode(true);
    originalActivities.set(item, activity);
    const inputs = [...item.querySelectorAll('[data-event-field]')];
    for (const input of inputs) input.value = activity[input.dataset.eventField] ?? '';
    function updateLabel() {
      item.querySelector('time').textContent = inputs[0].value || '시기 미정';
      item.querySelector('strong').textContent = inputs[1].value.trim() || '활동명';
    }
    item.addEventListener('input', updateLabel);
    item.addEventListener('focusout', () => {
      const place = () => setTimeout(placeActivity, 0, item);
      // Moving a row while the mouse is down would make the click miss its target.
      if (pressing) document.addEventListener('mouseup', place, { once: true });
      else place();
    });
    item.querySelector('[data-remove-activity]').addEventListener('click', () => {
      item.remove();
      render();
      root.querySelector('[data-add-activity]').focus();
    });
    updateLabel();
    activities.append(item);
    return item;
  }

  function current() {
    const data = Object.fromEntries(Object.entries(fields).map(([name, input]) => [name, input.value.trim()]));
    return {
      ...profile, ...data, avatar: uploaded?.path || avatar, activities: [...activities.children].map((item) => ({
        ...originalActivities.get(item),
        ...Object.fromEntries([...item.querySelectorAll('[data-event-field]')].map(
          (field) => [field.dataset.eventField, field.value.trim()],
        )),
      })).sort(byDate),
    };
  }

  function candidateLink(name, value) {
    const domain = name === 'GitHub' ? 'github.com' : 'linkedin.com';
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password ||
          ![domain, 'www.' + domain].includes(url.hostname) || url.pathname === '/') return;
      return url.href;
    } catch { return; }
  }

  function previewLink([name, href]) {
    const link = document.createElement('a');
    link.href = href;
    link.append(icons.querySelector('[data-icon="' + name + '"] > *').cloneNode(true), name);
    return link;
  }

  function render() {
    const data = current();
    for (const element of root.querySelectorAll('[data-profile-output]:not([data-saved-profile])')) {
      element.textContent = data[element.dataset.profileOutput] ?? '';
    }
    const image = uploadedUrl || (avatar ? imageUrl(avatar) : '');
    for (const element of root.querySelectorAll('[data-photo-image]:not([data-saved-profile])')) {
      element.hidden = !image;
      if (image) element.src = image;
      else element.removeAttribute('src');
    }
    for (const element of root.querySelectorAll('[data-photo-initial]:not([data-saved-profile])')) {
      element.textContent = data.name.slice(0, 1);
      element.hidden = Boolean(image);
    }
    removePhoto.hidden = !image;
    const publicLinks = [
      ['GitHub', candidateLink('GitHub', data.github)],
      ['LinkedIn', candidateLink('LinkedIn', data.linkedin)],
      ['Instagram', instagramUrl(data.instagram)],
      ['solved.ac', solvedAcProfileUrl(data.solvedAcHandle)],
    ].filter(([, href]) => href);
    for (const links of root.querySelectorAll('[data-public-links]')) links.replaceChildren(...publicLinks.map(previewLink));
    const labels = { home: '홈', sidebar: '사이드바', detail: '상세 프로필' };
    root.querySelector('[data-preview-label]').textContent = labels[view];
    for (const panel of root.querySelectorAll('[data-preview-page]')) panel.hidden = panel.dataset.previewPage !== view;
    for (const tab of root.querySelectorAll('[data-profile-view]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.profileView === view));
    }

    const years = [...new Set(data.activities.map((activity) => activity.date.slice(0, 4)).filter(Boolean))].sort();
    if (!years.includes(year)) year = years.at(-1);
    const bar = root.querySelector('[data-years]');
    bar.replaceChildren();
    for (const item of years) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'pill';
      choice.textContent = item;
      choice.setAttribute('aria-pressed', String(item === year));
      choice.addEventListener('click', () => {
        year = item;
        render();
        [...bar.children].find((entry) => entry.textContent === item)?.focus();
      });
      bar.append(choice);
    }
    const timeline = root.querySelector('[data-public-activities]');
    timeline.replaceChildren();
    const items = data.activities.filter((item) => year && item.date.startsWith(year + '-'));
    for (const item of items) {
      const entry = document.createElement('li');
      const date = document.createElement('time');
      date.textContent = Number(item.date.slice(5)) + '월';
      const copy = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.title;
      copy.append(title);
      if (item.summary && item.summary !== item.title) {
        const summary = document.createElement('p');
        summary.textContent = item.summary;
        copy.append(summary);
      }
      entry.append(date, copy);
      timeline.append(entry);
    }
    root.querySelector('[data-no-activities]').hidden = items.length > 0;
  }

  for (const [name, input] of Object.entries(fields)) input.value = profile[name] ?? '';
  for (const activity of (profile.activities ?? []).toSorted(byDate)) addActivity(activity);
  form.addEventListener('input', render);
  form.addEventListener('submit', (event) => { event.preventDefault(); button.click(); });

  for (const tab of root.querySelectorAll('[data-profile-view]')) {
    tab.addEventListener('click', () => { view = tab.dataset.profileView; render(); });
  }
  root.querySelector('[data-add-activity]').addEventListener('click', () => {
    const item = addActivity();
    item.open = true;
    item.querySelector('input').focus();
    render();
  });

  photo.addEventListener('change', async () => {
    try {
      const image = inputImage(photo);
      if (!image) return;
      await createImageBitmap(image.file).then((bitmap) => bitmap.close());
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
      uploaded = image;
      uploadedUrl = URL.createObjectURL(image.file);
      render();
    } catch (error) { status.textContent = error.message; }
  });
  removePhoto.addEventListener('click', () => {
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    uploaded = undefined;
    uploadedUrl = '';
    avatar = '';
    photo.value = '';
    render();
  });

  button.addEventListener('click', async () => {
    if (committed || button.disabled) return;
    const data = current();
    if (!data.name || data.activities.some(({ date, title }) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(date) || !title)) {
      status.textContent = '이름과 각 활동의 시기·활동명을 입력하세요.';
      return;
    }
    if ((data.github && !candidateLink('GitHub', data.github)) ||
        (data.linkedin && !candidateLink('LinkedIn', data.linkedin))) {
      status.textContent = 'GitHub와 LinkedIn의 https:// 프로필 주소를 확인하세요.';
      return;
    }

    if (data.instagram && !instagramUrl(data.instagram)) {
      status.textContent = 'Instagram의 https:// 프로필 주소를 입력하세요.';
      return;
    }
    if (data.solvedAcHandle && !solvedAcProfileUrl(data.solvedAcHandle)) {
      status.textContent = 'solved.ac 프로필에 표시되는 아이디를 확인하세요.';
      return;
    }

    button.disabled = true;
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const changes = [{ path: profileFile, text: JSON.stringify(data, null, 2) + '\n' }];
      if (uploaded) changes.push({ path: 'public/' + uploaded.path, file: uploaded.file });
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
      const revision = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      await repo.commit('docs(content): 공개 프로필 수정', changes);
      committed = true;
      location.assign(publicPath('profile/') + '?saved=' + revision);
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });

  render();
}
