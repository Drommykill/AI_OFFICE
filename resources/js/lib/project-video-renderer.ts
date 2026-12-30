export interface ProjectVideoRenderOptions {
    title: string;
    objective: string;
    durationSeconds?: number;
    voiceOver?: Blob;
    onProgress?: (progress: number) => void;
}

interface Scene {
    caption: string;
    accent: string;
    sky: string;
}

const WIDTH = 540;
const HEIGHT = 960;
const FRAME_RATE = 30;
const VIDEO_MIME_TYPE = 'video/mp4;codecs=avc1.42E01E,mp4a.40.2';
const VIDEO_BITRATE = 700_000;
const AUDIO_BITRATE = 64_000;

const scenes: Scene[] = [
    { caption: 'Di antara gedung, harapan masih tumbuh.', accent: '#a8e8c1', sky: '#7fa7b0' },
    { caption: 'Satu botol bekas menjadi awal perubahan.', accent: '#ffd17c', sky: '#e4a77b' },
    { caption: 'Akar kecil menemukan jalannya.', accent: '#b6e97a', sky: '#91bca0' },
    { caption: 'Tetangga datang membawa benih.', accent: '#9be6d1', sky: '#82b9bb' },
    { caption: 'Lalu badai menguji taman pertama.', accent: '#a6bfe2', sky: '#405878' },
    { caption: 'Bersama, mereka menjaga yang rapuh.', accent: '#ffd17c', sky: '#596b83' },
    { caption: 'Hujan reda. Tunas bertahan.', accent: '#9fe6aa', sky: '#829f9f' },
    { caption: 'Satu atap menginspirasi seluruh kota.', accent: '#ffe09a', sky: '#efa98a' },
    { caption: 'Masa depan tumbuh saat dirawat bersama.', accent: '#c4b5ff', sky: '#39466d' },
];

const chords = [
    [110, 164.81, 220],
    [98, 146.83, 196],
    [130.81, 164.81, 196],
    [87.31, 130.81, 174.61],
];

function roundedRect(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
): void {
    const corner = Math.min(radius, width / 2, height / 2);

    context.beginPath();
    context.moveTo(x + corner, y);
    context.arcTo(x + width, y, x + width, y + height, corner);
    context.arcTo(x + width, y + height, x, y + height, corner);
    context.arcTo(x, y + height, x, y, corner);
    context.arcTo(x, y, x + width, y, corner);
    context.closePath();
}

function drawWrappedText(
    context: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number,
): void {
    const lines: string[] = [];
    let line = '';

    for (const word of text.trim().split(/\s+/)) {
        const candidate = line === '' ? word : `${line} ${word}`;

        if (line !== '' && context.measureText(candidate).width > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = candidate;
        }
    }

    if (line !== '') {
        lines.push(line);
    }

    lines.slice(0, maxLines).forEach((lineText, index) => {
        context.fillText(lineText, x, y + index * lineHeight);
    });
}

