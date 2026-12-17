import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { jsPDF } from "jspdf";
import type { NotificacaoDraft } from "../types";
import {
  formatarMoeda,
  limparNomeArquivo,
  moedaExtenso,
  parseValorMonetario,
  titleCase,
} from "./formatters";

export const COMPANY_LOGO_PATH =
  "/assets/aistudio/logo_filial_2_29112023_145218_a0435965.jpg";

interface LoadedLogo {
  bytes: Uint8Array;
  dataUrl: string;
  ratio: number;
}

let cachedLogo: LoadedLogo | null = null;

async function loadCompanyLogo(): Promise<LoadedLogo | null> {
  if (cachedLogo) return cachedLogo;
  try {
    const res = await fetch(COMPANY_LOGO_PATH);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const blob = new Blob([bytes], { type: "image/jpeg" });

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Erro ao ler logo"));
      reader.readAsDataURL(blob);
    });

    const ratio = await new Promise<number>((resolve) => {
      const img = new Image();
      img.onload = () => {
        resolve(img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.56);
      };
      img.onerror = () => resolve(0.56);
      img.src = dataUrl;
    });

    cachedLogo = { bytes, dataUrl, ratio };
    return cachedLogo;
  } catch {
    return null;
  }
}

function buildTipoComCodigo(draft: NotificacaoDraft): string {
  const tipo = draft.tipoInfracao.trim().toUpperCase();
  const cod = draft.codInfracao.trim().toUpperCase();
  if (!cod) return tipo;
  return tipo ? `${tipo} / COD INFRAÇÃO ${cod}` : `COD INFRAÇÃO ${cod}`;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

const CELL_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
  left: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
  right: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
};

function makeCell(
  text: string,
  options?: {
    bold?: boolean;
    widthPct?: number;
    columnSpan?: number;
    shading?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    fontSize?: number;
  }
): TableCell {
  const size = (options?.fontSize ?? 10) * 2;
  return new TableCell({
    columnSpan: options?.columnSpan,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.shading
      ? { type: ShadingType.SOLID, color: options.shading }
      : undefined,
    borders: CELL_BORDERS,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: text.split("\n").map(
      (line) =>
        new Paragraph({
          alignment: options?.align ?? AlignmentType.LEFT,
          spacing: { before: 0, after: 20 },
          children: [
            new TextRun({
              text: line,
              bold: options?.bold ?? false,
              size,
              font: "Calibri",
            }),
          ],
        })
    ),
  });
}

