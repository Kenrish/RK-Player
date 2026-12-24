const API = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? 'http://localhost:8000'
    : 'https://tubes-publicity-racks-creation.trycloudflare.com';

const picker = document.getElementById('picker');
const streamUrlInput = document.getElementById('streamURL');
const loadStreamBtn = document.getElementById('loadStreamBtn');
const qualitySelect = document.getElementById('qualitySelect');
const qualityStatus = document.getElementById('qualityStatus');
const player = document.getElementById('player');

// custom controls
const wrap = document.getElementById('playerWrap');
const playBtn = document.getElementById('playBtn');
const seek = document.getElementById('seek');
const timeLabel = document.getElementById('timeLabel');
const fsBtn = document.getElementById('fsBtn');

let hls = null;
let currentJob = 0;     //Cancels previous uploads polling

function cleanupPlayback() {
    if (hls) {
        hls.destroy();
        hls = null;
    }
    
    player.removeAttribute('src');
    player.load();
    qualitySelect.innerHTML = '<option value="-1">Auto</option>';
    qualitySelect.disabled = true;
    qualityStatus.textContent = 'No stream loaded';
    seek.value = 0;
    timeLabel.textContent = '0:00 / 0:00';
}

function populateQualityOptions(levels) {
    qualitySelect.innerHTML = '<option value="-1">Auto</option>';

    const indexedLevels = levels
        .map((level, index) => ({ level, index }))
        .sort((a, b) => (b.level.height || 0) - (a.level.height || 0) || (b.level.bitrate || 0) - (a.level.bitrate || 0));

    for (const { level, index } of indexedLevels) {
        const option = document.createElement('option');
        option.value = String(index);
        const resLabel = level.height ? `${level.height}p` : `Level ${index + 1}`;
        const bitrateLabel = level.bitrate ? ` (${Math.round(level.bitrate / 1000)} kbps)` : '';
        option.textContent = `${resLabel}${bitrateLabel}`;
        qualitySelect.appendChild(option);
    }

    qualitySelect.disabled = indexedLevels.length === 0;
}

function loadHlsStream(url) {
    cleanupPlayback();

    if (typeof Hls !== 'undefined' && Hls.isSupported()) {
        hls = new Hls({
            capLevelToPlayerSize: true
        });

        hls.attachMedia(player);

        hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            hls.loadSource(url);
        });

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
            populateQualityOptions(data.levels || []);
            qualityStatus.textContent = 'Auto ABR active';
            player.play().catch(() => {});
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
            const level = hls.levels[data.level];
            if (!level) return;
            const res = level.height ? `${level.height}p` : `Level ${data.level + 1}`;
            const mode = hls.autoLevelEnabled ? 'Auto' : 'Manual';
            qualityStatus.textContent = `${mode}: ${res}`;
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) {
                qualityStatus.textContent = `Stream error: ${data.type}`;
            }
        });
    } else if (player.canPlayType('application/vnd.apple.mpegurl')) {
        player.src = url;
        qualitySelect.disabled = true;
        qualityStatus.textContent = 'Native HLS playback';
        player.play().catch(() => {});
    } else {
        qualityStatus.textContent = 'HLS is not supported in this browser';
    }
}  

/* ---------- upload and encode ---------- */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function uploadVideo(file) {
    const key = sessionStorage.getItem('uploadKey');
    const body = new FormData();
    body.append('video', file);

    const res = await fetch(`${API}/upload`, {
        method: 'POST',
        headers: key ? { 'X-Upload-Key': key } : {},
        body,
    });

    if (res.status === 401) {
        sessionStorage.removeItem('uploadKey');
        const entered = prompt('Upload key:');
        if (!entered) throw new Error('Upload key required');
        sessionStorage.setItem('uploadKey', entered);
        return uploadVideo(file);
    }
    if (res.status === 413) throw new Error('File is too large');

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
    return data;
}

async function waitForEncoding(id, job) {
    let failures = 0;
    while (job === currentJob) {
        try {
            const res = await fetch(`${API}/status/${id}`);
            if (res.status === 404) throw new Error('Video lost, upload again');
            if (res.ok) {
                const { state, error } = await res.json();
                if (state === 'done') return true;
                if (state === 'error') throw new Error(error);
                if (job === currentJob) {
                    qualityStatus.textContent = state === 'queued' ? 'Waiting in queue...' : 'Encoding qualities...';
                }
                failures = 0;
            } else if (++failures >= 10) {
                throw new Error('Server is not responding');
            }
        } catch (err) {
            // TypeError means a network blip, so retry a few times
            if (!(err instanceof TypeError) || ++failures >= 10) throw err;
        }
        await sleep(3000);
    }
    return false;
}

picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    if (!file) return;
    picker.value = ''; // lets the same file be picked again

    const job = ++currentJob;
    cleanupPlayback();
    qualityStatus.textContent = `Uploading ${file.name}...`;

    try {
        const { id, url } = await uploadVideo(file);
        if (await waitForEncoding(id, job)) loadHlsStream(API + url);
    } catch (err) {
        if (job !== currentJob) return;
        qualityStatus.textContent = err instanceof TypeError ? 'Cannot reach the server' : err.message;
    }
});


loadStreamBtn.addEventListener('click', () => {
    const url = streamUrlInput.value.trim();
    if (!url) return;
    currentJob++;
    loadHlsStream(url);
});

streamUrlInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        loadStreamBtn.click();
    }
});

qualitySelect.addEventListener('change', () => {
    if (!hls) return;
    const selectedLevel = Number(qualitySelect.value);
    hls.currentLevel = selectedLevel;
    if (selectedLevel === -1) {
        qualityStatus.textContent = 'Auto ABR active';
    }
});

/* ---------- custom player controls ---------- */

const fmt = (s) => {
    if (!isFinite(s)) return '0:00';
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

playBtn.addEventListener('click', () => (player.paused ? player.play() : player.pause()));
player.addEventListener('click', () => playBtn.click());
player.addEventListener('play', () => (playBtn.textContent = '⏸'));
player.addEventListener('pause', () => (playBtn.textContent = '▶'));

player.addEventListener('timeupdate', () => {
    if (player.duration) seek.value = (player.currentTime / player.duration) * 100;
    timeLabel.textContent = `${fmt(player.currentTime)} / ${fmt(player.duration)}`;
});

seek.addEventListener('input', () => {
    if (player.duration) player.currentTime = (seek.value / 100) * player.duration;
});

// fullscreen the wrapper so the custom bar and quality picker stay visible
fsBtn.addEventListener('click', () => {
    document.fullscreenElement ? document.exitFullscreen() : wrap.requestFullscreen();
});
