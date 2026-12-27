'use strict';
/* Việc cần làm - bản web của tờ sticker. Việc chỉ lưu trong máy đang dùng (localStorage),
   cùng khuôn với viec.json của sticker nên chuyển qua lại bằng tệp được. */
// khoá riêng: trang này chung địa chỉ gốc với bản gửi đồng nghiệp, không được dùng chung dữ liệu
const KHOA = 'viec-cua-toi-du-lieu', KHOA_CD = 'viec-cua-toi-cai-dat';
const THU = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const PHIEN_BAN = 'Phiên bản 1';
const MUC = { do: 'KHẨN CẤP', vang: 'TRUNG BÌNH', xanh: 'CÒN XA' };
const $ = id => document.getElementById(id);

// ---------- ngày
const hai = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + hai(d.getMonth() + 1) + '-' + hai(d.getDate());
const tuIso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const homNay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const cach = (a, b) => Math.round((a - b) / 86400000);
const cong = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const thuCua = d => (d.getDay() + 6) % 7;                       // 0 = thứ Hai
const ngayThang = d => hai(d.getDate()) + '/' + hai(d.getMonth() + 1);

// '', 'nay', 'mai', 't2'..'cn', '27/12', '15/3/2027' -> 'YYYY-MM-DD' | null (sai kiểu thì undefined)
function docHan(chu) {
  const s = chu.normalize('NFC').trim().toLowerCase(), nay = homNay();
  if (!s) return null;
  if (['nay', 'hôm nay', 'hom nay', 'hn'].includes(s)) return iso(nay);
  if (['mai', 'ngày mai', 'ngay mai'].includes(s)) return iso(cong(nay, 1));
  let m = /^(?:t|thứ|thu)\s*([2-7])$|^(cn|chủ nhật|chu nhat)$/.exec(s);
  if (m) return iso(cong(nay, ((m[2] ? 6 : m[1] - 2) - thuCua(nay) + 7) % 7));
  m = /^(\d{1,2})\s*[/.\-]\s*(\d{1,2})(?:\s*[/.\-]\s*(\d{4}|\d\d))?$/.exec(s);
  if (!m) return undefined;
  const [ngay, thang] = [+m[1], +m[2]];
  let nam = m[3] ? +m[3] + (m[3].length === 2 ? 2000 : 0) : nay.getFullYear();
  let d = new Date(nam, thang - 1, ngay);
  if (d.getDate() !== ngay || d.getMonth() !== thang - 1) return undefined;
  if (!m[3] && cach(nay, d) > 60) d = new Date(nam + 1, thang - 1, ngay);
  return iso(d);
}

// ---------- dữ liệu
function doc(khoa, macDinh) {
  try { return Object.assign(macDinh, JSON.parse(localStorage.getItem(khoa)) || {}); }
  catch (e) { return macDinh; }
}
const rong = () => ({ viec: [], dinh_ky: [], da_xoa: [] });
let duLieu = doc(KHOA, rong());
const cd = doc(KHOA_CD, { nen: 'huong-duong', chan: true, gap: [], thuGon: false, tieng: true, chuong: true, gio: ['06:00'], tenNhac: null });
const luuCd = () => localStorage.setItem(KHOA_CD, JSON.stringify(cd));
const maMoi = () => Math.random().toString(16).slice(2, 10).padEnd(8, '0');
const tim = id => duLieu.viec.find(v => v.id === id);

function luu() {
  try { localStorage.setItem(KHOA, JSON.stringify(duLieu)); }
  catch (e) { bao('Chưa lưu được', 'Máy không cho lưu (đang mở ẩn danh hoặc hết chỗ).'); }
  ve();
  if (window.sapDongBo) sapDongBo();
}

// ---------- việc định kỳ (tính giống sticker)
const ngayHopLe = (nam, thang, ngay) => new Date(nam, thang - 1, Math.min(ngay, new Date(nam, thang, 0).getDate()));
function mocKeTiep(r, nay) {
  if (r.kieu === 'tuan') return cong(nay, (r.thu - thuCua(nay) + 7) % 7);
  const moc = r.moc || r.thang.map(t => [t, r.ngay]);
  const ds = [];
  for (const nam of [nay.getFullYear(), nay.getFullYear() + 1])
    for (const [t, n] of moc) { const d = ngayHopLe(nam, t, n); if (d >= nay) ds.push(d); }
  return new Date(Math.min(...ds));
}
function moTa(r) {
  if (r.kieu === 'tuan') return 'Hàng tuần, ' + THU[r.thu].toLowerCase();
  if (r.kieu === 'thang') return 'Hàng tháng, ngày ' + r.ngay + (r.thang.length === 10 ? ' (trừ tháng 6, 7)' : '');
  if (!r.kieu || r.kieu === 'quy') return 'Hàng quý, ngày ' + r.ngay + ' tháng ' + r.thang.join(', ');
  return (r.kieu === 'hocki' ? 'Mỗi học kì, ' : 'Hàng năm, ') + r.moc.map(([t, n]) => hai(n) + '/' + hai(t)).join(' và ');
}
function themDinhKy() {
  const co = new Set([...duLieu.viec.map(v => v.id), ...duLieu.da_xoa]), nay = homNay();
  let them = false;
  for (const r of duLieu.dinh_ky) {
    let toi;
    try { toi = mocKeTiep(r, nay); if (isNaN(toi)) continue; } catch (e) { continue; }
    if (r.truoc != null && cach(toi, nay) > r.truoc) continue;
    const ma = r.ma + '-' + iso(toi);
    if (!co.has(ma)) { duLieu.viec.push({ id: ma, noi_dung: r.noi_dung, han: iso(toi), muc: null, nguon: 'định kỳ', xong: null }); them = true; }
  }
  if (them) localStorage.setItem(KHOA, JSON.stringify(duLieu));
}