function drawSkyline(
    context: CanvasRenderingContext2D,
    time: number,
    sceneIndex: number,
    storm: number,
): void {
    const scene = scenes[sceneIndex];
    const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
    const darkness = storm * 0.6;

    sky.addColorStop(0, scene.sky);
    sky.addColorStop(0.58, `rgb(${Math.round(54 - darkness * 22)}, ${Math.round(78 - darkness * 20)}, ${Math.round(94 - darkness * 8)})`);
    sky.addColorStop(1, '#17252c');
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    const sunAlpha = Math.max(0.12, 0.75 - storm * 0.65);
    const sun = context.createRadialGradient(400, 180, 8, 400, 180, 190);
    sun.addColorStop(0, `${scene.accent}${Math.round(sunAlpha * 255).toString(16).padStart(2, '0')}`);
    sun.addColorStop(1, `${scene.accent}00`);
    context.fillStyle = sun;
    context.fillRect(170, 0, 370, 420);

    for (let index = 0; index < 7; index++) {
        const width = 72 + (index % 3) * 21;
        const x = index * 91 - 20 + Math.sin(time * 0.12 + index) * 5;
        const height = 170 + ((index * 47) % 190);
        const y = 665 - height;

        context.fillStyle = index % 2 === 0 ? '#334850' : '#293c45';
        context.fillRect(x, y, width, height + 120);
        context.fillStyle = 'rgba(255, 227, 154, 0.24)';

        for (let row = 0; row < 7; row++) {
            for (let column = 0; column < 3; column++) {
                const lit = Math.sin(index * 2 + row * 4 + column * 7) > -0.3;

                if (lit) {
                    context.fillRect(x + 13 + column * 18, y + 20 + row * 25, 7, 11);
                }
            }
        }

        if (sceneIndex >= 7) {
            context.fillStyle = '#7dc58a';
            context.globalAlpha = 0.75;
            context.fillRect(x + width * 0.22, y - 10 - Math.sin(time + index) * 3, 5, 15);
            context.fillRect(x + width * 0.63, y - 15 - Math.sin(time + index) * 3, 5, 20);
            context.globalAlpha = 1;
        }
    }

    if (storm > 0) {
        context.fillStyle = `rgba(28, 41, 58, ${storm * 0.55})`;

        for (let index = 0; index < 5; index++) {
            const x = ((index * 150 + time * 18) % 700) - 80;
            const y = 125 + Math.sin(time * 0.5 + index) * 22;
            context.beginPath();
            context.ellipse(x, y, 92, 31, 0, 0, Math.PI * 2);
            context.ellipse(x + 48, y + 8, 63, 26, 0, 0, Math.PI * 2);
            context.fill();
        }
    }
}

function drawPlant(
    context: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    growth: number,
    time: number,
    accent: string,
): void {
    const height = Math.max(4, 130 * Math.min(1, growth));
    const sway = Math.sin(time * 2 + x) * 7;

    context.fillStyle = '#7d5037';
    roundedRect(context, x - 42, groundY - 5, 84, 55, 10);
    context.fill();
    context.fillStyle = '#b9784a';
    roundedRect(context, x - 48, groundY - 12, 96, 16, 7);
    context.fill();

    context.strokeStyle = '#66b978';
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(x, groundY - 10);
    context.quadraticCurveTo(x + sway, groundY - height * 0.48, x + sway * 0.45, groundY - height);
    context.stroke();

    for (let index = 0; index < 4; index++) {
        const progress = (index + 1) / 5;

        if (progress > growth) {
            continue;
        }

        const leafX = x + sway * progress * 0.45;
        const leafY = groundY - height * progress;
        const side = index % 2 === 0 ? -1 : 1;
        const leaf = context.createRadialGradient(
            leafX + side * 17,
            leafY - 8,
            2,
            leafX + side * 17,
            leafY - 8,
            25,
        );

        leaf.addColorStop(0, accent);
        leaf.addColorStop(1, '#4b9d69');
        context.fillStyle = leaf;
        context.beginPath();
        context.ellipse(leafX + side * 18, leafY - 5, 25, 12, side * -0.45, 0, Math.PI * 2);
        context.fill();
    }

    if (growth > 0.8) {
        context.fillStyle = '#fff0bd';
        context.beginPath();
        context.arc(x + sway * 0.45, groundY - height - 4, 7 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2);
        context.fill();
    }
}

