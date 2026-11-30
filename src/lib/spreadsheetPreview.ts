export type SpreadsheetSheetPreview = {
  name: string;
  headers: string[];
  rows: string[][];
  csvText: string;
  truncated: boolean;
};

export const MAX_SPREADSHEET_PREVIEW_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 500;
const MAX_COLUMNS = 50;

export async function readSpreadsheetPreview(file: Blob, fileName: string): Promise<SpreadsheetSheetPreview[]> {
  if (file.size > MAX_SPREADSHEET_PREVIEW_BYTES) {
    throw new Error('This spreadsheet is too large to preview. Download it to open the full file.');
  }

  const { read, utils } = await import('xlsx');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = fileName.toLowerCase().split('.').pop();
  const sheetRows = MAX_ROWS + 2; // Header plus one extra row to detect truncation.
  const delimited = extension === 'csv' || extension === 'tsv';

  let workbook;
  if (delimited) {
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    workbook = read(text, { type: 'string', FS: extension === 'tsv' ? '\t' : ',', raw: true, sheetRows });
  } else {
    const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
    const compoundFile = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
    const legacyBiff = bytes[0] === 0x09 && [0x00, 0x02, 0x04, 0x08].includes(bytes[1]);
    if (!zip && !(extension === 'xls' && (compoundFile || legacyBiff))) {
      throw new Error('The attachment is not a readable workbook.');
    }
    workbook = read(bytes, { type: 'array', sheetRows, cellFormula: false, cellHTML: false });
  }

  return workbook.SheetNames.map(name => {
    const sheet = workbook.Sheets[name];
    const ref = sheet?.['!ref'];
    if (!ref) return { name, headers: [], rows: [], csvText: '', truncated: false };

    const range = utils.decode_range(ref);
    const truncated = range.e.r - range.s.r > MAX_ROWS || range.e.c - range.s.c >= MAX_COLUMNS;
    range.e.r = Math.min(range.e.r, range.s.r + MAX_ROWS);
    range.e.c = Math.min(range.e.c, range.s.c + MAX_COLUMNS - 1);
    const [headers = [], ...rows] = utils.sheet_to_json<string[]>(sheet, {
      header: 1, range, raw: false, defval: '', blankrows: true,
    });
    const csvText = utils.sheet_to_csv({ ...sheet, '!ref': utils.encode_range(range) });
    return { name, headers, rows, csvText, truncated };
  });
}