// ---------- mức khẩn cấp
function mucCua(v) {
  if (MUC[v.muc]) return v.muc;
  const han = tuIso(v.han), con = han ? cach(han, homNay()) : null;
  const theoHan = con === null || con > 5 ? 'xanh' : con <= 1 ? 'do' : 'vang';
  const bac = ['xanh', 'vang', 'do'];
  return bac.indexOf(v.toi_thieu) > bac.indexOf(theoHan) ? v.toi_thieu : theoHan;
}
function chuHan(v) {
  const han = tuIso(v.han);
  if (!han) return 'Chưa rõ hạn';
  const nay = homNay(), con = cach(han, nay);
  const ngay = ngayThang(han) + (han.getFullYear() === nay.getFullYear() ? '' : '/' + han.getFullYear());
  if (con < 0) return 'Quá hạn ' + -con + ' ngày (' + ngay + ')';
  if (con === 0) return 'Hạn HÔM NAY (' + ngay + ')';
  if (con === 1) return 'Hạn ngày mai (' + ngay + ')';
  return 'Hạn ' + THU[thuCua(han)].toLowerCase() + ' ' + ngay + ' - còn ' + con + ' ngày';
}
const theoHan = (a, b) => (a.han || '9999').localeCompare(b.han || '9999');

// ---------- vẽ
function e(the, thuoc, ...con) {
  const x = document.createElement(the);
  for (const [k, v] of Object.entries(thuoc || {})) {
    if (k.startsWith('on')) x[k] = v;
    else if (k === 'class') x.className = v;
    else if (v !== null && v !== false) x.setAttribute(k, v === true ? '' : v);
  }
  x.append(...con.filter(c => c !== null && c !== false && c !== undefined));
  return x;
}
const nenDang = () => NEN.find(t => t.ma === cd.nen) || NEN[0];
const nhap = {};                                          // chữ đang gõ dở ở từng ô thêm
let xemHet = false;

function datNen() {
  const t = nenDang(), g = document.documentElement.style;
  g.setProperty('--giay', t.giay); g.setProperty('--dau', t.dau); g.setProperty('--ten', t.chu_ten); g.setProperty('--vien', t.vien);
  for (const [id, phan, hien] of [['hinhDau', 'dau', !cd.thuGon], ['hinhChan', 'chan', !cd.thuGon && cd.chan]]) {
    if (hien && t['co_' + phan]) $(id).src = 'nen/' + t.ma + '-' + phan + '.jpg';
    else $(id).removeAttribute('src');
  }
  document.querySelector('meta[name=theme-color]').content = t.vien;
}

function dongViec(v) {
  const xong = !!v.xong;
  let ghi = xong ? 'Xong ' + ngayThang(tuIso(v.xong) || homNay()) : chuHan(v);
  if (v.nguon && v.nguon !== 'tự thêm') ghi += '  •  ' + v.nguon;
  return e('div', { class: 'viec' + (xong ? ' xong' : '') },
    e('button', { class: 'o', 'aria-label': (xong ? 'Lấy lại: ' : 'Đã xong: ') + v.noi_dung, onclick: () => danhDau(v.id) }, xong ? '☑' : '☐'),
    e('button', { class: 'giua', onclick: () => hopSua(v.id) },
      e('span', { class: 'noi' }, v.noi_dung), e('span', { class: 'nho' }, ghi)));
}

function khungMuc(ma, ten, ...con) {
  const [mau, nen] = nenDang().muc[ma], dong = cd.gap.includes(ma);
  const o = e('section', { class: 'muc' },
    e('button', { 'aria-expanded': String(!dong), onclick: () => { cd.gap = dong ? cd.gap.filter(x => x !== ma) : [...cd.gap, ma]; luuCd(); ve(); } },
      e('span', null, ten), e('span', null, dong ? '▾' : '▴')),
    dong ? null : e('div', { class: 'khung' }, ...con));
  o.style.setProperty('--mau', mau); o.style.setProperty('--nen', nen);
  return o;
}

