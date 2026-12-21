import {Unzip, UnzipInflate} from 'fflate';

export const supportsOfficeText = (name: string) => /\.(docx|pptx|ppsx)$/i.test(name);

// Extract only the visible document or slide text. Never execute macros,
// render embedded HTML or request external links from an attachment.
export async function officeText(file: Blob, name: string) {
  if (!supportsOfficeText(name) || file.size > 32 * 1024 ** 2) throw Error('Unsupported document');
  const slides = !/\.docx$/i.test(name);
  const entries = new Map<string, string>();
  let extracted = 0;
  const unzip = new Unzip(entry => {
    if (!(slides ? /^ppt\/slides\/slide\d+\.xml$/.test(entry.name) : entry.name==='word/document.xml')) return;
    let xml = '';
    const decoder = new TextDecoder('utf-8',{fatal:true});
    entry.ondata = (err,chunk,final) => {
      if (err) throw err;
      extracted += chunk.length;
      if (extracted > 12*1024**2 || entries.size >= 250) throw Error('Preview limit exceeded');
      xml += decoder.decode(chunk,{stream:!final});
      if (!final) return;
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Invalid document');
      const doc = new DOMParser().parseFromString(xml,'application/xml');
      if (doc.querySelector('parsererror')) throw Error('Invalid XML');
      const paragraphs = Array.from(doc.getElementsByTagNameNS('*','p'), p =>
        Array.from(p.getElementsByTagNameNS('*','t'), t => t.textContent).join(''));
      entries.set(entry.name, paragraphs.filter(Boolean).join('\n'));
    };
    entry.start();
  });
  unzip.register(UnzipInflate);
  const bytes = new Uint8Array(await file.arrayBuffer());
  for (let offset=0;offset<bytes.length;offset+=8192) {
    unzip.push(bytes.subarray(offset,offset+8192),offset+8192>=bytes.length);
  }
  const text = [...entries].sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true}))
    .map(([,content],i)=>slides?'Slide '+(i+1)+'\n'+content:content).join('\n\n');
  if (!text.trim()) throw Error('No document text');
  return text.length > 250000 ? text.slice(0,250000)+'\n… Download to read the rest.' : text;
}
