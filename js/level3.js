'use strict';

function setupShelf({ game, config, area, deadline, award, advance, end }) {
    let selected, lastCheckedRow;

    function createShelf(nextName) {
        selected = 0;
        lastCheckedRow = null;
        game.field = area;
        let ranks = shuffle([1, 2, 3, 4, 5].slice(0, config.set));
        if (config.set === 3) ranks = shuffle([1, 3, 5]);
        let asc = game.round % 2 === 0;
        let lo = ranks.indexOf(Math.min(...ranks)),
            hi = ranks.indexOf(Math.max(...ranks));
        if (asc ? lo < hi : lo > hi) [ranks[lo], ranks[hi]] = [ranks[hi], ranks[lo]];
        game.objects = ranks.map((r, i) => ({
            ...make(i, nextName(), 3),
            min: Math.min(3, r),
            max: Math.max(3, r),
            rank: r
        }));
        $('#task').textContent =
            game.round % 2 === 0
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
        game.objects.forEach((d, i) => {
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
        if (game.busy) return;
        window.playSound?.('swap');
        let before = new Map(
            [...area.querySelectorAll('.slot .toy:not(.ghost)')].map((e) => [
                e.dataset.id,
                e.getBoundingClientRect()
            ])
        );
        [game.objects[j], game.objects[selected]] = [game.objects[selected], game.objects[j]];
        selected = j;
        renderShelf();
        game.busy = true;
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
            game.busy = false;
        });
    }

    function resize(delta) {
        if (!game.active || game.busy) return;
        let d = game.objects[selected],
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
        if (!game.active || game.busy) return;
        if (performance.now() >= deadline) return end('timeout');

        const sizes = game.objects.map((doll) => doll.s);
        const row = sizes.join(',');
        if (row === lastCheckedRow) {
            $('#feedback').textContent = 'Ряд не изменился. Баллы без изменений.';
            return;
        }
        lastCheckedRow = row;

        const ascending = game.round % 2 === 0;
        const valid = sizes.slice(1).every((size, index) => {
            const previous = sizes[index];
            return ascending ? previous < size : previous > size;
        });

        award(valid, null, sizes.length);
        if (valid) advance();
    }

    function onKey(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            check();
        }
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            let j = selected + (e.key === 'ArrowLeft' ? -1 : 1);
            if (j >= 0 && j < game.objects.length) {
                swapShelf(j);
            }
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            resize(e.key === 'ArrowUp' ? 1 : -1);
        }
    }

    return {
        create: createShelf,
        renderShelf,
        check,
        onKey,
        progress: () => ''
    };
}
