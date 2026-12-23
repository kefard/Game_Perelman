'use strict';
const session = readSession();
if (!session) {
    location.replace('../index.html');
} else {
    run(session);
}
function run(session) {
    const config = cfg[session.difficulty];
    const level = session.level;
    const area = $('#area');
    const timeLimit = config.time[level - 1];
    const startedAt = performance.now();
    const deadline = startedAt + timeLimit * 1000;
    const goldAt = startedAt + 5000 + rand(5000);
    let round = 0,
        correct = 0,
        errors = 0,
        gold = 0,
        score = 0;
    let active = true,
        busy = false,
        freezeUsed = false,
        goldDone = false;
    let frozenUntil = 0,
        last = startedAt,
        lastSoundSecond = -1,
        raf;
    let field, drop, bonusDrop;
    let objects = [],
        targets = [],
        stack = [];
    let selected = 0,
        lastCheckedRow = null;

    $('#player').textContent = session.name;
    $('#level').textContent = level + '/3';
    $('#levelName').textContent = [
        'Матрёшкина семья',
        'Матрёшки-призраки',
        'Волшебная мастерская'
    ][level - 1];
    $('#freeze').hidden = level === 3;
    $('#check').hidden = level !== 3;
    $('#hint').textContent = [
        'Перетащи матрёшек от меньшей к большей по заданному условию. Золотую — в область со звездой.',
        'Двойной клик — поймай матрёшку, подходящую к силуэту.',
        'ЛКМ / ПКМ — увеличить / уменьшить. ← → — переставить. Enter — проверить ряд.'
    ][level - 1];

    function accuracy() {
        const attempts = correct + errors;
        return attempts ? correct / attempts : 0;
    }

    function showTime(seconds) {
        const t = Math.ceil(seconds);
        $('#time').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
        $('#time').style.color = t < 10 ? '#c94c45' : t < 30 ? '#a57920' : '';
    }

    function hud() {
        showTime(Math.max(0, deadline - performance.now()) / 1000);
        $('#score').textContent = session.score + score;
        $('#accuracy').textContent =
            correct + errors ? Math.round(accuracy() * 100) + '%' : '—';
        $('#round').textContent =
            `Раунд ${Math.min(round + 1, config.rounds)} из ${config.rounds}`;
        $('#progress').textContent =
            level === 1
                ? `${stack.length}/${config.set}`
                : level === 2
                  ? `${targets.filter((d) => d.caught).length}/${targets.length}`
                  : '';
    }

    function award(ok, element, units = 1) {
        const delta = (ok ? 10 * units : -5) * config.k;
        score += delta;
        if (ok) {
            correct++;
        } else {
            errors++;
            element?.classList.add('wrong');
            setTimeout(() => element?.classList.remove('wrong'), 320);
        }
        window.playSound?.(ok ? 'correct' : 'wrong');
        $('#feedback').textContent = ok
            ? 'Молодец! +' + delta
            : 'Попробуй ещё! −' + Math.abs(delta);
        hud();
    }

    function width(d) {
        return Math.min(
            35 + d.s * 9,
            Math.max(24, (field.clientHeight - 24) / 1.42),
            Math.max(24, field.clientWidth / 5)
        );
    }

    function spawn(d) {
        let e = toy(d, width(d));
        field.append(e);
        d.e = e;
        d.x = rand(Math.max(1, field.clientWidth - e.offsetWidth));
        d.y = rand(Math.max(1, field.clientHeight - e.offsetHeight));
        let a = Math.random() * Math.PI * 2;
        d.vx = Math.cos(a);
        d.vy = Math.sin(a);
        objects.push(d);
        e.style.left = d.x + 'px';
        e.style.top = d.y + 'px';
        e.addEventListener('pointerdown', () => {
            d.holdUntil = performance.now() + 550;
        });
        if (level === 1) {
            bindDrag(d);
            return;
        }
        if (d.gold) {
            e.ondblclick = () => collectGold(d);
            return;
        }
        e.ondblclick = () => {
            if (!active || busy || d.caught) return;
            let t = targets.find(
                (t) =>
                    !t.caught &&
                    t.s === d.s &&
                    t.c === d.c &&
                    (config.k === 1 || t.n === d.n)
            );
            if (t) {
                d.caught = true;
                t.caught = true;
                award(true, e);
                let dest = t.slot.getBoundingClientRect(),
                    src = e.getBoundingClientRect();
                busy = true;
                document.body.append(e);
                Object.assign(e.style, {
                    position: 'fixed',
                    left: src.left + 'px',
                    top: src.top + 'px',
                    zIndex: 8,
                    pointerEvents: 'none'
                });
                e.animate(
                    [
                        { transform: 'translate(0,0)' },
                        {
                            transform: `translate(${dest.left - src.left}px,${dest.top - src.top}px) scale(.65)`,
                            opacity: 0.2
                        }
                    ],
                    { duration: 420, fill: 'forwards' }
                ).finished.then(() => {
                    e.remove();
                    if (!active) return;
                    t.slot.replaceChildren(toy(d, Number(t.w), false));
                    t.slot.classList.add('filled');
                    busy = false;
                    if (targets.every((x) => x.caught)) advance();
                });
            } else award(false, e);
        };
    }

    function collectGold(d) {
        if (!active || d.caught || performance.now() >= d.expires) return;
        d.caught = true;
        d.e.remove();
        gold++;
        window.playSound?.('gold');
        score += 20 * config.k;
        $('#feedback').textContent = 'Золотая! +' + 20 * config.k;
        hud();
    }

    function bindDrag(d) {
        const e = d.e;
        e.draggable = false;
        e.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0 || !active || busy || d.caught || d.drag) return;
            ev.preventDefault();
            const r = e.getBoundingClientRect(),
                ox = ev.clientX - r.left,
                oy = ev.clientY - r.top,
                id = ev.pointerId;
            d.drag = true;
            window.playSound?.('grab');
            document.body.append(e);
            Object.assign(e.style, {
                position: 'fixed',
                left: r.left + 'px',
                top: r.top + 'px',
                zIndex: '100',
                cursor: 'grabbing'
            });
            e.setPointerCapture(id);
            const move = (v) => {
                if (v.pointerId !== id) return;
                e.style.left = v.clientX - ox + 'px';
                e.style.top = v.clientY - oy + 'px';
            };
            const finish = (v, cancel = false) => {
                if (v.pointerId !== id) return;
                e.removeEventListener('pointermove', move);
                e.removeEventListener('pointerup', up);
                e.removeEventListener('pointercancel', abort);
                if (e.hasPointerCapture(id)) e.releasePointerCapture(id);
                d.drag = false;
                if (!active || d.caught) {
                    e.remove();
                    return;
                }
                const inside = (el) => {
                    const r = el.getBoundingClientRect();
                    return (
                        v.clientX >= r.left &&
                        v.clientX <= r.right &&
                        v.clientY >= r.top &&
                        v.clientY <= r.bottom
                    );
                };
                field.append(e);
                Object.assign(e.style, {
                    position: 'absolute',
                    left: d.x + 'px',
                    top: d.y + 'px',
                    zIndex: '',
                    cursor: ''
                });
                if (cancel || busy) return;
                if (d.gold) {
                    if (inside(bonusDrop)) collectGold(d);
                    return;
                }
                if (inside(drop)) acceptDoll(d);
            };
            const up = (v) => finish(v),
                abort = (v) => finish(v, true);
            e.addEventListener('pointermove', move);
            e.addEventListener('pointerup', up);
            e.addEventListener('pointercancel', abort);
        });
    }

    function acceptDoll(d) {
        if (!active || busy || d.caught) return;
        if (d !== targets[stack.length]) {
            award(false, d.e);
            return;
        }
        busy = true;
        d.caught = true;
        d.e.remove();
        let previous = stack.at(-1);
        stack.push(d);
        award(true);
        nest(d, previous).then(() => {
            if (!active) return;
            busy = false;
            if (stack.length === config.set) advance();
        });
    }
  
    function newRound() {
        objects.forEach((d) => {
            if (d.drag) {
                d.caught = true;
                d.e.remove();
            }
        });
        busy = false;
        objects = [];
        targets = [];
        stack = [];
        lastCheckedRow = null;
        selected = 0;
        area.replaceChildren();
        area.className = level === 1 ? 'assembly' : 'field';
        const namePool = shuffle(names.map((_, i) => i));
        const nextName = () => namePool.pop();
        if (level === 1) createFamily(nextName);
        else if (level === 2) createSilhouettes(nextName);
        else createShelf(nextName);
        hud();
    }

    function createFamily(nextName) {
        const col = rand(6);
        field = document.createElement('div');
        field.className = 'field';
        drop = document.createElement('div');
        drop.className = 'panel drop';
        drop.textContent = 'Домик для сборки';
        let side = document.createElement('div');
        side.className = 'assembly-side';
        bonusDrop = document.createElement('div');
        bonusDrop.className = 'bonus-drop';
        bonusDrop.textContent = '★ Сюда золотую матрёшку';
        side.append(drop, bonusDrop);
        area.append(field, side);
        let sizes = shuffle([1, 2, 3, 4, 5])
            .slice(0, config.set)
            .sort((a, b) => a - b);
        targets = sizes.map((z) => make(col, nextName(), z));
        let others = Array.from({ length: config.count - config.set }, () =>
            make((col + 1 + rand(5)) % 6, nextName())
        );
        $('#task').textContent =
            `Собери комплект: цвет — ${colors[col]}. От меньшей к большей!`;
        shuffle([...targets, ...others]).forEach(spawn);
    }
    function createSilhouettes(nextName) {
        area.className = 'assembly silhouettes';
        field = document.createElement('div');
        field.className = 'field';
        let board = document.createElement('div');
        board.className = 'panel ghost-board';
        area.append(field, board);
        let heading = document.createElement('b');
        heading.textContent = 'Заполни силуэты';
        board.append(heading);
        let sizes = shuffle([1, 2, 3, 4, 5]).slice(0, config.set);
        let distinctColors = shuffle([0, 1, 2, 3, 4, 5]);
        targets = sizes.map((z, i) => make(distinctColors[i], nextName(), z));
        let matches = (d) =>
            targets.some(
                (t) => t.c === d.c && t.s === d.s && (config.k === 1 || t.n === d.n)
            );
        let others = [];
        while (others.length < config.count - config.set) {
            let d = make();
            if (!matches(d)) {
                d.n = nextName();
                others.push(d);
            }
        }
        let slots = document.createElement('div');
        slots.className = 'ghost-slots';
        board.append(slots);
        targets.forEach((t) => {
            let slot = document.createElement('div');
            slot.className = 'ghost-slot';
            let w = Math.min(
                30 + t.s * 8,
                board.clientHeight / (config.set > 3 ? 5 : 4),
                board.clientWidth / 3
            );
            t.w = w;
            t.slot = slot;
            let g = toy(t, w, false);
            g.classList.add('target-ghost');
            slot.append(g);
            let label = document.createElement('small');
            label.textContent = colors[t.c] + (config.k > 1 ? ' · ' + names[t.n] : '');
            let wrap = document.createElement('div');
            wrap.className = 'ghost-wrap';
            wrap.append(slot, label);
            slots.append(wrap);
        });
        $('#task').textContent = 'Поймай матрёшек для цветных силуэтов!';
        shuffle([...targets.map((t) => ({ ...t, id: make().id })), ...others]).forEach(
            spawn
        );
    }
    function createShelf(nextName) {
        field = area;
        let ranks = shuffle([1, 2, 3, 4, 5].slice(0, config.set));
        if (config.set === 3) ranks = shuffle([1, 3, 5]);
        let asc = round % 2 === 0;
        let lo = ranks.indexOf(Math.min(...ranks)),
            hi = ranks.indexOf(Math.max(...ranks));
        if (asc ? lo < hi : lo > hi) [ranks[lo], ranks[hi]] = [ranks[hi], ranks[lo]];
        objects = ranks.map((r, i) => ({
            ...make(i, nextName(), 3),
            min: Math.min(3, r),
            max: Math.max(3, r),
            rank: r
        }));
        $('#task').textContent =
            round % 2 === 0
                ? 'Выставь размеры по возрастанию'
                : 'Выставь размеры по убыванию';
        renderShelf();
    }

    function renderShelf() {
        area.replaceChildren();
        let shelf = document.createElement('div');
        shelf.className = 'shelf';
        area.append(shelf);
        let unit = Math.min(
            16,
            area.clientWidth / (config.set * 7),
            area.clientHeight / 15
        );
        objects.forEach((d, i) => {
            let slot = document.createElement('div');
            slot.className = 'slot';
            let w = (z) => unit * (2 + z * 0.65);
            let e = toy(d, w(d.s));
            e.classList.toggle('selected', selected === i);
            e.onclick = () => {
                selected = i;
                resize(1);
            };
            e.oncontextmenu = (ev) => {
                ev.preventDefault();
                selected = i;
                resize(-1);
            };
            let limit = document.createElement('small');
            limit.className = 'size-limit';
            limit.textContent = `Размер ${d.s} · ${d.min}–${d.max}`;
            slot.append(e, limit);
            shelf.append(slot);
        });
    }

    function swapShelf(j) {
        if (busy) return;
        window.playSound?.('swap');
        let before = new Map(
            [...area.querySelectorAll('.slot .toy:not(.ghost)')].map((e) => [
                e.dataset.id,
                e.getBoundingClientRect()
            ])
        );
        [objects[j], objects[selected]] = [objects[selected], objects[j]];
        selected = j;
        renderShelf();
        busy = true;
        let animations = [];
        for (let e of area.querySelectorAll('.slot .toy:not(.ghost)')) {
            let old = before.get(e.dataset.id),
                r = e.getBoundingClientRect();
            if (!old || old.left === r.left) continue;
            let dx = old.left - r.left;
            animations.push(
                e.animate(
                    [
                        { transform: `translate(${dx}px,0)` },
                        {
                            transform: `translate(${dx * 0.5}px,${e.classList.contains('selected') ? -48 : -14}px) rotate(${dx > 0 ? -7 : 7}deg)`,
                            offset: 0.5
                        },
                        { transform: 'translate(0,0)' }
                    ],
                    { duration: 440, easing: 'ease-in-out' }
                ).finished
            );
        }
        Promise.allSettled(animations).then(() => {
            busy = false;
        });
    }

    async function nest(d, previous) {
        const max = Math.min(125, drop.clientWidth * 0.48, drop.clientHeight * 0.29),
            w = (z) => max * (0.34 + z * 0.132);
        const stage = document.createElement('div');
        stage.className = 'nest-stage nest-v13';
        Object.assign(drop.style, {
            position: 'relative'
        });
        Object.assign(stage.style, {
            position: 'absolute',
            inset: '0',
            width: '100%',
            height: '100%',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
        });
        const outer = toy(d, w(d.s), false);
        outer.classList.add('nest-outer');
        Object.assign(outer.style, {
            position: 'relative',
            left: 'auto',
            top: 'auto',
            right: 'auto',
            bottom: 'auto',
            margin: '0',
            transform: 'none'
        });
        stage.append(outer);
        drop.replaceChildren(stage);
        if (!previous) {
            await outer.animate(
                [
                    { transform: 'translateY(-25px)', opacity: 0 },
                    { transform: 'none', opacity: 1 }
                ],
                { duration: 180 }
            ).finished;
            return;
        }
        const h = w(d.s),
            ih = w(previous.s) * 1.42,
            body = outer.querySelector('.body'),
            head = outer.querySelector('.head');
        const rect = body.getBoundingClientRect(),
            sr = stage.getBoundingClientRect();
        const x = rect.left - sr.left + rect.width / 2,
            y = rect.top - sr.top + rect.height * 0.1;
        stage.style.setProperty('--shell-w', rect.width + 'px');
        stage.style.setProperty('--mouth-h', rect.height * 0.23 + 'px');
        const mouth = document.createElement('div');
        mouth.className = 'nest-mouth';
        mouth.style.left = x + 'px';
        mouth.style.top = y + 'px';
        mouth.style.setProperty('--c', palette[d.c]);
        const lip = document.createElement('div');
        lip.className = 'nest-lip';
        lip.style.left = x + 'px';
        lip.style.top = y + 'px';
        lip.style.setProperty('--c', palette[d.c]);
        const windowEl = document.createElement('div');
        windowEl.className = 'nest-window';
        windowEl.style.height = y + 'px';
        const inner = toy(previous, w(previous.s), false);
        inner.classList.add('nest-traveller');
        inner.style.left = x + 'px';
        inner.style.top = y - ih + 'px';
        windowEl.append(inner);
        stage.append(mouth, windowEl, lip);
        const side = -h * 0.72,
            open = `translate(${h * 0.65}px,${-h * 0.65}px) rotate(22deg)`;
        const anim = (el, frames, duration) =>
            el.animate(frames, { duration, fill: 'forwards', easing: 'ease-in-out' })
                .finished;
        inner.style.transform = `translate(${side}px,0)`;
        windowEl.style.visibility = 'hidden';
        await anim(head, [{ transform: 'none' }, { transform: open }], 240);
        outer.classList.add('nest-open');
        mouth.classList.add('visible');
        lip.classList.add('visible');
        windowEl.style.visibility = 'visible';
        await anim(
            inner,
            [
                { transform: `translate(${side}px,0)` },
                { transform: `translate(${side}px,${-h * 0.15}px)` },
                { transform: `translate(0,${-h * 0.15}px)` },
                { transform: 'translate(0,0)' }
            ],
            320
        );
        await anim(
            inner,
            [{ transform: 'translateY(0)' }, { transform: `translateY(${ih + 2}px)` }],
            650
        );
        if (active) window.playSound?.('nest');
        windowEl.remove();
        lip.remove();
        mouth.remove();
        outer.classList.remove('nest-open');
        await anim(head, [{ transform: open }, { transform: 'none' }], 240);
        await anim(
            outer,
            [
                { transform: 'none' },
                { transform: 'scale(1.025,.98)' },
                { transform: 'none' }
            ],
            120
        );
    }

    function resize(delta) {
        if (!active || busy) return;
        let d = objects[selected],
            n = d.s + delta;
        if (n < d.min || n > d.max) {
            $('#feedback').textContent =
                `${names[d.n]}: допустимый размер ${d.min}–${d.max}`;
            renderShelf();
            return;
        }
        d.s = n;
        window.playSound?.(delta > 0 ? 'up' : 'down');
        renderShelf();
    }
    function check() {
        if (level !== 3 || !active || busy) return;
        if (performance.now() >= deadline) return end('timeout');

        const sizes = objects.map((doll) => doll.s);
        const row = sizes.join(',');
        if (row === lastCheckedRow) {
            $('#feedback').textContent = 'Ряд не изменился. Баллы без изменений.';
            return;
        }
        lastCheckedRow = row;

        const ascending = round % 2 === 0;
        const valid = sizes.slice(1).every((size, index) => {
            const previous = sizes[index];
            return ascending ? previous < size : previous > size;
        });

        award(valid, null, sizes.length);
        if (valid) advance();
    }

    function advance() {
        if (!active) return;
        busy = true;
        round++;
        if (round === config.rounds) {
            end('complete');
            return;
        }
        setTimeout(() => {
            if (active) {
                newRound();
                window.playSound?.('round');
            }
        }, 350);
    }

    function freeze() {
        if (!active || level === 3 || freezeUsed) return;
        freezeUsed = true;
        window.playSound?.('freeze');
        frozenUntil = performance.now() + 3000;
        $('#freeze').disabled = true;
        field.classList.add('frozen');
    }

    function tick(now) {
        if (!active) return;
        if (now >= deadline) {
            end('timeout');
            return;
        }
        const seconds = Math.ceil((deadline - now) / 1000);
        if (seconds <= 5 && seconds !== lastSoundSecond) {
            lastSoundSecond = seconds;
            window.playSound?.('tick');
        }
        let dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (level !== 3) {
            if (!goldDone && now >= goldAt && !busy) {
                goldDone = true;
                let d = { ...make(), gold: true, expires: now + 5000 };
                spawn(d);
            }
            if (now >= frozenUntil) {
                field.classList.remove('frozen');
                for (let d of objects) {
                    if (d.caught) continue;
                    let e = d.e;
                    if (d.gold && now >= d.expires && !d.drag) {
                        d.caught = true;
                        e.remove();
                        continue;
                    }
                    if (d.drag || now < (d.holdUntil || 0)) continue;
                    let maxX = Math.max(0, field.clientWidth - e.offsetWidth),
                        maxY = Math.max(0, field.clientHeight - e.offsetHeight),
                        v = config.speed * (1 + round * 0.1);
                    d.x += d.vx * v * dt;
                    d.y += d.vy * v * dt;
                    if (d.x < 0 || d.x > maxX) {
                        d.vx *= -1;
                        d.x = Math.max(0, Math.min(maxX, d.x));
                    }
                    if (d.y < 0 || d.y > maxY) {
                        d.vy *= -1;
                        d.y = Math.max(0, Math.min(maxY, d.y));
                    }
                    e.style.left = d.x + 'px';
                    e.style.top = d.y + 'px';
                }
            }
        }
        hud();
        raf = requestAnimationFrame(tick);
    }
    function end(reason) {
        if (!active) return;
        active = false;
        objects.forEach((d) => {
            if (d.drag) d.e.remove();
        });
        cancelAnimationFrame(raf);
        const remaining =
            reason === 'timeout' ? 0 : Math.max(0, (deadline - performance.now()) / 1000);
        const acc = accuracy();
        const pass =
            reason === 'complete' &&
            round === config.rounds &&
            remaining > 0 &&
            acc >= 0.7 &&
            score > 0;
        const timeBonus = pass ? Math.floor(remaining * config.k) : 0;
        const levelScore = score + timeBonus;
        const total = {
            ...session,
            score: session.score + levelScore,
            correct: session.correct + correct,
            errors: session.errors + errors,
            gold: session.gold + gold,
            duration: session.duration + Math.ceil(timeLimit - remaining),
            completed: session.completed + (pass ? 1 : 0)
        };
        showTime(remaining);
        $('#score').textContent = total.score;
        $('#accuracy').textContent = Math.round(acc * 100) + '%';
        $('#message').textContent = pass ? 'Уровень пройден!' : 'Уровень не пройден';
        $('#detail').textContent =
            `Раунды: ${round}/${config.rounds}. Точность: ${Math.round(acc * 100)}%. Баллы: ${levelScore}.`;
        $('#retry').hidden = pass;
        $('#next').hidden = !pass;
        $('#next').textContent =
            level === 3 || session.demo ? 'Результат' : 'Следующий уровень';
        $('#retry').onclick = () =>
            go('game.html', { ...session, duration: total.duration });
        $('#next').onclick = () =>
            level === 3 || session.demo
                ? finish(total, 'completed')
                : go('game.html', { ...total, level: level + 1 });
        $('#quit').onclick = () =>
            finish(total, pass && level === 3 ? 'completed' : 'unfinished');
        window.playSound?.(pass ? 'win' : 'lose');
        $('#modal').showModal();
    }
    $('#freeze').onclick = freeze;
    $('#check').onclick = check;
    $('#end').onclick = () => end('manual');
    $('#exit').onclick = () => {
        if (confirm('Завершить игру?')) {
            end('manual');
            $('#quit').click();
        }
    };
    $('#modal').addEventListener('cancel', (e) => e.preventDefault());
    document.addEventListener('keydown', (e) => {
        if (!active) return;
        if (e.code === 'Space' && level !== 3) {
            e.preventDefault();
            freeze();
        }
        if (level === 3) {
            if (e.key === 'Enter') {
                e.preventDefault();
                check();
            }
            if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                let j = selected + (e.key === 'ArrowLeft' ? -1 : 1);
                if (j >= 0 && j < objects.length) {
                    swapShelf(j);
                }
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                resize(e.key === 'ArrowUp' ? 1 : -1);
            }
        }
    });
    window.addEventListener('resize', () => {
        if (level === 3 && active) renderShelf();
        else if (active)
            objects.forEach((d) => d.e.style.setProperty('--w', width(d) + 'px'));
    });
    newRound();
    raf = requestAnimationFrame(tick);
}
