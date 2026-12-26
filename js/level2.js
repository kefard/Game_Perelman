'use strict';
function setupSilhouettes({ game, config, area, spawn, collectGold, award, advance }) {
    let targets;

    function createSilhouettes(nextName) {
        area.className = 'assembly silhouettes';
        game.field = document.createElement('div');
        game.field.className = 'field';
        let board = document.createElement('div');
        board.className = 'panel ghost-board';
        area.append(game.field, board);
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

    function bindCatch(d) {
        const e = d.e;
        if (d.gold) {
            e.ondblclick = () => collectGold(d);
            return;
        }
        e.ondblclick = () => {
            if (!game.active || game.busy || d.caught) return;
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
                game.busy = true;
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
                    if (!game.active) return;
                    t.slot.replaceChildren(toy(d, Number(t.w), false));
                    t.slot.classList.add('filled');
                    game.busy = false;
                    if (targets.every((x) => x.caught)) advance();
                });
            } else award(false, e);
        };
    }

    return {
        create: createSilhouettes,
        bind: bindCatch,
        progress: () => `${targets.filter((d) => d.caught).length}/${targets.length}`
    };
}
