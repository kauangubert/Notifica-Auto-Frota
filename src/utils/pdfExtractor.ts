import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { formatarMoeda, normalizarPlaca } from "./formatters";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface CamposExtraidosAuto {
  auto_infracao: string;
  cod_infracao: string;
  tipo_infracao: string;
  data_infracao: string;
  valor_multa: string;
  placa: string;
  marca: string;
  modelo: string;
  ano: string;
  local_infracao: string;
}

export interface PdfExtractionResult {
  texto: string;
  campos: CamposExtraidosAuto;
}

interface SpatialCell {
  page: number;
  x: number;
  xEnd: number;
  y: number;
  height: number;
  text: string;
  colLeft: number;
  colRight: number;
}

interface RawPosItem {
  str: string;
  x: number;
  xEnd: number;
  y: number;
  height: number;
  hasEOL: boolean;
}

function normalizarEspacos(texto: string): string {
  return texto
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function linhasLimpa(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => normalizarEspacos(l))
    .filter(Boolean);
}

function chaveBusca(texto: string): string {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[º°]/g, "")
    .toUpperCase()
    .replace(/[/().,:;_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function limparValorExtraido(valor: string): string {
  const v = normalizarEspacos(String(valor || "")).replace(
    /^[ :\t\n-]+|[ :\t\n-]+$/g,
    ""
  );
  const k = chaveBusca(v);
  if (
    k === "" ||
    k === "NAO DISPONIVEL" ||
    k === "NAO SE APLICA" ||
    k === "NAO INFORMADO" ||
    k === "NAO CONSTA" ||
    k === "N D" ||
    k === "N A"
  ) {
    return "";
  }
  return v;
}

function isParentheticalHint(texto: string): boolean {
  const t = texto.trim();
  return /^\([^)]{1,45}\)$/.test(t);
}

const KNOWN_LABELS_RAW = [
  "ORGAO AUTUADOR",
  "CODIGO DO ORGAO AUTUADOR",
  "CODIGO ORGAO AUTUADOR",
  "COD ORGAO AUTUADOR",
  "IDENTIFICACAO DO AUTO DE INFRACAO NUMERO DO AIT",
  "IDENTIFICACAO DO AUTO DE INFRACAO N DO AIT",
  "IDENTIFICACAO DO AUTO DE INFRACAO",
  "NUMERO DO AUTO DE INFRACAO",
  "N DO AUTO DE INFRACAO",
  "NO DO AUTO DE INFRACAO",
  "AUTO DE INFRACAO DE TRANSITO",
  "AUTO DE INFRACAO",
  "NUMERO DO AUTO",
  "N DO AUTO",
  "NUMERO DO AIT",
  "N DO AIT",
  "NO DO AIT",
  "AIT",
  "NUMERO RENAINF",
  "RENAINF",
  "PROCESSO",
  "PROTOCOLO",
  "PLACA",
  "PLACA DO VEICULO",
  "PLACA UF",
  "UF DA PLACA",
  "UF",
  "MUNICIPIO DO VEICULO",
  "MUNICIPIO DE EMPLACAMENTO",
  "MARCA MODELO VERSAO",
  "MARCA MODELO",
  "MARCA E MODELO",
  "MARCA",
  "MODELO",
  "ESPECIE",
  "ESPECIE TIPO",
  "TIPO",
  "CATEGORIA",
  "COR",
  "CHASSI",
  "RENAVAM",
  "ANO",
  "ANO FABRICACAO",
  "ANO MODELO",
  "ANO FAB MOD",
  "PROPRIETARIO",
  "NOME DO PROPRIETARIO",
  "CPF CNPJ",
  "CPF",
  "CNPJ",
  "CONDUTOR",
  "NOME DO CONDUTOR",
  "CNH",
  "REGISTRO CNH",
  "DATA",
  "HORA",
  "DATA HORA",
  "DATA E HORA",
  "DATA DA INFRACAO",
  "HORA DA INFRACAO",
  "DATA HORA DA INFRACAO",
  "DATA E HORA DA INFRACAO",
  "DATA DO COMETIMENTO",
  "HORA DO COMETIMENTO",
  "DATA DA NOTIFICACAO",
  "DATA DE EMISSAO",
  "DATA EMISSAO",
  "DATA DA POSTAGEM",
  "DATA POSTAGEM",
  "DATA LIMITE",
  "DATA LIMITE PARA DEFESA",
  "DATA LIMITE DEFESA",
  "DATA LIMITE PARA INDICACAO",
  "DATA DE VENCIMENTO",
  "VENCIMENTO",
  "CODIGO DA INFRACAO",
  "COD DA INFRACAO",
  "COD INFRACAO",
  "CODIGO INFRACAO",
  "CODIGO DESDOBRAMENTO",
  "COD DESDOBRAMENTO",
  "CODIGO DA INFRACAO DESDOBRAMENTO",
  "ENQUADRAMENTO",
  "COD ENQUADRAMENTO",
  "CODIGO DE ENQUADRAMENTO",
  "DESDOBRAMENTO",
  "DESCRICAO DA INFRACAO",
  "DESCRICAO DA INFRACAO TIPIFICACAO",
  "DESCRICAO",
  "TIPIFICACAO DA INFRACAO",
  "TIPIFICACAO",
  "TIPO DE INFRACAO",
  "TIPO DA INFRACAO",
  "INFRACAO COMETIDA",
  "NATUREZA DA INFRACAO",
  "GRAVIDADE",
  "PONTOS",
  "PONTUACAO",
  "AMPARO LEGAL",
  "ARTIGO",
  "VALOR DA MULTA",
  "VALOR DA INFRACAO",
  "VALOR NOMINAL",
  "VALOR ORIGINAL",
  "VALOR INTEGRAL",
  "VALOR COM DESCONTO",
  "VALOR A PAGAR",
  "VALOR",
  "MEDICAO REALIZADA",
  "VELOCIDADE MEDIDA",
  "VELOCIDADE AFERIDA",
  "VALOR CONSIDERADO",
  "VELOCIDADE CONSIDERADA",
  "LIMITE REGULAMENTADO",
  "VELOCIDADE PERMITIDA",
  "VELOCIDADE REGULAMENTADA",
  "EQUIPAMENTO",
  "IDENTIFICACAO DO EQUIPAMENTO",
  "NUMERO DE SERIE",
  "DATA DE AFERICAO",
  "AFERICAO INMETRO",
  "OBSERVACOES",
  "OBSERVACAO",
  "LOCAL DA INFRACAO",
  "LOCAL DO COMETIMENTO",
  "LOCAL INFRACAO",
  "LOCAL ENDERECO",
  "ENDERECO DA INFRACAO",
  "LOCAL",
  "COMPLEMENTO",
  "SENTIDO",
  "NOME DO MUNICIPIO",
  "MUNICIPIO DA INFRACAO",
  "MUNICIPIO",
  "CODIGO DO MUNICIPIO",
  "COD MUNICIPIO",
  "CIDADE",
  "BAIRRO",
  "CEP",
  "IDENTIFICACAO DO VEICULO",
  "DADOS DO VEICULO",
  "DADOS DA INFRACAO",
  "IDENTIFICACAO DA INFRACAO",
  "IDENTIFICACAO DO LOCAL",
  "IDENTIFICACAO DO PROPRIETARIO",
  "IDENTIFICACAO DO CONDUTOR",
  "AGENTE",
  "MATRICULA DO AGENTE",
];

const KNOWN_LABELS_SET = new Set(KNOWN_LABELS_RAW.map(chaveBusca));

function isKnownLabelText(texto: string): boolean {
  const k = chaveBusca(texto);
  if (!k) return false;
  if (KNOWN_LABELS_SET.has(k)) return true;
  if (isParentheticalHint(texto)) return true;
  return false;
}

function matchLabelVariant(cellKey: string, variants: string[]): boolean {
  for (const v of variants) {
    const vk = chaveBusca(v);
    if (cellKey === vk) return true;
  }
  return false;
}

function extractInlineFromCell(text: string, variants: string[]): string {
  const trimmed = normalizarEspacos(text);
  const normKey = chaveBusca(trimmed);
  for (const v of variants) {
    const vk = chaveBusca(v);
    if (normKey === vk) return "";
    if (normKey.startsWith(vk + " ")) {
      // Verifica se o texto original tem separador ':' ou '-' ou espaço após o rótulo
      const escapedTokens = vk.split(" ").map((t) =>
        t
          .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
          .replace(/A/g, "[AÁÀÂÃ]")
          .replace(/E/g, "[EÉÊ]")
          .replace(/I/g, "[IÍ]")
          .replace(/O/g, "[OÓÔÕ]")
          .replace(/U/g, "[UÚÜ]")
          .replace(/C/g, "[CÇ]")
      );
      const regex = new RegExp(
        `^\\s*${escapedTokens.join("[\\s/.,()-]*")}[º°]?\\s*(?:\\([^)]*\\))?\\s*[:\\-–—]?\\s*(.+)$`,
        "i"
      );
      const m = trimmed.match(regex);
      if (m && m[1]) {
        const val = limparValorExtraido(m[1]);
        if (val && !isKnownLabelText(val)) return val;
      }
    }
  }
  return "";
}

function buildSpatialPages(
  pagesItems: RawPosItem[][]
): { pages: SpatialCell[][]; visualText: string; streamLines: string[] } {
  const pages: SpatialCell[][] = [];
  const allVisualLines: string[] = [];
  const allStreamLines: string[] = [];

  for (let pIdx = 0; pIdx < pagesItems.length; pIdx++) {
    const rawItems = pagesItems[pIdx];

    // 1) Stream-order lines (similar ao get_text("text") do PyMuPDF)
    let currentStreamLine = "";
    let prevStreamItem: RawPosItem | null = null;
    for (const item of rawItems) {
      const s = item.str;
      if (!s.trim()) {
        if (item.hasEOL && currentStreamLine.trim()) {
          allStreamLines.push(normalizarEspacos(currentStreamLine));
          currentStreamLine = "";
          prevStreamItem = null;
        }
        continue;
      }
      const sameY =
        prevStreamItem &&
        Math.abs(prevStreamItem.y - item.y) <=
          Math.max(2.5, Math.min(prevStreamItem.height, item.height) * 0.4);
      const xGap = prevStreamItem ? item.x - prevStreamItem.xEnd : 0;
      const gapLimit = prevStreamItem
        ? Math.max(12, prevStreamItem.height * 1.35)
        : 0;

      if (
        prevStreamItem &&
        (prevStreamItem.hasEOL || !sameY || xGap > gapLimit || item.x < prevStreamItem.x - 10)
      ) {
        if (currentStreamLine.trim()) {
          allStreamLines.push(normalizarEspacos(currentStreamLine));
        }
        currentStreamLine = s;
      } else {
        currentStreamLine = currentStreamLine ? `${currentStreamLine} ${s}` : s;
      }
      prevStreamItem = item;
      if (item.hasEOL) {
        if (currentStreamLine.trim()) {
          allStreamLines.push(normalizarEspacos(currentStreamLine));
        }
        currentStreamLine = "";
        prevStreamItem = null;
      }
    }
    if (currentStreamLine.trim()) {
      allStreamLines.push(normalizarEspacos(currentStreamLine));
    }

    // 2) Agrupa itens em linhas visuais por Y, depois separa colunas por gap horizontal
    const rows: { y: number; height: number; items: RawPosItem[] }[] = [];
    for (const item of rawItems) {
      if (!item.str.trim()) continue;
      let row = rows.find(
        (r) => Math.abs(r.y - item.y) <= Math.max(2.8, Math.min(r.height, item.height) * 0.4)
      );
      if (!row) {
        row = { y: item.y, height: item.height, items: [] };
        rows.push(row);
      }
      row.items.push(item);
    }

    rows.sort((a, b) => b.y - a.y);

    const pageCells: SpatialCell[] = [];
    const pageVisualRows: string[] = [];

    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      const segments: RawPosItem[][] = [];
      let currentSeg: RawPosItem[] = [];

      for (const item of row.items) {
        if (currentSeg.length === 0) {
          currentSeg.push(item);
          continue;
        }
        const prev = currentSeg[currentSeg.length - 1];
        const gap = item.x - prev.xEnd;
        const threshold = Math.max(6.5, Math.min(prev.height, item.height) * 0.95);
        if (gap > threshold) {
          segments.push(currentSeg);
          currentSeg = [item];
        } else {
          currentSeg.push(item);
        }
      }
      if (currentSeg.length > 0) segments.push(currentSeg);

      const rowCells: SpatialCell[] = [];
      for (const seg of segments) {
        const text = normalizarEspacos(seg.map((s) => s.str).join(" "));
        if (!text) continue;
        rowCells.push({
          page: pIdx,
          x: seg[0].x,
          xEnd: seg[seg.length - 1].xEnd,
          y: row.y,
          height: row.height,
          text,
          colLeft: 0,
          colRight: Number.POSITIVE_INFINITY,
        });
      }

      if (rowCells.length === 0) continue;

      // Calcula limites horizontais de coluna para cada célula da linha
      for (let i = 0; i < rowCells.length; i++) {
        const cur = rowCells[i];
        const prev = i > 0 ? rowCells[i - 1] : null;
        const next = i + 1 < rowCells.length ? rowCells[i + 1] : null;
        cur.colLeft = prev
          ? Math.max(prev.xEnd + 1, cur.x - 90)
          : Math.max(0, cur.x - 35);
        cur.colRight = next ? next.x - 3 : Number.POSITIVE_INFINITY;
        pageCells.push(cur);
      }

      pageVisualRows.push(rowCells.map((c) => c.text).join("  |  "));
    }

    // Mescla rótulos conhecidos quebrados em 2 linhas dentro da mesma coluna estreita
    const toRemove = new Set<SpatialCell>();
    for (let i = 0; i < pageCells.length; i++) {
      const top = pageCells[i];
      if (toRemove.has(top) || isKnownLabelText(top.text)) continue;
      const below = pageCells.find(
        (b) =>
          b !== top &&
          !toRemove.has(b) &&
          !isKnownLabelText(b.text) &&
          top.y - b.y > 1.5 &&
          top.y - b.y <= Math.max(14, top.height * 1.6) &&
          Math.abs(top.x - b.x) <= 28 &&
          b.x >= top.colLeft &&
          b.x < top.colRight
      );
      if (!below) continue;
      const combined = `${top.text} ${below.text}`;
      if (isKnownLabelText(combined)) {
        below.text = normalizarEspacos(combined);
        below.x = Math.min(top.x, below.x);
        below.xEnd = Math.max(top.xEnd, below.xEnd);
        below.colLeft = Math.min(top.colLeft, below.colLeft);
        below.colRight = Math.max(top.colRight, below.colRight);
        toRemove.add(top);
      }
    }

    pages.push(pageCells.filter((c) => !toRemove.has(c)));
    allVisualLines.push(pageVisualRows.join("\n"));
  }

  return {
    pages,
    visualText: normalizarEspacos(allVisualLines.join("\n")),
    streamLines: allStreamLines,
  };
}

