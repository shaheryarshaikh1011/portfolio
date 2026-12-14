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
        if (id === 'career' && !wasVisible) startReading();
        if (id === 'impact') requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-animated'); }); });
        if (!wasVisible && !opts.silent && (reduceMotion || !el.dataset.card)) play('open');
        var body = $('.win-body', el);
        if (body && !wasVisible) body.scrollTop = 0;
        if (!opts.silent) { var first = $('.tl-close', el); if (first) first.focus({ preventScroll: true }); }
        syncDock();
    }

    /* ---------------- career reading (in Work) ---------------- */
    var rcards = $$('.rcard'), meanings = $$('.meanings li'), readTimers = [];
    function setCard(i, on) {
        rcards[i].classList.toggle('is-flipped', on);
        rcards[i].setAttribute('aria-pressed', on ? 'true' : 'false');
        meanings[i].classList.toggle('is-shown', on);
    }
    function startReading() {
        readTimers.forEach(clearTimeout); readTimers = [];
        rcards.forEach(function (c, i) { setCard(i, false); });
        var base = reduceMotion ? 100 : 2000;
        rcards.forEach(function (c, i) {
            readTimers.push(setTimeout(function () { setCard(i, true); play('tap'); }, base + i * 700));
        });
    }
    rcards.forEach(function (c, i) {
        c.addEventListener('click', function () { setCard(i, !c.classList.contains('is-flipped')); play('tap'); });
    });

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
        /* the card is sized from the window it becomes, so the hand-off feels like one object */
        var visTop = Math.max(r.top, 0), visBottom = Math.min(r.bottom, vh), visH = Math.max(visBottom - visTop, 200);
        var ch = Math.round(Math.max(Math.min(visH * 0.92, vh * 0.72, 560), Math.min(300, vh * 0.6))), cw = Math.round(ch * 0.582);
        var cx = Math.min(Math.max(r.left + r.width / 2, cw / 2 + 12), vw - cw / 2 - 12);
        var cy = Math.min(Math.max(visTop + visH / 2, ch / 2 + 12), vh - ch / 2 - 12);
        var grow = Math.max(visH / ch, 1);
        var startX = Math.min(cw / r.width, 1);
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
            var origin = (cx - r.left) + 'px ' + (cy - r.top) + 'px';
            el.animate([
                { transform: 'perspective(2000px) rotateY(-90deg) scaleX(' + startX + ')', transformOrigin: origin, opacity: .85 },
                { transform: 'perspective(2000px) rotateY(-30deg) scaleX(' + (startX + (1 - startX) * 0.55) + ')', transformOrigin: origin, opacity: 1, offset: 0.45 },
                { transform: 'perspective(2000px) rotateY(0deg) scaleX(1)', transformOrigin: origin, opacity: 1 }
            ], { duration: 700, easing: 'cubic-bezier(.25, .8, .25, 1)' });
        }
        card.animate([
            { transform: 'translate(' + (ox - cx) + 'px,' + (oy - cy) + 'px) scale(.16) rotate(-10deg)', opacity: 0 },
            { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 }
        ], { duration: 560, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' }).finished.then(function () {
            setTimeout(function () {
                card.animate([
                    { transform: 'perspective(1600px) rotateY(0deg) scaleY(1)' },
                    { transform: 'perspective(1600px) rotateY(90deg) scaleY(' + grow.toFixed(3) + ')' }
                ], { duration: 420, easing: 'cubic-bezier(.55, 0, .8, .2)', fill: 'forwards' }).finished.then(finish, finish);
            }, 420);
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
    var DECK = [["fool", "The Fool", "Start before you feel ready — ship the first version."], ["magician", "The Magician", "You already have the tools. Use them with intent."], ["high-priestess", "The High Priestess", "Trust your instinct — then read the logs before you guess."], ["empress", "The Empress", "Nurture what you have built; growth needs care, not force."], ["emperor", "The Emperor", "Put structure in place. Good boundaries keep systems — and days — stable."], ["hierophant", "The Hierophant", "Learn the conventions before you break them."], ["lovers", "The Lovers", "Choose with your values. The right partnership is a decision, not luck."], ["chariot", "The Chariot", "Pick a direction and hold it — momentum beats perfection."], ["strength", "Strength", "Gentle persistence moves more than force."], ["hermit", "The Hermit", "Step away and think. The answer is quieter than the noise."], ["wheel-of-fortune", "Wheel of Fortune", "Cycles turn. Prepare now for the change you can feel coming."], ["justice", "Justice", "Be fair, be precise — every action has a consequence."], ["hanged-man", "The Hanged Man", "Pause and look from a new angle; the stuck part might be the view."], ["death", "Death", "Let the old version go. Something better needs the space."], ["temperance", "Temperance", "Balance and blend — moderation beats extremes."], ["devil", "The Devil", "Notice what is holding you back. The chain is looser than it looks."], ["tower", "The Tower", "When things break, rebuild on stronger foundations."], ["star", "The Star", "Keep faith in the long game — hope works best paired with effort."], ["moon", "The Moon", "Not everything is clear yet. Move carefully and verify."], ["sun", "The Sun", "Celebrate the win and share the light."], ["judgement", "Judgement", "Reflect honestly, then answer the call to the next level."], ["world", "The World", "Close the loop — finish, ship, and enjoy the completion."], ["ace-of-wands", "Ace of Wands", "A new idea is sparking — prototype it today."], ["two-of-wands", "Two of Wands", "Plan the bigger map; the world is wider than your current repo."], ["three-of-wands", "Three of Wands", "Your ships are coming in. Keep watching the horizon."], ["four-of-wands", "Four of Wands", "Celebrate the milestone — a stable foundation deserves a party."], ["five-of-wands", "Five of Wands", "Healthy competition sharpens you. Debate the idea, not the person."], ["six-of-wands", "Six of Wands", "Accept the recognition gracefully. You earned this one."], ["seven-of-wands", "Seven of Wands", "Stand your ground on what you know is right."], ["eight-of-wands", "Eight of Wands", "Things move fast now — reply, decide, launch."], ["nine-of-wands", "Nine of Wands", "Tired but close. One more push, and guard your energy."], ["ten-of-wands", "Ten of Wands", "You are carrying too much. Delegate something today."], ["page-of-wands", "Page of Wands", "Say yes to the curious idea and explore it like a beginner."], ["knight-of-wands", "Knight of Wands", "Charge ahead — but check the map once in a while."], ["queen-of-wands", "Queen of Wands", "Lead with confidence and warmth; people follow energy."], ["king-of-wands", "King of Wands", "Set the vision and let others build it with you."], ["ace-of-cups", "Ace of Cups", "Open up to new connections — something good is pouring in."], ["two-of-cups", "Two of Cups", "A partnership is forming. Meet it halfway."], ["three-of-cups", "Three of Cups", "Celebrate with your people; wins are better shared."], ["four-of-cups", "Four of Cups", "Look up from the screen — an offer may be right in front of you."], ["five-of-cups", "Five of Cups", "Mourn the spilled cups, then turn to the two still standing."], ["six-of-cups", "Six of Cups", "Revisit an old project or friend; the past has a gift for you."], ["seven-of-cups", "Seven of Cups", "Too many options? Pick one dream and make it real."], ["eight-of-cups", "Eight of Cups", "It is okay to walk away from what no longer fulfils you."], ["nine-of-cups", "Nine of Cups", "Your wish is closer than you think. Enjoy the satisfaction."], ["ten-of-cups", "Ten of Cups", "Invest in the people at home — that is the real success."], ["page-of-cups", "Page of Cups", "Let your creativity surprise you; play is research."], ["knight-of-cups", "Knight of Cups", "Follow the idea you are romantic about — with a plan."], ["queen-of-cups", "Queen of Cups", "Lead with empathy. Listening is a skill."], ["king-of-cups", "King of Cups", "Stay calm under pressure: steady feelings, steady decisions."], ["ace-of-swords", "Ace of Swords", "Cut through the confusion — clarity is one honest question away."], ["two-of-swords", "Two of Swords", "Stuck between two choices? Take off the blindfold and gather facts."], ["three-of-swords", "Three of Swords", "Hard feedback hurts, then heals. Learn and keep going."], ["four-of-swords", "Four of Swords", "Rest. Recovery is part of the work."], ["five-of-swords", "Five of Swords", "Do not win the argument and lose the team."], ["six-of-swords", "Six of Swords", "Move on to calmer waters; a transition is still progress."], ["seven-of-swords", "Seven of Swords", "Work smart, but stay honest about the shortcuts."], ["eight-of-swords", "Eight of Swords", "The limits are mostly in your head. Step out."], ["nine-of-swords", "Nine of Swords", "The 3 a.m. worry is bigger than the bug. Sleep on it."], ["ten-of-swords", "Ten of Swords", "Rock bottom means the only way is up. Begin again."], ["page-of-swords", "Page of Swords", "Stay curious — ask the question everyone is avoiding."], ["knight-of-swords", "Knight of Swords", "Act fast on the idea, just do not skip the tests."], ["queen-of-swords", "Queen of Swords", "Speak the clear truth, kindly."], ["king-of-swords", "King of Swords", "Decide with logic and fairness, then own the call."], ["ace-of-pentacles", "Ace of Pentacles", "A new opportunity with real value — take the offer seriously."], ["two-of-pentacles", "Two of Pentacles", "Juggle priorities with a smile; balance is a skill."], ["three-of-pentacles", "Three of Pentacles", "Great things are built with a team. Share the blueprint."], ["four-of-pentacles", "Four of Pentacles", "Save, but do not grip so tight that nothing can grow."], ["five-of-pentacles", "Five of Pentacles", "Hard times pass, and help is closer than it looks. Ask."], ["six-of-pentacles", "Six of Pentacles", "Give and receive fairly; generosity comes back around."], ["seven-of-pentacles", "Seven of Pentacles", "Be patient with slow growth. Check the harvest — do not uproot it."], ["eight-of-pentacles", "Eight of Pentacles", "Practise the craft daily. Mastery is repetition."], ["nine-of-pentacles", "Nine of Pentacles", "Enjoy the independence you have earned."], ["ten-of-pentacles", "Ten of Pentacles", "Build for the long term — legacy beats quick wins."], ["page-of-pentacles", "Page of Pentacles", "Be a student again; a new skill is worth the effort."], ["knight-of-pentacles", "Knight of Pentacles", "Slow and steady delivers. Keep showing up."], ["queen-of-pentacles", "Queen of Pentacles", "Take care of the practical things — and the people."], ["king-of-pentacles", "King of Pentacles", "Steward your resources wisely so success can last."]];
    var lastCard = -1;
    function drawCard(from) {
        var idx;
        do { idx = Math.floor(Math.random() * DECK.length); } while (idx === lastCard && DECK.length > 1);
        lastCard = idx;
        var c = DECK[idx], el = win('card'), src = 'assets/img/cards/' + c[0] + '.webp';
        if (el.classList.contains('is-open')) closeWin(el, true);
        el.dataset.card = src;
        var img = $('#cod-img');
        img.src = src; img.alt = c[1];
        $('#cod-name').textContent = c[1];
        $('#cod-msg').textContent = c[2];
        open('card', { from: from });
    }
    $('#logo-btn').addEventListener('click', function () { drawCard(this); });
    $('#widget-draw').addEventListener('click', function () { drawCard(this); });
    $('#cod-again').addEventListener('click', function () { drawCard(this); });

    /* share the drawn card as a 1080x1920 story image */
    function wrapText(ctx, text, x, y, maxW, lh) {
        var words = text.split(' '), line = '', lines = [];
        words.forEach(function (w) {
            var t = line ? line + ' ' + w : w;
            if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
        });
        lines.push(line);
        lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lh); });
        return lines.length;
    }
    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function cardImage() {
        var img = $('#cod-img'), name = $('#cod-name').textContent, msg = $('#cod-msg').textContent;
        var W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d');
        var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2e1065'); g.addColorStop(1, '#0b0a1a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        for (var i = 0; i < 70; i++) { var sx = (i * 397) % W, sy = (i * 733) % H, r = (i % 3) + 1; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#c4b5fd'; ctx.font = '700 34px Inter, system-ui, sans-serif';
        ctx.fillText('MY CARD FOR TODAY', W / 2, 200);
        var ch = 900, cw = Math.round(ch * img.naturalWidth / img.naturalHeight), cx = (W - cw) / 2, cy = 270;
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20;
        roundRect(ctx, cx, cy, cw, ch, 24); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
        ctx.save(); roundRect(ctx, cx, cy, cw, ch, 24); ctx.clip(); ctx.drawImage(img, cx, cy, cw, ch); ctx.restore();
        ctx.fillStyle = '#fff'; ctx.font = '800 76px Inter, system-ui, sans-serif';
        ctx.fillText(name, W / 2, cy + ch + 140);
        ctx.fillStyle = '#e9e3ff'; ctx.font = '500 44px Inter, system-ui, sans-serif';
        wrapText(ctx, msg, W / 2, cy + ch + 230, 860, 62);
        ctx.fillStyle = '#a78bfa'; ctx.font = '600 34px Inter, system-ui, sans-serif';
        ctx.fillText('Draw yours at portfolio1011.vercel.app', W / 2, H - 110);
        return new Promise(function (res) { cv.toBlob(res, 'image/png'); });
    }
    $('#cod-share').addEventListener('click', function () {
        var btn = this, name = $('#cod-name').textContent, slug = name.toLowerCase().replace(/^the /, '').replace(/\s+/g, '-');
        btn.disabled = true;
        (document.fonts ? document.fonts.ready : Promise.resolve()).then(cardImage).then(function (blob) {
            var file = new File([blob], 'my-tarot-card-' + slug + '.png', { type: 'image/png' });
            var data = { files: [file], title: name, text: 'I drew ' + name + ' at portfolio1011.vercel.app' };
            if (navigator.canShare && navigator.canShare(data)) return navigator.share(data).catch(function () {});
            var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        }).finally(function () { btn.disabled = false; });
    });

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
