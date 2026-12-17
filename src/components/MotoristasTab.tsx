import React, { useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  Power,
  Upload,
  Download,
  Trash2,
  X,
} from "lucide-react";
import type { Motorista, MotoristaInput } from "../types";
import {
  createMotorista,
  deleteMotorista,
  importarMotoristasCsv,
  toggleMotoristaAtivo,
  updateMotorista,
} from "../services/firestoreService";
import {
  downloadTextFile,
  formatarCpf,
  gerarCsvString,
  readSpreadsheetRecords,
} from "../utils/formatters";

interface MotoristasTabProps {
  uid: string;
  motoristas: Motorista[];
  loading: boolean;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onImportInitial: () => Promise<void>;
  importingInitial: boolean;
}

type StatusFilter = "todos" | "ativos" | "inativos";

const EMPTY_FORM: MotoristaInput = {
  nome: "",
  cpf: "",
  admissao: "",
  cargo: "MOTORISTA CARRETEIRO",
  ctps: "",
  ativo: true,
};

export const MotoristasTab: React.FC<MotoristasTabProps> = ({
  uid,
  motoristas,
  loading,
  onNotify,
  onImportInitial,
  importingInitial,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Motorista | null>(null);
  const [form, setForm] = useState<MotoristaInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    const ativos = motoristas.filter((m) => m.ativo).length;
    return {
      todos: motoristas.length,
      ativos,
      inativos: motoristas.length - ativos,
    };
  }, [motoristas]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return motoristas.filter((m) => {
      if (statusFilter === "ativos" && !m.ativo) return false;
      if (statusFilter === "inativos" && m.ativo) return false;
      if (!q) return true;
      return (
        m.nome.toLowerCase().includes(q) ||
        m.cpf.toLowerCase().includes(q) ||
        m.cargo.toLowerCase().includes(q) ||
        m.ctps.toLowerCase().includes(q)
      );
    });
  }, [motoristas, search, statusFilter]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (m: Motorista) => {
    setEditing(m);
    setForm({
      nome: m.nome,
      cpf: m.cpf,
      admissao: m.admissao,
      cargo: m.cargo,
      ctps: m.ctps,
      ativo: m.ativo,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.nome.trim().length < 2 || !form.cpf.trim()) {
      onNotify("Nome e CPF são obrigatórios.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload: MotoristaInput = {
        ...form,
        nome: form.nome.trim().toUpperCase(),
        cpf: formatarCpf(form.cpf),
      };
      if (editing) {
        await updateMotorista(uid, editing.id, payload);
        onNotify(`Motorista ${payload.nome} atualizado.`);
      } else {
        await createMotorista(uid, payload);
        onNotify(`Motorista ${payload.nome} cadastrado.`);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar motorista.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAtivo = async (m: Motorista) => {
    setTogglingId(m.id);
    try {
      await toggleMotoristaAtivo(uid, m.id, !m.ativo);
      onNotify(
        `Motorista ${m.nome} ${!m.ativo ? "ativado" : "desativado"} com sucesso.`
      );
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao alterar status.",
        "error"
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (m: Motorista) => {
    setDeletingId(m.id);
    try {
      await deleteMotorista(uid, m.id);
      setConfirmDeleteId(null);
      onNotify(`Motorista ${m.nome} excluído com sucesso.`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao excluir motorista.",
        "error"
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportingCsv(true);
    try {
      const records = await readSpreadsheetRecords(file);
      const res = await importarMotoristasCsv(uid, records, motoristas);
      const extra =
        res.ignorados > 0
          ? ` (${res.ignorados} ignoradas por falta de nome/CPF ou duplicidade)`
          : "";
      onNotify(
        `Planilha importada: ${res.criados} novos, ${res.atualizados} atualizados${extra}.`
      );
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Falha ao importar planilha.",
        "error"
      );
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExportCsv = () => {
    const csv = gerarCsvString(
      ["nome", "cpf", "admissao", "cargo", "ctps", "ativo"],
      motoristas.map((m) => [
        m.nome,
        m.cpf,
        m.admissao,
        m.cargo,
        m.ctps,
        m.ativo ? "true" : "false",
      ])
    );
    downloadTextFile(csv, "motoristas_export.csv");
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, CPF, cargo..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25 focus:border-[#4B1D70]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(["todos", "ativos", "inativos"] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  statusFilter === st
                    ? "bg-white text-[#0F172A] shadow-sm"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {st === "todos" && `Todos (${counts.todos})`}
                {st === "ativos" && `Ativos (${counts.ativos})`}
                {st === "inativos" && `Inativos (${counts.inativos})`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingCsv}
            onClick={() => csvInputRef.current?.click()}
            className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            {importingCsv ? "Importando..." : "Importar CSV / Excel"}
          </button>
          {motoristas.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#4B1D70] hover:bg-[#5F2A8A] rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Motorista
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="h-10 bg-slate-100 rounded animate-pulse"
              />
            ))}
          </div>
        ) : motoristas.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Nenhum motorista cadastrado
            </h3>
            <p className="mt-1 text-sm text-[#64748B] max-w-md mx-auto">
              Cadastre motoristas manualmente ou importe a base inicial de 50
              motoristas e 110 veículos das planilhas originais.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onImportInitial}
                disabled={importingInitial}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#4B1D70] hover:bg-[#5F2A8A] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {importingInitial
                  ? "Importando planilhas..."
                  : "Importar Planilhas Iniciais"}
              </button>
              <button
                type="button"
                onClick={openNew}
                className="px-4 py-2 text-sm font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Cadastrar Primeiro Motorista
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            Nenhum motorista corresponde aos filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Nome</th>
                  <th className="py-3 px-4">CPF</th>
                  <th className="py-3 px-4">Admissão</th>
                  <th className="py-3 px-4">Cargo</th>
                  <th className="py-3 px-4">CTPS</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      !m.ativo ? "opacity-65" : ""
                    }`}
                  >
                    <td className="py-3 px-4 font-medium text-[#0F172A]">
                      {m.nome}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#0F172A] whitespace-nowrap">
                      {m.cpf}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#64748B] whitespace-nowrap">
                      {m.admissao || "—"}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      {m.cargo || "—"}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#64748B]">
                      {m.ctps || "—"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          m.ativo ? "text-[#16A34A]" : "text-[#D97706]"
                        }`}
                      >
                        {m.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === m.id ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingId === m.id}
                            onClick={() => handleDelete(m)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 rounded-md"
                          >
                            {deletingId === m.id ? "Excluindo..." : "Confirmar"}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === m.id}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs text-[#64748B] hover:text-[#0F172A]"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === m.id}
                            onClick={() => handleToggleAtivo(m)}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1 ${
                              m.ativo
                                ? "text-[#D97706] bg-amber-50 hover:bg-amber-100"
                                : "text-[#16A34A] bg-emerald-50 hover:bg-emerald-100"
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {m.ativo ? "Desativar" : "Ativar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(m.id)}
                            title="Excluir motorista"
                            className="px-2 py-1.5 text-xs font-medium text-[#DC2626] bg-red-50 hover:bg-red-100 rounded-md transition-colors inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">
                {editing ? "Editar Motorista" : "Cadastrar Motorista"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={form.nome}
                  onChange={(e) =>
                    setForm({ ...form, nome: e.target.value.toUpperCase() })
                  }
                  placeholder="JOÃO DA SILVA"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25 focus:border-[#4B1D70]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    CPF *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.cpf}
                    onChange={(e) => setForm({ ...form, cpf: e.target.value })}
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25 focus:border-[#4B1D70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Data de Admissão
                  </label>
                  <input
                    type="text"
                    value={form.admissao}
                    onChange={(e) =>
                      setForm({ ...form, admissao: e.target.value })
                    }
                    placeholder="DD/MM/AAAA"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Cargo
                  </label>
                  <input
                    type="text"
                    value={form.cargo}
                    onChange={(e) =>
                      setForm({ ...form, cargo: e.target.value.toUpperCase() })
                    }
                    placeholder="MOTORISTA CARRETEIRO"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    CTPS
                  </label>
                  <input
                    type="text"
                    value={form.ctps}
                    onChange={(e) => setForm({ ...form, ctps: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="inline-flex items-center gap-2 text-sm text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.ativo}
                    onChange={(e) =>
                      setForm({ ...form, ativo: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#4B1D70] rounded"
                  />
                  <span>Cadastro ativo para novas notificações</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#64748B] hover:text-[#0F172A] rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#4B1D70] hover:bg-[#5F2A8A] disabled:opacity-60 rounded-lg transition-colors"
                >
                  {saving ? "Salvando..." : "Salvar Motorista"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
