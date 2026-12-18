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

let currentVideoUrl = null;
let hls = null;

function cleanupPlayback() {
    if (hls) {
        hls.destroy();
        hls = null;
    }
    if (currentVideoUrl) {
        URL.revokeObjectURL(currentVideoUrl);
        currentVideoUrl = null;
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
}   // <-- this was missing

let encodeTimer = null;

picker.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    clearInterval(encodeTimer);
    cleanupPlayback();
    qualityStatus.textContent = `Uploading ${file.name}...`;

    try {
        const fd = new FormData();
        fd.append('video', file);
        const res = await fetch('/upload', { method: 'POST', body: fd });
        const { id, url } = await res.json();

        qualityStatus.textContent = 'Encoding qualities...';

        encodeTimer = setInterval(async () => {
            try {
                const r = await fetch(`/status/${id}`);
                const { done } = await r.json();
                if (done) {
                    clearInterval(encodeTimer);
                    loadHlsStream(url);
                }
            } catch {
                clearInterval(encodeTimer);
                qualityStatus.textContent = 'Lost connection to server';
            }
        }, 2000);
    } catch {
        qualityStatus.textContent = 'Upload failed. Is server.py running?';
    }
});

loadStreamBtn.addEventListener('click', () => {
    const url = streamUrlInput.value.trim();
    if (!url) return;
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