function oThem(muc) {
  const giu = nhap[muc] || (nhap[muc] = { viec: '', han: '' });
  const viec = e('input', { type: 'text', 'data-o': muc, 'aria-label': 'Thêm việc ' + MUC[muc].toLowerCase(), placeholder: 'Thêm việc ' + MUC[muc].toLowerCase() + '...', value: giu.viec, oninput: () => giu.viec = viec.value });
  const han = e('input', { type: 'date', 'aria-label': 'Hạn', value: giu.han, onchange: () => giu.han = han.value });
  const them = () => {
    const noi = viec.value.trim();
    if (!noi) return viec.focus();
    duLieu.viec.push({ id: maMoi(), noi_dung: noi, han: han.value || null, muc: null, toi_thieu: muc === 'xanh' ? null : muc, nguon: 'tự thêm', xong: null });
    nhap[muc] = { viec: '', han: '' };
    luu();
    const o = document.querySelector('[data-o="' + muc + '"]'); if (o) o.focus();
  };
  viec.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) them(); };
  return e('div', { class: 'them' }, viec, han, e('button', { 'aria-label': 'Thêm', onclick: them }, '+'));
}

function ve() {
  datNen();
  const nay = homNay(), chua = duLieu.viec.filter(v => !v.xong), xong = duLieu.viec.filter(v => v.xong);
  const nhom = { do: [], vang: [], xanh: [] };
  chua.forEach(v => nhom[mucCua(v)].push(v));
  $('phuDe').textContent = THU[thuCua(nay)] + ', ' + ngayThang(nay) + '/' + nay.getFullYear() + '  •  ' + nhom.do.length + ' khẩn cấp, ' + chua.length + ' việc chưa xong  •  ' + PHIEN_BAN;
  $('nutGon').textContent = cd.thuGon ? '▼' : '—';
  $('nutLoc').hidden = cd.thuGon;
  // ô nhỏ: cất cả tờ, chỉ còn một ô báo số việc
  $('to').hidden = !!cd.mini; $('oNho').hidden = !cd.mini;
  document.body.classList.toggle('mini', !!cd.mini);
  $('oNho').textContent = '📌 ' + nhom.do.length + ' gấp  •  ' + chua.length + ' việc';
  $('oNho').style.background = nenDang().muc[nhom.do.length ? 'do' : 'xanh'][0];
  if (cd.mini) datONho(cd.miniX, cd.miniY);
  const ds = $('ds'); ds.textContent = '';
  if (cd.thuGon) {
    const [mau, nen] = nenDang().muc.do;
    const o = e('section', { class: 'muc' },
      e('div', { class: 'khung' }, ...(nhom.do.length ? nhom.do.sort(theoHan).map(dongViec) : [e('p', { class: 'trong' }, 'Không có việc khẩn cấp')])),
      e('button', { class: 'rong', onclick: doiGon }, '▼ Xem toàn bộ' + (chua.length > nhom.do.length ? ' (còn ' + (chua.length - nhom.do.length) + ' việc khác)' : '')));
    o.style.setProperty('--mau', mau); o.style.setProperty('--nen', nen);
    ds.append(o);
  } else {
    for (const [ma, ten] of Object.entries(MUC))
      ds.append(khungMuc(ma, ten + ' (' + nhom[ma].length + ')', ...nhom[ma].sort(theoHan).map(dongViec), oThem(ma)));
    const moiTruoc = xong.slice().reverse().sort((a, b) => b.xong.localeCompare(a.xong));
    ds.append(khungMuc('xong', 'HOÀN THÀNH (' + xong.length + ') - hôm nay ' + xong.filter(v => v.xong === iso(nay)).length,
      ...(xong.length ? (xemHet ? moiTruoc : moiTruoc.slice(0, 5)).map(dongViec) : [e('p', { class: 'trong' }, 'Bấm ô ☐ khi làm xong, việc sẽ chuyển về đây')]),
      xong.length > 5 ? e('button', { class: 'rong', onclick: () => { xemHet = !xemHet; ve(); } }, xemHet ? '▴ Thu lại' : '▾ Xem tất cả ' + xong.length + ' việc') : null));
  }
  veNoi();
}

function danhDau(id) {
  const v = tim(id);
  if (!v) return;
  v.xong = v.xong ? null : iso(homNay());
  luu();
  if (v.xong) anMung();
}
function doiGon() { cd.thuGon = !cd.thuGon; luuCd(); ve(); }
function doiMini() { cd.mini = !cd.mini; luuCd(); ve(); }

// ---------- âm thanh: "chuông lấp lánh" (mẫu 3) và "ting ting"
let am = null, baiDang = null, henTat = 0;
function nguCanh() {
  am = am || new (window.AudioContext || window.webkitAudioContext)();
  if (am.state === 'suspended') am.resume();
  return am;
}
function not(cao, luc, dai, to, tat, hoa) {
  const c = nguCanh(), t0 = c.currentTime + luc;
  for (const [f, v, d] of [[cao, to, tat], [cao * 2.76, to * hoa, tat + 8]]) {
    if (!v) continue;
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(v * .25, t0 + .005);
    g.gain.setTargetAtTime(0, t0 + .006, 1 / d);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dai);
  }
}
function tungHo() {
  [1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2637].forEach((f, n) => not(f, n * .09, 1.2, .5, 4, .3));
  [1046.5, 1568, 2093].forEach(f => not(f, .75, 1.8, .55, 2.2, .2));
}
function tingTing() { [[1318.5, 0], [1046.5, .35], [1318.5, .9], [1046.5, 1.25]].forEach(([f, l]) => not(f, l, .8, 1, 5, 0)); }

