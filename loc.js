'use strict';
/* Lọc việc từ tin nhắn, hình chụp, văn bản. Mọi thứ đọc ngay trên máy đang dùng,
   không gửi nội dung đi đâu. Chỉ tải bộ đọc hình, đọc PDF về ở lần dùng đầu. */
const CDN_HINH = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const CDN_PDF = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';

// ---------- lọc việc từ chữ
const tuKhoa = ds => new RegExp('(?<!\\p{L})(?:' + ds + ')(?!\\p{L})', 'iu');
const MANH = tuKhoa('nộp|gửi|gởi|hạn|trước ngày|chậm nhất|đề nghị|yêu cầu|hoàn thành|hoàn tất|đăng ký|đăng kí|báo cáo|cập nhật|nhập điểm|nhập liệu|chuẩn bị|rà soát|họp|tập huấn|tham gia|tham dự|thực hiện|điền|triển khai|nạp|bổ sung|khảo sát|dự giờ|chuyên đề');
const NHE = tuKhoa('lưu ý|nhắc|cần|phải|mời|kiểm tra|duyệt|thu|đóng|ký|chấm|coi thi|trực|soạn|in|nhận|phát|dự thi|hội thi|lịch|thời gian');
const BO_DONG = /^(cộng [hòoà]+ xã hội|độc lập\s*[-–]|uỷ ban|ủy ban|ubnd|trường tiểu học|số\s*:|nơi nhận|[-–]?\s*như trên|[-–]?\s*lưu\s*:|kính gửi|căn cứ|trân trọng|kt\.|tm\.)|^(stt|tt|nội dung( công việc)?|công việc)( - [^-\d]{1,30})+$|^[^,:]{2,40},\s*ngày\s+\d{1,2}\s+tháng|^\d{1,2}[:h]\d\d$/iu;
const BAO_LAI = /^(dạ|vâng|ok|oke|okie)(?!\p{L})|(?<!\p{L})(em|chị|mình|tôi) (đã )?(nộp|gửi|làm|điền|nhập) (rồi|xong)/iu;

function taoNgay(ngay, thang, nam) {
  const nay = homNay();
  let d = new Date(nam || nay.getFullYear(), thang - 1, ngay);
  if (d.getDate() !== ngay || d.getMonth() !== thang - 1) return null;
  if (!nam && cach(nay, d) > 60) d = new Date(nay.getFullYear() + 1, thang - 1, ngay);
  return d;
}

// Lấy hạn trong một câu: ưu tiên ngày đứng sau "trước, hạn, chậm nhất, đến", không thì ngày cuối cùng.
function timHan(cau) {
  const s = cau.toLowerCase()
    .replace(/(lớp|khối)\s*\d\s*\/\s*\d{1,2}(\s*(,|và|-)\s*\d\s*\/\s*\d{1,2})*/g, ' ');
  const ds = [];
  const them = (vt, d) => { if (d) ds.push({ d, uuTien: /(trước|hạn|chậm nhất|đến|hết)[^.;]{0,25}$/.test(s.slice(0, vt)) }); };
  let m;
  const kieu1 = /(?<![\d/.])(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}))?(?![\d])/g;
  while ((m = kieu1.exec(s))) them(m.index, taoNgay(+m[1], +m[2], +m[3] || 0));
  const kieu2 = /(?:ngày|trước|hạn)\s*:?\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})(?:\s*[.\-]\s*(\d{4}))?(?![\d])/g;
  while ((m = kieu2.exec(s))) them(m.index + m[0].search(/\d/), taoNgay(+m[1], +m[2], +m[3] || 0));
  const kieu3 = /(?<!\d)(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+năm\s+(\d{4}))?/g;
  while ((m = kieu3.exec(s))) them(m.index, taoNgay(+m[1], +m[2], +m[3] || 0));
  if (ds.length) {
    const uu = ds.filter(x => x.uuTien);
    return iso((uu.length ? uu : ds).reduce((a, b) => (b.d > a.d ? b : a)).d);
  }
  const nay = homNay(), co = ds2 => tuKhoa(ds2).test(s);
  if (co('hôm nay|sáng nay|trưa nay|chiều nay|tối nay|trong ngày')) return iso(nay);
  if (co('ngày mốt|ngày kia')) return iso(cong(nay, 2));
  if (co('ngày mai|sáng mai|trưa mai|chiều mai|tối mai') || /(?<!(cô|thầy|chị|em|bạn) )(?<!\p{L})mai(?!\p{L})/u.test(cau)) return iso(cong(nay, 1));
  const thu = /(?<!\p{L})(?:(?:thứ|t)\s*([2-7])|thứ (hai|ba|tư|năm|sáu|bảy)|(chủ nhật|cn))(?!\p{L}|\d)/u.exec(s);
  const sau = co('tuần sau|tuần tới') ? 7 : 0;
  if (thu) {
    const so = thu[3] ? 6 : thu[1] ? thu[1] - 2 : ['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'].indexOf(thu[2]);
    return iso(cong(nay, sau ? 7 - thuCua(nay) + so : (so - thuCua(nay) + 7) % 7));
  }
  if (co('cuối tuần')) return iso(cong(nay, sau + (5 - thuCua(nay) + 7) % 7));
  return null;
}

