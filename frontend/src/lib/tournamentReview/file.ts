import { Unzip, UnzipInflate, unzipSync } from "fflate";

const MAX_TEXT = 4 * 1024 * 1024;
const MAX_ZIP = 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

export async function readHistoryFile(file: File) {
  const extension = file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase();
  if (!file.name.includes(".") || (extension !== "txt" && extension !== "zip")) throw Error("Choose a GGPoker TXT or ZIP file.");
  if (file.size > (extension === "zip" ? MAX_ZIP : MAX_TEXT)) throw Error("The file is too large for this preview.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (extension === "txt") return decoder.decode(bytes);

  const archive = new DataView(bytes.buffer);
  if (bytes.length < 30 || archive.getUint32(0, true) !== 0x04034b50 || (archive.getUint16(6, true) & 1)) {
    throw Error("Choose a ZIP with one unencrypted TXT file.");
  }
  let name = "";
  let expectedSize = 0;
  unzipSync(bytes, { filter(entry) {
    if (name || !/^[^/:\\\x00]+\.txt$/i.test(entry.name)) throw Error("The ZIP must contain exactly one TXT file.");
    if (entry.originalSize > MAX_TEXT) throw Error("The extracted TXT is too large.");
    name = entry.name;
    expectedSize = entry.originalSize;
    return false;
  } });
  let entries = 0;
  let finished = false;
  let size = 0;
  const chunks: Uint8Array[] = [];
  const unzip = new Unzip((entry) => {
    entries++;
    if (entries !== 1 || entry.name !== name) throw Error("The ZIP must contain exactly one TXT file.");
    if ((entry.originalSize ?? 0) > MAX_TEXT) throw Error("The extracted TXT is too large.");
    entry.ondata = (error, data, final) => {
      if (error) throw Error("The ZIP file could not be read.");
      size += data.length;
      if (size > MAX_TEXT) throw Error("The extracted TXT is too large.");
      chunks.push(data);
      finished = final;
    };
    entry.start();
  });
  unzip.register(UnzipInflate);
  for (let offset = 0; offset < bytes.length; offset += 4096) {
    const end = Math.min(bytes.length, offset + 4096);
    unzip.push(bytes.subarray(offset, end), end === bytes.length);
  }
  if (!finished || !size || size !== expectedSize) throw Error("No complete TXT file was found inside the ZIP.");
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return decoder.decode(output);
}
