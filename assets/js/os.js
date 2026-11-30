/* Shaheryar OS — window manager, boot, sounds */
(function () {
    'use strict';

    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

    var mobileMQ = window.matchMedia('(max-width: 760px)');
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isMobile = function () { return mobileMQ.matches; };

    var tasksEl = $('#tasks');
    var zTop = 10;
    var cascade = 0;

    /* ---------------- storage (safe) ---------------- */
    var store = {
        get: function (k, s) { try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
        set: function (k, v, s) { try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) { /* ignore */ } }
    };

    /* ---------------- sound (Web Audio synth, muted by default) ---------------- */
    var soundOn = store.get('sos-sound') === '1';
    var actx = null;
    function tone(freq, start, dur, type, vol) {
        if (!actx) return;
        var o = actx.createOscillator();
        var g = actx.createGain();
        o.type = type || 'square';
        o.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.05, actx.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + start + dur);
        o.connect(g); g.connect(actx.destination);
        o.start(actx.currentTime + start);
        o.stop(actx.currentTime + start + dur + 0.02);
    }
    var sfx = {
        click: function () { tone(1200, 0, 0.03, 'square', 0.03); },
        open: function () { tone(523, 0, 0.07); tone(784, 0.06, 0.09); },
        close: function () { tone(784, 0, 0.06); tone(392, 0.05, 0.09); },
        boot: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.12, 0.35, 'triangle', 0.06); }); },
        error: function () { tone(220, 0, 0.18, 'sawtooth', 0.05); }
    };
    function play(name) {
        if (!soundOn) return;
        try {
            if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
            if (actx.state === 'suspended') actx.resume();
            sfx[name]();
        } catch (e) { /* audio unavailable */ }
    }
    var soundBtn = $('#sound');
    function syncSound() {
        soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
        soundBtn.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
    }
    soundBtn.addEventListener('click', function () {
        soundOn = !soundOn;
        store.set('sos-sound', soundOn ? '1' : '0');
        syncSound();
        play('open');
    });
    syncSound();

    /* ---------------- windows ---------------- */
    function win(id) { return document.getElementById('win-' + id); }
    function idOf(el) { return el.id.replace(/^win-/, ''); }
    function openWins() { return $$('.win.is-open'); }

    function focusWin(el) {
        $$('.win.is-active').forEach(function (w) { w.classList.remove('is-active'); });
        el.classList.add('is-active');
        el.style.zIndex = ++zTop;
        $$('.task').forEach(function (t) { t.classList.toggle('is-active', t.dataset.win === idOf(el) && !el.classList.contains('is-min')); });
    }

    function placeWin(el) {
        if (el.dataset.placed) return;
        var area = $('#windows').getBoundingClientRect();
        var w = el.offsetWidth, h = el.offsetHeight;
        var id = idOf(el);
        var x, y;
        if (id === 'about') { x = 128; y = 28; }
        else if (id === 'impact') { x = area.width - w - 32; y = 48; }
        else {
            x = Math.round((area.width - w) / 2) + (cascade % 6) * 28 - 70;
            y = 40 + (cascade % 6) * 28;
            cascade++;
        }
        x = Math.max(110, Math.min(x, area.width - w - 8));
        y = Math.max(8, Math.min(y, area.height - Math.min(h, area.height - 16) - 8));
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.dataset.placed = '1';
    }

    function addTask(el) {
        var id = idOf(el);
        if ($('.task[data-win="' + id + '"]')) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'task';
        b.dataset.win = id;
        b.textContent = el.dataset.title;
        b.addEventListener('click', function () {
            var w = win(id);
            if (w.classList.contains('is-min')) { restore(w); }
            else if (w.classList.contains('is-active') && !isMobile()) { minimise(w); }
            else { focusWin(w); }
        });
        tasksEl.appendChild(b);
    }

    function open(id, opts) {
        var el = win(id);
        if (!el) return;
        closeStart();
        if (isMobile()) {
            openWins().forEach(function (w) { if (w !== el) closeWin(w, true); });
        }
        var wasOpen = el.classList.contains('is-open') && !el.classList.contains('is-min');
        el.classList.add('is-open');
        el.classList.remove('is-min');
        if (!isMobile()) placeWin(el);
        addTask(el);
        focusWin(el);
        if (id === 'impact') requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-animated'); }); });
        if (!wasOpen && !(opts && opts.silent)) play('open');
        if (!(opts && opts.noFocus)) {
            var body = $('.win-body', el);
            if (body) body.scrollTop = 0;
            var first = $('.win-ctrls .wc:last-child', el);
            if (first && !(opts && opts.silent)) first.focus({ preventScroll: true });
        }
    }

    function closeWin(el, quiet) {
        el.classList.remove('is-open', 'is-active', 'is-min', 'is-max');
        if (idOf(el) === 'impact') el.classList.remove('is-animated');
        var t = $('.task[data-win="' + idOf(el) + '"]');
        if (t) t.remove();
        if (!quiet) play('close');
        var rest = openWins().filter(function (w) { return !w.classList.contains('is-min'); });
        if (rest.length) {
            rest.sort(function (a, b) { return (+b.style.zIndex || 0) - (+a.style.zIndex || 0); });
            focusWin(rest[0]);
        } else if (isMobile() && !quiet) {
            open(/^p-/.test(idOf(el)) ? 'projects' : 'about', { silent: true });
        }
    }

    function minimise(el) {
        el.classList.add('is-min');
        el.classList.remove('is-active');
        el.style.display = 'none';
        var t = $('.task[data-win="' + idOf(el) + '"]');
        if (t) t.classList.remove('is-active');
        play('click');
    }
    function restore(el) {
        el.classList.remove('is-min');
        el.style.display = '';
        focusWin(el);
        play('click');
    }

    /* open buttons anywhere */
    document.addEventListener('click', function (e) {
        var opener = e.target.closest('[data-open]');
        if (opener) { e.preventDefault(); open(opener.dataset.open); return; }
        var ctrl = e.target.closest('.wc');
        if (ctrl) {
            var el = ctrl.closest('.win');
            var act = ctrl.dataset.act;
            if (act === 'close') closeWin(el);
            else if (act === 'min') minimise(el);
            else if (act === 'max') { el.classList.toggle('is-max'); focusWin(el); play('click'); }
        }
    });

    /* focus window on press */
    $$('.win').forEach(function (el) {
        el.addEventListener('pointerdown', function () { if (!el.classList.contains('is-active')) focusWin(el); });
        $('.win-bar', el).addEventListener('dblclick', function (e) {
            if (isMobile() || e.target.closest('.wc')) return;
            if ($('[data-act="max"]', el)) { el.classList.toggle('is-max'); play('click'); }
        });
    });

    /* ---------------- dragging ---------------- */
    $$('.win-bar').forEach(function (bar) {
        bar.addEventListener('pointerdown', function (e) {
            if (isMobile() || e.button !== 0 || e.target.closest('.wc')) return;
            var el = bar.closest('.win');
            if (el.classList.contains('is-max')) return;
            var area = $('#windows').getBoundingClientRect();
            var sx = e.clientX, sy = e.clientY;
            var ox = el.offsetLeft, oy = el.offsetTop;
            bar.setPointerCapture(e.pointerId);
            function move(ev) {
                var nx = ox + ev.clientX - sx;
                var ny = oy + ev.clientY - sy;
                nx = Math.max(-el.offsetWidth + 80, Math.min(nx, area.width - 80));
                ny = Math.max(0, Math.min(ny, area.height - 30));
                el.style.left = nx + 'px';
                el.style.top = ny + 'px';
            }
            function up() {
                bar.removeEventListener('pointermove', move);
                bar.removeEventListener('pointerup', up);
                bar.removeEventListener('pointercancel', up);
            }
            bar.addEventListener('pointermove', move);
            bar.addEventListener('pointerup', up);
            bar.addEventListener('pointercancel', up);
        });
    });

    /* ---------------- start menu ---------------- */
    var startBtn = $('#start');
    var startMenu = $('#startmenu');
    function closeStart() {
        startMenu.hidden = true;
        startBtn.setAttribute('aria-expanded', 'false');
        startBtn.classList.remove('is-down');
    }
    startBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var willOpen = startMenu.hidden;
        startMenu.hidden = !willOpen;
        startBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        startBtn.classList.toggle('is-down', willOpen);
        play('click');
        if (willOpen) { var f = $('button, a', startMenu); if (f) f.focus(); }
    });
    document.addEventListener('pointerdown', function (e) {
        if (!startMenu.hidden && !e.target.closest('#startmenu') && !e.target.closest('#start')) closeStart();
    });

    /* ---------------- keyboard ---------------- */
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (!startMenu.hidden) { closeStart(); startBtn.focus(); return; }
        var active = $('.win.is-active');
        if (active && !(isMobile() && idOf(active) === 'about')) closeWin(active);
    });

    /* ---------------- shut down ---------------- */
    $('#shutdown-btn').addEventListener('click', function () {
        closeStart();
        play('close');
        $('#shutdown').hidden = false;
        $('#restart').focus();
    });
    $('#restart').addEventListener('click', function () {
        store.set('sos-booted', '', true);
        location.reload();
    });

    /* ---------------- photo enhance ---------------- */
    var photo = $('#photo');
    var enhance = $('#enhance');
    enhance.addEventListener('click', function () {
        var real = enhance.getAttribute('aria-pressed') !== 'true';
        enhance.setAttribute('aria-pressed', real ? 'true' : 'false');
        enhance.textContent = real ? 'Pixelate' : 'Enhance';
        photo.src = real ? photo.dataset.real : photo.dataset.pixel;
        photo.classList.toggle('is-real', real);
        play('click');
    });
    var preload = new Image(); preload.src = photo.dataset.real;

    /* ---------------- contact (mailto) ---------------- */
    $('#mail-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var name = $('#mail-name').value.trim();
        var subject = $('#mail-subject').value.trim() || 'Hello';
        var msg = $('#mail-msg').value.trim();
        var body = msg + (name ? '\n\n— ' + name : '');
        window.location.href = 'mailto:sherishaikh2611@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        play('open');
    });

    /* ---------------- clock (Mumbai time) ---------------- */
    var clock = $('#clock');
    function tick() {
        try {
            clock.textContent = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date()) + ' IST';
        } catch (e) { clock.textContent = 'Mumbai'; }
    }
    tick(); setInterval(tick, 30000);

    /* ---------------- layout switch ---------------- */
    function onLayoutChange() {
        if (isMobile()) {
            var open_ = openWins().filter(function (w) { return !w.classList.contains('is-min'); });
            open_.sort(function (a, b) { return (+b.style.zIndex || 0) - (+a.style.zIndex || 0); });
            openWins().forEach(function (w, i) { if (w !== open_[0]) closeWin(w, true); });
            if (!open_[0]) open('about', { silent: true, noFocus: true });
            $$('.win').forEach(function (w) { w.style.display = ''; });
        } else {
            openWins().forEach(placeWin);
        }
    }
    if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', onLayoutChange);
    else if (mobileMQ.addListener) mobileMQ.addListener(onLayoutChange);

    /* ---------------- initial desktop ---------------- */
    function startDesktop() {
        open('about', { silent: true, noFocus: true });
        if (!isMobile() && window.innerWidth >= 1120) open('impact', { silent: true, noFocus: true });
        if (!isMobile()) focusWin(win('about'));
    }

    /* ---------------- boot ---------------- */
    var boot = $('#boot');
    var lines = [
        'SHAHERYAR BIOS v5.0  (C) 2021-2026 Mumbai Systems',
        'CPU: Backend-First Engineer @ ~5 yrs ........ <span class="ok">OK</span>',
        'Memory test: Node.js NestJS Redis AWS ........ <span class="ok">OK</span>',
        'Detecting services ... 8 found, 454 routes ... <span class="ok">OK</span>',
        'Loading travel-tech drivers (Vernost) ........ <span class="ok">OK</span>',
        'Starting Shaheryar OS ...'
    ];
    var booted = false;
    var timers = [];
    function finishBoot() {
        if (booted) return;
        booted = true;
        timers.forEach(clearTimeout);
        store.set('sos-booted', '1', true);
        boot.classList.add('is-done');
        play('boot');
        setTimeout(function () { boot.remove(); }, 400);
        document.removeEventListener('keydown', finishBoot);
    }
    function runBoot() {
        var bios = $('#boot-bios');
        var step = reduceMotion ? 80 : 260;
        lines.forEach(function (l, i) {
            timers.push(setTimeout(function () {
                var p = document.createElement('p');
                p.innerHTML = l;
                bios.appendChild(p);
            }, i * step));
        });
        var t0 = lines.length * step;
        timers.push(setTimeout(function () { $('#boot-logo').classList.add('is-on'); }, t0));
        [25, 55, 80, 100].forEach(function (v, i) {
            timers.push(setTimeout(function () { $('#boot-bar').style.width = v + '%'; }, t0 + 150 + i * 220));
        });
        timers.push(setTimeout(finishBoot, t0 + 1250));
        boot.addEventListener('click', finishBoot);
        document.addEventListener('keydown', finishBoot);
    }

    startDesktop();
    if (store.get('sos-booted', true) === '1') { boot.remove(); }
    else { runBoot(); }
})();