// Ghép các dòng bị ngắt giữa câu (chữ đọc từ hình, PDF) rồi tách thành từng câu.
function tachCau(chu) {
  const dong2 = [];
  for (let d of chu.normalize('NFC').split(/\r?\n/)) {
    d = d.replace(/[ \t ]+/g, ' ').trim();
    if (!d) { dong2.push(''); continue; }
    // bộ đọc hình hay chen dòng trống giữa câu, nên dòng chữ thường thì nối vào dòng có chữ gần nhất
    let i = dong2.length - 1;
    if (/^\p{Ll}/u.test(d)) while (i > 0 && !dong2[i]) i--;
    const cu = dong2[i];
    if (cu && !/[.!?;:]$/.test(cu) && (/^\p{Ll}/u.test(d) || (/^\d/.test(d) && /(ngày|trước|đến|hạn|lúc|tháng|năm)$/iu.test(cu)))) { dong2.length = i; dong2.push(cu + ' ' + d); }
    else dong2.push(d);
  }
  return dong2.flatMap(d => d.split(/(?<=[^\d\s][.!?;])\s+(?=[\p{Lu}\d\-–•+*])|(?<=\d{4}[.!?;])\s+(?=\p{Lu})/u))
    .map(c => c.replace(/^\s*(?:[-–—*•+▪●»>]+|\d{1,2}[.)](?!\d)|[a-zđ][.)])\s*/iu, '').trim())
    .filter(c => c.length >= 8 && /\p{L}{2}/u.test(c));
}

function locViec(chu) {
  const chon = [], khac = [];
  for (let cau of tachCau(chu)) {
    if (BO_DONG.test(cau)) continue;
    cau = cau.replace(/^(kính )?(thưa|chào|gửi)?\s*(quý )?(thầy,? cô|thầy cô|các cô|các thầy cô)( giáo)?( ơi| ạ)?\s*[,!:.]\s*/iu, '');
    if (cau.length < 8) continue;
    cau = cau[0].toUpperCase() + cau.slice(1);
    const han = timHan(cau);
    const viec = { noi: cau.replace(/[.;,]+$/, ''), han };
    if (/^(thời gian|hạn nộp|hạn cuối|hạn chót|hạn)\s*[:\-]/iu.test(cau) && han && chon.length && !chon[chon.length - 1].han) {
      chon[chon.length - 1].han = han;
      continue;
    }
    let diem = (MANH.test(cau) ? 2 : 0) + (NHE.test(cau) ? 1 : 0) + (han ? 1 : 0);
    if (/\?\s*$/.test(cau)) diem -= 1;
    if (BAO_LAI.test(cau) && cau.length < 60) diem = 0;
    (diem >= 2 ? chon : khac).push(viec);
  }
  return { chon, khac };
}