function findSpatialMatches(
  pages: SpatialCell[][],
  labelVariants: string[],
  options?: {
    multiline?: boolean;
    extraStopLabels?: string[];
    maxLines?: number;
    maxVerticalSpan?: number;
  }
): { cell: SpatialCell; value: string }[] {
  const results: { cell: SpatialCell; value: string }[] = [];
  const extraStops = new Set((options?.extraStopLabels || []).map(chaveBusca));
  const maxLines = options?.maxLines ?? (options?.multiline ? 5 : 1);
  const maxVerticalSpan = options?.maxVerticalSpan ?? (options?.multiline ? 95 : 42);

  for (const cells of pages) {
    for (let i = 0; i < cells.length; i++) {
      const labelCell = cells[i];
      const key = chaveBusca(labelCell.text);

      // 1) Verifica "RÓTULO: valor" dentro da própria célula
      const inlineSameCell = extractInlineFromCell(labelCell.text, labelVariants);
      if (inlineSameCell) {
        results.push({ cell: labelCell, value: inlineSameCell });
        continue;
      }

      if (!matchLabelVariant(key, labelVariants)) continue;

      // 2) Se o rótulo termina com ':' ou é seguido na mesma linha por um valor não-rótulo
      const endsWithColon = /:\s*$/.test(labelCell.text.trim());
      const sameRowRight = cells.find(
        (c) =>
          c !== labelCell &&
          Math.abs(c.y - labelCell.y) <= Math.max(3, labelCell.height * 0.5) &&
          c.x > labelCell.xEnd - 2 &&
          c.x - labelCell.xEnd <= 120
      );
      if (
        endsWithColon &&
        sameRowRight &&
        !isKnownLabelText(sameRowRight.text) &&
        !extraStops.has(chaveBusca(sameRowRight.text))
      ) {
        const v = limparValorExtraido(sameRowRight.text);
        if (v) {
          results.push({ cell: labelCell, value: v });
          continue;
        }
      }

      // 3) Busca vertical abaixo do rótulo, respeitando os limites horizontais da coluna
      // Determina onde começa a próxima faixa de rótulos abaixo que invade esta coluna
      let yStop = labelCell.y - maxVerticalSpan;
      for (const other of cells) {
        if (other === labelCell) continue;
        if (other.y >= labelCell.y - 2) continue;
        if (other.y < yStop) continue;

        const ok = chaveBusca(other.text);
        const isStop =
          isKnownLabelText(other.text) ||
          extraStops.has(ok);

        if (!isStop) continue;

        // Ignora dicas entre parênteses logo abaixo do título da caixa (ex: "(Número do AIT)")
        if (
          isParentheticalHint(other.text) &&
          labelCell.y - other.y <= 18 &&
          other.x >= labelCell.colLeft &&
          other.x < labelCell.colRight
        ) {
          continue;
        }

        const overlapsLabelCol =
          other.colLeft < labelCell.xEnd + 8 &&
          other.colRight > labelCell.x - 4;
        const insideLabelBox =
          other.x >= labelCell.colLeft && other.x < labelCell.colRight;

        if ((overlapsLabelCol || insideLabelBox) && other.y > yStop) {
          yStop = other.y;
        }
      }

      // Coleta células de valor entre labelCell.y e yStop na coluna de labelCell
      const candidates = cells
        .filter((c) => {
          if (c === labelCell) return false;
          if (c.y >= labelCell.y - 2) return false;
          if (c.y <= yStop + 1) return false;
          if (c.x < labelCell.colLeft || c.x >= labelCell.colRight) return false;
          if (isParentheticalHint(c.text)) return false;
          if (isKnownLabelText(c.text) || extraStops.has(chaveBusca(c.text))) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (Math.abs(a.y - b.y) <= Math.max(3, labelCell.height * 0.45)) {
            return a.x - b.x;
          }
          return b.y - a.y;
        });

      if (candidates.length > 0) {
        // Agrupa candidatos em linhas visuais e para se houver salto vertical grande
        const collectedLines: string[] = [];
        let lastY = labelCell.y;
        let currentLineY = candidates[0].y;
        let currentLineParts: string[] = [];

        for (const cand of candidates) {
          if (Math.abs(cand.y - currentLineY) <= Math.max(3, cand.height * 0.45)) {
            currentLineParts.push(cand.text);
          } else {
            if (currentLineParts.length > 0) {
              if (lastY - currentLineY > 28 && collectedLines.length > 0) break;
              collectedLines.push(normalizarEspacos(currentLineParts.join(" ")));
              lastY = currentLineY;
              if (collectedLines.length >= maxLines) {
                currentLineParts = [];
                break;
              }
            }
            if (lastY - cand.y > 28 && collectedLines.length > 0) {
              currentLineParts = [];
              break;
            }
            currentLineY = cand.y;
            currentLineParts = [cand.text];
          }
        }
        if (currentLineParts.length > 0 && collectedLines.length < maxLines) {
          collectedLines.push(normalizarEspacos(currentLineParts.join(" ")));
        }

        const joined = limparValorExtraido(collectedLines.join(" "));
        if (joined) {
          results.push({ cell: labelCell, value: joined });
          continue;
        }
      }

      // 4) Último recurso: mesma linha à direita (se não havia nada abaixo)
      if (
        sameRowRight &&
        !isKnownLabelText(sameRowRight.text) &&
        !extraStops.has(chaveBusca(sameRowRight.text))
      ) {
        const v = limparValorExtraido(sameRowRight.text);
        if (v) {
          results.push({ cell: labelCell, value: v });
        }
      }
    }
  }

  return results;
}

