(() => {
  'use strict';

  // DOM
  const video = document.getElementById('video');
  const canvas = document.getElementById('canvas');
  const placeholder = document.getElementById('placeholder');
  const previewWrap = document.getElementById('previewWrap');
  const cameraControls = document.getElementById('cameraControls');
  const btnRatio = document.getElementById('btnRatio');
  const statusEl = document.getElementById('status');
  const sourceBadge = document.getElementById('sourceBadge');

  const btnStartCamera = document.getElementById('btnStartCamera');
  const btnCapture = document.getElementById('btnCapture');
  const btnSwitchCamera = document.getElementById('btnSwitchCamera');
  const btnNow = document.getElementById('btnNow');
  const btnLocation = document.getElementById('btnLocation');
  const btnApply = document.getElementById('btnApply');
  const btnDownload = document.getElementById('btnDownload');
  const btnClearHistory = document.getElementById('btnClearHistory');

  const fileInput = document.getElementById('fileInput');
  const datePicker = document.getElementById('datePicker');
  const locationInput = document.getElementById('locationInput');
  const locationHistory = document.getElementById('locationHistory');
  const positionSelect = document.getElementById('positionSelect');

  const ctx = canvas.getContext('2d');

  // State
  let stream = null;
  let facingMode = 'environment'; // 'environment' | 'user'
  let originalImage = null; // Image object of the currently loaded/captured photo (no stamp)
  let originalFileName = 'foto';
  let sourceType = null; // 'camera' | 'file' | null

  const RATIOS = ['3:4', '9:16', '1:1'];
  let ratioIndex = 0;

  const LOCATION_HISTORY_KEY = 'camera-stamp:location-history';
  const LOCATION_HISTORY_LIMIT = 20;
  const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  // ---------- Utilities ----------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatIndonesianDate(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    const dayName = DAY_NAMES[d.getDay()];
    const day = d.getDate();
    const monthName = MONTH_NAMES[d.getMonth()];
    const year = d.getFullYear();
    return `${dayName}, ${day} ${monthName} ${year}`;
  }

  function formatIndonesianDateFromISO(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (Number.isNaN(dt.getTime())) return '';
    return formatIndonesianDate(dt);
  }

  function toISODateLocal(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function setStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = 'status' + (type ? ' ' + type : '');
  }

  function setBadge(text, kind) {
    sourceBadge.textContent = text;
    sourceBadge.className = 'badge' + (kind ? ' ' + kind : '');
  }

  function isLandscape() {
    return window.innerWidth > window.innerHeight;
  }

  function currentRatio() {
    return RATIOS[ratioIndex];
  }

  function updateFrameRatio() {
    const vw = video.videoWidth || 16;
    const vh = video.videoHeight || 9;
    const deg = getCaptureRotation(vw, vh);
    const w = (deg === 90 || deg === 270) ? vh : vw;
    const h = (deg === 90 || deg === 270) ? vw : vh;
    previewWrap.style.setProperty('--frame-ratio', `${w} / ${h}`);
  }

  function syncRatioUi() {
    previewWrap.classList.remove('ratio-3-4', 'ratio-9-16', 'ratio-1-1', 'full-frame');
    if (isLandscape()) {
      btnRatio.textContent = 'Penuh';
      previewWrap.classList.add('full-frame');
      updateFrameRatio();
    } else {
      btnRatio.textContent = currentRatio();
      previewWrap.classList.add('ratio-' + currentRatio().replace(':', '-'));
    }
  }

  function showVideo() {
    previewWrap.classList.add('camera-mode');
    syncRatioUi();
    video.classList.add('show');
    canvas.classList.remove('show');
    placeholder.classList.add('hidden');
    cameraControls.classList.remove('hidden');
  }

  function showCanvas() {
    // Captured camera photos keep the selected ratio; old photos stay untouched.
    previewWrap.classList.toggle('camera-mode', sourceType === 'camera');
    syncRatioUi();
    canvas.classList.add('show');
    video.classList.remove('show');
    placeholder.classList.add('hidden');
    cameraControls.classList.add('hidden');
  }

  function showPlaceholder() {
    previewWrap.classList.remove('camera-mode');
    canvas.classList.remove('show');
    placeholder.classList.remove('hidden');
    cameraControls.classList.add('hidden');
  }

  function syncCameraButton() {
    const isOpen = !!stream;
    btnStartCamera.textContent = isOpen ? 'Tutup Kamera' : 'Buka Kamera';
    btnStartCamera.classList.toggle('btn-camera-open', isOpen);
  }

  function updateActionButtons() {
    const hasImage = !!originalImage;
    const hasStream = !!stream;
    btnCapture.disabled = !hasStream;
    btnSwitchCamera.disabled = !hasStream;
    btnRatio.disabled = !hasStream || isLandscape();
    btnApply.disabled = !hasImage;
    btnDownload.disabled = !hasImage;
    syncCameraButton();
  }

  function getStampLines() {
    const timeText = formatIndonesianDateFromISO(datePicker.value);
    const locationText = (locationInput.value || '').trim();
    const lines = [];
    if (locationText) lines.push(locationText);
    if (timeText) lines.push(timeText);
    if (lines.length === 0) lines.push('Tanpa stempel');
    return { timeText, locationText, lines };
  }

  function getSafeFileBaseName() {
    const base = (originalFileName || 'foto').replace(/\.[^.]+$/, '');
    const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return cleaned || 'foto';
  }

  function makeDownloadName() {
    const base = getSafeFileBaseName();
    const now = new Date();
    const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
    return `${base}-stempel-${stamp}.jpg`;
  }

  // ---------- Drawing ----------
  function wrapTextLines(ctx2, text, maxWidth) {
    // Wrap by words; fall back to hard-break for very long tokens.
    const paragraphs = String(text).split(/\n/);
    const lines = [];

    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        // keep empty line as spacing only if there was explicit newline content
        continue;
      }
      let current = '';
      for (const word of words) {
        const candidate = current ? current + ' ' + word : word;
        if (ctx2.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          // Hard-break long single word
          if (ctx2.measureText(word).width > maxWidth) {
            let chunk = '';
            for (const ch of word) {
              const next = chunk + ch;
              if (ctx2.measureText(next).width <= maxWidth || chunk === '') {
                chunk = next;
              } else {
                lines.push(chunk);
                chunk = ch;
              }
            }
            current = chunk;
          } else {
            current = word;
          }
        }
      }
      if (current) lines.push(current);
    }

    return lines.length > 0 ? lines : [String(text)];
  }

  function drawStampOnCanvas() {
    if (!originalImage) return;

    const img = originalImage;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return;

    canvas.width = w;
    canvas.height = h;

    // Draw original photo first
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const { timeText, locationText, lines: rawLines } = getStampLines();
    // If both empty, skip drawing stamp but keep the photo
    if (!timeText && !locationText) {
      return;
    }

    // Sizing: 45px at 1152px short side (stable when photo is rotated)
    const shortSide = Math.min(w, h);
    const fontSize = Math.max(14, Math.round((shortSide * 45) / 1152));
    const lineHeight = Math.round(fontSize * 1.35);
    const margin = 0;

    // Text frame width & height also based on short side (same for camera & old photos)
    const frameWidth = Math.max(50, Math.round(shortSide * 0.98));
    const frameHeight = Math.max(lineHeight, Math.round(shortSide * 0.35));
    const maxLines = Math.max(1, Math.min(6, Math.floor(frameHeight / lineHeight)));

    ctx.font = `500 ${fontSize}px 'Droid Sans Mono', monospace`;
    ctx.textBaseline = 'top';

    // Wrap each logical line within the frame width
    const wrapped = [];
    for (const line of rawLines) {
      const parts = wrapTextLines(ctx, line, frameWidth);
      for (const p of parts) wrapped.push(p);
    }

    // Limit to the frame height to avoid covering the whole photo
    let lines = wrapped.slice(0, maxLines);
    if (wrapped.length > maxLines) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = last.replace(/\s*$/, '') + '…';
    }

    const position = positionSelect.value || 'bottom-right';
    const isRight = position.includes('right');
    const isBottom = position.includes('bottom');
    const totalHeight = lineHeight * lines.length;

    const x = isRight ? (w - margin) : margin;
    let y = isBottom ? (h - margin - totalHeight) : margin;

    // Text only (no background, no shadow, medium weight ~500)
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = isRight ? 'right' : 'left';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.2, fontSize * 0.006);
    ctx.strokeStyle = '#ffffff';

    for (const line of lines) {
      ctx.strokeText(line, x, y);
      ctx.fillText(line, x, y);
      y += lineHeight;
    }

    ctx.textAlign = 'left';
  }

  function render() {
    if (!originalImage) return;
    drawStampOnCanvas();
    showCanvas();
    updateActionButtons();
  }

  // ---------- Image loading ----------
  function loadImageFromSrc(src, name, typeLabel) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        originalImage = img;
        originalFileName = name || 'foto';
        sourceType = typeLabel || 'file';
        render();
        resolve(img);
      };
      img.onerror = () => reject(new Error('Gagal memuat gambar.'));
      img.src = src;
    });
  }

  async function handleFileSelect(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatus('File yang dipilih bukan gambar.', 'error');
      fileInput.value = '';
      return;
    }

    setStatus('Memuat foto...', '');
    const reader = new FileReader();
    reader.onerror = () => {
      setStatus('Gagal membaca file foto.', 'error');
    };
    reader.onload = async (e) => {
      try {
        await loadImageFromSrc(e.target.result, file.name || 'foto-lama', 'file');
        setBadge('Foto lama', 'photo');
        setStatus('Foto lama dimuat. Silakan atur stempel lalu unduh hasil.', 'success');
        // Keep camera running if active? stop it to free resources and show the photo clearly.
        stopCamera();
      } catch (err) {
        console.error(err);
        setStatus('Gagal memuat foto. Coba file lain.', 'error');
      } finally {
        // allow re-selecting the same file
        fileInput.value = '';
      }
    };
    reader.readAsDataURL(file);
  }

  // ---------- Camera ----------
  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('Browser ini tidak mendukung akses kamera (getUserMedia).', 'error');
      return;
    }

    // Stop existing stream before starting a new one
    stopCamera(false);

    setStatus('Meminta izin kamera...', '');

    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      video.srcObject = stream;
      await video.play().catch(() => { /* autoplay may be blocked until interaction; it's a click handler */ });

      // Mirror preview for front camera for a natural feel
      if (facingMode === 'user') {
        video.classList.add('mirrored');
      } else {
        video.classList.remove('mirrored');
      }

      showVideo();
      syncVideoOrientation();
      setBadge('Kamera aktif', 'live');
      setStatus(facingMode === 'user' ? 'Kamera depan aktif. Arahkan kamera lalu ambil foto.' : 'Kamera belakang aktif. Arahkan kamera lalu ambil foto.', 'success');
    } catch (err) {
      console.error(err);
      stream = null;
      let msg = 'Gagal mengakses kamera.';
      if (err && err.name === 'NotAllowedError') msg = 'Izin kamera ditolak. Izinkan akses kamera di browser.';
      else if (err && err.name === 'NotFoundError') msg = 'Kamera tidak ditemukan di perangkat ini.';
      else if (err && err.name === 'NotReadableError') msg = 'Kamera sedang dipakai aplikasi lain.';
      else if (err && err.name === 'OverconstrainedError') msg = 'Kamera yang diminta tidak tersedia. Coba ganti kamera.';
      else if (err && err.name === 'SecurityError') msg = 'Akses kamera butuh konteks aman (HTTPS atau localhost).';
      setStatus(msg, 'error');
      // If no photo loaded, show placeholder
      if (!originalImage) showPlaceholder();
      else showCanvas();
    } finally {
      updateActionButtons();
    }
  }

  function stopCamera(updateUi) {
    if (stream) {
      for (const track of stream.getTracks()) {
        try { track.stop(); } catch (_) { /* ignore */ }
      }
      stream = null;
    }
    video.srcObject = null;
    video.classList.remove('mirrored');
    syncCameraButton();
    if (updateUi !== false) {
      updateActionButtons();
      if (originalImage) {
        showCanvas();
      } else {
        showPlaceholder();
      }
    }
  }

  function toggleCamera() {
    if (stream) {
      stopCamera();
      setBadge(originalImage ? 'Foto siap' : 'Belum ada foto', originalImage ? 'photo' : '');
      setStatus('Kamera ditutup.', 'success');
    } else {
      startCamera();
    }
  }

  async function switchCamera() {
    facingMode = facingMode === 'environment' ? 'user' : 'environment';
    await startCamera();
  }

  function cycleRatio() {
    if (!stream || isLandscape()) return;
    ratioIndex = (ratioIndex + 1) % RATIOS.length;
    syncRatioUi();
    setStatus('Rasio foto diubah ke ' + currentRatio() + '.', 'success');
  }

  function getOrientationAngle() {
    if (screen.orientation && typeof screen.orientation.angle === 'number') {
      return ((screen.orientation.angle % 360) + 360) % 360;
    }
    if (typeof window.orientation === 'number') {
      return ((window.orientation % 360) + 360) % 360;
    }
    return 0;
  }

  // Returns 0 when the camera frame already matches the screen orientation,
  // or 90 / 270 (degrees clockwise) when it must be rotated for the exported photo.
  function getCaptureRotation(vw, vh) {
    if (!vw || !vh) return 0;
    const screenPortrait = window.innerHeight > window.innerWidth;
    const framePortrait = vh > vw;
    if (screenPortrait === framePortrait) return 0;
    return getOrientationAngle() === 180 ? 270 : 90;
  }

  function syncVideoOrientation() {
    video.classList.remove('rot-90', 'rot-270');
    const deg = getCaptureRotation(video.videoWidth, video.videoHeight);
    if (deg === 90 || deg === 270) {
      video.classList.add('rot-' + deg);
    }
    if (isLandscape()) {
      updateFrameRatio();
      syncRatioUi();
    }
  }

  function rotateCanvas(src, deg) {
    const out = document.createElement('canvas');
    out.width = src.height;
    out.height = src.width;
    const octx = out.getContext('2d');
    octx.translate(out.width / 2, out.height / 2);
    octx.rotate((deg * Math.PI) / 180);
    octx.drawImage(src, -src.width / 2, -src.height / 2);
    return out;
  }

  function capturePhoto() {
    if (!stream) {
      setStatus('Kamera belum aktif.', 'error');
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) {
      setStatus('Video kamera belum siap. Coba sesaat lagi.', 'error');
      return;
    }

    const frame = document.createElement('canvas');
    frame.width = vw;
    frame.height = vh;
    const fctx = frame.getContext('2d');

    // If using front camera, mirror the captured image to match the preview
    if (facingMode === 'user') {
      fctx.translate(vw, 0);
      fctx.scale(-1, 1);
    }
    fctx.drawImage(video, 0, 0, vw, vh);

    // Rotate the frame to the device orientation at capture if the browser
    // delivered an unrotated sensor frame. The stamp is drawn afterwards,
    // so both the photo and the text stay upright in the downloaded file.
    const rotation = getCaptureRotation(vw, vh);
    const oriented = (rotation === 90 || rotation === 270) ? rotateCanvas(frame, rotation) : frame;
    const ow = oriented.width;
    const oh = oriented.height;

    // Landscape: use the full frame as-is (no zoom / no crop).
    // Portrait: center-crop to the selected ratio (3:4 / 9:16 / 1:1).
    let temp = oriented;
    if (!isLandscape()) {
      const [rw, rh] = currentRatio().split(':').map(Number);
      const scale = Math.min(ow / rw, oh / rh);
      const cropW = Math.max(1, Math.floor(rw * scale));
      const cropH = Math.max(1, Math.floor(rh * scale));
      const sx = Math.round((ow - cropW) / 2);
      const sy = Math.round((oh - cropH) / 2);

      temp = document.createElement('canvas');
      temp.width = cropW;
      temp.height = cropH;
      temp.getContext('2d').drawImage(oriented, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
    }

    const dataUrl = temp.toDataURL('image/jpeg', 0.95);
    loadImageFromSrc(dataUrl, 'kamera', 'camera')
      .then(() => {
        setBadge('Foto dari kamera', 'photo');
        // Default date to today at capture moment (user can still pick another date)
        if (!datePicker.value) {
          datePicker.value = toISODateLocal(new Date());
        }
        setStatus('Foto berhasil diambil. Stempel bisa diedit sebelum diunduh.', 'success');
        // Stop camera after capture to save resources; user can reopen if needed
        stopCamera();
      })
      .catch((err) => {
        console.error(err);
        setStatus('Gagal mengambil foto dari kamera.', 'error');
      });
  }

  // ---------- Date ----------
  function setToday() {
    datePicker.value = toISODateLocal(new Date());
    if (originalImage) render();
    setStatus('Tanggal diisi dengan hari ini.', 'success');
  }

  function handleDatePickerChange() {
    if (!formatIndonesianDateFromISO(datePicker.value)) return;
    if (originalImage) render();
    setStatus('Tanggal diperbarui.', 'success');
  }

  // ---------- Location history ----------
  function loadLocationHistory() {
    try {
      const raw = localStorage.getItem(LOCATION_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => typeof item === 'string' && item.trim())
        .map((item) => item.trim())
        .slice(0, LOCATION_HISTORY_LIMIT);
    } catch (_) {
      return [];
    }
  }

  function saveLocationHistory(list) {
    try {
      localStorage.setItem(LOCATION_HISTORY_KEY, JSON.stringify(list));
    } catch (err) {
      console.warn('Gagal menyimpan riwayat lokasi:', err);
    }
  }

  function renderLocationHistory() {
    const items = loadLocationHistory();
    const previous = locationHistory.value;
    locationHistory.innerHTML = '';

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = items.length
      ? '-- Pilih lokasi tersimpan --'
      : '-- Belum ada lokasi tersimpan --';
    locationHistory.appendChild(placeholder);

    for (const item of items) {
      const option = document.createElement('option');
      option.value = item;
      option.textContent = item;
      locationHistory.appendChild(option);
    }

    if (items.includes(previous)) {
      locationHistory.value = previous;
    }
  }

  function rememberLocation(text) {
    const value = (text || '').trim();
    if (!value) return false;

    const items = loadLocationHistory();
    const filtered = items.filter((item) => item.toLowerCase() !== value.toLowerCase());
    const updated = [value, ...filtered].slice(0, LOCATION_HISTORY_LIMIT);

    const changed = JSON.stringify(updated) !== JSON.stringify(items);
    if (changed) {
      saveLocationHistory(updated);
      renderLocationHistory();
    }
    return changed;
  }

  // ---------- Location ----------
  function fetchLocation() {
    if (!navigator.geolocation) {
      setStatus('Browser ini tidak mendukung geolokasi.', 'error');
      return;
    }

    btnLocation.disabled = true;
    setStatus('Mengambil lokasi (mode cepat)...', '');

    const onSuccess = (pos) => {
      const latStr = pos.coords.latitude.toFixed(6);
      const lonStr = pos.coords.longitude.toFixed(6);
      // Button means "use current location"; user can still edit the text afterwards.
      locationInput.value = `${latStr}, ${lonStr}`;
      rememberLocation(locationInput.value);
      if (originalImage) render();
      setStatus('Lokasi berhasil diambil dan disimpan ke daftar.', 'success');
      btnLocation.disabled = false;
    };

    const onError = (err) => {
      console.error(err);
      const canRetry = err && (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE);
      if (canRetry) {
        // Fallback: force a fresh fix with a longer wait (no cached position).
        setStatus('Mencoba ulang lokasi...', '');
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          (err2) => {
            console.error(err2);
            let msg = 'Gagal mengambil lokasi. Pastikan GPS/internet aktif, atau ketik lokasi manual.';
            if (err2 && err2.code === err2.PERMISSION_DENIED) msg = 'Izin lokasi ditolak. Izinkan akses lokasi di browser.';
            setStatus(msg, 'error');
            btnLocation.disabled = false;
          },
          { enableHighAccuracy: false, timeout: 25000, maximumAge: 0 }
        );
        return;
      }
      let msg = 'Gagal mengambil lokasi. Pastikan GPS/internet aktif, atau ketik lokasi manual.';
      if (err && err.code === err.PERMISSION_DENIED) msg = 'Izin lokasi ditolak. Izinkan akses lokasi di browser.';
      setStatus(msg, 'error');
      btnLocation.disabled = false;
    };

    // Fast mode by default: Wi-Fi/cell + GPS, allows recent cached fix.
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      onError,
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }
    );
  }

  // ---------- Download ----------
  function downloadResult() {
    if (!originalImage) {
      setStatus('Belum ada foto untuk diunduh.', 'error');
      return;
    }

    rememberLocation(locationInput.value);
    // Ensure latest stamp is applied
    render();

    const filename = makeDownloadName();
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) {
          // Fallback
          triggerDownload(canvas.toDataURL('image/jpeg', 0.92), filename);
          return;
        }
        const url = URL.createObjectURL(blob);
        triggerDownload(url, filename);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus('Foto hasil stempel berhasil diunduh.', 'success');
      }, 'image/jpeg', 0.92);
    } else {
      triggerDownload(canvas.toDataURL('image/jpeg', 0.92), filename);
      setStatus('Foto hasil stempel berhasil diunduh.', 'success');
    }
  }

  function triggerDownload(href, filename) {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ---------- Events ----------
  btnStartCamera.addEventListener('click', toggleCamera);
  btnCapture.addEventListener('click', capturePhoto);
  btnSwitchCamera.addEventListener('click', switchCamera);
  btnRatio.addEventListener('click', cycleRatio);
  btnNow.addEventListener('click', setToday);
  btnLocation.addEventListener('click', fetchLocation);
  btnApply.addEventListener('click', () => {
    rememberLocation(locationInput.value);
    render();
    setStatus('Stempel diterapkan pada pratinjau.', 'success');
  });
  btnDownload.addEventListener('click', downloadResult);

  fileInput.addEventListener('change', handleFileSelect);

  // Live preview updates when inputs change (only when an image is loaded)
  let renderTimer = null;
  function scheduleRender() {
    if (!originalImage) return;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      render();
    }, 150);
  }

  datePicker.addEventListener('change', handleDatePickerChange);
  locationInput.addEventListener('input', scheduleRender);
  locationHistory.addEventListener('change', () => {
    const selected = locationHistory.value;
    if (!selected) return;
    locationInput.value = selected;
    if (originalImage) render();
    setStatus('Lokasi dari daftar dipakai. Bisa diedit lagi jika perlu.', 'success');
  });
  btnClearHistory.addEventListener('click', () => {
    saveLocationHistory([]);
    renderLocationHistory();
    setStatus('Riwayat lokasi dihapus.', 'success');
  });
  positionSelect.addEventListener('change', () => {
    if (originalImage) {
      render();
      setStatus('Posisi stempel diperbarui.', 'success');
    }
  });

  // Stop camera when page is hidden/closed
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && stream) {
      // don't fully stop if user just switched tabs briefly? safer to stop to release camera
      stopCamera();
      setBadge(originalImage ? 'Foto siap' : 'Belum ada foto', originalImage ? 'photo' : '');
      setStatus('Kamera dihentikan saat halaman tidak aktif.', '');
    }
  });

  window.addEventListener('beforeunload', () => stopCamera(false));

  // Keep the preview aligned with device rotation (and with what capturePhoto exports)
  function syncOrientationUi() {
    syncVideoOrientation();
    syncRatioUi();
    updateActionButtons();
  }

  video.addEventListener('loadedmetadata', () => {
    if (stream) syncOrientationUi();
  });
  window.addEventListener('orientationchange', () => {
    if (stream) setTimeout(syncOrientationUi, 120);
  });
  window.addEventListener('resize', () => {
    if (stream) syncOrientationUi();
  });

  // ---------- Init ----------
  function init() {
    // Default date to today
    datePicker.value = toISODateLocal(new Date());
    renderLocationHistory();
    updateActionButtons();
    syncRatioUi();
    showPlaceholder();
    setBadge('Belum ada foto', '');
    setStatus('Siap. Buka kamera atau pilih foto lama.', '');
  }

  init();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
