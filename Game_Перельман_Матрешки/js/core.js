'use strict';
const $ = s => document.querySelector(s), 
colors = ['красный', 'синий', 'зелёный', 'жёлтый', 'фиолетовый', 'оранжевый'], 
palette = ['#e85b65', '#539bd9', '#64b47b', '#efc34e', '#a381d5', '#ed995b'], 
names = ['Маша', 'Аня', 'Оля', 'Даша', 'Катя', 'Соня', 'Лиза', 'Полина', 'Вика', 'Настя', 'Юля', 'Алиса', 'Варя', 
    'Кира', 'Мила', 'Лена', 'Ира', 'Таня', 'Ника', 'Саша', 'Рита', 'Лера', 'Уля', 'Зоя', 'Нина', 'Вера', 'Люба', 'Света', 'Галя', 'Яна'];
const cfg = [{ rounds: 3, count: 6, set: 3, time: [90, 90, 120], speed: 60, k: 1 }, 
{ rounds: 4, count: 9, set: 4, time: [75, 75, 100], speed: 90, k: 2 }, 
{ rounds: 5, count: 12, set: 5, time: [60, 60, 80], speed: 120, k: 3 }];
const key = 'matryoshkaWorkshop_', get = (k, d) => {
    try {
        return JSON.parse(localStorage.getItem(key + k)) ?? d;
    }
    catch {
        return d;
    }
}, put = (k, v) => {
    try {
        localStorage.setItem(key + k, JSON.stringify(v));
        return true;
    }
    catch {
        return false;
    }
}, rand = n => Math.floor(Math.random() * n), 
shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
        let j = rand(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}, make = (c = rand(6), n = rand(names.length), s = 1 + rand(5)) => ({ c, n, s, id: Math.random().toString(36).slice(2) });
function toy(d, w = 90, caption = true) {
    const e = document.createElement('div');
    e.className = 'toy' + (d.gold ? ' gold' : '');
    e.dataset.id = d.id;
    e.innerHTML = '<div class="doll"><div class="body"><div class="apron">✿</div></div><div class="head"><div class="face"><i class="hair"></i><i class="eyes"></i><i class="cheeks"></i><i class="smile"></i></div></div></div>';
    e.style.setProperty('--c', d.gold ? '#e9b52d' : palette[d.c]);
    e.style.setProperty('--w', w + 'px');
    if (caption) {
        let l = document.createElement('label');
        l.textContent = d.gold ? 'Золотая' : names[d.n];
        e.append(l);
    }
    return e;
}
const params = new URLSearchParams(location.search);
function readSession() {
    try {
        return JSON.parse(params.get('session')) || get('session', null);
    }
    catch {
        return get('session', null);
    }
}
function go(page, s) 
{ 
    put('session', s); 
    location.href = page + '?session=' + encodeURIComponent(JSON.stringify(s)); 
}
function finish(s, status) {
    const r = { ...s, status, date: new Date().toISOString() };
    let a = get('rating', []);
    if (!s.demo && !a.some(x => x.id === s.id)) {
        a.push(r);
        put('rating', a);
    }
    put('lastResult', r);
    go('result.html', r);
}
