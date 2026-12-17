import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY não configurada no ambiente do servidor.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function normalizarPlaca(valor: string): string {
  return String(valor || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 12);
}

function normalizarMoedaTexto(valor: string): string {
  if (!valor) return "";
  const limpo = String(valor)
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!limpo) return "";
  let numStr = limpo;
  if (numStr.includes(",")) {
    numStr = numStr.replace(/\./g, "").replace(",", ".");
  }
  const num = Number.parseFloat(numStr);
  if (Number.isNaN(num) || num <= 0) return "";
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/infracoes/extrair", async (req, res) => {
    try {
      const { fileBase64, mimeType, fileName } = req.body ?? {};
      if (!fileBase64 || typeof fileBase64 !== "string") {
        return res.status(400).json({ error: "Arquivo em base64 não enviado." });
      }
      const normalizedMime =
        mimeType === "image/jpg" ? "image/jpeg" : String(mimeType || "");
      if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
        return res.status(400).json({
          error:
            "Formato não suportado. Envie um arquivo PDF ou imagem (PNG, JPG, WEBP).",
        });
      }

      const cleanBase64 = fileBase64.includes(",")
        ? fileBase64.split(",")[1]
        : fileBase64;

      const ai = getGeminiClient();

      const blockType =
        normalizedMime === "application/pdf" ? "document" : "image";

      const systemInstruction = [
        "Você é um extrator preciso de dados de Autos de Infração de Trânsito brasileiros (SENATRAN, gov.br, PRF, DNIT, DETRANs estaduais e prefeituras).",
        "Extraia os campos exatamente como constam no documento, sem inventar informações.",
        "Regras críticas:",
        "1. Não confunda o código do órgão autuador ou número RENAINF com o Número do Auto de Infração (AIT).",
        "2. Não confunda a data de emissão/postagem da notificação com a Data/Hora da infração.",
        "3. No campo 'ano', só preencha se o ano de fabricação/modelo do veículo estiver explicitamente indicado como ano do veículo. Nunca use o ano da data da infração ou emissão como ano do veículo; caso não conste, retorne string vazia.",
        "4. Formate 'data_infracao' no padrão 'DD/MM/AAAA HHhMM' (ex: '14/05/2026 15H30') quando houver hora, ou 'DD/MM/AAAA' se houver só data.",
        "5. Para 'placa', remova hífens e espaços, mantendo apenas letras e números em maiúsculas (ex: 'JCO3F15').",
        "6. Para 'valor_multa', retorne apenas o valor numérico formatado com vírgula decimal brasileira (ex: '130,16' ou '1.467,35'), sem 'R$'.",
        "7. Em 'tipo_infracao', retorne a descrição completa da infração em maiúsculas, sem incluir o código numérico se ele já for retornado em 'cod_infracao'.",
        "8. Em 'texto_extraido', transcreva de forma limpa e organizada o texto legível do documento para conferência do operador.",
      ].join("\n");

      const prompt = `Analise o documento anexado (${fileName || "auto de infração"}) e extraia todos os campos estruturados da infração de trânsito além da transcrição do texto para conferência.`;

      const modelsToTry = [
        "gemini-4-hydrogen",
        "gemini-4-hydrogen",
        "gemini-3.5-flash-lite",
      ];

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastError: unknown = null;

      for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
        const model = modelsToTry[attempt];
        try {
          interaction = await ai.interactions.create({
            model,
            system_instruction: systemInstruction,
            input: [
              {
                type: blockType,
                mime_type: normalizedMime,
                data: cleanBase64,
              },
              {
                type: "text",
                text: prompt,
              },
            ],
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  auto_infracao: {
                    type: "string",
                    description: "Número do Auto de Infração (AIT).",
                  },
                  cod_infracao: {
                    type: "string",
                    description: "Código de enquadramento da infração (ex: 7455-0).",
                  },
                  tipo_infracao: {
                    type: "string",
                    description: "Descrição completa da infração em maiúsculas.",
                  },
                  data_infracao: {
                    type: "string",
                    description: "Data e hora em que ocorreu a infração.",
                  },
                  valor_multa: {
                    type: "string",
                    description: "Valor original da multa em formato brasileiro, sem R$.",
                  },
                  placa: {
                    type: "string",
                    description: "Placa do veículo sem hífen em maiúsculas.",
                  },
                  marca: {
                    type: "string",
                    description: "Marca do veículo ou implemento em maiúsculas.",
                  },
                  modelo: {
                    type: "string",
                    description: "Marca/Modelo completo impresso no auto em maiúsculas.",
                  },
                  ano: {
                    type: "string",
                    description: "Ano do veículo se explícito, senão vazio.",
                  },
                  local_infracao: {
                    type: "string",
                    description: "Local completo da infração (via, km, município, UF) em maiúsculas.",
                  },
                  texto_extraido: {
                    type: "string",
                    description: "Transcrição limpa do conteúdo textual do documento para conferência.",
                  },
                },
                required: [
                  "auto_infracao",
                  "cod_infracao",
                  "tipo_infracao",
                  "data_infracao",
                  "valor_multa",
                  "placa",
                  "marca",
                  "modelo",
                  "ano",
                  "local_infracao",
                  "texto_extraido",
                ],
              },
            },
          });
          break;
        } catch (err: unknown) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            msg.includes("503") ||
            msg.includes("429") ||
            msg.includes("UNAVAILABLE") ||
            msg.includes("high demand") ||
            msg.includes("RESOURCE_EXHAUSTED");
          if (!isTransient || attempt === modelsToTry.length - 1) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        }
      }

      if (!interaction) {
        throw lastError || new Error("Falha ao consultar serviço de leitura.");
      }

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        return res.status(502).json({
          error: "A leitura automática não retornou dados estruturados para este documento.",
        });
      }

      const parsed = JSON.parse(rawOutput) as Record<string, string>;

      const campos = {
        auto_infracao: String(parsed.auto_infracao || "").trim().toUpperCase(),
        cod_infracao: String(parsed.cod_infracao || "").trim().toUpperCase(),
        tipo_infracao: String(parsed.tipo_infracao || "").trim().toUpperCase(),
        data_infracao: String(parsed.data_infracao || "").trim().toUpperCase(),
        valor_multa: normalizarMoedaTexto(parsed.valor_multa || ""),
        placa: normalizarPlaca(parsed.placa || ""),
        marca: String(parsed.marca || "").trim().toUpperCase(),
        modelo: String(parsed.modelo || "").trim().toUpperCase(),
        ano: /^\d{4}$/.test(String(parsed.ano || "").trim())
          ? String(parsed.ano).trim()
          : "",
        local_infracao: String(parsed.local_infracao || "").trim().toUpperCase(),
      };

      const textoExtraido = String(parsed.texto_extraido || "").trim();

      return res.json({ campos, textoExtraido });
    } catch (err: unknown) {
      const rawMsg =
        err instanceof Error
          ? err.message
          : "Erro inesperado ao processar o documento.";
      const cleanMsg = rawMsg.replace(/\s+/g, " ").trim();
      console.error("Erro na extração do auto:", cleanMsg);

      if (cleanMsg.includes("503") || cleanMsg.includes("high demand")) {
        return res.status(503).json({
          error:
            "O serviço de leitura automática está temporariamente sobrecarregado. Tente novamente em alguns segundos.",
        });
      }
      if (cleanMsg.includes("403") || cleanMsg.includes("API_KEY_INVALID")) {
        return res.status(403).json({
          error:
            "Chave da API Gemini inválida ou não configurada em Settings > Secrets.",
        });
      }
      return res.status(500).json({ error: cleanMsg });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  const distPath = path.resolve(__dirname, "dist");

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`NotificaFrota server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
