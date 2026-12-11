const find = (id) => document.getElementById(id);
const status = find('status');
const password = find('password');
const postForm = find('post-form');
const legacy = find('legacy');
const legacyCode = find('legacy-code');
const legacyPublish = find('legacy-publish');
const legacyStatus = find('legacy-status');
const errors = {
  password: 'پاس ورڈ درست نہیں۔ دوبارہ کوشش کریں۔',
  session: 'سیشن ختم ہو گیا ہے۔ دوبارہ لاگ اِن کریں۔',
  limit: 'بہت زیادہ کوششیں ہو گئی ہیں۔ تھوڑی دیر بعد کوشش کریں۔',
  unavailable: 'ایڈمن سروس دستیاب نہیں۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔',
  conflict: 'یہ تحریر دوسری جگہ سے بدل گئی ہے۔ اپنا نیا متن محفوظ کر لیں، پھر صفحہ دوبارہ کھولیں۔',
  invalid: 'تمام مطلوبہ خانے درست طریقے سے پُر کریں۔',
  legacy: 'اپڈیٹ کوڈ درست نہیں۔',
  link: 'یہ دعوت یا پاس ورڈ کا لنک درست نہیں یا اس کی میعاد ختم ہو گئی ہے۔',
};

let posts = [];
let selected = null;
let legacyLoaded = false;
let legacyLoading = false;
let postBusy = false;
let sessionVersion = 0;
const parameters = new URLSearchParams(location.hash.slice(1));
let callback = parameters.get('invite_token') ? { action: 'accept-invite', token: parameters.get('invite_token') } :
  parameters.get('recovery_token') ? { action: 'reset-password', token: parameters.get('recovery_token') } : null;
if (callback) history.replaceState(null, '', location.pathname);
try {
  document.documentElement.classList.toggle('dark', localStorage.getItem('wip_dark') === '1');
} catch {}

function notice(message = '', error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

async function api(path, data) {
  const response = await fetch(`/api/admin/${path}`, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(response.status === 429 ? 'limit' : result.error ?? 'unavailable');
  return result;
}

function report(error) {
  if (error.message === 'session') showLogin();
  notice(errors[error.message] ?? errors.unavailable, true);
}

function labelFor(post) {
  if (!post.published) return 'مسودہ';
  return post.draft.title === post.published.title && post.draft.kind === post.published.kind &&
    post.draft.body === post.published.body ? 'شائع شدہ' : 'غیر شائع شدہ ترمیم';
}

function renderList() {
  const list = find('post-list');
  list.replaceChildren();
  find('empty').hidden = posts.length > 0;
  for (const post of posts) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const title = document.createElement('strong');
    const label = document.createElement('small');
    button.type = 'button';
    button.setAttribute('aria-current', String(post.id === selected?.id));
    title.dir = 'auto';
    title.textContent = post.draft.title;
    label.textContent = labelFor(post);
    button.append(title, label);
    button.addEventListener('click', () => {
      if (postBusy) return;
      selectPost(post);
      find('title').focus();
    });
    item.append(button);
    list.append(item);
  }
}

function selectPost(post = null) {
  selected = post;
  postForm.reset();
  find('editor-title').textContent = post ? 'تحریر میں ترمیم' : 'نئی تحریر';
  find('post-badge').hidden = !post;
  if (post) {
    find('kind').value = post.draft.kind;
    find('title').value = post.draft.title;
    find('body').value = post.draft.body;
    find('post-badge').textContent = labelFor(post);
  }
  renderList();
}

function showLogin() {
  sessionVersion += 1;
  find('panel').hidden = true;
  posts = [];
  selectPost();
  legacyLoaded = false;
  legacy.open = false;
  legacyCode.value = '';
  legacyCode.disabled = true;
  legacyPublish.disabled = true;
  legacyStatus.textContent = '';
  password.value = '';
  password.minLength = callback ? 12 : 1;
  password.autocomplete = callback ? 'new-password' : 'current-password';
  find('login-title').textContent = callback ? 'نیا پاس ورڈ مقرر کریں' : 'ایڈمن لاگ اِن';
  find('login-help').textContent = callback ? 'کم از کم 12 حروف کا مضبوط پاس ورڈ منتخب کریں۔' :
    'ادارتی پینل کھولنے کے لیے اپنا پاس ورڈ درج کریں۔';
  find('login-button').textContent = callback ? 'پاس ورڈ محفوظ کریں' : 'لاگ اِن کریں';
  find('recovery-button').hidden = Boolean(callback);
  find('login').hidden = false;
  password.focus();
}

async function loadPanel() {
  const data = await api('posts');
  posts = data.posts;
  selectPost();
  find('login').hidden = true;
  find('panel').hidden = false;
  notice();
}

find('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = find('login-button');
  if (button.disabled) return;
  button.disabled = true;
  find('recovery-button').disabled = true;
  notice('براہِ کرم انتظار کریں…');
  try {
    const entered = password.value;
    password.value = '';
    if (callback) {
      await api('auth', { ...callback, password: entered });
      callback = null;
      showLogin();
      notice('پاس ورڈ محفوظ ہوگیا۔ اب لاگ اِن کریں۔');
      return;
    }
    await api('auth', { action: 'login', password: entered });
    location.replace('/admin/');
  } catch (error) {
    report(error);
    password.focus();
  } finally {
    button.disabled = false;
    find('recovery-button').disabled = false;
  }
});

