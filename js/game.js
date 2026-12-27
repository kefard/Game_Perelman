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
    const game = {
        round: 0,
        active: true,
        busy: false,
        field: null,
        objects: []
    };
    let correct = 0,
        errors = 0,
        gold = 0,
        score = 0;
    let freezeUsed = false,
        goldDone = false;
    let frozenUntil = 0,
        last = startedAt,
        lastSoundSecond = -1,
        raf;

    const setup = [setupFamily, setupSilhouettes, setupShelf][level - 1];
    const current = setup({
        game, config, area, deadline, spawn, collectGold, award, advance, end
    });

    $('#player').textContent = session.name;
    $('#level').textContent = level + '/3';
    $('#levelName').textContent = ['Матрёшкина семья','Матрёшки-призраки','Волшебная мастерская'][level - 1];
    $('#freeze').hidden = level === 3;
    $('#check').hidden = level !== 3;
    $('#hint').textContent = [
        'Перетащи матрёшек от меньшей к большей по заданному условию. Золотую — в область со звездой.',
        'Двойной клик — поймай матрёшку, подходящую к силуэту.',
        'ЛКМ или ↑ / ПКМ или ↓ — увеличить / уменьшить. ← → — переставить. Enter — проверить ряд.'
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
            `Раунд ${Math.min(game.round + 1, config.rounds)} из ${config.rounds}`;
        $('#progress').textContent = current.progress();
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
            Math.max(24, (game.field.clientHeight - 24) / 1.42),
            Math.max(24, game.field.clientWidth / 5)
        );
    }

    function spawn(d) {
        let e = toy(d, width(d));
        game.field.append(e);
        d.e = e;
        d.x = rand(Math.max(1, game.field.clientWidth - e.offsetWidth));
        d.y = rand(Math.max(1, game.field.clientHeight - e.offsetHeight));
        let a = Math.random() * Math.PI * 2;
        d.vx = Math.cos(a);
        d.vy = Math.sin(a);
        game.objects.push(d);
        e.style.left = d.x + 'px';
        e.style.top = d.y + 'px';
        e.addEventListener('pointerdown', () => {
            d.holdUntil = performance.now() + 550;
        });
        current.bind(d);
    }

    function collectGold(d) {
        if (!game.active || d.caught || performance.now() >= d.expires) return;
        d.caught = true;
        d.e.remove();
        gold++;
        window.playSound?.('gold');
        score += 20 * config.k;
        $('#feedback').textContent = 'Золотая! +' + 20 * config.k;
        hud();
    }

    function newRound() {
        game.objects.forEach((d) => {
            if (d.drag) {
                d.caught = true;
                d.e.remove();
            }
        });
        game.busy = false;
        game.objects = [];
        area.replaceChildren();
        area.className = level === 1 ? 'assembly' : 'field';
        const namePool = shuffle(names.map((_, i) => i));
        const nextName = () => namePool.pop();
        current.create(nextName);
        hud();
    }

    function advance() {
        if (!game.active) return;
        game.busy = true;
        game.round++;
        if (game.round === config.rounds) {
            end('complete');
            return;
        }
        setTimeout(() => {
            if (game.active) {
                newRound();
                window.playSound?.('round');
            }
        }, 350);
    }

    function freeze() {
        if (!game.active || level === 3 || freezeUsed) return;
        freezeUsed = true;
        window.playSound?.('freeze');
        frozenUntil = performance.now() + 3000;
        $('#freeze').disabled = true;
        game.field.classList.add('frozen');
    }

    function tick(now) {
        if (!game.active) return;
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
            if (!goldDone && now >= goldAt && !game.busy) {
                goldDone = true;
                let d = { ...make(), gold: true, expires: now + 5000 };
                spawn(d);
            }
            if (now >= frozenUntil) {
                game.field.classList.remove('frozen');
                for (let d of game.objects) {
                    if (d.caught) continue;
                    let e = d.e;
                    if (d.gold && now >= d.expires && !d.drag) {
                        d.caught = true;
                        e.remove();
                        continue;
                    }
                    if (d.drag || now < (d.holdUntil || 0)) continue;
                    let maxX = Math.max(0, game.field.clientWidth - e.offsetWidth),
                        maxY = Math.max(0, game.field.clientHeight - e.offsetHeight),
                        v = config.speed * (1 + game.round * 0.1);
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
        if (!game.active) return;
        game.active = false;
        game.objects.forEach((d) => {
            if (d.drag) d.e.remove();
        });
        cancelAnimationFrame(raf);
        const remaining =
            reason === 'timeout' ? 0 : Math.max(0, (deadline - performance.now()) / 1000);
        const acc = accuracy();
        const pass =
            reason === 'complete' &&
            game.round === config.rounds &&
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
            `Раунды: ${game.round}/${config.rounds}. Точность: ${Math.round(acc * 100)}%. Баллы: ${levelScore}.`;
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
    if (level === 3) $('#check').onclick = current.check;
    $('#end').onclick = () => end('manual');
    $('#exit').onclick = () => {
        if (confirm('Завершить игру?')) {
            end('manual');
            $('#quit').click();
        }
    };
    $('#modal').addEventListener('cancel', (e) => e.preventDefault());
    document.addEventListener('keydown', (e) => {
        if (!game.active) return;
        if (e.code === 'Space' && level !== 3) {
            e.preventDefault();
            freeze();
        }
        if (level === 3) current.onKey(e);
    });
    window.addEventListener('resize', () => {
        if (level === 3 && game.active) current.renderShelf();
        else if (game.active)
            game.objects.forEach((d) => d.e.style.setProperty('--w', width(d) + 'px'));
    });
    newRound();
    raf = requestAnimationFrame(tick);
}