function firstSpatialValue(
  pages: SpatialCell[][],
  labelVariants: string[],
  options?: {
    multiline?: boolean;
    extraStopLabels?: string[];
    maxLines?: number;
    maxVerticalSpan?: number;
  }
): string {
  const matches = findSpatialMatches(pages, labelVariants, options);
  return matches.length > 0 ? matches[0].value : "";
}

function valorAposLabelExato(
  linhas: string[],
  labels: string[],
  deslocamento = 1
): string {
  const labelsNorm = new Set(labels.map(chaveBusca));
  for (let i = 0; i < linhas.length; i++) {
    if (labelsNorm.has(chaveBusca(linhas[i]))) {
      let j = i + deslocamento;
      while (j < linhas.length) {
        if (isParentheticalHint(linhas[j])) {
          j++;
          continue;
        }
        if (isKnownLabelText(linhas[j])) return "";
        const valor = limparValorExtraido(linhas[j]);
        if (valor) return valor;
        j++;
      }
    }
  }
  return "";
}

function coletarMultilinhaAposLabel(
  linhas: string[],
  labels: string[],
  stopLabels: string[]
): string {
  const labelSet = new Set(labels.map(chaveBusca));
  const stops = new Set(stopLabels.map(chaveBusca));
  let coletando = false;
  const partes: string[] = [];

  for (const linha of linhas) {
    const k = chaveBusca(linha);
    if (!coletando) {
      if (labelSet.has(k)) {
        coletando = true;
      }
      continue;
    }
    if (stops.has(k) || isKnownLabelText(linha)) break;
    const valor = limparValorExtraido(linha);
    if (valor) partes.push(valor);
  }

  return normalizarEspacos(partes.join(" "));
}

