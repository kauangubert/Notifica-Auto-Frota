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
import type { Motorista, Veiculo, VeiculoInput } from "../types";
import {
  createVeiculo,
  deleteVeiculo,
  importarVeiculosCsv,
  toggleVeiculoAtivo,
  updateVeiculo,
} from "../services/firestoreService";
import {
  downloadTextFile,
  gerarCsvString,
  normalizarPlaca,
  readSpreadsheetRecords,
} from "../utils/formatters";

interface VeiculosTabProps {
  uid: string;
  veiculos: Veiculo[];
  motoristas: Motorista[];
  loading: boolean;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onImportInitial: () => Promise<void>;
  importingInitial: boolean;
}

type StatusFilter = "todos" | "ativos" | "inativos";

const EMPTY_FORM: VeiculoInput = {
  placa: "",
  marca: "",
  modelo: "",
  ano: "",
  tipo: "",
  categoria: "Caminhão / Cavalo",
  renavam: "",
  motoristaAtualId: "",
  motoristaAtualNome: "",
  cpfMotoristaAtual: "",
  cnpj: "",
  ativo: true,
};

const CATEGORIAS = ["Caminhão / Cavalo", "Carreta", "Outros"];

export const VeiculosTab: React.FC<VeiculosTabProps> = ({
  uid,
  veiculos,
  motoristas,
  loading,
  onNotify,
  onImportInitial,
  importingInitial,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [categoriaFilter, setCategoriaFilter] = useState<string>("todas");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Veiculo | null>(null);
  const [form, setForm] = useState<VeiculoInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const motoristasOrdenados = useMemo(
    () =>
      [...motoristas].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [motoristas]
  );

  const counts = useMemo(() => {
    const ativos = veiculos.filter((v) => v.ativo).length;
    return {
      todos: veiculos.length,
      ativos,
      inativos: veiculos.length - ativos,
    };
  }, [veiculos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return veiculos.filter((v) => {
      if (statusFilter === "ativos" && !v.ativo) return false;
      if (statusFilter === "inativos" && v.ativo) return false;
      if (categoriaFilter !== "todas" && v.categoria !== categoriaFilter)
        return false;
      if (!q) return true;
      return (
        v.placa.toLowerCase().includes(q) ||
        v.marca.toLowerCase().includes(q) ||
        v.modelo.toLowerCase().includes(q) ||
        v.motoristaAtualNome.toLowerCase().includes(q) ||
        v.renavam.toLowerCase().includes(q) ||
        v.cnpj.toLowerCase().includes(q)
      );
    });
  }, [veiculos, search, statusFilter, categoriaFilter]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (v: Veiculo) => {
    setEditing(v);
    setForm({
      placa: v.placa,
      marca: v.marca,
      modelo: v.modelo,
      ano: v.ano,
      tipo: v.tipo,
      categoria: v.categoria || "Caminhão / Cavalo",
      renavam: v.renavam,
      motoristaAtualId: v.motoristaAtualId,
      motoristaAtualNome: v.motoristaAtualNome,
      cpfMotoristaAtual: v.cpfMotoristaAtual,
      cnpj: v.cnpj,
      ativo: v.ativo,
    });
    setModalOpen(true);
  };

  const handleMotoristaSelect = (motId: string) => {
    if (!motId) {
      setForm((prev) => ({
        ...prev,
        motoristaAtualId: "",
        motoristaAtualNome: "",
        cpfMotoristaAtual: "",
      }));
      return;
    }
    const mot = motoristas.find((m) => m.id === motId);
    if (mot) {
      setForm((prev) => ({
        ...prev,
        motoristaAtualId: mot.id,
        motoristaAtualNome: mot.nome,
        cpfMotoristaAtual: mot.cpf,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const placaNorm = normalizarPlaca(form.placa);
    if (placaNorm.length < 4) {
      onNotify("Informe uma placa válida (mínimo 4 caracteres).", "error");
      return;
    }

    const duplicada = veiculos.find(
      (v) => v.placa === placaNorm && v.id !== editing?.id
    );
    if (duplicada) {
      onNotify(`Já existe um veículo cadastrado com a placa ${placaNorm}.`, "error");
      return;
    }

    setSaving(true);
    try {
      const payload: VeiculoInput = { ...form, placa: placaNorm };
      if (editing) {
        await updateVeiculo(uid, editing.id, payload);
        onNotify(`Veículo ${placaNorm} atualizado.`);
      } else {
        await createVeiculo(uid, payload);
        onNotify(`Veículo ${placaNorm} cadastrado.`);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar veículo.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAtivo = async (v: Veiculo) => {
    setTogglingId(v.id);
    try {
      await toggleVeiculoAtivo(uid, v.id, !v.ativo);
      onNotify(
        `Veículo ${v.placa} ${!v.ativo ? "ativado" : "desativado"} com sucesso.`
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

  const handleDelete = async (v: Veiculo) => {
    setDeletingId(v.id);
    try {
      await deleteVeiculo(uid, v.id);
      setConfirmDeleteId(null);
      onNotify(`Veículo ${v.placa} excluído com sucesso.`);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao excluir veículo.",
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
      const res = await importarVeiculosCsv(uid, records, veiculos, motoristas);
      const extra =
        res.ignorados > 0
          ? ` (${res.ignorados} ignoradas por placa inválida/duplicada)`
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
      [
        "placa",
        "marca",
        "modelo",
        "ano",
        "tipo",
        "categoria",
        "renavam",
        "motorista_atual",
        "cpf_motorista_atual",
        "cnpj",
        "ativo",
      ],
      veiculos.map((v) => [
        v.placa,
        v.marca,
        v.modelo,
        v.ano,
        v.tipo,
        v.categoria,
        v.renavam,
        v.motoristaAtualNome,
        v.cpfMotoristaAtual,
        v.cnpj,
        v.ativo ? "true" : "false",
      ])
    );
    downloadTextFile(csv, "veiculos_export.csv");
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
              placeholder="Buscar placa, modelo, motorista, CNPJ..."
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

          <select
            value={categoriaFilter}
            onChange={(e) => setCategoriaFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
          >
            <option value="todas">Todas as categorias</option>
            {CATEGORIAS.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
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
          {veiculos.length > 0 && (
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
            Novo Veículo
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
        ) : veiculos.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Nenhum veículo cadastrado
            </h3>
            <p className="mt-1 text-sm text-[#64748B] max-w-md mx-auto">
              Cadastre veículos manualmente ou importe a base inicial de 110
              veículos e 50 motoristas das planilhas originais.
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
                Cadastrar Primeiro Veículo
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            Nenhum veículo corresponde aos filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">Placa</th>
                  <th className="py-3 px-4">Veículo</th>
                  <th className="py-3 px-4">Tipo / Categoria</th>
                  <th className="py-3 px-4">Motorista Atual</th>
                  <th className="py-3 px-4">RENAVAM / CNPJ</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((v) => (
                  <tr
                    key={v.id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      !v.ativo ? "opacity-65" : ""
                    }`}
                  >
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#0F172A] whitespace-nowrap">
                      {v.placa}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F172A]">
                        {v.marca} {v.modelo && `· ${v.modelo}`}
                      </div>
                      {v.ano && (
                        <div className="text-xs text-[#64748B] tabular-nums">
                          Ano {v.ano}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      <div className="text-[#0F172A] font-medium">
                        {v.categoria || "—"}
                      </div>
                      {v.tipo && <div>{v.tipo}</div>}
                    </td>
                    <td className="py-3 px-4">
                      {v.motoristaAtualNome ? (
                        <div>
                          <div className="text-xs font-medium text-[#0F172A]">
                            {v.motoristaAtualNome}
                          </div>
                          {v.cpfMotoristaAtual && (
                            <div className="text-xs font-mono-tabular text-[#64748B]">
                              {v.cpfMotoristaAtual}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[#64748B]">Sem vínculo</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-tabular text-[#64748B]">
                      <div>{v.renavam || "—"}</div>
                      {v.cnpj && <div>{v.cnpj}</div>}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          v.ativo ? "text-[#16A34A]" : "text-[#D97706]"
                        }`}
                      >
                        {v.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === v.id ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingId === v.id}
                            onClick={() => handleDelete(v)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 rounded-md"
                          >
                            {deletingId === v.id ? "Excluindo..." : "Confirmar"}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === v.id}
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
                            onClick={() => openEdit(v)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === v.id}
                            onClick={() => handleToggleAtivo(v)}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1 ${
                              v.ativo
                                ? "text-[#D97706] bg-amber-50 hover:bg-amber-100"
                                : "text-[#16A34A] bg-emerald-50 hover:bg-emerald-100"
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {v.ativo ? "Desativar" : "Ativar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(v.id)}
                            title="Excluir veículo"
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
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">
                {editing ? `Editar Veículo · ${editing.placa}` : "Cadastrar Veículo"}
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Placa *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.placa}
                    onChange={(e) =>
                      setForm({ ...form, placa: normalizarPlaca(e.target.value) })
                    }
                    placeholder="JCO3F15"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25 focus:border-[#4B1D70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={form.marca}
                    onChange={(e) =>
                      setForm({ ...form, marca: e.target.value.toUpperCase() })
                    }
                    placeholder="VOLVO / LIBRELATO"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Ano
                  </label>
                  <input
                    type="text"
                    value={form.ano}
                    onChange={(e) => setForm({ ...form, ano: e.target.value })}
                    placeholder="2024"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Modelo
                  </label>
                  <input
                    type="text"
                    value={form.modelo}
                    onChange={(e) =>
                      setForm({ ...form, modelo: e.target.value.toUpperCase() })
                    }
                    placeholder="VOLVO/FH 460 6X2T"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Categoria
                  </label>
                  <select
                    value={form.categoria}
                    onChange={(e) =>
                      setForm({ ...form, categoria: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  >
                    {CATEGORIAS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    Tipo Operacional
                  </label>
                  <input
                    type="text"
                    value={form.tipo}
                    onChange={(e) =>
                      setForm({ ...form, tipo: e.target.value.toUpperCase() })
                    }
                    placeholder="CAVALO TRUCADO"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    RENAVAM
                  </label>
                  <input
                    type="text"
                    value={form.renavam}
                    onChange={(e) =>
                      setForm({ ...form, renavam: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">
                    CNPJ Filial
                  </label>
                  <input
                    type="text"
                    value={form.cnpj}
                    onChange={(e) => setForm({ ...form, cnpj: e.target.value })}
                    placeholder="00.145.564/0001-12"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Motorista Atual Vinculado (para preenchimento automático pela placa)
                </label>
                <select
                  value={form.motoristaAtualId}
                  onChange={(e) => handleMotoristaSelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
                >
                  <option value="">Sem motorista vinculado</option>
                  {motoristasOrdenados.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome} ({m.cpf}){!m.ativo ? " — Inativo" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-2">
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
                  {saving ? "Salvando..." : "Salvar Veículo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