function drawNexa(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    storm: number,
): void {
    const bob = Math.sin(time * 2.4) * 7;
    const energy = Math.max(0.25, 1 - storm * 0.55);
    const centerY = y + bob;

    context.fillStyle = 'rgba(0, 0, 0, 0.24)';
    context.beginPath();
    context.ellipse(x, centerY + 92, 53, 12, 0, 0, Math.PI * 2);
    context.fill();

    const body = context.createLinearGradient(x - 43, centerY - 48, x + 43, centerY + 75);
    body.addColorStop(0, '#c6f7e7');
    body.addColorStop(0.52, '#76cdbd');
    body.addColorStop(1, '#3f7f8e');
    context.fillStyle = body;
    roundedRect(context, x - 38, centerY - 34, 76, 105, 25);
    context.fill();
    context.strokeStyle = 'rgba(235, 255, 247, 0.72)';
    context.lineWidth = 2;
    context.stroke();

    context.fillStyle = '#d7fff1';
    context.beginPath();
    context.ellipse(x, centerY - 49, 39, 34, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#76cdbd';
    context.stroke();

    context.strokeStyle = '#c9ffe3';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, centerY - 81);
    context.lineTo(x + Math.sin(time * 2) * 7, centerY - 96);
    context.stroke();
    context.fillStyle = `rgba(255, 226, 138, ${energy})`;
    context.beginPath();
    context.arc(x + Math.sin(time * 2) * 7, centerY - 100, 8, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = '#315f73';
    context.beginPath();
    context.ellipse(x - 13, centerY - 52, 4, 7, 0, 0, Math.PI * 2);
    context.ellipse(x + 13, centerY - 52, 4, 7, 0, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = '#315f73';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, centerY - 44, 8, 0.1, Math.PI - 0.1);
    context.stroke();

    const armSwing = Math.sin(time * 2.2) * 12;
    context.strokeStyle = '#79d4bd';
    context.lineWidth = 10;
    context.beginPath();
    context.moveTo(x - 31, centerY + 1);
    context.quadraticCurveTo(x - 56, centerY + 18 + armSwing, x - 54, centerY + 42 + armSwing);
    context.moveTo(x + 31, centerY + 1);
    context.quadraticCurveTo(x + 55, centerY + 22 - armSwing, x + 54, centerY + 41 - armSwing);
    context.stroke();

    context.fillStyle = '#d9fff0';
    roundedRect(context, x - 24, centerY + 68, 19, 22, 8);
    context.fill();
    roundedRect(context, x + 5, centerY + 68, 19, 22, 8);
    context.fill();
}

function drawPerson(
    context: CanvasRenderingContext2D,
    x: number,
    groundY: number,
    time: number,
    color: string,
    wave: boolean,
): void {
    const bob = Math.sin(time * 3 + x) * 3;
    const y = groundY + bob;

    context.fillStyle = '#d99d72';
    context.beginPath();
    context.arc(x, y - 59, 18, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = color;
    roundedRect(context, x - 24, y - 41, 48, 62, 16);
    context.fill();

    context.strokeStyle = color;
    context.lineWidth = 8;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x - 16, y + 12);
    context.lineTo(x - 20, y + 41);
    context.moveTo(x + 16, y + 12);
    context.lineTo(x + 20, y + 41);
    context.moveTo(x - 20, y - 28);
    context.lineTo(x - 36, y - 4);
    context.moveTo(x + 20, y - 28);

    if (wave) {
        context.lineTo(x + 36, y - 63 - Math.sin(time * 3) * 8);
    } else {
        context.lineTo(x + 35, y - 6);
    }

    context.stroke();
}

function drawRain(context: CanvasRenderingContext2D, time: number): void {
    context.strokeStyle = 'rgba(190, 219, 245, 0.52)';
    context.lineWidth = 2;

    for (let index = 0; index < 60; index++) {
        const x = (index * 67 + time * 145) % WIDTH;
        const y = (index * 101 + time * 250) % 760;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - 10, y + 24);
        context.stroke();
    }
}