// ---------- đọc tệp ra chữ
async function moZip(tep) {
  const b = new Uint8Array(await tep.arrayBuffer()), v = new DataView(b.buffer);
  let i = b.length - 22;
  while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error('Tệp bị hỏng hoặc không đúng loại.');
  const muc = new Map();
  let p = v.getUint32(i + 16, true);
  for (let n = v.getUint16(i + 10, true); n > 0; n--) {
    const dai = v.getUint16(p + 28, true);
    muc.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + dai)), { cach: v.getUint16(p + 10, true), co: v.getUint32(p + 20, true), o: v.getUint32(p + 42, true) });
    p += 46 + dai + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return {
    ten: [...muc.keys()],
    async xml(ten) {
      const m = muc.get(ten);
      if (!m) return null;
      const dau = m.o + 30 + v.getUint16(m.o + 26, true) + v.getUint16(m.o + 28, true);
      let luong = new Blob([b.subarray(dau, dau + m.co)]).stream();
      if (m.cach === 8) luong = luong.pipeThrough(new DecompressionStream('deflate-raw'));
      return new DOMParser().parseFromString(await new Response(luong).text(), 'application/xml');
    },
  };
}
const the = (x, ten) => [...x.getElementsByTagNameNS('*', ten)];

async function docWord(tep) {
  const x = await (await moZip(tep)).xml('word/document.xml');
  if (!x) throw new Error('Tệp Word này không đọc được.');
  const chuDoan = p => the(p, '*').map(n => n.localName === 't' ? n.textContent : n.localName === 'tab' || n.localName === 'br' ? ' ' : '').join('');
  const ra = [];
  const di = n => {
    if (n.localName === 'p') return ra.push(chuDoan(n), '');
    if (n.localName === 'tr') return ra.push([...n.children].filter(c => c.localName === 'tc').map(c => the(c, 'p').map(chuDoan).join(' ')).filter(Boolean).join(' - '), '');
    [...n.children].forEach(di);
  };
  di(x.documentElement);
  return ra.join('\n');
}

async function docExcel(tep) {
  const z = await moZip(tep);
  const chung = await z.xml('xl/sharedStrings.xml'), kieu = await z.xml('xl/styles.xml');
  const chuoi = chung ? the(chung, 'si').map(si => the(si, 't').map(t => t.textContent).join('')) : [];
  const rieng = new Map(kieu ? the(kieu, 'numFmt').map(n => [+n.getAttribute('numFmtId'), n.getAttribute('formatCode')]) : []);
  const xfs = kieu && the(kieu, 'cellXfs')[0] ? the(the(kieu, 'cellXfs')[0], 'xf').map(x => +x.getAttribute('numFmtId')) : [];
  const laNgay = id => (id >= 14 && id <= 17) || id === 22 || /d|y/i.test((rieng.get(id) || '').replace(/"[^"]*"|\[[^\]]*\]/g, ''));
  const ra = [];
  for (const ten of z.ten.filter(t => /^xl\/worksheets\/sheet\d+\.xml$/.test(t))) {
    for (const hang of the(await z.xml(ten), 'row')) {
      const o = the(hang, 'c').map(c => {
        const loai = c.getAttribute('t'), v = the(c, 'v')[0];
        if (loai === 'inlineStr') return the(c, 't').map(t => t.textContent).join('');
        if (!v) return '';
        if (loai === 's') return chuoi[+v.textContent] || '';
        const so = +v.textContent;
        if ((!loai || loai === 'n') && so > 40000 && so < 60000 && laNgay(xfs[+c.getAttribute('s')])) {
          const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(so) * 86400000);
          return d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
        }
        return v.textContent;
      }).filter(s => s.trim());
      if (o.length) ra.push(o.join(' - ').replace(/\s+/g, ' '), '');
    }
  }
  return ra.join('\n');
}

let boHinh = null;
function taiBoDocHinh() {
  return window.Tesseract ? Promise.resolve() : boHinh || (boHinh = new Promise((duoc, hong) => {
    const s = e('script', { src: CDN_HINH, crossorigin: 'anonymous' });
    s.onload = duoc;
    s.onerror = () => { boHinh = null; s.remove(); hong(new Error('Chưa tải được bộ đọc hình. Lần đầu cần có mạng.')); };
    document.head.append(s);
  }));
}

// Phóng hình nhỏ, thu hình quá lớn, đổi sang xám; hình nền tối thì đảo lại cho dễ đọc.
function chuanHinh(nguon, rong0, cao0) {
  const tl = rong0 < 1000 ? 2 : Math.min(1, 2200 / Math.max(rong0, cao0));
  const c = document.createElement('canvas');
  c.width = Math.round(rong0 * tl); c.height = Math.round(cao0 * tl);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(nguon, 0, 0, c.width, c.height);
  const a = g.getImageData(0, 0, c.width, c.height), p = a.data;
  let tong = 0;
  for (let i = 0; i < p.length; i += 4) { const x = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; p[i] = p[i + 1] = p[i + 2] = x; tong += x; }
  if (tong / (p.length / 4) < 110) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i];
  g.putImageData(a, 0, 0);
  return c;
}