function primeiraOcorrencia(texto: string, padroes: RegExp[]): string {
  for (const padrao of padroes) {
    const m = texto.match(padrao);
    if (m) {
      for (let i = 1; i < m.length; i++) {
        if (m[i]) {
          return normalizarEspacos(m[i]).replace(/^[ :\n\t-]+|[ :\n\t-]+$/g, "");
        }
      }
    }
  }
  return "";
}

function formatarHoraExtraida(horaRaw: string): string {
  const m = horaRaw.match(/(\d{1,2})[:Hh](\d{2})/);
  if (!m) return horaRaw.trim().toUpperCase();
  const hh = m[1].padStart(2, "0");
  const mm = m[2];
  return `${hh}H${mm}`;
}

function extrairDataHoraCombinada(texto: string): string {
  const m = texto.match(
    /(\d{2}\/\d{2}\/\d{4})\s*(?:[-–—àsAS,]*\s*)?(\d{1,2}[:Hh]\d{2})(?::\d{2})?/i
  );
  if (m) {
    return `${m[1]} ${formatarHoraExtraida(m[2])}`;
  }
  const mData = texto.match(/(\d{2}\/\d{2}\/\d{4})/);
  return mData ? mData[1] : "";
}

function extrairCamposComCamadas(
  textoInput: string,
  pages?: SpatialCell[][],
  streamLines?: string[]
): CamposExtraidosAuto {
  const texto = normalizarEspacos(textoInput);
  const linhas = streamLines && streamLines.length > 0 ? streamLines : linhasLimpa(texto);

  // 1) AUTO DE INFRAÇÃO (AIT)
  let auto_infracao = pages
    ? firstSpatialValue(pages, [
        "IDENTIFICAÇÃO DO AUTO DE INFRAÇÃO (Número do AIT)",
        "IDENTIFICAÇÃO DO AUTO DE INFRAÇÃO",
        "NÚMERO DO AUTO DE INFRAÇÃO",
        "AUTO DE INFRAÇÃO",
        "NÚMERO DO AIT",
        "Nº DO AIT",
        "N° DO AIT",
        "AIT",
      ])
    : "";
  if (!auto_infracao) {
    auto_infracao = valorAposLabelExato(linhas, [
      "IDENTIFICAÇÃO DO AUTO DE INFRAÇÃO (Número do AIT)",
      "IDENTIFICAÇÃO DO AUTO DE INFRAÇÃO",
      "NÚMERO DO AIT",
      "AUTO DE INFRAÇÃO",
    ]);
  }
  if (!auto_infracao) {
    auto_infracao = primeiraOcorrencia(texto, [
      /(?:AUTO\s*(?:DE\s*)?INFRA[CÇ][AÃ]O|N[º°O]?\s*(?:DO\s*)?AUTO|N[º°O]?\s*(?:DO\s*)?AIT)\D{0,30}([A-Z0-9-]{6,25})/i,
      /\b([A-Z]{1,3}\d{6,12})\b/i,
    ]);
  }
  auto_infracao = auto_infracao.toUpperCase();

  // 2) PLACA
  let placaRaw = pages
    ? firstSpatialValue(pages, ["PLACA", "PLACA DO VEÍCULO", "PLACA/UF"])
    : "";
  if (!placaRaw) {
    placaRaw = valorAposLabelExato(linhas, ["PLACA", "PLACA DO VEÍCULO"]);
  }
  if (!placaRaw) {
    placaRaw = primeiraOcorrencia(texto, [
      /(?:PLACA|VE[IÍ]CULO\s*\/\s*PLACA)\D{0,25}([A-Z]{3}[-]?\d[A-Z0-9]\d{2})/i,
      /\b([A-Z]{3}\d[A-Z0-9]\d{2})\b/i,
    ]);
  }
  const placa = normalizarPlaca(placaRaw.slice(0, 10));

  // 3) MARCA / MODELO
  let marca = "";
  let modelo = "";
  const marcaModeloRaw =
    (pages
      ? firstSpatialValue(pages, [
          "MARCA/MODELO/VERSÃO",
          "MARCA/MODELO",
          "MARCA E MODELO",
        ])
      : "") ||
    valorAposLabelExato(linhas, [
      "MARCA/MODELO/VERSÃO",
      "MARCA/MODELO",
      "MARCA E MODELO",
    ]);
  if (marcaModeloRaw) {
    marca = marcaModeloRaw.split("/")[0].trim().toUpperCase();
    modelo = marcaModeloRaw.trim().toUpperCase();
  } else if (pages) {
    marca = firstSpatialValue(pages, ["MARCA"]).toUpperCase();
    modelo = firstSpatialValue(pages, ["MODELO"]).toUpperCase();
  }

  // 4) DATA E HORA DA INFRAÇÃO
  let data_infracao = "";
  if (pages) {
    // Tenta rótulo específico DATA/HORA primeiro
    const dataHoraComb = firstSpatialValue(pages, [
      "DATA/HORA DA INFRAÇÃO",
      "DATA E HORA DA INFRAÇÃO",
      "DATA/HORA",
      "DATA E HORA",
    ]);
    if (dataHoraComb) {
      data_infracao = extrairDataHoraCombinada(dataHoraComb);
    }

    if (!data_infracao) {
      const datas = findSpatialMatches(pages, [
        "DATA DA INFRAÇÃO",
        "DATA DO COMETIMENTO",
        "DATA",
      ]);
      const horas = findSpatialMatches(pages, [
        "HORA DA INFRAÇÃO",
        "HORA DO COMETIMENTO",
        "HORA",
      ]);

      // Prefere DATA que está próxima de uma célula HORA na mesma página e faixa Y
      let chosenData = "";
      let chosenHora = "";

      for (const d of datas) {
        const dMatch = d.value.match(/(\d{2}\/\d{2}\/\d{4})/);
        if (!dMatch) continue;
        // Se a própria célula DATA já trouxe data + hora
        const hInside = d.value.match(/(\d{1,2}[:Hh]\d{2})/);
        if (hInside) {
          chosenData = dMatch[1];
          chosenHora = formatarHoraExtraida(hInside[1]);
          break;
        }
        // Procura HORA próxima na mesma página
        const nearHora = horas.find(
          (h) =>
            h.cell.page === d.cell.page &&
            Math.abs(h.cell.y - d.cell.y) <= 45 &&
            /\d{1,2}[:Hh]\d{2}/.test(h.value)
        );
        if (nearHora) {
          const hm = nearHora.value.match(/(\d{1,2}[:Hh]\d{2})/);
          chosenData = dMatch[1];
          chosenHora = hm ? formatarHoraExtraida(hm[1]) : "";
          break;
        }
        if (!chosenData) {
          chosenData = dMatch[1];
        }
      }

      if (!chosenHora && horas.length > 0) {
        const hm = horas[0].value.match(/(\d{1,2}[:Hh]\d{2})/);
        if (hm) chosenHora = formatarHoraExtraida(hm[1]);
      }

      if (chosenData && chosenHora) {
        data_infracao = `${chosenData} ${chosenHora}`;
      } else if (chosenData) {
        data_infracao = chosenData;
      }
    }
  }

  if (!data_infracao) {
    const dataS = valorAposLabelExato(linhas, ["DATA DA INFRAÇÃO", "DATA"]);
    const horaS = valorAposLabelExato(linhas, ["HORA DA INFRAÇÃO", "HORA"]);
    if (dataS && horaS && /\d{2}\/\d{2}\/\d{4}/.test(dataS)) {
      const dm = dataS.match(/(\d{2}\/\d{2}\/\d{4})/);
      const hm = horaS.match(/(\d{1,2}[:Hh]\d{2})/);
      if (dm && hm) {
        data_infracao = `${dm[1]} ${formatarHoraExtraida(hm[1])}`;
      } else if (dm) {
        data_infracao = dm[1];
      }
    }
  }

  if (!data_infracao) {
    // Regex com preferência para linha contendo data + hora próximas ao rótulo de infração
    const mLabeled = texto.match(
      /(?:DATA\s*(?:E|\/)?\s*(?:HORA)?\s*(?:DA\s*)?(?:INFRA[CÇ][AÃ]O|COMETIMENTO)?)\D{0,60}(\d{2}\/\d{2}\/\d{4})\D{0,30}(\d{1,2}[:Hh]\d{2})/i
    );
    if (mLabeled) {
      data_infracao = `${mLabeled[1]} ${formatarHoraExtraida(mLabeled[2])}`;
    } else {
      const mAny = texto.match(
        /(\d{2}\/\d{2}\/\d{4})\s*(?:[-–—àsAS|,]*\s*)?(\d{1,2}[:Hh]\d{2})/i
      );
      if (mAny) {
        data_infracao = `${mAny[1]} ${formatarHoraExtraida(mAny[2])}`;
      } else {
        data_infracao = primeiraOcorrencia(texto, [
          /(?:DATA\s*(?:DA\s*)?INFRA[CÇ][AÃ]O|DATA\s*\/\s*HORA|DATA)\D{0,40}(\d{2}\/\d{2}\/\d{4})/i,
        ]);
      }
    }
  }

  // 5) CÓDIGO DA INFRAÇÃO
  let cod_infracao = pages
    ? firstSpatialValue(pages, [
        "CÓDIGO DA INFRAÇÃO",
        "CÓD. DA INFRAÇÃO",
        "COD. DA INFRACAO",
        "CÓD. INFRAÇÃO",
        "COD. INFRACAO",
        "CÓD INFRAÇÃO",
        "CÓDIGO INFRAÇÃO",
        "CÓDIGO/DESDOBRAMENTO",
        "CÓD./DESD.",
        "CÓDIGO DA INFRAÇÃO / DESDOBRAMENTO",
        "CÓD. ENQUADRAMENTO",
        "CÓDIGO DE ENQUADRAMENTO",
        "ENQUADRAMENTO",
      ])
    : "";
  if (!cod_infracao) {
    cod_infracao = valorAposLabelExato(linhas, [
      "CÓDIGO DA INFRAÇÃO",
      "CÓD. INFRAÇÃO",
      "COD. INFRACAO",
      "ENQUADRAMENTO",
    ]);
  }
  if (cod_infracao) {
    const codMatch = cod_infracao.match(
      /(\d{4,5}[-./]?\d?|\d{3}-\d{2})/
    );
    if (codMatch) {
      cod_infracao = codMatch[1];
    }
  }
  if (!cod_infracao) {
    cod_infracao = primeiraOcorrencia(texto, [
      /(?:C[ÓO]D(?:IGO)?\.?\s*(?:DA\s*)?INFRA[CÇ][AÃ]O(?:\s*\/\s*DESDOBRAMENTO)?|ENQUADRAMENTO)[\s\S]{0,80}?(\d{4,5}[-./]?\d?|\d{3}-\d{2})/i,
      /\b(\d{4}-\d|\d{3}-\d{2})\b/,
    ]);
  }
  cod_infracao = cod_infracao.toUpperCase();

  // 6) DESCRIÇÃO / TIPO DA INFRAÇÃO
  let tipo_infracao = pages
    ? firstSpatialValue(
        pages,
        [
          "DESCRIÇÃO DA INFRAÇÃO",
          "DESCRIÇÃO DA INFRAÇÃO / TIPIFICAÇÃO",
          "TIPIFICAÇÃO DA INFRAÇÃO",
          "TIPIFICAÇÃO",
          "TIPO DE INFRAÇÃO",
          "TIPO DA INFRAÇÃO",
          "INFRAÇÃO COMETIDA",
          "NATUREZA DA INFRAÇÃO",
        ],
        {
          multiline: true,
          maxLines: 5,
          maxVerticalSpan: 110,
          extraStopLabels: [
            "MEDIÇÃO REALIZADA",
            "VALOR CONSIDERADO",
            "LIMITE REGULAMENTADO",
            "NÚMERO RENAINF",
            "AMPARO LEGAL",
            "OBSERVAÇÕES",
          ],
        }
      )
    : "";
  if (!tipo_infracao) {
    tipo_infracao = coletarMultilinhaAposLabel(
      linhas,
      [
        "DESCRIÇÃO DA INFRAÇÃO",
        "TIPIFICAÇÃO DA INFRAÇÃO",
        "TIPO DE INFRAÇÃO",
      ],
      [
        "MEDIÇÃO REALIZADA",
        "VALOR CONSIDERADO",
        "LIMITE REGULAMENTADO",
        "NÚMERO RENAINF",
        "AMPARO LEGAL",
        "OBSERVAÇÕES",
      ]
    );
  }
  if (!tipo_infracao) {
    const mDesc = texto.match(
      /(?:DESCRI[CÇ][AÃ]O\s*(?:DA\s*)?INFRA[CÇ][AÃ]O|TIPIFICA[CÇ][AÃ]O(?:\s*DA\s*INFRA[CÇ][AÃ]O)?|TIPO\s*D[EA]\s*INFRA[CÇ][AÃ]O)\s*[:\-–]?\s*([^\n|]{6,220})/i
    );
    if (mDesc && mDesc[1] && !isKnownLabelText(mDesc[1])) {
      tipo_infracao = mDesc[1];
    }
  }
  // Se a descrição veio com código na frente (ex: "7455-0 - TRANSITAR..."), separa os dois
  if (tipo_infracao) {
    const mSplit = tipo_infracao.match(
      /^\s*(\d{4,5}[-./]?\d?|\d{3}-\d{2})\s*[-–—:/]+\s*(.+)$/
    );
    if (mSplit) {
      if (!cod_infracao) cod_infracao = mSplit[1].toUpperCase();
      tipo_infracao = mSplit[2];
    }
    tipo_infracao = tipo_infracao
      .replace(/\s*\/?\s*C[ÓO]D\.?\s*INFRA[CÇ][AÃ]O\s*[\d-].*$/i, "")
      .trim()
      .toUpperCase();
  }

  // 7) LOCAL DA INFRAÇÃO (+ Município + UF)
  let local_infracao = "";
  const localRaw = pages
    ? firstSpatialValue(
        pages,
        [
          "LOCAL DA INFRAÇÃO",
          "LOCAL DO COMETIMENTO",
          "LOCAL INFRAÇÃO",
          "LOCAL / ENDEREÇO",
          "ENDEREÇO DA INFRAÇÃO",
          "LOCAL",
        ],
        {
          multiline: true,
          maxLines: 3,
          maxVerticalSpan: 75,
          extraStopLabels: [
            "NOME DO MUNICÍPIO",
            "MUNICÍPIO",
            "UF",
            "CÓDIGO DO MUNICÍPIO",
            "COMPLEMENTO",
          ],
        }
      )
    : valorAposLabelExato(linhas, ["LOCAL DA INFRAÇÃO", "LOCAL DO COMETIMENTO"]);

  const complementoRaw = pages
    ? firstSpatialValue(pages, ["COMPLEMENTO"])
    : "";
  const municipioRaw =
    (pages
      ? firstSpatialValue(pages, [
          "NOME DO MUNICÍPIO",
          "MUNICÍPIO DA INFRAÇÃO",
          "MUNICÍPIO",
          "CIDADE",
        ])
      : "") || valorAposLabelExato(linhas, ["NOME DO MUNICÍPIO", "MUNICÍPIO"]);
  const ufRaw =
    (pages ? firstSpatialValue(pages, ["UF"]) : "") ||
    valorAposLabelExato(linhas, ["UF"]);

  if (localRaw) {
    const partesLocal = [localRaw];
    if (
      complementoRaw &&
      !chaveBusca(localRaw).includes(chaveBusca(complementoRaw))
    ) {
      partesLocal.push(complementoRaw);
    }
    if (
      municipioRaw &&
      !chaveBusca(localRaw).includes(chaveBusca(municipioRaw))
    ) {
      partesLocal.push(municipioRaw);
    }
    const ufClean = ufRaw.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
    if (ufClean && !chaveBusca(partesLocal.join(" ")).endsWith(ufClean)) {
      partesLocal[partesLocal.length - 1] = `${
        partesLocal[partesLocal.length - 1]
      } - ${ufClean}`;
    }
    local_infracao = partesLocal.join(", ").toUpperCase();
  }

  if (!local_infracao) {
    const mLocal = texto.match(
      /(?:LOCAL\s*(?:DA\s*|DO\s*)?(?:INFRA[CÇ][AÃ]O|COMETIMENTO))\s*[:\-–]?\s*([^\n|]{5,140})/i
    );
    if (mLocal && mLocal[1] && !isKnownLabelText(mLocal[1])) {
      local_infracao = mLocal[1].trim().toUpperCase();
    } else {
      local_infracao = primeiraOcorrencia(texto, [
        /\b((?:BR|SC|RS|PR|RO|SP|MG|RJ|RODOVIA|AVENIDA|AV\.|RUA)\s*[-0-9A-Z,./ ]{5,80})/i,
      ]).toUpperCase();
    }
  }

  // 8) VALOR DA MULTA
  let valor_multa = "";
  const valSpatial = pages
    ? firstSpatialValue(pages, [
        "VALOR DA MULTA",
        "VALOR DA INFRAÇÃO",
        "VALOR NOMINAL",
        "VALOR ORIGINAL",
        "VALOR INTEGRAL",
        "VALOR A PAGAR",
      ])
    : valorAposLabelExato(linhas, ["VALOR DA MULTA", "VALOR DA INFRAÇÃO"]);
  if (valSpatial && /\d/.test(valSpatial)) {
    valor_multa = formatarMoeda(valSpatial);
  }
  if (!valor_multa) {
    const valorMatch = primeiraOcorrencia(texto, [
      /(?:VALOR\s*(?:DA\s*)?(?:MULTA|INFRA[CÇ][AÃ]O)|VALOR\s*(?:NOMINAL|ORIGINAL|INTEGRAL|A\s*PAGAR))[\s\S]{0,60}?R?\$?\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2}|[0-9]+,[0-9]{2})/i,
      /R\$\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2}|[0-9]+,[0-9]{2})/i,
    ]);
    valor_multa = valorMatch ? formatarMoeda(valorMatch) : "";
  }

  // 9) ANO DO VEÍCULO (somente se explícito no cadastro/auto)
  const anoRaw = pages
    ? firstSpatialValue(pages, ["ANO FABRICAÇÃO", "ANO MODELO", "ANO"])
    : "";
  let ano = "";
  if (anoRaw && /^(19|20)\d{2}$/.test(anoRaw.trim())) {
    ano = anoRaw.trim();
  } else {
    ano = primeiraOcorrencia(texto, [
      /(?:ANO\s*(?:FABRICA[CÇ][AÃ]O|MODELO)?|ANO\s*DO\s*VE[IÍ]CULO|EXERC[IÍ]CIO)\D{0,20}(20\d{2}|19\d{2})/i,
    ]);
  }

  return {
    auto_infracao,
    cod_infracao,
    tipo_infracao,
    data_infracao,
    valor_multa,
    placa,
    marca,
    modelo,
    ano,
    local_infracao,
  };
}

