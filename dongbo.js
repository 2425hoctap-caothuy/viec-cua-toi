'use strict';
/* Đồng bộ hai chiều với máy tính qua Google Sheet riêng. Gửi đi chỉ có chữ đã khoá mã.
   Link riêng dạng #<chỗ chứa>.<khoá>; địa chỉ Google Sheet nằm trong phần đã khoá do máy tính gửi.
   Trộn ba bên giống day_len.py: lần khớp trước, máy này, máy kia. */
const LK = 'viec-cua-toi-khoa', LK_GOC = 'viec-cua-toi-goc', LK_MAY_CHU = 'viec-cua-toi-may-chu';
const O_VIEC = ['id', 'noi_dung', 'han', 'muc', 'toi_thieu', 'nguon', 'xong'];
const MAU_LINK = /^#([0-9a-f]+)\.([\w-]{43})$/;
if (MAU_LINK.test(location.hash)) localStorage.setItem(LK, location.hash);
const rieng = MAU_LINK.exec(location.hash) || MAU_LINK.exec(localStorage.getItem(LK) || '');

const tuB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const raB64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const khoaAes = () => crypto.subtle.importKey('raw', tuB64(rieng[2]), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function moKhoa(chu) {
  const b = tuB64(chu);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await khoaAes(), b.slice(12))));
}
async function khoaLai(than) {
  const so = crypto.getRandomValues(new Uint8Array(12));
  const ma = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: so }, await khoaAes(), new TextEncoder().encode(JSON.stringify(than))));
  const b = new Uint8Array(12 + ma.length); b.set(so); b.set(ma, 12);
  return raB64(b);
}

const chuan = d => ({
  viec: (d.viec || []).map(v => Object.fromEntries(O_VIEC.map(k => [k, v[k] ?? null]))),
  dinh_ky: (d.dinh_ky || []).slice(),
  da_xoa: [...new Set(d.da_xoa || [])].sort()
});
const viet = x => x === undefined ? '' : JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(t => [t, v[t]])) : v);
const nhu = (a, b) => viet(a) === viet(b);
function tronMuc(goc, ta, ho, ma) {
  const [g, t, h] = [goc, ta, ho].map(ds => new Map(ds.map(x => [x[ma], x])));
  const ket = [];
  for (const k of [...t.keys(), ...[...h.keys()].filter(k => !t.has(k))]) {
    const a = g.get(k), b = t.get(k), c = h.get(k);
    let r;
    if (nhu(b, c) || nhu(c, a)) r = b;
    else if (nhu(b, a)) r = c;
    else if (!b || !c) r = null;                       // một bên xoá, bên kia sửa: xoá
    else r = c.xong && !b.xong && !(a && a.xong) ? { ...b, xong: c.xong } : b;
    if (r) ket.push(r);
  }
  return ket;
}
function tron(goc, ta, ho) {
  const xoa = new Set([...ta.da_xoa, ...ho.da_xoa]);
  return { viec: tronMuc(goc.viec, ta.viec, ho.viec, 'id').filter(v => !xoa.has(v.id)), dinh_ky: tronMuc(goc.dinh_ky, ta.dinh_ky, ho.dinh_ky, 'ma'), da_xoa: [...xoa].sort() };
}

