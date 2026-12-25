'use strict';
/* Chỉ xem: tải danh sách đã khoá mã do máy tính gửi lên, mở khoá ngay trên điện thoại.
   Khoá nằm sau dấu # của link, trình duyệt không gửi phần đó đi đâu cả. */
const THU = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const MUC = { do: 'KHẨN CẤP', vang: 'TRUNG BÌNH', xanh: 'CÒN XA', xong: 'HOÀN THÀNH' };
const KHOA = 'viec-cua-toi-khoa', BAN_LUU = 'viec-cua-toi-ban';
const $ = id => document.getElementById(id);

const hai = n => String(n).padStart(2, '0');
const tuIso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const homNay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const cach = (a, b) => Math.round((a - b) / 86400000);
const thuCua = d => (d.getDay() + 6) % 7;
const ngayThang = d => hai(d.getDate()) + '/' + hai(d.getMonth() + 1);

const manh = /^#([0-9a-f]+)\.([\w-]{43})$/.exec(location.hash);
if (manh) localStorage.setItem(KHOA, location.hash);
const rieng = manh || /^#([0-9a-f]+)\.([\w-]{43})$/.exec(localStorage.getItem(KHOA) || '');

const tuB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function moKhoa(chu) {
  const khoa = await crypto.subtle.importKey('raw', tuB64(rieng[2]), 'AES-GCM', false, ['decrypt']);
  const b = tuB64(chu);
  const ro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, khoa, b.slice(12));
  return JSON.parse(new TextDecoder().decode(ro));
}
async function taiVe() {
  try {
    const r = await fetch('https://api.github.com/gists/' + rieng[1], { cache: 'no-store' });
    if (r.ok) return (await r.json()).files['viec.txt'].content.trim();
  } catch (e) { /* thử đường thứ hai */ }
  const r = await fetch('https://gist.githubusercontent.com/2425hoctap-caothuy/' + rieng[1] + '/raw/viec.txt?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('khong tai duoc');
  return (await r.text()).trim();
}

function mucCua(v) {
  if (v.xong) return 'xong';
  if (MUC[v.muc]) return v.muc;
  const han = tuIso(v.han), con = han ? cach(han, homNay()) : null;
  const theoHan = con === null || con > 7 ? 'xanh' : con <= 1 ? 'do' : 'vang';
  const bac = ['xanh', 'vang', 'do'];
  return bac.indexOf(v.toi_thieu) > bac.indexOf(theoHan) ? v.toi_thieu : theoHan;
}
function chuHan(v) {
  if (v.xong) return 'Xong ' + ngayThang(tuIso(v.xong) || homNay());
  const han = tuIso(v.han);
  if (!han) return 'Chưa rõ hạn';
  const nay = homNay(), con = cach(han, nay);
  const ngay = ngayThang(han) + (han.getFullYear() === nay.getFullYear() ? '' : '/' + han.getFullYear());
  if (con < 0) return 'Quá hạn ' + -con + ' ngày (' + ngay + ')';
  if (con === 0) return 'Hạn HÔM NAY (' + ngay + ')';
  if (con === 1) return 'Hạn ngày mai (' + ngay + ')';
  return 'Hạn ' + THU[thuCua(han)].toLowerCase() + ' ' + ngay + ' - còn ' + con + ' ngày';
}

function e(the, lop, ...con) {
  const x = document.createElement(the);
  if (lop) x.className = lop;
  x.append(...con);
  return x;
}
let duLieu = null, matMang = false;
const gap = new Set(['xong']);

function ve() {
  if (!duLieu) return;
  const t = NEN.find(x => x.ma === duLieu.nen) || NEN[1], g = document.documentElement.style;
  g.setProperty('--giay', t.giay); g.setProperty('--dau', t.dau); g.setProperty('--ten', t.chu_ten); g.setProperty('--vien', t.vien);
  for (const [id, phan] of [['hinhDau', 'dau'], ['hinhChan', 'chan']])
    t['co_' + phan] ? $(id).src = 'nen/' + t.ma + '-' + phan + '.jpg' : $(id).removeAttribute('src');
  const nhom = { do: [], vang: [], xanh: [], xong: [] };
  duLieu.viec.forEach(v => nhom[mucCua(v)].push(v));
  const nay = homNay(), luc = new Date(duLieu.luc);
  $('phuDe').textContent = THU[thuCua(nay)] + ', ' + ngayThang(nay) + '  •  ' + nhom.do.length + ' khẩn cấp  •  máy tính gửi ' +
    hai(luc.getHours()) + ':' + hai(luc.getMinutes()) + ' ngày ' + ngayThang(luc) + (matMang ? '  •  đang xem bản đã lưu' : '');
  $('ds').textContent = '';
  for (const [ma, ten] of Object.entries(MUC)) {
    const ds = nhom[ma].sort((a, b) => ma === 'xong' ? b.xong.localeCompare(a.xong) : (a.han || '9999').localeCompare(b.han || '9999'));
    const dong = gap.has(ma);
    const nut = e('button', null, e('span', null, ten + ' (' + ds.length + ')'), e('span', null, dong ? '▾' : '▴'));
    nut.onclick = () => { dong ? gap.delete(ma) : gap.add(ma); ve(); };
    const muc = e('section', 'muc', nut);
    if (!dong) muc.append(e('div', 'khung', ...(ds.length ? ds.map(v => e('div', 'viec' + (v.xong ? ' xong' : ''),
      e('span', 'o', v.xong ? '☑' : '•'),
      e('div', 'giua', e('span', 'noi', v.noi_dung), e('span', 'nho', chuHan(v) + (v.nguon && v.nguon !== 'tự thêm' ? '  •  ' + v.nguon : '')))))
      : [e('p', 'trong', 'Không có việc')])));
    muc.style.setProperty('--mau', t.muc[ma][0]); muc.style.setProperty('--nen', t.muc[ma][1]);
    $('ds').append(muc);
  }
}

async function capNhat() {
  if (!rieng) { $('phuDe').textContent = 'Mở đúng đường link riêng chép từ sticker trên máy tính (⚙, Chép link xem trên điện thoại).'; return; }
  const luu = localStorage.getItem(BAN_LUU);
  if (!duLieu && luu) { try { duLieu = await moKhoa(luu); ve(); } catch (e) { /* bản lưu cũ hỏng */ } }
  try {
    const chu = await taiVe();
    duLieu = await moKhoa(chu);
    localStorage.setItem(BAN_LUU, chu);
    matMang = false;
  } catch (loi) {
    matMang = true;
    if (!duLieu) { $('phuDe').textContent = 'Chưa tải được. Kiểm tra mạng rồi bấm Tải lại.'; return; }
  }
  ve();
}
$('taiLai').onclick = capNhat;
document.addEventListener('visibilitychange', () => { if (!document.hidden) capNhat(); });
setInterval(capNhat, 300000);
addEventListener('hashchange', () => location.reload());
capNhat();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