async function docCacHinh(ds, tien) {
  tien('Đang chuẩn bị bộ đọc hình (lần đầu hơi lâu)...');
  await taiBoDocHinh();
  let so = 0;
  const tho = await Tesseract.createWorker('vie', 1, { logger: m => { if (m.status === 'recognizing text') tien('Đang đọc hình ' + so + '/' + ds.length + ': ' + Math.round(m.progress * 100) + '%'); } });
  try {
    const ra = [];
    for (const lay of ds) { so++; ra.push((await tho.recognize(await lay())).data.text); }
    return ra.join('\n\n');
  } finally { await tho.terminate(); }
}

const hinhTuTep = tep => async () => {
  let anh;
  try { anh = await createImageBitmap(tep, { imageOrientation: 'from-image' }); }
  catch (x) { throw new Error('Chưa mở được hình "' + tep.name + '". Chụp màn hình lại hoặc đổi sang JPG, PNG.'); }
  return chuanHinh(anh, anh.width, anh.height);
};

async function docPdf(tep, tien) {
  tien('Đang mở tệp PDF...');
  let pdfjs;
  try { pdfjs = await import(CDN_PDF + 'pdf.min.mjs'); }
  catch (x) { throw new Error('Chưa tải được bộ đọc PDF. Lần đầu cần có mạng.'); }
  pdfjs.GlobalWorkerOptions.workerSrc = CDN_PDF + 'pdf.worker.min.mjs';
  const tl = await pdfjs.getDocument({ data: await tep.arrayBuffer(), isEvalSupported: false }).promise;
  const trang = Math.min(tl.numPages, 15), ra = [], quet = [];
  for (let n = 1; n <= trang; n++) {
    const t = await tl.getPage(n), nd = await t.getTextContent();
    const chu = nd.items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('');
    if (chu.replace(/\s/g, '').length > 30) ra.push(chu);
    else quet.push(async () => {                                   // trang quét: vẽ ra rồi đọc như hình
      const kh = t.getViewport({ scale: 2 }), c = document.createElement('canvas');
      c.width = kh.width; c.height = kh.height;
      await t.render({ canvasContext: c.getContext('2d'), viewport: kh }).promise;
      return chuanHinh(c, c.width, c.height);
    });
  }
  if (quet.length) ra.push(await docCacHinh(quet, tien));
  if (tl.numPages > trang) ra.push('Tệp dài ' + tl.numPages + ' trang, mới đọc ' + trang + ' trang đầu.');
  return ra.join('\n\n');
}

async function docCacTep(tepDs, tien) {
  const hinh = [], ra = [];
  for (const t of tepDs) {
    const duoi = (/\.([a-z0-9]+)$/i.exec(t.name) || ['', ''])[1].toLowerCase();
    tien('Đang đọc ' + t.name + '...');
    if (t.type.startsWith('image/')) hinh.push(hinhTuTep(t));
    else if (duoi === 'pdf' || t.type === 'application/pdf') ra.push(await docPdf(t, tien));
    else if (duoi === 'docx') ra.push(await docWord(t));
    else if (duoi === 'xlsx' || duoi === 'xlsm') ra.push(await docExcel(t));
    else if (duoi === 'txt' || duoi === 'csv') ra.push(await t.text());
    else throw new Error('Chưa đọc được "' + t.name + '". Với tệp .doc, .xls đời cũ: mở ra, chép chữ rồi dán vào ô, hoặc lưu lại thành .docx, .xlsx.');
  }
  if (hinh.length) ra.push(await docCacHinh(hinh, tien));
  return ra.join('\n\n');
}