// nhạc chuông riêng giữ trong IndexedDB
function kho(che, ham) {
  return new Promise((duoc, hong) => {
    const mo = indexedDB.open(KHOA, 1);
    mo.onupgradeneeded = () => mo.result.createObjectStore('nhac');
    mo.onerror = () => hong(mo.error);
    mo.onsuccess = () => {
      const gd = mo.result.transaction('nhac', che), r = ham(gd.objectStore('nhac'));
      gd.oncomplete = () => duoc(r.result); gd.onerror = () => hong(gd.error);
    };
  });
}
function dungNhac() { if (baiDang) { baiDang.pause(); baiDang = null; } clearTimeout(henTat); }
async function keuChuong() {
  dungNhac();
  if (cd.tenNhac) {
    try {
      const tep = await kho('readonly', s => s.get('chuong'));
      if (tep) {
        baiDang = new Audio(URL.createObjectURL(tep));
        await baiDang.play();
        henTat = setTimeout(dungNhac, 30000);              // bài dài cũng chỉ reo 30 giây
        return;
      }
    } catch (loi) { /* không phát được thì dùng tiếng ting ting */ }
  }
  tingTing();
}
function reo() {
  if (!cd.chuong || !duLieu.viec.some(v => !v.xong && mucCua(v) !== 'xanh')) return;
  keuChuong();
  document.body.classList.remove('nhay'); void document.body.offsetWidth; document.body.classList.add('nhay');
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

function anMung() {
  if (cd.tieng) tungHo();
  const hop = $('hoa'); hop.textContent = '';
  hop.append(e('b', null, '👏 HOAN HÔ! 👏\nXong thêm một việc rồi'));
  const mau = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#fb8c00', '#ec407a'];
  for (let i = 0; i < 110; i++) {
    const m = e('i'); m.style.background = mau[i % mau.length]; if (i % 3 === 0) m.style.borderRadius = '50%';
    hop.append(m);
    const x = (Math.random() - .5) * innerWidth * 1.1, y = -Math.random() * innerHeight * .5;
    if (m.animate) m.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + x + 'px,' + y + 'px) rotate(360deg)', offset: .4 },
      { transform: 'translate(' + x * 1.2 + 'px,' + (y + innerHeight * .6) + 'px) rotate(900deg)', opacity: 0 }], { duration: 2400, easing: 'ease-out', fill: 'forwards' });
  }
  clearTimeout(anMung.hen); anMung.hen = setTimeout(() => hop.textContent = '', 2500);
}

// ---------- hộp thoại
function mo(tieuDe, ...con) {
  const h = $('hop'); h.textContent = '';
  h.append(e('h2', null, tieuDe), ...con.filter(Boolean));
  if (!h.open) h.showModal();
}
const dong = () => { dungNhac(); $('hop').close(); };
const nut = (chu, lenh, lop) => e('button', { type: 'button', class: lop || null, onclick: lenh }, chu);
const bao = (tieuDe, chu) => mo(tieuDe, e('p', null, chu), e('div', { class: 'nut-hang' }, nut('Đóng', dong, 'chinh')));
const hoi = (tieuDe, chu, lam) => mo(tieuDe, e('p', null, chu), e('div', { class: 'nut-hang' }, nut('Đồng ý', () => { dong(); lam(); }, 'chinh'), nut('Thôi', dong)));
const truong = (ten, o) => e('label', null, ten, o);

function hopSua(id) {
  const v = tim(id);
  if (!v) return;
  const noi = e('textarea', { rows: 4 }); noi.value = v.noi_dung;
  const han = e('input', { type: 'date', value: v.han || '' });
  const muc = e('select', null, e('option', { value: '' }, 'Tự xếp theo hạn'), ...Object.entries(MUC).map(([m, t]) => e('option', { value: m }, t)));
  muc.value = v.muc || '';
  mo('Sửa việc', truong('Việc cần làm', noi), truong('Hạn (để trống nếu chưa rõ)', han), truong('Mức', muc),
    e('div', { class: 'nut-hang' },
      nut('Lưu', () => {
        if (noi.value.trim()) v.noi_dung = noi.value.trim();
        v.han = han.value || null;
        if (muc.value !== (v.muc || '')) { v.muc = muc.value || null; v.toi_thieu = null; }
        dong(); luu();
      }, 'chinh'),
      nut('Đóng', dong),
      v.han && !v.xong ? nut('📅 Đưa vào lịch', () => taiLich([v])) : null,
      nut('Xoá', () => hoi('Xoá hẳn việc này?', v.noi_dung, () => {
        duLieu.viec = duLieu.viec.filter(x => x.id !== id);
        duLieu.da_xoa.push(id);                     // để nhận tệp từ máy khác không hiện lại
        luu();
      }), 'xoa')));
}

