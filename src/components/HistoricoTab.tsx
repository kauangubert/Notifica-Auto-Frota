import React, { useMemo, useState } from "react";
import {
  Search,
  FileText,
  FileDown,
  Eye,
  Trash2,
  X,
} from "lucide-react";
import type { Notificacao, NotificacaoDraft } from "../types";
import { deleteNotificacao } from "../services/firestoreService";
import { formatarMoeda } from "../utils/formatters";
import {
  exportarNotificacaoDocx,
  exportarNotificacaoPdf,
} from "../utils/documentGenerators";
import { NotificationPreviewSheet } from "./NotificationPreviewSheet";

interface HistoricoTabProps {
  uid: string;
  notificacoes: Notificacao[];
  loading: boolean;
  onOpenInEditor: (draft: NotificacaoDraft) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function toDraft(n: Notificacao): NotificacaoDraft {
  return {
    id: n.id,
    funcionario: n.funcionario,
    cpf: n.cpf,
    admissao: n.admissao,
    cargo: n.cargo,
    ctps: n.ctps,
    multaTransito: n.multaTransito,
    autoInfracao: n.autoInfracao,
    codInfracao: n.codInfracao,
    tipoInfracao: n.tipoInfracao,
    dataInfracao: n.dataInfracao,
    valorMultaTexto: formatarMoeda(n.valorMulta),
    percentualDesconto: n.percentualDesconto,
    valorDescontoTexto: formatarMoeda(n.valorDesconto),
    placa: n.placa,
    marca: n.marca,
    modelo: n.modelo,
    ano: n.ano,
    localInfracao: n.localInfracao,
    mesReferencia: n.mesReferencia,
    cidadeDataCurta: n.cidadeDataCurta,
    cidadeDataExtenso: n.cidadeDataExtenso,
    assinanteNome: n.assinanteNome,
    assinanteCargo: n.assinanteCargo,
  };
}

export const HistoricoTab: React.FC<HistoricoTabProps> = ({
  uid,
  notificacoes,
  loading,
  onOpenInEditor,
  onNotify,
}) => {
  const [search, setSearch] = useState("");
  const [previewItem, setPreviewItem] = useState<Notificacao | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notificacoes;
    return notificacoes.filter(
      (n) =>
        n.funcionario.toLowerCase().includes(q) ||
        n.cpf.toLowerCase().includes(q) ||
        n.autoInfracao.toLowerCase().includes(q) ||
        n.placa.toLowerCase().includes(q) ||
        n.mesReferencia.toLowerCase().includes(q)
    );
  }, [notificacoes, search]);

  const handleDelete = async (id: string) => {
    try {
      await deleteNotificacao(uid, id);
      setConfirmDeleteId(null);
      onNotify("Registro removido do histórico.");
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao excluir registro.",
        "error"
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por motorista, placa, AIT ou mês..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
          />
        </div>
        <div className="text-xs text-[#64748B] tabular-nums">
          {filtered.length}{" "}
          {filtered.length === 1 ? "notificação salva" : "notificações salvas"}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-10 bg-slate-100 rounded animate-pulse"
              />
            ))}
          </div>
        ) : notificacoes.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Nenhuma notificação gerada ainda
            </h3>
            <p className="mt-1 text-sm text-[#64748B] max-w-md mx-auto">
              Assim que você salvar ou exportar uma notificação na aba Nova
              Notificação, ela aparecerá aqui para reimpressão ou download.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            Nenhuma notificação corresponde à busca.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Auto (AIT)</th>
                  <th className="py-3 px-4">Funcionário</th>
                  <th className="py-3 px-4">Placa / Infração</th>
                  <th className="py-3 px-4">Mês Ref.</th>
                  <th className="py-3 px-4 text-right">Multa</th>
                  <th className="py-3 px-4 text-right">Desconto</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#0F172A] whitespace-nowrap">
                      {n.autoInfracao}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F172A]">
                        {n.funcionario}
                      </div>
                      <div className="text-xs font-mono-tabular text-[#64748B]">
                        {n.cpf}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-mono-tabular font-medium text-[#0F172A]">
                        {n.placa || "—"} {n.dataInfracao && `· ${n.dataInfracao}`}
                      </div>
                      <div className="text-[#64748B] truncate max-w-[260px]">
                        {n.tipoInfracao || "—"}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] whitespace-nowrap">
                      {n.mesReferencia || "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#64748B] whitespace-nowrap">
                      R$ {formatarMoeda(n.valorMulta)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#0F172A] whitespace-nowrap">
                      R$ {formatarMoeda(n.valorDesconto)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === n.id ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDelete(n.id)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-md"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs text-[#64748B] hover:text-[#0F172A]"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(n)}
                            title="Visualizar prévia"
                            className="px-2 py-1.5 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Ver
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenInEditor(toDraft(n))}
                            className="px-2 py-1.5 text-xs font-medium text-[#4B1D70] bg-purple-50 hover:bg-purple-100 rounded-md"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await exportarNotificacaoDocx(toDraft(n));
                              onNotify("DOCX baixado.");
                            }}
                            title="Baixar DOCX"
                            className="px-2 py-1.5 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            DOCX
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await exportarNotificacaoPdf(toDraft(n));
                              onNotify("PDF baixado.");
                            }}
                            title="Baixar PDF"
                            className="px-2 py-1.5 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(n.id)}
                            title="Excluir"
                            className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-base font-bold text-[#0F172A]">
                Notificação · {previewItem.autoInfracao}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 bg-slate-50">
              <NotificationPreviewSheet draft={toDraft(previewItem)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