find('recovery-button').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api('auth', { action: 'request-recovery' });
    notice('پاس ورڈ بحال کرنے کے لیے اپنے ایڈمن ای میل کا ان باکس دیکھیں۔');
  } catch (error) {
    report(error);
  } finally {
    button.disabled = false;
  }
});

find('logout').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await api('auth', { action: 'logout' });
    showLogin();
    notice('آپ لاگ آؤٹ ہو گئے ہیں۔');
  } catch (error) {
    report(error);
  } finally {
    button.disabled = false;
  }
});

find('new-post').addEventListener('click', () => {
  if (postBusy) return;
  selectPost();
  notice();
  find('title').focus();
});

postForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (postBusy) return;
  postBusy = true;
  const version = sessionVersion;
  const action = event.submitter?.value ?? 'draft';
  const data = { action, kind: find('kind').value, title: find('title').value, body: find('body').value,
    id: selected?.id, revision: selected?.revision };
  const fields = [...postForm.elements];
  for (const field of fields) field.disabled = true;
  notice('تحریر محفوظ ہو رہی ہے…');
  try {
    const { post } = await api('posts', data);
    if (version !== sessionVersion) return;
    posts = [post, ...posts.filter((item) => item.id !== post.id)];
    selectPost(post);
    notice(action === 'publish' ? 'تحریر ویب سائٹ پر شائع ہوگئی۔' : 'مسودہ محفوظ ہوگیا۔');
  } catch (error) {
    if (version === sessionVersion) report(error);
  } finally {
    postBusy = false;
    for (const field of fields) field.disabled = false;
  }
});

legacy.addEventListener('toggle', async () => {
  if (!legacy.open || legacyLoaded || legacyLoading) return;
  const version = sessionVersion;
  legacyLoading = true;
  legacyStatus.textContent = 'کوڈ لوڈ ہو رہا ہے…';
  try {
    const content = await api('posts?legacy=1');
    if (version !== sessionVersion) return;
    legacyCode.value = JSON.stringify(content, null, 2);
    legacyLoaded = true;
    legacyCode.disabled = false;
    legacyPublish.disabled = false;
    legacyStatus.textContent = '';
  } catch (error) {
    if (version === sessionVersion) {
      if (error.message === 'session') report(error);
      else legacyStatus.textContent = 'کوڈ نہیں ملا۔ دوبارہ کوشش کے لیے یہ خانہ بند کر کے کھولیں۔';
    }
  } finally {
    legacyLoading = false;
  }
});

find('legacy-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!legacyLoaded || legacyPublish.disabled) return;
  let content;
  try {
    content = JSON.parse(legacyCode.value);
  } catch {
    legacyStatus.textContent = errors.legacy;
    return;
  }
  const version = sessionVersion;
  legacyPublish.disabled = true;
  legacyCode.disabled = true;
  legacyStatus.textContent = 'کوڈ شائع ہو رہا ہے…';
  try {
    await api('posts', { action: 'publish-legacy', content });
    if (version === sessionVersion) legacyStatus.textContent = 'تبدیلیاں ویب سائٹ پر شائع ہوگئیں۔';
  } catch (error) {
    if (version === sessionVersion) {
      if (error.message === 'session') report(error);
      else legacyStatus.textContent = errors[error.message] ?? errors.unavailable;
    }
  } finally {
    if (version === sessionVersion) {
      legacyPublish.disabled = false;
      legacyCode.disabled = false;
    }
  }
});

if (callback) {
  showLogin();
  notice();
} else {
  loadPanel().catch((error) => {
    showLogin();
    if (error.message === 'session') notice();
    else report(error);
  });
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