// ---------- tìm địa chỉ Google Sheet trong phần máy tính gửi
async function taiChoChua() {
  try {
    const r = await fetch('https://api.github.com/gists/' + rieng[1], { cache: 'no-store' });
    if (r.ok) return (await r.json()).files['viec.txt'].content.trim();
  } catch (e) { /* thử đường thứ hai */ }
  const r = await fetch('https://gist.githubusercontent.com/2425hoctap-caothuy/' + rieng[1] + '/raw/viec.txt?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('khong tai duoc');
  return (await r.text()).trim();
}
async function diaChi(hoiLai) {
  const cu = localStorage.getItem(LK_MAY_CHU);
  if (cu && !hoiLai) return cu;
  const url = (await moKhoa(await taiChoChua())).may_chu || null;
  if (url) localStorage.setItem(LK_MAY_CHU, url);
  return url;
}

function baoTrangThai(chu, loi) {
  const p = $('trangThai');
  p.textContent = chu; p.className = loi ? 'loi' : '';
}
let dangChay = false, chayLai = false, hen = 0;
window.sapDongBo = () => { clearTimeout(hen); baoTrangThai('Đang chờ gửi...'); hen = setTimeout(dongBo, 1200); };

async function goiKho(url, than) {
  const r = await fetch(url, than ? { method: 'POST', body: JSON.stringify(than), headers: { 'Content-Type': 'text/plain;charset=utf-8' } } : { cache: 'no-store' });
  if (!r.ok) throw new Error('kho ' + r.status);
  return r.json();
}
async function dongBo() {
  if (!rieng) return baoTrangThai('Mở đúng link riêng chép từ sticker trên máy tính.', true);
  if (dangChay) { chayLai = true; return; }
  dangChay = true;
  try {
    const url = await diaChi();
    if (!url) return baoTrangThai('Máy tính chưa nối Google Sheet nên chưa đồng bộ.', true);
    for (let lan = 0; lan < 3; lan++) {
      const truoc = chuan(duLieu);
      let goc = null;
      try { goc = JSON.parse(localStorage.getItem(LK_GOC)); } catch (e) { /* bắt đầu lại */ }
      // chưa đổi gì thì Google Sheet chỉ trả một dòng ngắn, đỡ tốn dung lượng mạng
      const kho = await goiKho(goc && goc.ver && localStorage.getItem(KHOA) ? url + '?ver=' + goc.ver : url);
      const ho = chuan(kho.khong_doi ? goc : kho.data ? await moKhoa(kho.data) : {});
      // chưa có dữ liệu trên máy này, kho mới hay bị làm trống: không được suy ra là đã xoá
      if (!goc || !localStorage.getItem(KHOA) || !kho.ver || kho.ver < goc.ver) goc = { ...chuan({}), ver: 0 };
      const chung = tron(goc, truoc, ho);
      let ver = kho.ver;
      if (!nhu(chung, ho)) {
        const tra = await goiKho(url, { ver, data: await khoaLai(chung) });
        if (!tra.ok) continue;                           // máy tính vừa ghi trước: trộn lại
        ver = tra.ver;
      }
      const cuoi = tron(truoc, chuan(duLieu), chung);    // có thể vừa bấm thêm trong lúc chờ mạng
      const doi = !nhu(cuoi, chuan(duLieu));
      duLieu = cuoi;
      localStorage.setItem(KHOA, JSON.stringify(duLieu));
      localStorage.setItem(LK_GOC, JSON.stringify({ ...chung, ver }));
      // đang gõ hay đang mở hộp thì chưa vẽ lại, kẻo mất chữ đang gõ
      const dangGo = $('hop').open || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (doi && !dangGo) { themDinhKy(); ve(); }
      const n = new Date();
      return baoTrangThai('✓ Đã đồng bộ lúc ' + hai(n.getHours()) + ':' + hai(n.getMinutes()));
    }
    baoTrangThai('Chưa gửi được, lát nữa thử lại.', true);
  } catch (loi) {
    baoTrangThai('Chưa có mạng hoặc chưa gửi được. Việc vẫn lưu trên máy này.', true);
    diaChi(true).catch(() => {});                       // phòng khi Google Sheet đổi địa chỉ
  } finally {
    dangChay = false;
    if (chayLai) { chayLai = false; window.sapDongBo(); }
  }
}

addEventListener('online', dongBo);
addEventListener('hashchange', () => location.reload());
document.addEventListener('visibilitychange', () => { if (!document.hidden) dongBo(); });
setInterval(() => { if (!document.hidden) dongBo(); }, 30000);
dongBo();