function drawStoryArt(
    context: CanvasRenderingContext2D,
    time: number,
    sceneIndex: number,
    sceneProgress: number,
): void {
    const storm = sceneIndex === 4 ? Math.min(1, sceneProgress * 2) : sceneIndex === 5 ? Math.max(0, 1 - sceneProgress * 0.8) : 0;
    const scene = scenes[sceneIndex];
    const groundY = 652;
    const growth = sceneIndex < 2 ? 0.08 : sceneIndex < 4 ? 0.35 + sceneProgress * 0.45 : sceneIndex < 7 ? 0.72 : 1;

    drawSkyline(context, time, sceneIndex, storm);

    context.fillStyle = '#354a4c';
    context.beginPath();
    context.moveTo(0, 674);
    context.lineTo(WIDTH, 626);
    context.lineTo(WIDTH, HEIGHT);
    context.lineTo(0, HEIGHT);
    context.closePath();
    context.fill();

    context.fillStyle = '#61735d';
    context.fillRect(0, groundY, WIDTH, 10);

    const wind = storm > 0 ? Math.sin(time * 7) * 13 : 0;
    drawPlant(context, 132 + wind * 0.25, groundY, growth, time, scene.accent);
    drawPlant(context, 421 - wind * 0.2, groundY + 8, Math.max(0.04, growth - 0.18), time + 1, '#8fd37f');

    if (sceneIndex >= 3) {
        drawPerson(context, 205, groundY + 4, time, '#f2a76e', true);
        drawPerson(context, 355, groundY + 2, time + 1.3, '#d58bc7', sceneIndex >= 6);
    }

    if (sceneIndex === 1) {
        const bottleY = groundY - 47 - Math.sin(time * 3) * 6;
        context.save();
        context.translate(280, bottleY);
        context.rotate(Math.sin(time * 1.6) * 0.12);
        context.fillStyle = '#bde5dd';
        context.strokeStyle = '#effff7';
        context.lineWidth = 2;
        roundedRect(context, -17, -34, 34, 57, 8);
        context.fill();
        context.stroke();
        context.fillStyle = '#ffd17c';
        context.fillRect(-8, -44, 16, 12);
        context.restore();
    }

    if (sceneIndex === 0 || sceneIndex === 1 || sceneIndex === 2 || sceneIndex === 4 || sceneIndex === 5 || sceneIndex === 8) {
        drawNexa(context, sceneIndex >= 7 ? 276 : 278 + Math.sin(time * 0.55) * 15, groundY - 110, time, storm);
    } else if (sceneIndex >= 6) {
        drawNexa(context, 274, groundY - 110, time, storm);
    }

    if (sceneIndex === 5) {
        context.fillStyle = 'rgba(255, 209, 124, 0.72)';
        roundedRect(context, 210, groundY - 123, 160, 11, 5);
        context.fill();
        context.strokeStyle = '#d3b37e';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(220, groundY - 113);
        context.lineTo(200, groundY - 12);
        context.moveTo(360, groundY - 113);
        context.lineTo(384, groundY - 12);
        context.stroke();
    }

    if (storm > 0.1) {
        drawRain(context, time);
    }

    if (sceneIndex === 7 || sceneIndex === 8) {
        for (let index = 0; index < 12; index++) {
            const x = (index * 47 + time * (10 + index % 4)) % WIDTH;
            const y = 190 + (index * 63) % 420 + Math.sin(time * 2 + index) * 15;
            context.fillStyle = `${index % 2 === 0 ? '#b7efb2' : '#ffd17c'}aa`;
            context.beginPath();
            context.arc(x, y, 3 + (index % 3), 0, Math.PI * 2);
            context.fill();
        }
    }
}

