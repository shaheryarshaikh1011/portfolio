/* Shaheryar OS — window manager, menus, dock, boot, sounds */
(function () {
    'use strict';

    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

    var mobileMQ = window.matchMedia('(max-width: 760px)');
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isMobile = function () { return mobileMQ.matches; };
    var zTop = 10;
    var cascade = 0;

    /* ---------------- storage (safe) ---------------- */
    var store = {
        get: function (k, s) { try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
        set: function (k, v, s) { try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) { /* ignore */ } }
    };

    /* ---------------- sound (soft synth, off by default) ---------------- */
    var soundOn = store.get('sos-sound') === '1';
    var actx = null;
    function tone(freq, start, dur, vol, type) {
        var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + start;
        o.type = type || 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(actx.destination);
        o.start(t); o.stop(t + dur + 0.05);
    }
    var sfx = {
        tap: function () { tone(1400, 0, 0.05, 0.03); },
        open: function () { tone(660, 0, 0.12, 0.05); tone(990, 0.05, 0.16, 0.04); },
        close: function () { tone(880, 0, 0.1, 0.04); tone(587, 0.05, 0.14, 0.04); },
        boot: function () { [261.6, 329.6, 392, 523.3].forEach(function (f) { tone(f, 0, 1.6, 0.05, 'triangle'); }); }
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
    function visibleWins() { return openWins().filter(function (w) { return !w.classList.contains('is-min'); }); }

    function syncDock() {
        $$('.dk[data-dock]').forEach(function (d) {
            var w = win(d.dataset.dock);
            d.classList.toggle('is-running', !!w && w.classList.contains('is-open'));
        });
    }

    function focusWin(el) {
        $$('.win.is-active').forEach(function (w) { w.classList.remove('is-active'); });
        el.classList.add('is-active');
        el.style.zIndex = ++zTop;
    }

    function placeWin(el) {
        if (el.dataset.placed) return;
        var area = $('#windows').getBoundingClientRect();
        var w = el.offsetWidth, h = el.offsetHeight;
        var free = area.width - (area.width > 1180 ? 340 : 0);
        var x, y;
        if (idOf(el) === 'about') {
            x = Math.round((free - w) / 2);
            y = Math.max(24, Math.round((area.height - h) / 2) - 10);
        } else {
            x = Math.round((free - w) / 2) + (cascade % 6) * 32 - 40;
            y = 36 + (cascade % 6) * 30;
            cascade++;
        }
        x = Math.max(12, Math.min(x, area.width - w - 12));
        y = Math.max(12, Math.min(y, area.height - Math.min(h, area.height - 16) - 8));
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.dataset.placed = '1';
    }

    function open(id, opts) {
        opts = opts || {};
        var el = win(id);
        if (!el) return;
        closeMenu();
        if (isMobile()) openWins().forEach(function (w) { if (w !== el) closeWin(w, true); });
        var wasVisible = el.classList.contains('is-open') && !el.classList.contains('is-min');
        el.classList.add('is-open');
        el.classList.remove('is-min');
        el.style.display = '';
        if (!isMobile()) placeWin(el);
        focusWin(el);
        if (!wasVisible && !opts.silent && !reduceMotion) reveal(el, opts.from);
        if (id === 'impact') requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-animated'); }); });
        if (!wasVisible && !opts.silent && (reduceMotion || !el.dataset.card)) play('open');
        var body = $('.win-body', el);
        if (body && !wasVisible) body.scrollTop = 0;
        if (!opts.silent) { var first = $('.tl-close', el); if (first) first.focus({ preventScroll: true }); }
        syncDock();
    }

    /* tarot reveal: the section's card flies out, then flips over into the window */
    function flipIn(el) {
        el.classList.remove('is-opening'); void el.offsetWidth; el.classList.add('is-opening');
    }
    function reveal(el, from) {
        var src = el.dataset.card;
        if (!src || !el.animate) { flipIn(el); return; }
        if (el._revealing) return;
        el._revealing = true;
        el.style.visibility = 'hidden';
        var r = el.getBoundingClientRect();
        var vh = window.innerHeight, vw = window.innerWidth;
        var ch = Math.min(380, vh * 0.55), cw = Math.round(ch * 0.582);
        var cx = Math.min(Math.max(r.left + r.width / 2, cw / 2 + 12), vw - cw / 2 - 12);
        var cy = Math.min(Math.max(r.top + Math.min(r.height, vh - r.top) / 2, ch / 2 + 12), vh - ch / 2 - 12);
        var o = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null;
        var ox = o ? o.left + o.width / 2 : cx, oy = o ? o.top + o.height / 2 : vh;
        var card = document.createElement('div');
        card.className = 'reveal-card';
        card.style.cssText = 'left:' + (cx - cw / 2) + 'px;top:' + (cy - ch / 2) + 'px;width:' + cw + 'px;height:' + ch + 'px;background-image:url("' + src + '")';
        document.body.appendChild(card);
        var done = false;
        function finish() {
            if (done) return; done = true;
            card.remove();
            el.style.visibility = '';
            el._revealing = false;
            play('open');
            el.animate([
                { transform: 'perspective(1600px) rotateY(-90deg)', opacity: .6 },
                { transform: 'perspective(1600px) rotateY(0deg)', opacity: 1 }
            ], { duration: 520, easing: 'cubic-bezier(.22, 1, .36, 1)' });
        }
        card.animate([
            { transform: 'translate(' + (ox - cx) + 'px,' + (oy - cy) + 'px) scale(.16) rotate(-10deg)', opacity: 0 },
            { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 }
        ], { duration: 560, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' }).finished.then(function () {
            setTimeout(function () {
                card.animate([
                    { transform: 'perspective(1200px) rotateY(0deg)' },
                    { transform: 'perspective(1200px) rotateY(90deg)' }
                ], { duration: 380, easing: 'cubic-bezier(.55, 0, .8, .2)', fill: 'forwards' }).finished.then(finish, finish);
            }, 380);
        }, finish);
        setTimeout(finish, 2600);
    }

    function closeWin(el, quiet) {
        el.classList.remove('is-open', 'is-active', 'is-min', 'is-max', 'is-opening', 'is-animated');
        el.style.display = '';
        if (!quiet) play('close');
        var rest = visibleWins();
        if (rest.length) {
            rest.sort(function (a, b) { return (+b.style.zIndex || 0) - (+a.style.zIndex || 0); });
            focusWin(rest[0]);
        } else if (isMobile() && !quiet) {
            open(/^p-/.test(idOf(el)) ? 'projects' : 'about', { silent: true });
        }
        syncDock();
    }

    function minimise(el) {
        el.classList.add('is-min');
        el.classList.remove('is-active');
        el.style.display = 'none';
        play('tap');
        var rest = visibleWins();
        if (rest.length) {
            rest.sort(function (a, b) { return (+b.style.zIndex || 0) - (+a.style.zIndex || 0); });
            focusWin(rest[0]);
        }
    }

    /* clicks: openers + traffic lights */
    document.addEventListener('click', function (e) {
        var opener = e.target.closest('[data-open]');
        if (opener) {
            e.preventDefault();
            var id = opener.dataset.open;
            var w = win(id);
            if (isMobile() && id === 'about' && w.classList.contains('is-active')) { closeMenu(); return; }
            open(id, { from: opener });
            return;
        }
        var tl = e.target.closest('.tl[data-act]');
        if (tl) {
            var el = tl.closest('.win');
            var act = tl.dataset.act;
            if (act === 'close') {
                if (isMobile() && idOf(el) === 'about') return;
                closeWin(el);
            } else if (act === 'min') minimise(el);
            else if (act === 'max') { el.classList.toggle('is-max'); focusWin(el); play('tap'); }
        }
    });

    $$('.win').forEach(function (el) {
        el.addEventListener('pointerdown', function () { if (!el.classList.contains('is-active')) focusWin(el); });
        $('.win-bar', el).addEventListener('dblclick', function (e) {
            if (isMobile() || e.target.closest('.tl')) return;
            if ($('.tl-max', el)) { el.classList.toggle('is-max'); play('tap'); }
        });
    });

    /* ---------------- dragging ---------------- */
    $$('.win-bar').forEach(function (bar) {
        bar.addEventListener('pointerdown', function (e) {
            if (isMobile() || e.button !== 0 || e.target.closest('.tl')) return;
            var el = bar.closest('.win');
            if (el.classList.contains('is-max')) return;
            var area = $('#windows').getBoundingClientRect();
            var sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
            bar.setPointerCapture(e.pointerId);
            function move(ev) {
                var nx = Math.max(-el.offsetWidth + 100, Math.min(ox + ev.clientX - sx, area.width - 100));
                var ny = Math.max(0, Math.min(oy + ev.clientY - sy, area.height - 44));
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

    /* ---------------- logo / mobile menu ---------------- */
    var menu = $('#logo-menu');
    var menuBtns = [$('#app-btn'), $('#burger')];
    function closeMenu() {
        menu.hidden = true;
        menuBtns.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    }
    menuBtns.forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var willOpen = menu.hidden;
            closeMenu();
            if (willOpen) {
                menu.hidden = false;
                btn.setAttribute('aria-expanded', 'true');
                play('tap');
                var f = $('button, a', menu); if (f) f.focus();
            }
        });
    });
    document.addEventListener('pointerdown', function (e) {
        if (!menu.hidden && !e.target.closest('#logo-menu') && !e.target.closest('#app-btn') && !e.target.closest('#burger')) closeMenu();
    });

    /* ---------------- card of the day ---------------- */
    var DECK = [
        ['magician', 'The Magician', 'You have every tool on the table. So does he.', 'skills', 'Open Toolkit'],
        ['chariot', 'The Chariot', 'Momentum wins: 454 routes, one direction.', 'impact', 'See the impact'],
        ['eight-of-pentacles', 'Eight of Pentacles', 'Craft, repeated daily, becomes mastery.', 'career', 'Open Work'],
        ['ace-of-wands', 'Ace of Wands', 'A new spark is waiting to be built.', 'projects', 'Open Projects'],
        ['temperance', 'Temperance', 'Blend the right tools, in the right measure.', 'skills', 'Open Toolkit'],
        ['justice', 'Justice', 'Every refund counted once. Never twice.', 'impact', 'See the impact'],
        ['two-of-cups', 'Two of Cups', 'A partnership is in the cards.', 'contact', 'Say hello'],
        ['six-of-wands', 'Six of Wands', 'Recognition follows the work.', 'resume', 'Open résumé'],
        ['high-priestess', 'The High Priestess', 'She remembers what matters, by meaning.', 'p-victor', 'Meet VICTOR'],
        ['hierophant', 'The Hierophant', 'Daily ritual, done calmly.', 'p-iazan', 'Open IAzan'],
        ['four-of-pentacles', 'Four of Pentacles', 'Know where every rupee goes.', 'p-paisa', 'Open Paisa'],
        ['six-of-pentacles', 'Six of Pentacles', 'A fair exchange, verified by signature.', 'p-khul', 'Open khuljasimsim'],
        ['three-of-cups', 'Three of Cups', 'Good conversations, in real time.', 'p-chat', 'Open Chatroom'],
        ['queen-of-cups', 'Queen of Cups', 'Care, turned into software.', 'p-hms', 'Open HMS'],
        ['five-of-wands', 'Five of Wands', 'Every builder starts with a scrappy fight.', 'p-old', 'Open Old stuff'],
        ['fool', 'The Fool', 'Every expert was a beginner who shipped anyway.', 'career', 'Open Work'],
        ['three-of-pentacles', 'Three of Pentacles', 'Great systems are built together.', 'career', 'Open Work'],
        ['knight-of-wands', 'Knight of Wands', 'Charging toward the next quest. Open to roles & freelance.', 'contact', 'Hire me']
    ];
    var drawnToday = false;
    function todayIndex() {
        var d;
        try { d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); } catch (e) { d = new Date().toDateString(); }
        var h = 0;
        for (var i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) >>> 0;
        return h % DECK.length;
    }
    function drawCard(from, random) {
        var idx = random ? Math.floor(Math.random() * DECK.length) : todayIndex();
        if (!random && drawnToday) idx = Math.floor(Math.random() * DECK.length);
        drawnToday = true;
        var c = DECK[idx], el = win('card'), src = 'assets/img/cards/' + c[0] + '.webp';
        if (el.classList.contains('is-open')) closeWin(el, true);
        el.dataset.card = src;
        var img = $('#cod-img');
        img.src = src; img.alt = c[1];
        $('#cod-name').textContent = c[1];
        $('#cod-msg').textContent = c[2];
        var go = $('#cod-go');
        go.dataset.open = c[3]; go.textContent = c[4];
        open('card', { from: from });
    }
    $('#logo-btn').addEventListener('click', function () { drawCard(this, false); });
    $('#widget-draw').addEventListener('click', function () { drawCard(this, false); });
    $('#cod-again').addEventListener('click', function () { drawCard(this, true); });

    /* ---------------- keyboard ---------------- */
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (!menu.hidden) { closeMenu(); return; }
        var active = $('.win.is-active');
        if (active && !(isMobile() && idOf(active) === 'about')) closeWin(active);
    });

    /* ---------------- shut down ---------------- */
    $('#shutdown-btn').addEventListener('click', function () {
        closeMenu();
        play('close');
        $('#shutdown').hidden = false;
        $('#restart').focus();
    });
    $('#restart').addEventListener('click', function () {
        store.set('sos-booted', '', true);
        location.reload();
    });

    /* ---------------- contact (mailto) ---------------- */
    $('#mail-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var name = $('#mail-name').value.trim();
        var subject = $('#mail-subject').value.trim() || 'Hello';
        var body = $('#mail-msg').value.trim() + (name ? '\n\n— ' + name : '');
        window.location.href = 'mailto:sherishaikh2611@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        play('open');
    });

    /* ---------------- clock (Mumbai time) ---------------- */
    var clock = $('#clock');
    function tick() {
        try {
            var d = new Date(), tz = 'Asia/Kolkata';
            var day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(d).replace(',', '');
            var time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(d);
            clock.textContent = day + '  ' + time;
        } catch (e) { clock.textContent = 'Mumbai'; }
    }
    tick(); setInterval(tick, 30000);

    /* ---------------- moon phase (computed, no network) ---------------- */
    (function () {
        var synodic = 29.530588853;
        var ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
        var p = (((Date.now() / 86400000 - ref) / synodic) % 1 + 1) % 1;
        var r = 6.5, cx = 8, cy = 8, k = Math.cos(2 * Math.PI * p), waxing = p < 0.5;
        var rx = Math.abs(k) * r;
        var d = 'M' + cx + ' ' + (cy - r) + ' A' + r + ' ' + r + ' 0 0 ' + (waxing ? 1 : 0) + ' ' + cx + ' ' + (cy + r) +
            ' A' + rx.toFixed(2) + ' ' + r + ' 0 0 ' + (waxing ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0)) + ' ' + cx + ' ' + (cy - r) + 'Z';
        var name = p < 0.03 || p > 0.97 ? 'New moon' : p < 0.22 ? 'Waxing crescent' : p < 0.28 ? 'First quarter' :
            p < 0.47 ? 'Waxing gibbous' : p < 0.53 ? 'Full moon' : p < 0.72 ? 'Waning gibbous' : p < 0.78 ? 'Last quarter' : 'Waning crescent';
        var lit = $('#moon-lit'), moon = $('#moon');
        if (lit) lit.setAttribute('d', d);
        if (moon) { moon.setAttribute('aria-label', name); moon.title = name; }
    })();

    /* ---------------- layout switch ---------------- */
    function onLayoutChange() {
        if (isMobile()) {
            var vis = visibleWins().sort(function (a, b) { return (+b.style.zIndex || 0) - (+a.style.zIndex || 0); });
            openWins().forEach(function (w) { if (w !== vis[0]) closeWin(w, true); });
            if (!vis[0]) open('about', { silent: true });
        } else {
            openWins().forEach(placeWin);
        }
        syncDock();
    }
    if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', onLayoutChange);
    else if (mobileMQ.addListener) mobileMQ.addListener(onLayoutChange);

    /* ---------------- first-visit tip ---------------- */
    function showTip(delay) {
        if (store.get('sos-tip') === '1') return;
        var n = $('#notif');
        if (!n) return;
        var gone = false;
        function hide() {
            if (gone) return; gone = true;
            store.set('sos-tip', '1');
            n.classList.add('is-leaving');
            setTimeout(function () { n.hidden = true; }, 400);
        }
        $('#notif-close').addEventListener('click', hide);
        setTimeout(function () {
            n.hidden = false;
            play('tap');
            setTimeout(hide, 7000);
        }, delay);
    }

    /* ---------------- start ---------------- */
    open('about', { silent: true });

    var boot = $('#boot');
    var done = false;
    function finishBoot() {
        if (done) return;
        done = true;
        store.set('sos-booted', '1', true);
        boot.classList.add('is-done');
        play('boot');
        setTimeout(function () { boot.remove(); }, 500);
        showTip(1400);
        document.removeEventListener('keydown', finishBoot);
    }
    if (store.get('sos-booted', true) === '1') {
        boot.remove();
        showTip(900);
    } else {
        var bar = $('#boot-bar');
        var steps = reduceMotion ? [100] : [18, 42, 66, 88, 100];
        steps.forEach(function (v, i) { setTimeout(function () { bar.style.width = v + '%'; }, 250 + i * 280); });
        setTimeout(finishBoot, 250 + steps.length * 280 + 250);
        boot.addEventListener('click', finishBoot);
        document.addEventListener('keydown', finishBoot);
    }
})();