function hopDinhKy(dangSua) {
  const r = dangSua || { kieu: 'thang', ngay: 5, thang: [1, 2, 3, 4, 5, 8, 9, 10, 11, 12], truoc: 15 };
  const TRUOC = { tuan: 6, thang: 15, quy: 21, hocki: 30, nam: 30 };
  const noi = e('input', { type: 'text', value: r.noi_dung || '' });
  const kieu = e('select', null, ...[['tuan', 'Hàng tuần'], ['thang', 'Hàng tháng'], ['quy', 'Hàng quý'], ['hocki', 'Mỗi học kì'], ['nam', 'Hàng năm']].map(([m, t]) => e('option', { value: m }, t)));
  kieu.value = r.kieu || 'quy';
  const thu = e('select', null, ...THU.map((t, i) => e('option', { value: i }, t))); thu.value = r.thu ?? 4;
  const ngay = e('input', { type: 'number', min: 1, max: 31, value: r.ngay || 5 });
  const nghiHe = e('input', { type: 'checkbox' }); nghiHe.checked = !(r.thang || []).includes(6);
  const quy = e('select', null, ...['1, 4, 7, 10', '2, 5, 8, 11', '3, 6, 9, 12'].map(t => e('option', null, t)));
  quy.value = (r.kieu === 'quy' && r.thang.join(', ')) || '3, 6, 9, 12';
  const viet = ([t, n]) => hai(n) + '/' + hai(t);
  const m1 = e('input', { type: 'text', inputmode: 'numeric', value: r.moc ? viet(r.moc[0]) : (r.kieu === 'nam' ? '20/11' : '05/01') });
  const m2 = e('input', { type: 'text', inputmode: 'numeric', value: r.moc && r.moc[1] ? viet(r.moc[1]) : '20/05' });
  const truoc = e('input', { type: 'number', min: 0, value: r.truoc ?? TRUOC[kieu.value] });
  const rieng = e('div');
  const doiKieu = () => {
    rieng.textContent = '';
    const k = kieu.value;
    if (k === 'tuan') rieng.append(truong('Vào', thu));
    if (k === 'thang') rieng.append(truong('Hạn ngày (1-31)', ngay), e('label', { class: 'ke' }, nghiHe, 'Tháng 6, 7 nghỉ hè thì thôi'));
    if (k === 'quy') rieng.append(truong('Hạn ngày (1-31)', ngay), truong('Của tháng', quy));
    if (k === 'hocki') rieng.append(truong('Học kì I, hạn (ngày/tháng)', m1), truong('Học kì II, hạn (ngày/tháng)', m2));
    if (k === 'nam') rieng.append(truong('Hạn (ngày/tháng)', m1));
  };
  kieu.onchange = () => { truoc.value = TRUOC[kieu.value]; doiKieu(); };
  doiKieu();
  const boChuaXong = ma => duLieu.viec = duLieu.viec.filter(v => v.xong || !(v.id.startsWith(ma + '-') && /^\d{4}-\d\d-\d\d$/.test(v.id.slice(ma.length + 1))));
  const loi = e('p', { class: 'ghi' });
  const ds = duLieu.dinh_ky.map(x => e('div', { class: 'dk' }, e('span', null, x.noi_dung + ' - ' + moTa(x)),
    nut('Sửa', () => hopDinhKy(x)),
    nut('Xoá', () => hoi('Thôi nhắc việc này các kì sau?', x.noi_dung, () => {
      duLieu.dinh_ky = duLieu.dinh_ky.filter(y => y.ma !== x.ma); boChuaXong(x.ma); luu(); hopDinhKy();
    }), 'xoa')));
  const ghi = () => {
    const k = kieu.value, moi = { ma: dangSua ? dangSua.ma : 'dk-' + maMoi().slice(0, 6), noi_dung: noi.value.trim(), kieu: k, truoc: Math.max(0, parseInt(truoc.value, 10) || 0) };
    if (!moi.noi_dung) return noi.focus();
    const nt = chu => {
      const m = /^\s*(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*$/.exec(chu);
      const d = m && new Date(2028, m[2] - 1, +m[1]);
      return d && d.getDate() === +m[1] && d.getMonth() === m[2] - 1 ? [+m[2], +m[1]] : null;
    };
    if (k === 'tuan') moi.thu = +thu.value;
    if (k === 'thang' || k === 'quy') {
      moi.ngay = parseInt(ngay.value, 10);
      if (!(moi.ngay >= 1 && moi.ngay <= 31)) return loi.textContent = 'Ngày ghi số từ 1 đến 31.';
      moi.thang = k === 'quy' ? quy.value.split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(t => !(nghiHe.checked && (t === 6 || t === 7)));
    }
    if (k === 'hocki' || k === 'nam') {
      moi.moc = k === 'hocki' ? [nt(m1.value), nt(m2.value)] : [nt(m1.value)];
      if (moi.moc.includes(null)) return loi.textContent = 'Ngày/tháng ghi như 05/01.';
    }
    const i = duLieu.dinh_ky.findIndex(x => x.ma === moi.ma);
    if (i >= 0) { duLieu.dinh_ky[i] = moi; boChuaXong(moi.ma); } else duLieu.dinh_ky.push(moi);
    themDinhKy(); luu(); hopDinhKy();
  };
  mo('Việc định kỳ', ...(ds.length ? ds : [e('p', { class: 'ghi' }, 'Chưa có việc định kỳ nào.')]),
    truong(dangSua ? 'Sửa việc' : 'Việc cần làm', noi), truong('Lặp lại', kieu), rieng, truong('Hiện lên tờ trước hạn (ngày)', truoc), loi,
    e('div', { class: 'nut-hang' }, nut(dangSua ? 'Lưu phần sửa' : '+ Thêm việc định kỳ', ghi, 'chinh'), nut('Đóng', dong)));
}

function hopDan() {
  const chu = e('textarea', { rows: 9, placeholder: 'Nộp kế hoạch tuần - 27/12\nHọp khối - t6\nSoát đề kiểm tra' });
  mo('Dán nhiều việc một lần', e('p', { class: 'ghi' }, 'Mỗi dòng một việc. Muốn có hạn thì thêm dấu - rồi ghi hạn ở cuối dòng (27/12, mai, t6).'), chu,
    e('div', { class: 'nut-hang' }, nut('Thêm vào tờ', () => {
      let n = 0;
      for (let dongChu of chu.value.split('\n')) {
        dongChu = dongChu.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim();
        if (!dongChu) continue;
        let noi = dongChu, han = null;
        const m = /^(.*\S)\s+[-–|]\s*([^-–|]+)$/.exec(dongChu);
        if (m) { const h = docHan(m[2]); if (h) { noi = m[1]; han = h; } }
        duLieu.viec.push({ id: maMoi(), noi_dung: noi, han, muc: null, nguon: 'tự thêm', xong: null });
        n++;
      }
      dong(); luu();
      if (n) bao('Đã thêm', 'Thêm ' + n + ' việc.');
    }, 'chinh'), nut('Đóng', dong)));
}

// ---------- chuyển việc giữa máy tính và điện thoại
function taiTep(ten, loai, chu) {
  const a = e('a', { href: URL.createObjectURL(new Blob([chu], { type: loai })), download: ten });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function gop(moi) {
  if (!moi || !Array.isArray(moi.viec)) throw new Error('Tệp không đúng khuôn.');
  const boDi = new Set([...duLieu.da_xoa, ...(moi.da_xoa || [])]);
  let them = 0, xong = 0;
  for (const v of moi.viec) {
    if (!v || typeof v.id !== 'string' || typeof v.noi_dung !== 'string' || boDi.has(v.id)) continue;
    const cu = tim(v.id);
    if (!cu) { duLieu.viec.push({ id: v.id, noi_dung: v.noi_dung, han: tuIso(v.han) ? v.han : null, muc: MUC[v.muc] ? v.muc : null, toi_thieu: MUC[v.toi_thieu] ? v.toi_thieu : null, nguon: String(v.nguon || ''), xong: tuIso(v.xong) ? v.xong : null }); them++; }
    else if (!cu.xong && tuIso(v.xong)) { cu.xong = v.xong; xong++; }
  }
  duLieu.viec = duLieu.viec.filter(v => !boDi.has(v.id));
  duLieu.da_xoa = [...boDi];
  for (const r of moi.dinh_ky || []) if (r && r.ma && !duLieu.dinh_ky.some(x => x.ma === r.ma)) duLieu.dinh_ky.push(r);
  themDinhKy();
  return { them, xong };
}
function nhapTep() {
  const o = e('input', { type: 'file', accept: '.json,application/json' });
  o.onchange = async () => {
    try {
      const kq = gop(JSON.parse((await o.files[0].text()).replace(/^\uFEFF/, '')));
      luu(); bao('Đã gộp xong', 'Thêm ' + kq.them + ' việc mới, đánh dấu xong ' + kq.xong + ' việc.');
    } catch (loi) { bao('Chưa đọc được tệp', 'Chọn đúng tệp viec.json đã lưu ra từ ứng dụng.'); }
  };
  o.click();
}

function taiLich(ds) {
  const thoat = s => s.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const gon = d => iso(d).replace(/-/g, '');
  const bayGio = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const dong2 = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Viec can lam//VI'];
  for (const v of ds) {
    const han = tuIso(v.han);
    if (!han) continue;
    dong2.push('BEGIN:VEVENT', 'UID:' + v.id + '@viec-can-lam', 'DTSTAMP:' + bayGio, 'DTSTART;VALUE=DATE:' + gon(han), 'DTEND;VALUE=DATE:' + gon(cong(han, 1)), 'SUMMARY:' + thoat(v.noi_dung));
    for (const luc of ['-PT4H30M', 'PT7H']) dong2.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + thoat(v.noi_dung), 'TRIGGER:' + luc, 'END:VALARM');
    dong2.push('END:VEVENT');
  }
  dong2.push('END:VCALENDAR');
  taiTep('viec-can-lam.ics', 'text/calendar', dong2.join('\r\n'));
}

function hopChuong() {
  const gio = e('input', { type: 'text', value: cd.gio.map(g => g.replace(':', 'g')).join(', ') });
  const loi = e('p', { class: 'ghi' });
  const ten = e('p', { class: 'ghi' }, 'Đang dùng: ' + (cd.tenNhac || 'chuông ting ting'));
  const tep = e('input', { type: 'file', accept: 'audio/*' });
  tep.onchange = async () => {
    const f = tep.files[0];
    if (!f) return;
    try { await kho('readwrite', s => s.put(f, 'chuong')); cd.tenNhac = f.name; luuCd(); ten.textContent = 'Đang dùng: ' + f.name; keuChuong(); }
    catch (x) { loi.textContent = 'Chưa lưu được bài này.'; }
  };
  const ghi = () => {
    const ds = new Set();
    for (const p of gio.value.toLowerCase().replace(/giờ/g, 'g').replace(/\s*([gh:])\s*(?=\d)/g, '$1').split(/[,;\s]+/)) {
      if (!p) continue;
      const m = /^(\d{1,2})(?:[gh:](\d\d)?)?$/.exec(p);
      if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return loi.textContent = 'Chưa hiểu giờ "' + p + '". Gõ ví dụ: 6g30, 11g, 19g30';
      ds.add(hai(+m[1]) + ':' + hai(+(m[2] || 0)));
    }
    cd.gio = [...ds].sort(); luuCd(); dong();
  };
  mo('Giờ chuông và nhạc chuông', truong('Giờ reo (ví dụ 6g30, 11g, 19g30)', gio),
    e('p', { class: 'ghi' }, 'Chuông chỉ reo khi có việc còn 5 ngày trở xuống và ứng dụng đang mở. Muốn chắc chắn được nhắc khi đã tắt ứng dụng, bấm vào việc rồi chọn "Đưa vào lịch".'),
    truong('Chọn bài làm chuông', tep), ten, loi,
    e('div', { class: 'nut-hang' }, nut('Nghe thử', keuChuong), nut('Dừng', dungNhac),
      nut('Dùng chuông cũ', () => { dungNhac(); cd.tenNhac = null; luuCd(); ten.textContent = 'Đang dùng: chuông ting ting'; }),
      nut('Lưu', ghi, 'chinh')));
}

function hopCaiDat() {
  const bat = (ten, khoa) => nut((cd[khoa] ? '✓ ' + ten + ' (bấm để tắt)' : 'Bật ' + ten.toLowerCase()), () => { cd[khoa] = !cd[khoa]; luuCd(); hopCaiDat(); });
  mo('Cài đặt', e('div', { class: 'nut-doc' },
    nut('🔁 Việc định kỳ (tuần, tháng, quý, học kì, năm)', () => hopDinhKy()),
    nut('📝 Dán nhiều việc một lần', hopDan),
    nut('📥 Nhận việc từ máy tính (tệp viec.json)', nhapTep),
    nut('📤 Lưu tệp việc để gửi sang máy khác', () => taiTep('viec.json', 'application/json', JSON.stringify(duLieu, null, 2))),
    nut('📅 Đưa mọi việc có hạn vào lịch điện thoại', () => { const ds = duLieu.viec.filter(v => !v.xong && v.han); ds.length ? taiLich(ds) : bao('Chưa có', 'Chưa có việc nào có hạn.'); }),
    nut('⏰ Giờ chuông và nhạc chuông (' + (cd.gio.join(', ') || 'chưa đặt') + ')', hopChuong),
    bat('Chuông nhắc', 'chuong'), bat('Tiếng tung hô', 'tieng'),
    nut('📱 Cách cài vào điện thoại, máy tính', () => bao('Cách cài', 'Android: mở bằng Chrome, bấm ⋮, chọn "Thêm vào Màn hình chính". iPhone: mở bằng Safari, bấm nút Chia sẻ, chọn "Thêm vào MH chính". Máy tính: mở bằng Chrome hoặc Edge, bấm biểu tượng cài đặt ở cuối thanh địa chỉ.')),
    nut('Đóng', dong)));
}

function hopNen() {
  mo('Chọn nền', e('div', { class: 'luoi' }, ...NEN.map(t => e('button', { class: t.ma === nenDang().ma ? 'chon' : null, onclick: () => { cd.nen = t.ma; luuCd(); ve(); hopNen(); } },
    t.co_dau ? e('img', { src: 'nen/' + t.ma + '-dau.jpg', alt: '' }) : e('i'), t.ten))),
    e('label', { class: 'ke' }, (() => { const o = e('input', { type: 'checkbox' }); o.checked = cd.chan; o.onchange = () => { cd.chan = o.checked; luuCd(); ve(); }; return o; })(), 'Hiện hình trang trí ở chân tờ'),
    e('div', { class: 'nut-hang' }, nut('Xong', dong, 'chinh')));
}

// ---------- cửa sổ nổi (Chrome, Edge trên máy tính)
let cuaNoi = null;
async function ghimNoi() {
  if (cuaNoi) return cuaNoi.close();
  try { cuaNoi = await documentPictureInPicture.requestWindow({ width: 340, height: 460 }); }
  catch (loi) { return bao('Chưa ghim được', 'Trình duyệt chưa cho mở cửa sổ nổi.'); }
  cuaNoi.document.head.append(e('link', { rel: 'stylesheet', href: new URL('kieu.css', location.href).href }));
  cuaNoi.addEventListener('pagehide', () => { cuaNoi = null; $('nutNoi').textContent = 'Ghim nổi'; });
  $('nutNoi').textContent = 'Bỏ ghim';
  veNoi();
}
function veNoi() {
  if (!cuaNoi) return;
  const d = cuaNoi.document, t = nenDang();
  d.documentElement.style.cssText = '--giay:' + t.giay + ';--vien:' + t.vien;
  const chua = duLieu.viec.filter(v => !v.xong);
  d.body.textContent = '';
  const to = e('main', { id: 'to' });
  for (const [ma, ten] of Object.entries(MUC)) {
    const ds = chua.filter(v => mucCua(v) === ma).sort(theoHan);
    if (!ds.length) continue;
    const o = e('section', { class: 'muc' }, e('button', null, e('span', null, ten + ' (' + ds.length + ')')),
      e('div', { class: 'khung' }, ...ds.map(v => { const dg = dongViec(v); dg.querySelector('.giua').onclick = null; return dg; })));
    o.style.setProperty('--mau', t.muc[ma][0]); o.style.setProperty('--nen', t.muc[ma][1]);
    to.append(o);
  }
  if (!chua.length) to.append(e('p', { class: 'trong' }, 'Hết việc rồi 🎉'));
  d.body.append(to);
}

// ---------- chạy
$('nutNen').onclick = hopNen;
$('nutCaiDat').onclick = hopCaiDat;
$('nutGon').onclick = doiGon;
$('nutMini').onclick = doiMini;
// kéo ô nhỏ đi chỗ khác thì nhớ chỗ mới; chỉ chạm thì mở tờ
function datONho(x, y) {
  const o = $('oNho');
  if (x == null || o.hidden) return;
  o.style.left = Math.max(0, Math.min(x, innerWidth - o.offsetWidth)) + 'px';
  o.style.top = Math.max(0, Math.min(y, innerHeight - o.offsetHeight)) + 'px';
  o.style.right = 'auto';
}
let keoNho = null, vuaKeo = false;
$('oNho').onpointerdown = ev => {
  const k = $('oNho').getBoundingClientRect();
  keoNho = { x: ev.clientX, y: ev.clientY, dx: ev.clientX - k.left, dy: ev.clientY - k.top }; vuaKeo = false;
  $('oNho').setPointerCapture(ev.pointerId);
};
$('oNho').onpointermove = ev => {
  if (!keoNho || (!vuaKeo && Math.abs(ev.clientX - keoNho.x) + Math.abs(ev.clientY - keoNho.y) <= 5)) return;
  vuaKeo = true; cd.miniX = ev.clientX - keoNho.dx; cd.miniY = ev.clientY - keoNho.dy; datONho(cd.miniX, cd.miniY);
};
$('oNho').onpointerup = $('oNho').onpointercancel = () => { keoNho = null; if (vuaKeo) luuCd(); };
$('oNho').onclick = () => { if (vuaKeo) vuaKeo = false; else doiMini(); };
addEventListener('resize', () => datONho(cd.miniX, cd.miniY));
$('nutNoi').hidden = !('documentPictureInPicture' in window);
$('nutNoi').onclick = ghimNoi;
$('dau').addEventListener('pointerdown', dungNhac);
$('hop').addEventListener('cancel', dungNhac);

let ngayVe = iso(homNay());
const daReo = new Set();
setInterval(() => {
  const nay = new Date();
  if (iso(nay) !== ngayVe && !$('hop').open) { ngayVe = iso(nay); themDinhKy(); ve(); }
  for (const g of cd.gio) {
    const [h, p] = g.split(':').map(Number), tre = (nay - new Date(nay).setHours(h, p, 0, 0)) / 1000;
    if (tre >= 0 && tre < 300 && !daReo.has(iso(nay) + g)) { daReo.add(iso(nay) + g); reo(); }
  }
}, 15000);
// mở ở hai cửa sổ thì cửa sổ kia cập nhật theo
addEventListener('storage', ev => { if (ev.key === KHOA) { duLieu = doc(KHOA, rong()); ve(); } });
// trình duyệt chỉ cho phát tiếng sau lần chạm đầu tiên
addEventListener('pointerdown', () => { nguCanh(); setTimeout(reo, 100); }, { once: true });

themDinhKy();
ve();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
