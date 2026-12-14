// Crown of Dynasties web top-up page (package 51). Talks only to its own server (server.mjs).
(function () {
  var T = {
    id: {
      closed: 'Top-up lewat web belum dibuka. Silakan beli lewat toko di dalam game.',
      step1: '1. Masukkan Top-up ID',
      step1help: 'Top-up ID ada di game: Toko > Gems. Bentuknya 8 huruf dan angka, misalnya ABCD-2345.',
      check: 'Cek',
      notfound: 'Top-up ID itu tidak ditemukan. Periksa lagi di Toko > Gems.',
      who: 'Untuk kastil {castle} ({nation}, Castle Lv.{level}). Pastikan ini kastilmu sebelum membayar.',
      step2: '2. Pilih paket',
      buy: 'Bayar',
      payvia: 'Pembayaran lewat {provider}.',
      nopay: 'Pembayaran belum disiapkan di server ini.',
      thanks: 'Terima kasih!',
      paid: '{name} sudah dibayar.',
      waiting: 'Pembayaran untuk {name} sedang diproses. Halaman ini akan diperbarui.',
      howtoclaim: 'Buka game, lalu Toko > Gems dan ketuk Tambahkan untuk menerimanya.',
      footer: 'Top-up ID hanya bisa dipakai untuk membayar ke akun itu. Jangan bagikan kata sandi atau kode pemulihan akunmu.'
    },
    en: {
      closed: 'Web top-up is not open yet. Please buy in the in-game shop.',
      step1: '1. Enter your Top-up ID',
      step1help: 'Your Top-up ID is in the game: Shop > Gems. It has 8 letters and numbers, like ABCD-2345.',
      check: 'Check',
      notfound: 'That Top-up ID was not found. Check it again in Shop > Gems.',
      who: 'For the castle {castle} ({nation}, Castle Lv.{level}). Make sure this is your castle before paying.',
      step2: '2. Choose a pack',
      buy: 'Pay',
      payvia: 'Payment through {provider}.',
      nopay: 'Payments are not set up on this server yet.',
      thanks: 'Thank you!',
      paid: '{name} is paid.',
      waiting: 'The payment for {name} is being processed. This page updates by itself.',
      howtoclaim: 'Open the game, go to Shop > Gems and tap Add to collect it.',
      footer: 'A Top-up ID can only be used to pay for that account. Never share your password or recovery code.'
    }
  };
  var lang = localStorage.getItem('cod.lang') || ((navigator.language || 'id').slice(0, 2) === 'en' ? 'en' : 'id');
  var state = { catalog: null, who: null };
  var $ = function (id) { return document.getElementById(id); };
  var fill = function (s, v) { return s.replace(/\{(\w+)\}/g, function (_m, k) { return v && v[k] !== undefined ? v[k] : ''; }); };
  var t = function (k, v) { return fill((T[lang] || T.en)[k] || k, v); };
  var nationNames = { indonesia: 'Indonesia', malaysia: 'Malaysia', china: 'China', japan: 'Japan', germany: 'Germany', thailand: 'Thailand', vietnam: 'Vietnam', turkey: 'Turkey', britain: 'Britain' };

  function money(p) {
    try { return new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', { style: 'currency', currency: p.currency, maximumFractionDigits: p.currency === 'IDR' ? 0 : 2 }).format(p.amount); }
    catch (e) { return p.currency + ' ' + p.amount; }
  }

  function api(path, body) {
    return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; }); });
  }

  function show(el, text) { el.hidden = !text; el.textContent = text || ''; }

  function render() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-t]').forEach(function (el) { el.textContent = t(el.getAttribute('data-t')); });
    document.querySelectorAll('.lang button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lang') === lang); });
    if (state.who) show($('who'), t('who', { castle: state.who.castleName, nation: nationNames[state.who.nation] || state.who.nation, level: state.who.castleLevel }));
    renderPacks();
  }

  function renderPacks() {
    var c = state.catalog;
    $('step-pack').hidden = !(c && c.open && state.who);
    if (!c || !state.who) return;
    var box = $('packs');
    box.innerHTML = '';
    c.offers.forEach(function (o) {
      var d = document.createElement('div');
      d.className = 'pack';
      var name = document.createElement('b'); name.textContent = o.name;
      var desc = document.createElement('span'); desc.className = 'muted'; desc.textContent = o.description;
      var price = document.createElement('span'); price.className = 'price'; price.textContent = money(o.price);
      var btn = document.createElement('button'); btn.textContent = t('buy'); btn.disabled = !c.checkout;
      btn.onclick = function () { buy(o, btn); };
      d.append(name, desc, price, btn);
      box.appendChild(d);
    });
    $('pay-note').textContent = c.checkout ? t('payvia', { provider: c.provider }) : t('nopay');
  }

  function buy(o, btn) {
    btn.disabled = true;
    show($('pay-error'), '');
    api('/api/checkout', { topupId: state.who.topupId, sku: o.sku })
      .then(function (r) { location.href = r.redirectUrl; })
      .catch(function (e) { btn.disabled = false; show($('pay-error'), e.message); });
  }

  function watchOrder(id) {
    $('done').hidden = false;
    $('step-id').hidden = true;
    var poll = function () {
      api('/api/order?id=' + encodeURIComponent(id)).then(function (o) {
        $('done-text').textContent = t(o.delivered ? 'paid' : 'waiting', { name: o.name });
        if (!o.delivered) setTimeout(poll, 3000);
      }).catch(function (e) { $('done-text').textContent = e.message; });
    };
    poll();
  }

  $('lookup').onsubmit = function (ev) {
    ev.preventDefault();
    show($('lookup-error'), '');
    state.who = null;
    show($('who'), '');
    api('/api/lookup', { topupId: $('topup').value })
      .then(function (r) { if (!r.found) { show($('lookup-error'), t('notfound')); } else { state.who = r; } render(); })
      .catch(function (e) { show($('lookup-error'), e.message); render(); });
  };

  document.querySelectorAll('.lang button').forEach(function (b) {
    b.onclick = function () { lang = b.getAttribute('data-lang'); localStorage.setItem('cod.lang', lang); render(); };
  });

  var paid = new URLSearchParams(location.search).get('paid');
  api('/api/catalog').then(function (c) {
    state.catalog = c;
    $('closed').hidden = c.open;
    $('step-id').hidden = !c.open || !!paid;
    render();
    if (paid) watchOrder(paid);
  }).catch(function () { $('closed').hidden = false; $('step-id').hidden = true; render(); });
  render();
})();