function drawFrame(
    context: CanvasRenderingContext2D,
    elapsedSeconds: number,
    durationSeconds: number,
    title: string,
    objective: string,
): void {
    const sceneDuration = durationSeconds / scenes.length;
    const sceneIndex = Math.min(scenes.length - 1, Math.floor(elapsedSeconds / sceneDuration));
    const sceneElapsed = elapsedSeconds - sceneIndex * sceneDuration;
    const sceneProgress = Math.min(1, sceneElapsed / sceneDuration);
    const transitionProgress =
        sceneIndex === 0 ? 1 : Math.min(1, sceneElapsed / 0.7);
    const scene = scenes[sceneIndex];

    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.save();
    const cameraZoom = 1.015 + Math.sin(sceneProgress * Math.PI) * 0.025;
    context.translate(WIDTH / 2, HEIGHT / 2);
    context.scale(cameraZoom, cameraZoom);
    context.translate(-WIDTH / 2, -HEIGHT / 2);

    if (transitionProgress < 1) {
        context.save();
        context.globalAlpha = 1 - transitionProgress;
        drawStoryArt(context, elapsedSeconds, sceneIndex - 1, 1);
        context.restore();
    }

    context.save();
    context.globalAlpha = transitionProgress;
    drawStoryArt(context, elapsedSeconds, sceneIndex, sceneProgress);
    context.restore();
    context.restore();

    const fade = Math.min(1, sceneElapsed / 0.6, (sceneDuration - sceneElapsed) / 0.45);
    context.save();
    context.globalAlpha = Math.max(0, fade);
    context.textAlign = 'left';
    context.fillStyle = '#f6f7ee';
    context.shadowColor = 'rgba(0, 0, 0, 0.45)';
    context.shadowBlur = 12;
    context.font = '700 17px system-ui, sans-serif';
    context.fillText('HIJAU YANG BERGERAK', 34, 62);
    context.fillStyle = scene.accent;
    context.font = '600 13px system-ui, sans-serif';
    context.fillText(`${String(sceneIndex + 1).padStart(2, '0')} / 09  ·  ${title}`, 34, 91);
    context.shadowBlur = 0;

    const panelY = 724;
    const panelGradient = context.createLinearGradient(0, panelY, 0, HEIGHT);
    panelGradient.addColorStop(0, 'rgba(17, 29, 34, 0.62)');
    panelGradient.addColorStop(1, 'rgba(12, 21, 28, 0.96)');
    context.fillStyle = panelGradient;
    context.fillRect(0, panelY, WIDTH, HEIGHT - panelY);

    context.fillStyle = scene.accent;
    context.font = '600 12px system-ui, sans-serif';
    context.fillText('CERITA KITA', 34, 768);
    context.fillStyle = '#fffdf5';
    context.font = '700 28px system-ui, sans-serif';
    drawWrappedText(context, scene.caption, 34, 813, 465, 37, 2);

    if (sceneIndex === 0 && objective.trim() !== '') {
        context.fillStyle = 'rgba(255, 255, 255, 0.6)';
        context.font = '400 11px system-ui, sans-serif';
        drawWrappedText(context, objective, 34, 889, 460, 14, 1);
    }

    context.fillStyle = 'rgba(255,255,255,0.28)';
    roundedRect(context, 34, 927, 472, 4, 2);
    context.fill();
    context.fillStyle = scene.accent;
    roundedRect(context, 34, 927, 472 * Math.max(0.01, elapsedSeconds / durationSeconds), 4, 2);
    context.fill();
    context.restore();
}

