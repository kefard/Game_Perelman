'use strict';

function setupFamily({ game, config, area, spawn, collectGold, award, advance }) {
    let drop, bonusDrop, targets, stack;

    function createFamily(nextName) {
        stack = [];
        const col = rand(6);
        game.field = document.createElement('div');
        game.field.className = 'field';
        drop = document.createElement('div');
        drop.className = 'panel drop';
        drop.textContent = 'Домик для сборки';
        let side = document.createElement('div');
        side.className = 'assembly-side';
        bonusDrop = document.createElement('div');
        bonusDrop.className = 'bonus-drop';
        bonusDrop.textContent = '★ Сюда золотую матрёшку';
        side.append(drop, bonusDrop);
        area.append(game.field, side);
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

    function bindDrag(d) {
        const e = d.e;
        e.draggable = false;
        e.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0 || !game.active || game.busy || d.caught || d.drag) return;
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
                if (!game.active || d.caught) {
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
                game.field.append(e);
                Object.assign(e.style, {
                    position: 'absolute',
                    left: d.x + 'px',
                    top: d.y + 'px',
                    zIndex: '',
                    cursor: ''
                });
                if (cancel || game.busy) return;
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
        if (!game.active || game.busy || d.caught) return;
        if (d !== targets[stack.length]) {
            award(false, d.e);
            return;
        }
        game.busy = true;
        d.caught = true;
        d.e.remove();
        let previous = stack.at(-1);
        stack.push(d);
        award(true);
        nest(d, previous).then(() => {
            if (!game.active) return;
            game.busy = false;
            if (stack.length === config.set) advance();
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
        if (game.active) window.playSound?.('nest');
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

    return {
        create: createFamily,
        bind: bindDrag,
        progress: () => `${stack.length}/${config.set}`
    };
}