export function extrairCamposAuto(textoInput: string): CamposExtraidosAuto {
  return extrairCamposComCamadas(textoInput);
}

async function lerItensPdf(file: File): Promise<RawPosItem[][]> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const pagesItems: RawPosItem[][] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: RawPosItem[] = [];
    for (const rawItem of content.items) {
      if (!("str" in rawItem)) continue;
      const text = rawItem.str;
      if (!text && !rawItem.hasEOL) continue;
      const tr = rawItem.transform;
      const x = Array.isArray(tr) ? Number(tr[4] ?? 0) : 0;
      const y = Array.isArray(tr) ? Number(tr[5] ?? 0) : 0;
      const scaleY = Array.isArray(tr) ? Math.abs(Number(tr[3] ?? 0)) : 0;
      const height = Math.max(scaleY || 0, Number(rawItem.height || 0), 9);
      const width =
        typeof rawItem.width === "number" && rawItem.width > 0
          ? rawItem.width
          : text.length * height * 0.45;

      items.push({
        str: text,
        x,
        xEnd: x + width,
        y,
        height,
        hasEOL: Boolean(rawItem.hasEOL),
      });
    }
    pagesItems.push(items);
  }

  return pagesItems;
}

export async function extrairTextoPdf(file: File): Promise<string> {
  const pagesItems = await lerItensPdf(file);
  const { visualText } = buildSpatialPages(pagesItems);
  return visualText;
}

export async function extrairPdfCompleto(
  file: File
): Promise<PdfExtractionResult> {
  const pagesItems = await lerItensPdf(file);
  const { pages, visualText, streamLines } = buildSpatialPages(pagesItems);
  const campos = extrairCamposComCamadas(visualText, pages, streamLines);
  return { texto: visualText, campos };
}