// ---------- hộp thoại
let lanDoc = 0;                                                    // đóng hộp giữa chừng thì bỏ kết quả cũ
function hopLoc(chuSan) {
  const chu = e('textarea', { rows: 7, placeholder: 'Dán tin nhắn Zalo, thông báo vào đây...' });
  chu.value = chuSan || '';
  const tinh = e('p', { class: 'ghi', role: 'status' });
  const chonTep = (accept, lenh) => {
    const o = e('input', { type: 'file', accept, multiple: true });
    o.onchange = () => { if (o.files.length) lenh([...o.files]); };
    o.click();
  };
  const xuLy = async tepDs => {
    const lan = ++lanDoc, tien = s => { if (lan === lanDoc) tinh.textContent = s; };
    try {
      const kq = await docCacTep(tepDs, tien);
      if (lan !== lanDoc || !$('hop').open) return;
      if (!kq.trim()) return tien('Không thấy chữ nào. Chụp rõ, thẳng hơn rồi thử lại.');
      hopChon([chu.value, kq].filter(s => s.trim()).join('\n\n'));
    } catch (x) { tien(x.message || 'Chưa đọc được.'); }
  };
  chu.onpaste = ev => {
    const ds = [...(ev.clipboardData ? ev.clipboardData.files : [])];
    if (ds.length) { ev.preventDefault(); xuLy(ds); }
  };
  mo('Gửi tin nhắn, văn bản để lọc việc', chu,
    e('div', { class: 'nut-doc' },
      nut('📷 Chọn hình chụp tin nhắn, thông báo', () => chonTep('image/*', xuLy)),
      nut('📄 Chọn tệp PDF, Word, Excel', () => chonTep('.pdf,.docx,.xlsx,.xlsm,.txt,.csv,.doc,.xls', xuLy))),
    tinh,
    e('p', { class: 'ghi' }, 'Hình và tệp được đọc ngay trên máy của cô, không gửi đi đâu.'),
    e('div', { class: 'nut-hang' }, nut('Lọc việc', () => chu.value.trim() ? hopChon(chu.value) : chu.focus(), 'chinh'), nut('Đóng', () => { lanDoc++; dong(); })));
}

function hopChon(chuGoc) {
  const { chon, khac } = locViec(chuGoc);
  const hang = [];
  const veHang = (v, danh) => {
    const tich = e('input', { type: 'checkbox', 'aria-label': 'Lấy việc này' }); tich.checked = danh;
    const noi = e('textarea', { rows: 2, 'aria-label': 'Nội dung việc' }); noi.value = v.noi;
    const han = e('input', { type: 'date', 'aria-label': 'Hạn', value: v.han || '' });
    hang.push({ tich, noi, han });
    tich.onchange = dem;
    return e('div', { class: 'chon-viec' }, tich, e('div', null, noi, han));
  };
  const them = nut('', () => {
    let n = 0, trung = 0;
    for (const h of hang) {
      const noi = h.noi.value.trim(), han = h.han.value || null;
      if (!h.tich.checked || !noi) continue;
      if (duLieu.viec.some(v => !v.xong && v.noi_dung === noi && v.han === han)) { trung++; continue; }
      duLieu.viec.push({ id: maMoi(), noi_dung: noi, han, muc: null, nguon: 'tự thêm', xong: null });
      n++;
    }
    dong(); luu();
    bao('Đã thêm', 'Thêm ' + n + ' việc vào tờ.' + (trung ? ' Bỏ qua ' + trung + ' việc đã có sẵn.' : ''));
  }, 'chinh');
  function dem() {
    const n = hang.filter(h => h.tich.checked).length;
    them.textContent = 'Thêm ' + n + ' việc vào tờ'; them.disabled = !n;
  }
  const dsChon = chon.map(v => veHang(v, true)), dsKhac = khac.slice(0, 60).map(v => veHang(v, false));
  mo('Chọn việc để thêm',
    e('p', { class: 'ghi' }, chon.length ? 'Máy tìm được ' + chon.length + ' việc. Xem lại chữ và ngày, bỏ dấu tích ở dòng không cần.' : 'Máy chưa thấy câu nào rõ là việc phải làm. Mở phần "Câu khác" bên dưới để chọn.'),
    ...dsChon,
    dsKhac.length ? e('details', null, e('summary', null, 'Câu khác (' + dsKhac.length + ') - sót việc thì tích ở đây'), ...dsKhac) : null,
    e('details', null, e('summary', null, 'Xem chữ máy đọc được'), e('p', { class: 'goc' }, chuGoc)),
    e('div', { class: 'nut-hang' }, them, nut('Quay lại', () => hopLoc(chuGoc)), nut('Đóng', dong)));
  dem();
  $('hop').scrollTop = 0;
}

$('nutLoc').onclick = () => hopLoc();
$('hop').addEventListener('close', () => lanDoc++);