export async function renderProjectVideo({
    title,
    objective,
    durationSeconds = 90,
    voiceOver,
    onProgress,
}: ProjectVideoRenderOptions): Promise<Blob> {
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        throw new Error('Durasi render video harus lebih dari nol.');
    }

    if (document.visibilityState !== 'visible') {
        throw new Error(
            'Halaman Projects harus tetap aktif selama render agar video tidak tersendat.',
        );
    }

    if (
        typeof MediaRecorder === 'undefined' ||
        !MediaRecorder.isTypeSupported(VIDEO_MIME_TYPE)
    ) {
        throw new Error(
            'Browser ini tidak mendukung encoder video MP4 H.264. Buka proyek di browser desktop terbaru, lalu coba lagi.',
        );
    }

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d', { alpha: false });

    if (context === null) {
        throw new Error('Canvas video tidak dapat disiapkan di browser ini.');
    }

    const audioContext = new AudioContext();
    const destination = audioContext.createMediaStreamDestination();
    const oscillators: OscillatorNode[] = [];
    const stream = canvas.captureStream(FRAME_RATE);
    let recorder: MediaRecorder;
    let voiceSource: AudioBufferSourceNode | null = null;

    try {
        await audioContext.resume();

        for (let index = 0; index < 3; index++) {
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            const volume = audioContext.createGain();

            oscillator.type = 'sine';
            oscillator.frequency.value = chords[0][index];
            gain.gain.value = [0.035, 0.022, 0.014][index];
            volume.gain.value = voiceOver === undefined ? 0.75 : 0.22;
            oscillator.connect(gain).connect(volume).connect(destination);
            oscillator.start();
            oscillators.push(oscillator);
        }

        if (voiceOver !== undefined) {
            const audioBuffer = await audioContext.decodeAudioData(await voiceOver.arrayBuffer());
            voiceSource = audioContext.createBufferSource();
            voiceSource.buffer = audioBuffer;
            voiceSource.connect(destination);
        }

        destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        recorder = new MediaRecorder(stream, {
            mimeType: VIDEO_MIME_TYPE,
            videoBitsPerSecond: VIDEO_BITRATE,
            audioBitsPerSecond: AUDIO_BITRATE,
        });

        if (!recorder.mimeType.toLowerCase().includes('avc1')) {
            throw new Error('Browser tidak memilih encoder video H.264.');
        }
    } catch (error) {
        stream.getTracks().forEach((track) => track.stop());
        oscillators.forEach((oscillator) => oscillator.stop());
        await audioContext.close();

        const reason = error instanceof Error ? ` ${error.message}` : '';

        throw new Error(`Browser gagal menyiapkan encoder MP4 atau audio.${reason}`);
    }

    return await new Promise<Blob>((resolve, reject) => {
        const chunks: BlobPart[] = [];
        let animationFrame = 0;
        let lastChord = -1;
        let lastDrawAt = 0;
        let lastProgressUpdate = 0;
        let settled = false;
        let startedAt = 0;

        const handleVisibilityChange = () => {
            if (document.visibilityState !== 'visible') {
                fail(
                    new Error(
                        'Jangan tinggalkan halaman Projects selama render agar video tetap lancar.',
                    ),
                );
            }
        };

        const cleanup = () => {
            cancelAnimationFrame(animationFrame);
            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange,
            );

            if (recorder.state === 'recording') {
                recorder.stop();
            }

            stream.getTracks().forEach((track) => track.stop());
            oscillators.forEach((oscillator) => oscillator.stop());
            void audioContext.close();
        };

        const fail = (error: Error) => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            reject(error);
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        if (document.visibilityState !== 'visible') {
            fail(
                new Error(
                    'Halaman Projects harus tetap aktif selama render agar video tidak tersendat.',
                ),
            );

            return;
        }

        const draw = (now: number) => {
            const elapsedSeconds = Math.max(0, (now - startedAt) / 1000);

            if (
                lastDrawAt !== 0 &&
                now - lastDrawAt < 1000 / FRAME_RATE &&
                elapsedSeconds < durationSeconds
            ) {
                animationFrame = requestAnimationFrame(draw);

                return;
            }

            lastDrawAt = now;
            const progress = Math.min(100, (elapsedSeconds / durationSeconds) * 100);
            const chordIndex = Math.floor(elapsedSeconds / 8) % chords.length;

            drawFrame(
                context,
                Math.min(elapsedSeconds, durationSeconds),
                durationSeconds,
                title,
                objective,
            );

            if (chordIndex !== lastChord) {
                chords[chordIndex].forEach((frequency, index) => {
                    oscillators[index].frequency.setTargetAtTime(
                        frequency,
                        audioContext.currentTime,
                        0.8,
                    );
                });
                lastChord = chordIndex;
            }

            if (now - lastProgressUpdate >= 400) {
                onProgress?.(Math.floor(progress));
                lastProgressUpdate = now;
            }

            if (elapsedSeconds >= durationSeconds) {
                recorder.stop();

                return;
            }

            animationFrame = requestAnimationFrame(draw);
        };

        recorder.ondataavailable = (event: BlobEvent) => {
            if (event.data.size > 0) {
                chunks.push(event.data);
            }
        };

        recorder.onerror = () => {
            fail(new Error('Browser mengalami error saat merekam video MP4.'));
        };

        recorder.onstop = () => {
            void (async () => {
                if (settled) {
                    return;
                }

                const blob = new Blob(chunks, { type: recorder.mimeType });
                const signature = new TextDecoder().decode(await blob.slice(0, 32).arrayBuffer());

                if (
                    blob.size === 0 ||
                    !blob.type.startsWith('video/mp4') ||
                    !signature.includes('ftyp')
                ) {
                    fail(new Error('Renderer tidak menghasilkan file MP4 yang valid.'));

                    return;
                }

                settled = true;
                cleanup();
                onProgress?.(100);
                resolve(blob);
            })().catch((error: unknown) => {
                fail(error instanceof Error ? error : new Error('MP4 gagal diperiksa.'));
            });
        };

        recorder.start(500);
        voiceSource?.start();
        startedAt = performance.now();
        animationFrame = requestAnimationFrame(draw);
    });
}
