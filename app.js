const gameHash = '832eb4d05ba723a06c6b40469f808cbb534a835384bc1d1a1e3862fd10a08d8f';
const emulatorUrl = 'https://tasemulators.github.io/freej2me-plus/_webplayer/freej2me_plus.jar';
const runtimeUrl = 'https://cjrtnc.leaningtech.com/4.3/loader.js';
const width = 240;
const height = 320;
const keyFile = '/str/FreeJ2MEExternalKeyEvents.txt';
const minimumHold = 180;
const releaseGap = 90;

const screen = document.querySelector('.screen');
const slot = document.querySelector('#engine-slot');
const setup = document.querySelector('#setup');
const heading = document.querySelector('#heading');
const status = document.querySelector('#status');
const choose = document.querySelector('#choose');
const retry = document.querySelector('#retry');
const file = document.querySelector('#file');
const controls = document.querySelector('#controls');
const buttons = [...controls.querySelectorAll('[data-key]')];
const keys = new Map(buttons.map(button => [button.dataset.key, {
  button, pressed: false, pointers: new Set(), pressedAt: 0, releaseTimer: 0, queued: 0,
}]));

let ready = false;
let starting = false;

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('playman-mobile-player', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function gameFile(bytes) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('files', bytes ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('files');
      const request = bytes ? store.put(bytes, 'game') : store.get('game');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

function writeKeys() {
  window.cheerpOSAddStringFile(keyFile, [...keys].map(([key, state]) =>
    `${key}:${Number(state.pressed)}`).join('\n'));
}

function changeKey(state, pressed) {
  state.pressed = pressed;
  state.button.classList.toggle('pressed', pressed);
  writeKeys();
}

function pressKey(state) {
  state.pressedAt = performance.now();
  changeKey(state, true);
}

function startKey(state) {
  if (state.releaseTimer) state.queued += 1;
  else if (!state.pressed) pressKey(state);
}

function scheduleRelease(state) {
  // FreeJ2ME-Plus polls the input file. Preserve quick taps until it can read them.
  const remaining = Math.max(0, minimumHold - (performance.now() - state.pressedAt));
  state.releaseTimer = setTimeout(() => {
    changeKey(state, false);
    state.releaseTimer = setTimeout(() => {
      state.releaseTimer = 0;
      if (!state.queued) return;
      state.queued -= 1;
      pressKey(state);
      if (state.queued || !state.pointers.size) scheduleRelease(state);
    }, releaseGap);
  }, remaining);
}

function endKey(state) {
  if (!state.pointers.size && state.pressed && !state.releaseTimer) scheduleRelease(state);
}

function releaseAll() {
  if (!ready) return;
  for (const state of keys.values()) {
    clearTimeout(state.releaseTimer);
    state.releaseTimer = 0;
    state.queued = 0;
    state.pointers.clear();
    state.pressed = false;
    state.button.classList.remove('pressed');
  }
  writeKeys();
}

for (const state of keys.values()) {
  const { button } = state;
  button.addEventListener('pointerdown', event => {
    if (!ready || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    state.pointers.add(event.pointerId);
    startKey(state);
  });
  for (const eventType of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(eventType, event => {
      if (state.pointers.delete(event.pointerId)) endKey(state);
    });
  }
  button.addEventListener('click', event => {
    if (!ready || event.detail !== 0) return;
    startKey(state);
    endKey(state);
  });
  button.addEventListener('contextmenu', event => event.preventDefault());
}

window.addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAll();
});
new ResizeObserver(() => {
  slot.style.transform = `scale(${screen.clientWidth / width})`;
}).observe(screen);

function loadRuntime() {
  const script = document.createElement('script');
  script.src = runtimeUrl;
  return new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = () => reject(new Error('The Java runtime could not load. Check your connection.'));
    document.head.append(script);
  });
}

async function loadEmulator() {
  const reply = await fetch(emulatorUrl, { signal: AbortSignal.timeout(20000) });
  if (!reply.ok) throw new Error('The emulator is temporarily unavailable.');
  return new Uint8Array(await reply.arrayBuffer());
}

function waitForDisplay(run) {
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => finish(new Error('The game took too long to load.')), 110000);

    function finish(error) {
      observer.disconnect();
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    }

    function check() {
      if (slot.querySelector('canvas')) finish();
    }

    observer.observe(slot, { childList: true, subtree: true });
    run.then(() => finish(new Error('The game closed during startup.')), finish);
    check();
  });
}

function showSetup(title, message, offerRetry, retryLabel = 'Retry') {
  if (ready) releaseAll();
  ready = false;
  controls.inert = true;
  setup.hidden = false;
  heading.textContent = title;
  status.textContent = message;
  choose.hidden = offerRetry;
  retry.hidden = !offerRetry;
  retry.textContent = retryLabel;
}

function showError(error, offerRetry) {
  showSetup('Could not open the game', error.message || 'Try opening the player again.', offerRetry);
}

async function launch(bytes, remembered = true) {
  if (starting) return;
  starting = true;
  heading.textContent = 'Starting game';
  status.textContent = remembered ? 'First launch may take a minute.'
    : 'This browser could not remember the file for your next visit.';
  choose.hidden = true;
  try {
    const [emulator] = await Promise.all([loadEmulator(), loadRuntime()]);
    await window.cheerpjInit({ version: 8, javaProperties: ['file.encoding=ISO_8859_1'] });
    window.cheerpOSAddStringFile('/str/freej2me.jar', emulator);
    window.cheerpOSAddStringFile('/str/game.jar', new Uint8Array(bytes));
    writeKeys();
    window.cheerpjCreateDisplay(-1, -1, slot);
    const display = slot.querySelector('#cheerpjDisplay');
    display.style.width = `${width}px`;
    display.style.height = `${height}px`;
    const run = window.cheerpjRunJar('/str/freej2me.jar', '/str/game.jar', '1',
      String(width), String(height), '1', '0', '60', '200');
    await waitForDisplay(run);
    ready = true;
    setup.hidden = true;
    controls.inert = false;
    run.then(
      () => showSetup('Game closed', 'Start a new game session.', true, 'Play again'),
      error => showError(error, true),
    );
  } catch (error) {
    showError(error, true);
  }
}

choose.addEventListener('click', () => file.click());
retry.addEventListener('click', () => window.location.reload());
file.addEventListener('change', async () => {
  const selected = file.files[0];
  if (!selected || starting) return;
  choose.disabled = true;
  try {
    const bytes = await selected.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== gameHash) throw new Error('Choose the original W760i v1.1.19 .jar file.');
    let remembered = true;
    try {
      await gameFile(bytes);
    } catch {
      remembered = false;
    }
    await launch(bytes, remembered);
  } catch (error) {
    showError(error, false);
  } finally {
    choose.disabled = false;
    file.value = '';
  }
});

gameFile().then(bytes => {
  if (bytes) launch(bytes);
}).catch(() => {});
