import * as XLSX from "xlsx";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const UNIDADES = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
];

const DEZ_A_DEZENOVE = [
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];

const DEZENAS = [
  "",
  "",
  "vinte",
  "trinta",
  "quarenta",
  "cinquenta",
  "sessenta",
  "setenta",
  "oitenta",
  "noventa",
];

const CENTENAS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

export function normalizarPlaca(texto: string): string {
  return String(texto || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 12);
}

export function normalizarCpfDigits(texto: string): string {
  return String(texto || "").replace(/\D/g, "");
}

export function formatarCpf(texto: string): string {
  const digits = normalizarCpfDigits(texto).slice(0, 11);
  if (digits.length !== 11) return String(texto || "").trim();
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

export function limparNomeArquivo(texto: string): string {
  const limpo = String(texto || "")
    .replace(/[^A-Za-z0-9À-ÿ _.-]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return (limpo || "notificacao").slice(0, 120);
}

export function parseValorMonetario(valor: string | number): number {
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : 0;
  }
  let s = String(valor || "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!s) return 0;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  const n = Number.parseFloat(s);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

export function formatarMoeda(valor: string | number): string {
  const num = parseValorMonetario(valor);
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function inteiroExtenso(n: number): string {
  const v = Math.floor(Math.abs(n));
  if (v < 10) return UNIDADES[v];
  if (v < 20) return DEZ_A_DEZENOVE[v - 10];
  if (v < 100) {
    const dezena = Math.floor(v / 10);
    const unidade = v % 10;
    return unidade === 0
      ? DEZENAS[dezena]
      : `${DEZENAS[dezena]} e ${UNIDADES[unidade]}`;
  }
  if (v === 100) return "cem";
  if (v < 1000) {
    const centena = Math.floor(v / 100);
    const resto = v % 100;
    return resto === 0
      ? CENTENAS[centena]
      : `${CENTENAS[centena]} e ${inteiroExtenso(resto)}`;
  }
  if (v < 1_000_000) {
    const milhares = Math.floor(v / 1000);
    const resto = v % 1000;
    const prefixo = milhares === 1 ? "mil" : `${inteiroExtenso(milhares)} mil`;
    if (resto === 0) return prefixo;
    const conector = resto < 100 || resto % 100 === 0 ? " e " : " ";
    return `${prefixo}${conector}${inteiroExtenso(resto)}`;
  }
  const milhoes = Math.floor(v / 1_000_000);
  const resto = v % 1_000_000;
  const prefixo =
    milhoes === 1 ? "um milhão" : `${inteiroExtenso(milhoes)} milhões`;
  if (resto === 0) return prefixo;
  const conector = resto < 100 || resto % 100 === 0 ? " e " : " ";
  return `${prefixo}${conector}${inteiroExtenso(resto)}`;
}

export function moedaExtenso(valor: string | number): string {
  const num = parseValorMonetario(valor);
  const totalCentavos = Math.round(num * 100);
  const reais = Math.floor(totalCentavos / 100);
  const centavos = totalCentavos % 100;

  const partes: string[] = [];
  if (reais > 0) {
    partes.push(`${inteiroExtenso(reais)} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos > 0) {
    partes.push(
      `${inteiroExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`
    );
  }
  if (partes.length === 0) {
    partes.push("zero real");
  }
  return partes.join(" e ").toUpperCase();
}

export function formatarDataCurta(cidadeUf: string, date = new Date()): string {
  const dia = String(date.getDate()).padStart(2, "0");
  const mes = String(date.getMonth() + 1).padStart(2, "0");
  const ano = date.getFullYear();
  return `${cidadeUf}, ${dia}/${mes}/${ano}`;
}

export function formatarDataExtenso(
  cidadeUf: string,
  date = new Date()
): string {
  const dia = String(date.getDate()).padStart(2, "0");
  const mes = MESES[date.getMonth()];
  const ano = date.getFullYear();
  return `${cidadeUf}, ${dia} de ${mes} de ${ano}`;
}

export function mesReferenciaAtual(date = new Date()): string {
  const mes = MESES[date.getMonth()];
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)}/${date.getFullYear()}`;
}

export function titleCase(texto: string): string {
  const lower = String(texto || "").toLowerCase().trim();
  const conectivos = new Set(["de", "da", "do", "das", "dos", "e"]);
  return lower
    .split(/\s+/)
    .filter(Boolean)
    .map((palavra, idx) => {
      if (idx > 0 && conectivos.has(palavra)) return palavra;
      return palavra.charAt(0).toUpperCase() + palavra.slice(1);
    })
    .join(" ");
}

function decodeTextBuffer(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

export async function readCsvFileText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return decodeTextBuffer(buffer);
}

function isBinarySpreadsheetBuffer(buffer: ArrayBuffer, fileName: string): boolean {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 4) {
    // OLE2 Compound Document (.xls BIFF8)
    if (
      bytes[0] === 0xd0 &&
      bytes[1] === 0xcf &&
      bytes[2] === 0x11 &&
      bytes[3] === 0xe0
    ) {
      return true;
    }
    // ZIP / OpenXML (.xlsx, .xlsm, .ods)
    if (
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 0x03 &&
      bytes[3] === 0x04
    ) {
      return true;
    }
  }
  const lower = fileName.toLowerCase();
  return (
    lower.endsWith(".xls") ||
    lower.endsWith(".xlsx") ||
    lower.endsWith(".xlsm") ||
    lower.endsWith(".ods")
  );
}

function normalizeCsvHeader(header: string): string {
  return String(header || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function matrixToRecords(matrix: unknown[][]): Record<string, string>[] {
  const nonEmptyRows = matrix
    .map((row) => row.map((cell) => String(cell ?? "").trim()))
    .filter((row) => row.some((cell) => cell !== ""));

  if (nonEmptyRows.length < 2) return [];

  // Encontra a primeira linha com pelo menos 2 colunas preenchidas (ignora eventual linha de título)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, nonEmptyRows.length - 1); i++) {
    const filled = nonEmptyRows[i].filter((c) => c !== "").length;
    if (filled >= 2) {
      headerIdx = i;
      break;
    }
  }

  const headers = nonEmptyRows[headerIdx].map((h) => normalizeCsvHeader(h));
  const records: Record<string, string>[] = [];

  for (let r = headerIdx + 1; r < nonEmptyRows.length; r++) {
    const row = nonEmptyRows[r];
    if (row.every((c) => c === "")) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = row[idx] ?? "";
    });
    records.push(obj);
  }
  return records;
}

export async function readSpreadsheetRecords(
  file: File
): Promise<Record<string, string>[]> {
  const buffer = await file.arrayBuffer();
  if (isBinarySpreadsheetBuffer(buffer, file.name)) {
    const wb = XLSX.read(buffer, { type: "array" });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) return [];
    const ws = wb.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: "",
      raw: false,
    });
    return matrixToRecords(matrix);
  }
  const text = decodeTextBuffer(buffer);
  return parseCsvRecords(text);
}

function detectCsvDelimiter(firstLine: string): string {
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  let inQuotes = false;

  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semicolons++;
      else if (ch === "\t") tabs++;
    }
  }

  if (semicolons > commas && semicolons >= tabs) return ";";
  if (tabs > commas && tabs > semicolons) return "\t";
  return ",";
}

export function parseCsvRecords(csvText: string): Record<string, string>[] {
  const cleanText = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleanText) return [];

  const firstNewline = cleanText.search(/\r?\n|\r/);
  const firstLine =
    firstNewline === -1 ? cleanText : cleanText.slice(0, firstNewline);
  const delimiter = detectCsvDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (char === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i++;
    } else if (char === "\n" || char === "\r") {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((row) => row.some((cell) => cell !== ""));
  if (nonEmptyRows.length < 2) return [];

  const headers = nonEmptyRows[0].map((h) => normalizeCsvHeader(h));
  const records: Record<string, string>[] = [];

  for (let r = 1; r < nonEmptyRows.length; r++) {
    const row = nonEmptyRows[r];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = row[idx] ?? "";
    });
    records.push(obj);
  }
  return records;
}

export function gerarCsvString(
  headers: string[],
  rows: (string | boolean | number)[][]
): string {
  const escapeCell = (val: string | boolean | number) => {
    const s = String(val ?? "");
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];
  return "\uFEFF" + lines.join("\n");
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = "text/csv;charset=utf-8;"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
