import React, { useMemo, useRef, useState } from "react";
import {
  FileUp,
  Search,
  Calculator,
  FileText,
  FileDown,
  Printer,
  RotateCcw,
  Save,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import type {
  Configuracao,
  Motorista,
  NotificacaoDraft,
  Veiculo,
} from "../types";
import {
  saveNotificacao,
  toggleMotoristaAtivo,
  toggleVeiculoAtivo,
} from "../services/firestoreService";
import {
  formatarCpf,
  formatarDataCurta,
  formatarDataExtenso,
  formatarMoeda,
  mesReferenciaAtual,
  normalizarCpfDigits,
  normalizarPlaca,
  parseValorMonetario,
} from "../utils/formatters";
import {
  exportarNotificacaoDocx,
  exportarNotificacaoPdf,
} from "../utils/documentGenerators";
import { extrairPdfCompleto } from "../utils/pdfExtractor";
import { NotificationPreviewSheet } from "./NotificationPreviewSheet";

interface NovaNotificacaoTabProps {
  uid: string;
  draft: NotificacaoDraft;
  setDraft: React.Dispatch<React.SetStateAction<NotificacaoDraft>>;
  motoristas: Motorista[];
  veiculos: Veiculo[];
  config: Configuracao;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

type RightPanelTab = "previa" | "texto";

export function createEmptyDraft(config: Configuracao): NotificacaoDraft {
  return {
    funcionario: "",
    cpf: "",
    admissao: "",
    cargo: "",
    ctps: "",
    multaTransito: config.multaTransitoPadrao || "SIM",
    autoInfracao: "",
    codInfracao: "",
    tipoInfracao: "",
    dataInfracao: "",
    valorMultaTexto: "",
    percentualDesconto: config.percentualDescontoPadrao ?? 60,
    valorDescontoTexto: "",
    placa: "",
    marca: "",
    modelo: "",
    ano: "",
    localInfracao: "",
    mesReferencia: mesReferenciaAtual(),
    cidadeDataCurta: formatarDataCurta(config.cidadeUf),
    cidadeDataExtenso: formatarDataExtenso(config.cidadeUf),
    assinanteNome: config.assinanteNome,
    assinanteCargo: config.assinanteCargo,
  };
}

export const NovaNotificacaoTab: React.FC<NovaNotificacaoTabProps> = ({
  uid,
  draft,
  setDraft,
  motoristas,
  veiculos,
  config,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [extracting, setExtracting] = useState(false);
  const [fileName, setFileName] = useState<string>("Nenhum arquivo selecionado");
  const [textoExtraido, setTextoExtraido] = useState<string>("");
  const [rightTab, setRightTab] = useState<RightPanelTab>("previa");
  const [saving, setSaving] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [inactiveVehicleAlert, setInactiveVehicleAlert] =
    useState<Veiculo | null>(null);
  const [inactiveDriverAlert, setInactiveDriverAlert] =
    useState<Motorista | null>(null);

  const motoristasAtivos = useMemo(
    () =>
      motoristas
        .filter((m) => m.ativo)
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [motoristas]
  );

  const veiculosAtivos = useMemo(
    () =>
      veiculos
        .filter((v) => v.ativo)
        .sort((a, b) => a.placa.localeCompare(b.placa, "pt-BR")),
    [veiculos]
  );

  const veiculosPorPlaca = useMemo(() => {
    const map = new Map<string, Veiculo>();
    veiculos.forEach((v) => map.set(normalizarPlaca(v.placa), v));
    return map;
  }, [veiculos]);

  const recalcularDesconto = (
    valorMultaTexto: string,
    percentual: number
  ): string => {
    const valor = parseValorMonetario(valorMultaTexto);
    if (valor <= 0) return "";
    const desc = Math.round(valor * (percentual / 100) * 100) / 100;
    return formatarMoeda(desc);
  };

  const applyMotorista = (m: Motorista) => {
    setInactiveDriverAlert(m.ativo ? null : m);
    setDraft((prev) => ({
      ...prev,
      funcionario: m.nome,
      cpf: m.cpf,
      admissao: m.admissao,
      cargo: m.cargo,
      ctps: m.ctps,
    }));
  };

  const findLinkedMotorista = (veiculo: Veiculo): Motorista | undefined => {
    if (veiculo.motoristaAtualId) {
      const byId = motoristas.find((m) => m.id === veiculo.motoristaAtualId);
      if (byId) return byId;
    }
    if (veiculo.cpfMotoristaAtual) {
      const dig = normalizarCpfDigits(veiculo.cpfMotoristaAtual);
      const byCpf = motoristas.find((m) => normalizarCpfDigits(m.cpf) === dig);
      if (byCpf) return byCpf;
    }
    if (veiculo.motoristaAtualNome) {
      const upper = veiculo.motoristaAtualNome.trim().toUpperCase();
      return motoristas.find((m) => m.nome.toUpperCase() === upper);
    }
    return undefined;
  };

  const applyVeiculo = (
    veiculo: Veiculo,
    autoBindDriver = true,
    keepNotice = false
  ) => {
    setInactiveVehicleAlert(veiculo.ativo ? null : veiculo);
    const linked = autoBindDriver ? findLinkedMotorista(veiculo) : undefined;
    if (linked && !linked.ativo) {
      setInactiveDriverAlert(linked);
    } else if (linked) {
      setInactiveDriverAlert(null);
    }

    setDraft((prev) => ({
      ...prev,
      placa: veiculo.placa,
      marca: veiculo.marca || prev.marca,
      modelo: veiculo.modelo || prev.modelo,
      ano: veiculo.ano || prev.ano,
      ...(linked
        ? {
            funcionario: linked.nome,
            cpf: linked.cpf,
            admissao: linked.admissao,
            cargo: linked.cargo,
            ctps: linked.ctps,
          }
        : veiculo.motoristaAtualNome && autoBindDriver
          ? {
              funcionario: veiculo.motoristaAtualNome,
              cpf: veiculo.cpfMotoristaAtual || prev.cpf,
            }
          : {}),
    }));

    if (!keepNotice) {
      if (linked) {
        onNotify(
          `Veículo ${veiculo.placa} localizado e motorista ${linked.nome} vinculado.`
        );
      } else {
        onNotify(`Veículo ${veiculo.placa} aplicado ao formulário.`);
      }
    }
  };

  const buscarPorPlaca = (placaInput?: string, silent = false): boolean => {
    const placaNorm = normalizarPlaca(placaInput ?? draft.placa);
    if (!placaNorm) {
      if (!silent) {
        onNotify("Informe ou extraia a placa antes de buscar.", "error");
      }
      return false;
    }
    const found = veiculosPorPlaca.get(placaNorm);
    if (!found) {
      setInactiveVehicleAlert(null);
      if (!silent) {
        onNotify(`Placa ${placaNorm} não encontrada no cadastro de veículos.`, "error");
      }
      return false;
    }
    applyVeiculo(found, true, silent);
    return true;
  };

  const processFile = async (file: File) => {
    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      onNotify("Formato inválido. Selecione um arquivo PDF do auto de infração.", "error");
      return;
    }

    setFileName(file.name);
    setExtracting(true);
    setInactiveVehicleAlert(null);
    setInactiveDriverAlert(null);

    try {
      const { texto, campos } = await extrairPdfCompleto(file);
      setTextoExtraido(texto);

      if (texto.length < 30) {
        onNotify(
          "Pouco texto encontrado no PDF (arquivo pode estar escaneado). Preencha os campos manualmente.",
          "error"
        );
        return;
      }

      const placaExtr = normalizarPlaca(campos.placa || "");
      const veiculoEncontrado = placaExtr
        ? veiculosPorPlaca.get(placaExtr)
        : undefined;
      const linkedDriver = veiculoEncontrado
        ? findLinkedMotorista(veiculoEncontrado)
        : undefined;

      if (veiculoEncontrado && !veiculoEncontrado.ativo) {
        setInactiveVehicleAlert(veiculoEncontrado);
      }
      if (linkedDriver && !linkedDriver.ativo) {
        setInactiveDriverAlert(linkedDriver);
      }

      const valorMulta = campos.valor_multa || "";
      const descontoCalc = recalcularDesconto(
        valorMulta,
        draft.percentualDesconto
      );

      setDraft((prev) => ({
        ...prev,
        autoInfracao: campos.auto_infracao || prev.autoInfracao,
        codInfracao: campos.cod_infracao || prev.codInfracao,
        tipoInfracao: campos.tipo_infracao || prev.tipoInfracao,
        dataInfracao: campos.data_infracao || prev.dataInfracao,
        valorMultaTexto: valorMulta || prev.valorMultaTexto,
        valorDescontoTexto: descontoCalc || prev.valorDescontoTexto,
        localInfracao: campos.local_infracao || prev.localInfracao,
        placa: placaExtr || prev.placa,
        marca: veiculoEncontrado?.marca || campos.marca || prev.marca,
        modelo: veiculoEncontrado?.modelo || campos.modelo || prev.modelo,
        ano: veiculoEncontrado?.ano || campos.ano || "",
        ...(linkedDriver
          ? {
              funcionario: linkedDriver.nome,
              cpf: linkedDriver.cpf,
              admissao: linkedDriver.admissao,
              cargo: linkedDriver.cargo,
              ctps: linkedDriver.ctps,
            }
          : veiculoEncontrado?.motoristaAtualNome
            ? {
                funcionario: veiculoEncontrado.motoristaAtualNome,
                cpf: veiculoEncontrado.cpfMotoristaAtual || prev.cpf,
              }
            : {}),
      }));

      if (veiculoEncontrado && linkedDriver) {
        onNotify(
          `Auto lido! Placa ${placaExtr} localizada e motorista ${linkedDriver.nome} vinculado.`
        );
      } else if (veiculoEncontrado) {
        onNotify(
          `Auto lido! Veículo ${placaExtr} atualizado pelo cadastro da frota.`
        );
      } else {
        onNotify("Documento lido com sucesso. Confira os campos antes de gerar.");
      }
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro na leitura do documento.",
        "error"
      );
    } finally {
      setExtracting(false);
    }
  };

  const validateRequired = (): boolean => {
    const faltando: string[] = [];
    if (!draft.funcionario.trim()) faltando.push("Funcionário");
    if (!draft.cpf.trim()) faltando.push("CPF");
    if (!draft.autoInfracao.trim()) faltando.push("Auto de Infração");
    if (parseValorMonetario(draft.valorMultaTexto) <= 0)
      faltando.push("Valor da Multa");
    if (parseValorMonetario(draft.valorDescontoTexto) <= 0)
      faltando.push("Valor do Desconto");

    if (faltando.length > 0) {
      onNotify(`Preencha os campos obrigatórios: ${faltando.join(", ")}.`, "error");
      return false;
    }
    return true;
  };

  const handleSave = async (): Promise<string | null> => {
    if (!validateRequired()) return null;
    setSaving(true);
    try {
      const savedId = await saveNotificacao(uid, {
        ...draft,
        cpf: formatarCpf(draft.cpf),
        placa: normalizarPlaca(draft.placa),
      });
      setDraft((prev) => ({ ...prev, id: savedId }));
      onNotify("Notificação salva no histórico em nuvem.");
      return savedId;
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar notificação.",
        "error"
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleExportDocx = async () => {
    if (!validateRequired()) return;
    setExportingDocx(true);
    try {
      const savedId = await saveNotificacao(uid, {
        ...draft,
        cpf: formatarCpf(draft.cpf),
        placa: normalizarPlaca(draft.placa),
      });
      setDraft((prev) => ({ ...prev, id: savedId }));
      const outName = await exportarNotificacaoDocx(draft);
      onNotify(`DOCX gerado e salvo no histórico: ${outName}`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao gerar DOCX.",
        "error"
      );
    } finally {
      setExportingDocx(false);
    }
  };

  const handleExportPdf = async () => {
    if (!validateRequired()) return;
    setSaving(true);
    try {
      const savedId = await saveNotificacao(uid, {
        ...draft,
        cpf: formatarCpf(draft.cpf),
        placa: normalizarPlaca(draft.placa),
      });
      setDraft((prev) => ({ ...prev, id: savedId }));
      const outName = await exportarNotificacaoPdf(draft);
      onNotify(`PDF gerado e salvo no histórico: ${outName}`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao gerar PDF.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = async () => {
    if (!validateRequired()) return;
    setRightTab("previa");
    await handleSave();
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleLimpar = () => {
    setDraft(createEmptyDraft(config));
    setFileName("Nenhum arquivo selecionado");
    setTextoExtraido("");
    setInactiveVehicleAlert(null);
    setInactiveDriverAlert(null);
    onNotify("Formulário limpo.");
  };

  const handleReativarVeiculo = async (v: Veiculo) => {
    try {
      await toggleVeiculoAtivo(uid, v.id, true);
      setInactiveVehicleAlert(null);
      onNotify(`Veículo ${v.placa} reativado no cadastro.`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Falha ao reativar veículo.",
        "error"
      );
    }
  };

  const handleReativarMotorista = async (m: Motorista) => {
    try {
      await toggleMotoristaAtivo(uid, m.id, true);
      setInactiveDriverAlert(null);
      onNotify(`Motorista ${m.nome} reativado no cadastro.`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Falha ao reativar motorista.",
        "error"
      );
    }
  };

  return (
    <>
      <div className="no-print space-y-4">
        {/* Upload & Action Bar */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) processFile(dropped);
          }}
          className={`bg-white border rounded-xl p-4 transition-colors ${
            dragging
              ? "border-[#4B1D70] bg-purple-50/40"
              : "border-slate-200"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) processFile(f);
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={extracting}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 bg-[#4B1D70] hover:bg-[#5F2A8A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                {extracting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileUp className="w-4 h-4" />
                )}
                {extracting ? "Extraindo texto..." : "Selecionar PDF do Auto"}
              </button>
              <div className="min-w-0">
                <div className="text-xs text-[#64748B]">
                  Extração instantânea de texto do PDF (arraste ou selecione)
                </div>
                <div className="text-sm font-medium text-[#0F172A] truncate">
                  {fileName}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleLimpar}
                className="px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {draft.id ? "Atualizar Histórico" : "Salvar"}
              </button>
              <button
                type="button"
                disabled={exportingDocx}
                onClick={handleExportDocx}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#4B1D70] hover:bg-[#5F2A8A] disabled:opacity-60 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Baixar DOCX
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleExportPdf}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                Baixar PDF
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>
            </div>
          </div>
        </div>

        {(inactiveVehicleAlert || inactiveDriverAlert) && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                {inactiveVehicleAlert && (
                  <div>
                    O veículo <strong>{inactiveVehicleAlert.placa}</strong>{" "}
                    está marcado como <strong>Inativo</strong> no cadastro.
                  </div>
                )}
                {inactiveDriverAlert && (
                  <div>
                    O motorista <strong>{inactiveDriverAlert.nome}</strong>{" "}
                    está marcado como <strong>Inativo</strong> no cadastro.
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {inactiveVehicleAlert && (
                <button
                  type="button"
                  onClick={() => handleReativarVeiculo(inactiveVehicleAlert)}
                  className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md whitespace-nowrap"
                >
                  Reativar Veículo
                </button>
              )}
              {inactiveDriverAlert && (
                <button
                  type="button"
                  onClick={() => handleReativarMotorista(inactiveDriverAlert)}
                  className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md whitespace-nowrap"
                >
                  Reativar Motorista
                </button>
              )}
            </div>
          </div>
        )}

        {/* Two-column workspace */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Form Column */}
          <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-6">
            {/* Section 1: Motorista */}
            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <h3 className="text-sm font-bold text-[#4B1D70]">
                    1. Funcionário / Motorista
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Preenchido pela placa ou selecionado entre motoristas ativos.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Selecionar Motorista Ativo
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    const m = motoristas.find((item) => item.id === e.target.value);
                    if (m) applyMotorista(m);
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                >
                  <option value="">
                    Escolher motorista cadastrado ({motoristasAtivos.length}{" "}
                    ativos)...
                  </option>
                  {motoristasAtivos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome} · {m.cpf}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Nome do Funcionário *
                </label>
                <input
                  type="text"
                  value={draft.funcionario}
                  onChange={(e) =>
                    setDraft({ ...draft, funcionario: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    CPF *
                  </label>
                  <input
                    type="text"
                    value={draft.cpf}
                    onChange={(e) => setDraft({ ...draft, cpf: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Data de Admissão
                  </label>
                  <input
                    type="text"
                    value={draft.admissao}
                    onChange={(e) =>
                      setDraft({ ...draft, admissao: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Cargo
                  </label>
                  <input
                    type="text"
                    value={draft.cargo}
                    onChange={(e) =>
                      setDraft({ ...draft, cargo: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    CTPS
                  </label>
                  <input
                    type="text"
                    value={draft.ctps}
                    onChange={(e) =>
                      setDraft({ ...draft, ctps: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Auto de Infração & Veículo */}
            <section className="space-y-3">
              <div className="border-b border-slate-200 pb-2">
                <h3 className="text-sm font-bold text-[#4B1D70]">
                  2. Auto de Infração e Veículo
                </h3>
                <p className="text-xs text-[#64748B]">
                  Dados extraídos do documento e validados pelo cadastro da frota.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Auto de Infração (AIT) *
                  </label>
                  <input
                    type="text"
                    value={draft.autoInfracao}
                    onChange={(e) =>
                      setDraft({ ...draft, autoInfracao: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Código Infração
                  </label>
                  <input
                    type="text"
                    value={draft.codInfracao}
                    onChange={(e) =>
                      setDraft({ ...draft, codInfracao: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Multa de Trânsito
                  </label>
                  <input
                    type="text"
                    value={draft.multaTransito}
                    onChange={(e) =>
                      setDraft({ ...draft, multaTransito: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Descrição / Tipo de Infração
                </label>
                <input
                  type="text"
                  value={draft.tipoInfracao}
                  onChange={(e) =>
                    setDraft({ ...draft, tipoInfracao: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Data e Hora da Infração
                  </label>
                  <input
                    type="text"
                    value={draft.dataInfracao}
                    onChange={(e) =>
                      setDraft({ ...draft, dataInfracao: e.target.value })
                    }
                    placeholder="DD/MM/AAAA HHhMM"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Valor da Multa (R$) *
                  </label>
                  <input
                    type="text"
                    value={draft.valorMultaTexto}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        valorMultaTexto: nextVal,
                        valorDescontoTexto: recalcularDesconto(
                          nextVal,
                          prev.percentualDesconto
                        ),
                      }));
                    }}
                    placeholder="130,16"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Placa
                  </label>
                  <input
                    type="text"
                    value={draft.placa}
                    onChange={(e) =>
                      setDraft({ ...draft, placa: normalizarPlaca(e.target.value) })
                    }
                    placeholder="JCO3F15"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Selecionar Veículo Ativo
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const v = veiculos.find((item) => item.id === e.target.value);
                      if (v) applyVeiculo(v, true, false);
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  >
                    <option value="">
                      Escolher veículo ({veiculosAtivos.length} ativos)...
                    </option>
                    {veiculosAtivos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.placa} · {v.marca} {v.modelo}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={() => buscarPorPlaca()}
                    className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Buscar Placa
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={draft.marca}
                    onChange={(e) =>
                      setDraft({ ...draft, marca: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Modelo
                  </label>
                  <input
                    type="text"
                    value={draft.modelo}
                    onChange={(e) =>
                      setDraft({ ...draft, modelo: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Ano
                  </label>
                  <input
                    type="text"
                    value={draft.ano}
                    onChange={(e) => setDraft({ ...draft, ano: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Local da Infração
                </label>
                <input
                  type="text"
                  value={draft.localInfracao}
                  onChange={(e) =>
                    setDraft({ ...draft, localInfracao: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                />
              </div>
            </section>

            {/* Section 3: Desconto & Emissão */}
            <section className="space-y-3">
              <div className="border-b border-slate-200 pb-2">
                <h3 className="text-sm font-bold text-[#4B1D70]">
                  3. Desconto em Folha e Assinatura
                </h3>
                <p className="text-xs text-[#64748B]">
                  Percentual e assinante seguem as configurações padrão.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Mês de Referência
                  </label>
                  <input
                    type="text"
                    value={draft.mesReferencia}
                    onChange={(e) =>
                      setDraft({ ...draft, mesReferencia: e.target.value })
                    }
                    placeholder="Dezembro/2026"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Percentual (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={draft.percentualDesconto}
                    onChange={(e) => {
                      const pct = Math.min(
                        100,
                        Math.max(0, Number(e.target.value) || 0)
                      );
                      setDraft((prev) => ({
                        ...prev,
                        percentualDesconto: pct,
                        valorDescontoTexto: recalcularDesconto(
                          prev.valorMultaTexto,
                          pct
                        ),
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Valor Desconto (R$) *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={draft.valorDescontoTexto}
                      onChange={(e) =>
                        setDraft({ ...draft, valorDescontoTexto: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                    />
                    <button
                      type="button"
                      title="Recalcular desconto"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          valorDescontoTexto: recalcularDesconto(
                            prev.valorMultaTexto,
                            prev.percentualDesconto
                          ),
                        }))
                      }
                      className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-[#0F172A] shrink-0"
                    >
                      <Calculator className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Cidade / Data Curta
                  </label>
                  <input
                    type="text"
                    value={draft.cidadeDataCurta}
                    onChange={(e) =>
                      setDraft({ ...draft, cidadeDataCurta: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Cidade / Data por Extenso
                  </label>
                  <input
                    type="text"
                    value={draft.cidadeDataExtenso}
                    onChange={(e) =>
                      setDraft({ ...draft, cidadeDataExtenso: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right Preview / Conference Column */}
          <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="text-sm font-bold text-[#0F172A]">
                Conferência e Pré-visualização
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRightTab("previa")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    rightTab === "previa"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  Prévia A4
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("texto")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    rightTab === "texto"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  Texto Extraído
                </button>
              </div>
            </div>

            <div className="p-5 bg-slate-50/70">
              {rightTab === "previa" ? (
                <NotificationPreviewSheet draft={draft} />
              ) : (
                <textarea
                  value={textoExtraido}
                  onChange={(e) => setTextoExtraido(e.target.value)}
                  placeholder="O texto completo lido do PDF ou imagem aparecerá aqui para conferência."
                  rows={26}
                  className="w-full p-4 bg-white border border-slate-200 rounded-lg font-mono text-xs text-[#0F172A] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Hidden A4 sheet solely for direct browser printing */}
      <div className="hidden print-only-sheet">
        <NotificationPreviewSheet draft={draft} />
      </div>
    </>
  );
};