export async function exportarNotificacaoDocx(
  draft: NotificacaoDraft
): Promise<string> {
  const logo = await loadCompanyLogo();
  const valorMultaNum = parseValorMonetario(draft.valorMultaTexto);
  const valorDescontoNum = parseValorMonetario(draft.valorDescontoTexto);
  const valorMultaFormatado = `R$ ${formatarMoeda(valorMultaNum)} (${moedaExtenso(valorMultaNum)})`;
  const valorDescontoFormatado = `R$ ${formatarMoeda(valorDescontoNum)} (${moedaExtenso(valorDescontoNum).toLowerCase()})`;
  const tipoCod = buildTipoComCodigo(draft);

  const headerNode = logo
    ? new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 26, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                verticalAlign: VerticalAlign.CENTER,
                margins: { top: 0, bottom: 120, left: 0, right: 120 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    children: [
                      new ImageRun({
                        type: "jpg",
                        data: logo.bytes,
                        transformation: {
                          width: 120,
                          height: Math.round(120 * logo.ratio),
                        },
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 74, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                verticalAlign: VerticalAlign.CENTER,
                margins: { top: 0, bottom: 120, left: 80, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: "NOTIFICAÇÃO DE DESCONTO EM FOLHA DE PAGAMENTO",
                        bold: true,
                        size: 25,
                        font: "Calibri",
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    : new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: "NOTIFICAÇÃO DE DESCONTO EM FOLHA DE PAGAMENTO",
            bold: true,
            size: 26,
            font: "Calibri",
          }),
        ],
      });

  const tabela = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("1 - IDENTIFICAÇÃO DO FUNCIONÁRIO", {
            bold: true,
            columnSpan: 4,
            shading: "E2E8F0",
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Funcionário:", { bold: true, widthPct: 22 }),
          makeCell(draft.funcionario.toUpperCase(), {
            columnSpan: 3,
            widthPct: 78,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("CPF:", { bold: true, widthPct: 22 }),
          makeCell(draft.cpf, { widthPct: 33 }),
          makeCell("Admissão:", { bold: true, widthPct: 18 }),
          makeCell(draft.admissao, { widthPct: 27 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Cargo:", { bold: true, widthPct: 22 }),
          makeCell(draft.cargo.toUpperCase(), { widthPct: 33 }),
          makeCell("CTPS:", { bold: true, widthPct: 18 }),
          makeCell(draft.ctps, { widthPct: 27 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("2 - DESCRIÇÃO DO DESCONTO", {
            bold: true,
            columnSpan: 4,
            shading: "E2E8F0",
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Multa de Trânsito:", { bold: true, widthPct: 22 }),
          makeCell((draft.multaTransito || "SIM").toUpperCase(), {
            widthPct: 33,
          }),
          makeCell("Auto de Infração:", { bold: true, widthPct: 18 }),
          makeCell(draft.autoInfracao.toUpperCase(), { widthPct: 27 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Tipo de Infração:", { bold: true, widthPct: 22 }),
          makeCell(tipoCod, { columnSpan: 3, widthPct: 78 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Data / Hora:", { bold: true, widthPct: 22 }),
          makeCell(draft.dataInfracao, { widthPct: 33 }),
          makeCell("Valor da Multa:", { bold: true, widthPct: 18 }),
          makeCell(valorMultaFormatado, { widthPct: 27 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Placa:", { bold: true, widthPct: 22 }),
          makeCell(draft.placa.toUpperCase(), { widthPct: 33 }),
          makeCell("Marca:", { bold: true, widthPct: 18 }),
          makeCell(draft.marca.toUpperCase(), { widthPct: 27 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Modelo:", { bold: true, widthPct: 22 }),
          makeCell(draft.modelo.toUpperCase(), { widthPct: 33 }),
          makeCell("Ano:", { bold: true, widthPct: 18 }),
          makeCell(draft.ano, { widthPct: 27 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Local da Infração:", { bold: true, widthPct: 22 }),
          makeCell(draft.localInfracao.toUpperCase(), {
            columnSpan: 3,
            widthPct: 78,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell(
            `\n${draft.cidadeDataCurta}\n\n\n______________________________\n${draft.assinanteNome}\n${draft.assinanteCargo}`,
            {
              columnSpan: 4,
              align: AlignmentType.CENTER,
            }
          ),
        ],
      }),
    ],
  });

  const mesRef = draft.mesReferencia.trim() || "____/____";
  const textoNotificacao =
    "Fica NOTIFICADO, para os devidos fins, o funcionário acima identificado (CAMPO 1), " +
    `que será descontado em sua folha de pagamento ref ao mês de ${mesRef}, ` +
    `o valor equivalente a ${valorDescontoFormatado}.`;

  const nomeAssinatura = titleCase(draft.funcionario);
  const cpfAssinatura = String(draft.cpf || "").replace(/-/g, "\u2011");

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 640, bottom: 680, left: 840, right: 840 },
          },
        },
        children: [
          headerNode,
          new Paragraph({ spacing: { before: 80, after: 80 }, children: [] }),
          tabela,
          new Paragraph({
            spacing: { before: 280, after: 120 },
            children: [
              new TextRun({
                text: "3 - NOTIFICAÇÃO",
                bold: true,
                size: 22,
                font: "Calibri",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 280 },
            children: [
              new TextRun({
                text: textoNotificacao,
                size: 21,
                font: "Calibri",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { after: 440 },
            children: [
              new TextRun({
                text: draft.cidadeDataExtenso,
                size: 20,
                font: "Calibri",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 40 },
            children: [
              new TextRun({
                text: "________________________________________",
                size: 20,
                font: "Calibri",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 0 },
            children: [
              new TextRun({
                text: nomeAssinatura,
                bold: true,
                italics: true,
                size: 20,
                font: "Calibri",
              }),
              new TextRun({
                break: 1,
              }),
              new TextRun({
                text: `CPF: ${cpfAssinatura}`,
                bold: true,
                italics: true,
                size: 20,
                font: "Calibri",
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const funcName = limparNomeArquivo(draft.funcionario || "funcionario");
  const autoName = limparNomeArquivo(draft.autoInfracao || "auto");
  const fileName = `Notificacao - ${funcName} - ${autoName}.docx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export async function exportarNotificacaoPdf(
  draft: NotificacaoDraft
): Promise<string> {
  const logo = await loadCompanyLogo();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = 210;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const valorMultaNum = parseValorMonetario(draft.valorMultaTexto);
  const valorDescontoNum = parseValorMonetario(draft.valorDescontoTexto);
  const valorMultaFormatado = `R$ ${formatarMoeda(valorMultaNum)} (${moedaExtenso(valorMultaNum)})`;
  const valorDescontoFormatado = `R$ ${formatarMoeda(valorDescontoNum)} (${moedaExtenso(valorDescontoNum).toLowerCase()})`;
  const tipoCod = buildTipoComCodigo(draft);

  if (logo) {
    const logoW = 32;
    const logoH = logoW * logo.ratio;
    doc.addImage(logo.dataUrl, "JPEG", margin, y, logoW, logoH);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(
      "NOTIFICAÇÃO DE DESCONTO EM FOLHA DE PAGAMENTO",
      margin + logoW + (contentWidth - logoW) / 2,
      y + logoH / 2 + 1.5,
      { align: "center" }
    );
    y = Math.max(y + logoH + 5, 34);
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(
      "NOTIFICAÇÃO DE DESCONTO EM FOLHA DE PAGAMENTO",
      pageWidth / 2,
      y + 4,
      { align: "center" }
    );
    y += 12;
  }

  const drawSectionHeader = (title: string) => {
    doc.setFillColor(226, 232, 240);
    doc.setDrawColor(51, 65, 85);
    doc.rect(margin, y, contentWidth, 7.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin + 2.5, y + 5.2);
    y += 7.5;
  };

  const drawFullRow = (label: string, value: string) => {
    const labelW = 38;
    const valW = contentWidth - labelW;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(value || "—", valW - 5);
    const rowH = Math.max(7.5, lines.length * 4.5 + 3);

    doc.setDrawColor(51, 65, 85);
    doc.rect(margin, y, labelW, rowH);
    doc.rect(margin + labelW, y, valW, rowH);

    doc.setFont("helvetica", "bold");
    doc.text(label, margin + 2.5, y + 5);
    doc.setFont("helvetica", "normal");
    doc.text(lines, margin + labelW + 2.5, y + 5);
    y += rowH;
  };

  const drawSplitRow = (
    l1: string,
    v1: string,
    l2: string,
    v2: string
  ) => {
    const l1W = 38;
    const v1W = 54;
    const l2W = 34;
    const v2W = contentWidth - l1W - v1W - l2W;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const lines1 = doc.splitTextToSize(v1 || "—", v1W - 4);
    const lines2 = doc.splitTextToSize(v2 || "—", v2W - 4);
    const maxLines = Math.max(lines1.length, lines2.length);
    const rowH = Math.max(7.5, maxLines * 4.5 + 3);

    doc.setDrawColor(51, 65, 85);
    doc.rect(margin, y, l1W, rowH);
    doc.rect(margin + l1W, y, v1W, rowH);
    doc.rect(margin + l1W + v1W, y, l2W, rowH);
    doc.rect(margin + l1W + v1W + l2W, y, v2W, rowH);

    doc.setFont("helvetica", "bold");
    doc.text(l1, margin + 2.5, y + 5);
    doc.setFont("helvetica", "normal");
    doc.text(lines1, margin + l1W + 2.5, y + 5);

    doc.setFont("helvetica", "bold");
    doc.text(l2, margin + l1W + v1W + 2.5, y + 5);
    doc.setFont("helvetica", "normal");
    doc.text(lines2, margin + l1W + v1W + l2W + 2.5, y + 5);
    y += rowH;
  };

  drawSectionHeader("1 - IDENTIFICAÇÃO DO FUNCIONÁRIO");
  drawFullRow("Funcionário:", draft.funcionario.toUpperCase());
  drawSplitRow("CPF:", draft.cpf, "Admissão:", draft.admissao);
  drawSplitRow("Cargo:", draft.cargo.toUpperCase(), "CTPS:", draft.ctps);

  drawSectionHeader("2 - DESCRIÇÃO DO DESCONTO");
  drawSplitRow(
    "Multa Trânsito:",
    (draft.multaTransito || "SIM").toUpperCase(),
    "Auto Infração:",
    draft.autoInfracao.toUpperCase()
  );
  drawFullRow("Tipo de Infração:", tipoCod);
  drawSplitRow(
    "Data / Hora:",
    draft.dataInfracao,
    "Valor da Multa:",
    valorMultaFormatado
  );
  drawSplitRow(
    "Placa:",
    draft.placa.toUpperCase(),
    "Marca:",
    draft.marca.toUpperCase()
  );
  drawSplitRow("Modelo:", draft.modelo.toUpperCase(), "Ano:", draft.ano);
  drawFullRow("Local da Infração:", draft.localInfracao.toUpperCase());

  const adminBoxH = 34;
  doc.setDrawColor(51, 65, 85);
  doc.rect(margin, y, contentWidth, adminBoxH);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(draft.cidadeDataCurta, pageWidth / 2, y + 7, { align: "center" });
  doc.line(pageWidth / 2 - 36, y + 20, pageWidth / 2 + 36, y + 20);
  doc.setFont("helvetica", "bold");
  doc.text(draft.assinanteNome, pageWidth / 2, y + 25, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.text(draft.assinanteCargo, pageWidth / 2, y + 30, { align: "center" });
  y += adminBoxH + 10;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("3 - NOTIFICAÇÃO", margin, y);
  y += 6;

  const mesRef = draft.mesReferencia.trim() || "____/____";
  const textoNotificacao =
    "Fica NOTIFICADO, para os devidos fins, o funcionário acima identificado (CAMPO 1), " +
    `que será descontado em sua folha de pagamento ref ao mês de ${mesRef}, ` +
    `o valor equivalente a ${valorDescontoFormatado}.`;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const notifLines = doc.splitTextToSize(textoNotificacao, contentWidth);
  doc.text(notifLines, margin, y);
  y += notifLines.length * 5.2 + 8;

  doc.text(draft.cidadeDataExtenso, margin, y);
  y += 22;

  doc.line(pageWidth / 2 - 42, y, pageWidth / 2 + 42, y);
  y += 5.5;
  doc.setFont("helvetica", "bolditalic");
  doc.setFontSize(10);
  doc.text(titleCase(draft.funcionario), pageWidth / 2, y, {
    align: "center",
  });
  y += 5;
  doc.text(`CPF: ${draft.cpf}`, pageWidth / 2, y, { align: "center" });

  const funcName = limparNomeArquivo(draft.funcionario || "funcionario");
  const autoName = limparNomeArquivo(draft.autoInfracao || "auto");
  const fileName = `Notificacao - ${funcName} - ${autoName}.pdf`;
  doc.save(fileName);
  return fileName;
}
