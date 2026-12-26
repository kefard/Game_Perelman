'use strict';
(() => {
    let ctx, master;
    let enabled = true;
    try { enabled = localStorage.getItem('matryoshka.sound') !== 'off'; } catch (_) {}
    const effects = {
        click: [[450,.07,0]], grab: [[420,.22,0,'sine',780]], round: [[587,.16,0],[740,.18,.11],[880,.28,.22]],
        correct: [[523,.14,0],[659,.19,.12]], wrong: [[330,.14,0],[247,.19,.12]],
        nest: [[180,.12,0,'triangle']], gold: [[659,.18,0],[880,.18,.12],[1047,.3,.24]],
        freeze: [[1047,.2,0],[784,.23,.12],[523,.3,.24]],
        up: [[700,.1,0]], down: [[350,.1,0]], swap: [[250,.1,0,'triangle']],
        win: [[523,.3,0],[659,.3,.2],[784,.3,.4],[1047,.4,.6]],
        lose: [[392,.25,0],[330,.25,.18],[262,.3,.36]], tick: [[620,.055,0]]
    };
    function unlock() {
        if (!enabled) return;
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        try {
            if (!ctx) { 
                ctx = new Audio(); 
                master = ctx.createGain(); 
                master.connect(ctx.destination); 
            }
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        } 
        catch (_) {}
    }
    window.playSound = function (name) {
        if (!enabled || !effects[name]) return;
        unlock();
        if (!ctx || !master) return;
        try {
            for (const [freq, duration, delay, type = 'sine', endFreq] of effects[name]) {
                const osc = ctx.createOscillator(), gain = ctx.createGain();
                const start = ctx.currentTime + delay;
                osc.type = type; osc.frequency.setValueAtTime(freq, start);
                if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
                gain.gain.setValueAtTime(.001, start);
                gain.gain.exponentialRampToValueAtTime(name === 'tick' ? .025 : name === 'grab' ? .04 : .065, start + (name === 'grab' ? .045 : .008));
                gain.gain.exponentialRampToValueAtTime(.001, start + duration);
                osc.connect(gain); gain.connect(master);
                osc.onended = () => { osc.disconnect(); gain.disconnect(); };
                osc.start(start); osc.stop(start + duration);
            }
        } catch (_) {}
    };
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    function init() {
        const btn = document.getElementById('soundToggle');
        if (!btn) return;
        function update() {
            btn.textContent = enabled ? '🔊 Звук: вкл.' : '🔇 Звук: выкл.';
            btn.setAttribute('aria-pressed', String(enabled));
        }
        update();
        btn.addEventListener('click', () => {
            enabled = !enabled;
            try { localStorage.setItem('matryoshka.sound', enabled ? 'on' : 'off'); } catch (_) {}
            if (master) master.gain.value = enabled ? 1 : 0;
            update();
            if (enabled) window.playSound('click');
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
