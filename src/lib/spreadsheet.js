// 📄 파일 읽기 — 교사가 올린 CSV·TXT·엑셀(xlsx)을 글자(표)로 바꾼다.
//
// 엑셀 파일은 라이브러리 없이 읽는다: xlsx 는 zip 이므로 중앙 디렉터리를 읽어
// `xl/sharedStrings.xml`(공유 문자열)과 첫 워크시트 XML 의 셀만 뽑는다.
// (압축 해제는 브라우저 기본 DecompressionStream('deflate-raw')를 쓴다.)
// 못 읽는 환경이면 선생님께 "엑셀에서 [다른 이름으로 저장 → CSV]" 안내를 보여 준다.

const TE = new TextDecoder("utf-8");

function decodeText(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder("utf-8").decode(bytes.subarray(3));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  const broken = (utf8.match(/\uFFFD/g) || []).length;
  const highLatin = (utf8.match(/[\u0080-\u00ff]/g) || []).length;
  // 한국 엑셀의 기본 CSV 저장(CP949)은 UTF-8 로 읽으면 깨진다 → EUC-KR 로 다시 읽는다.
  if (broken || highLatin > Math.max(2, utf8.length * 0.05)) {
    try {
      return new TextDecoder("euc-kr").decode(bytes);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

function readEocd(view) {
  const max = Math.max(0, view.byteLength - 66000);
  for (let i = view.byteLength - 22; i >= max; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  return -1;
}

function unzipEntries(buffer) {
  const view = new DataView(buffer);
  const u8 = new Uint8Array(buffer);
  const eocd = readEocd(view);
  if (eocd < 0) throw new Error("엑셀 파일 구조를 읽지 못했습니다.");
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > u8.length || view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = TE.decode(u8.subarray(offset + 46, offset + 46 + nameLength));
    if (localOffset > 0 && localOffset + 30 <= u8.length) {
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      entries.set(name, { method, bytes: u8.subarray(start, start + compressedSize) });
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("이 브라우저에서는 엑셀 파일을 바로 읽을 수 없습니다. 엑셀에서 [다른 이름으로 저장 → CSV]로 저장해 올려 주세요.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function entryText(entries, name) {
  const entry = entries.get(name);
  if (!entry) return "";
  const bytes = entry.method === 0 ? entry.bytes : await inflateRaw(entry.bytes);
  return TE.decode(bytes);
}

const XML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function unescapeXml(text) {
  return String(text || "").replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, (match, code) => {
    if (code[0] === "#") {
      const value = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    return XML_ENTITIES[code] ?? match;
  });
}

function textsOf(xml) {
  const out = [];
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let match = re.exec(xml);
  while (match) {
    out.push(unescapeXml(match[1]));
    match = re.exec(xml);
  }
  return out.join("");
}

function columnIndex(ref) {
  const letters = String(ref || "").replace(/[^A-Z]/gi, "").toUpperCase();
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return Math.max(0, index - 1);
}

function rowsFromSheet(xml, shared) {
  const rows = [];
  const rowRe = /<row[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch = rowRe.exec(xml);
  while (rowMatch) {
    const cells = [];
    const cellRe = /<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch = cellRe.exec(rowMatch[1]);
    while (cellMatch) {
      const attrs = cellMatch[1] || "";
      const body = cellMatch[2] || "";
      const ref = (attrs.match(/r="([A-Z]+\d+)"/i) || [])[1] || "";
      const type = (attrs.match(/t="([^"]+)"/) || [])[1] || "";
      let value = "";
      if (type === "s") {
        const index = Number(unescapeXml((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || ""));
        value = Number.isFinite(index) ? shared[index] || "" : "";
      } else if (type === "inlineStr") {
        value = textsOf(body);
      } else {
        const raw = unescapeXml((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || "");
        value = raw;
      }
      const column = ref ? columnIndex(ref) : cells.length;
      cells[column] = String(value ?? "").replace(/\r?\n/g, " ").trim();
      cellMatch = cellRe.exec(rowMatch[1]);
    }
    if (cells.some((cell) => cell)) {
      rows.push(Array.from(cells, (cell) => cell ?? ""));
    }
    rowMatch = rowRe.exec(xml);
  }
  return rows;
}

/** 엑셀 파일(arrayBuffer) → 표 글자(tab 구분). */
export async function xlsxToText(buffer) {
  const entries = unzipEntries(buffer);
  const sharedXml = await entryText(entries, "xl/sharedStrings.xml");
  const shared = [];
  if (sharedXml) {
    const siRe = /<si>([\s\S]*?)<\/si>/g;
    let match = siRe.exec(sharedXml);
    while (match) {
      shared.push(textsOf(match[1]));
      match = siRe.exec(sharedXml);
    }
  }
  const sheetName =
    [...entries.keys()].find((name) => /^xl\/worksheets\/sheet1\.xml$/.test(name)) ||
    [...entries.keys()].find((name) => /^xl\/worksheets\/.*\.xml$/.test(name)) ||
    "";
  if (!sheetName) throw new Error("엑셀 파일에서 첫 번째 시트를 찾지 못했습니다.");
  const sheetXml = await entryText(entries, sheetName);
  const rows = rowsFromSheet(sheetXml, shared);
  return rows.map((row) => row.join("\t")).join("\n");
}

/** 파일(File) → 표 글자. csv·txt·tsv 는 그대로, xlsx 는 위 함수로. */
export async function fileToText(file) {
  const name = String(file?.name || "").toLowerCase();
  const buffer = await file.arrayBuffer();
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) return xlsxToText(buffer);
  if (name.endsWith(".xls")) {
    throw new Error("예전 엑셀(.xls) 파일은 읽을 수 없습니다. 엑셀에서 [다른 이름으로 저장 → CSV 또는 Excel 통합 문서(.xlsx)]로 저장해 올려 주세요.");
  }
  return decodeText(buffer);
}
