import React, { useEffect, useState } from "react";
import { Save, Database } from "lucide-react";
import type { Configuracao, ConfiguracaoInput } from "../types";
import { saveConfiguracao } from "../services/firestoreService";

interface ConfiguracoesTabProps {
  uid: string;
  config: Configuracao;
  onConfigSaved: (updated: ConfiguracaoInput) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onImportInitial: () => Promise<void>;
  importingInitial: boolean;
  totalVeiculos: number;
  totalMotoristas: number;
}

export const ConfiguracoesTab: React.FC<ConfiguracoesTabProps> = ({
  uid,
  config,
  onConfigSaved,
  onNotify,
  onImportInitial,
  importingInitial,
  totalVeiculos,
  totalMotoristas,
}) => {
  const [form, setForm] = useState<ConfiguracaoInput>({
    cidadeUf: config.cidadeUf,
    assinanteNome: config.assinanteNome,
    assinanteCargo: config.assinanteCargo,
    percentualDescontoPadrao: config.percentualDescontoPadrao,
    multaTransitoPadrao: config.multaTransitoPadrao,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      cidadeUf: config.cidadeUf,
      assinanteNome: config.assinanteNome,
      assinanteCargo: config.assinanteCargo,
      percentualDescontoPadrao: config.percentualDescontoPadrao,
      multaTransitoPadrao: config.multaTransitoPadrao,
    });
  }, [config]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveConfiguracao(uid, form);
      onConfigSaved(form);
      onNotify("Configurações salvas com sucesso.");
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : "Erro ao salvar configurações.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="border-b border-slate-200 pb-3">
          <h3 className="text-base font-bold text-[#0F172A]">
            Padrões da Notificação
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Valores aplicados automaticamente ao iniciar uma nova notificação.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              Cidade / UF
            </label>
            <input
              type="text"
              required
              value={form.cidadeUf}
              onChange={(e) => setForm({ ...form, cidadeUf: e.target.value })}
              placeholder="Santa Rosa do Sul/SC"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              Percentual de Desconto Padrão (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              required
              value={form.percentualDescontoPadrao}
              onChange={(e) =>
                setForm({
                  ...form,
                  percentualDescontoPadrao: Math.min(
                    100,
                    Math.max(0, Number(e.target.value) || 0)
                  ),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              Nome do Responsável / Assinante
            </label>
            <input
              type="text"
              required
              value={form.assinanteNome}
              onChange={(e) =>
                setForm({ ...form, assinanteNome: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              Cargo do Assinante
            </label>
            <input
              type="text"
              required
              value={form.assinanteCargo}
              onChange={(e) =>
                setForm({ ...form, assinanteCargo: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
            />
          </div>
        </div>

        <div className="max-w-xs">
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            Texto Padrão &ldquo;Multa de Trânsito&rdquo;
          </label>
          <input
            type="text"
            value={form.multaTransitoPadrao}
            onChange={(e) =>
              setForm({ ...form, multaTransitoPadrao: e.target.value })
            }
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4B1D70]/25"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#4B1D70] hover:bg-[#5F2A8A] disabled:opacity-60 rounded-lg transition-colors flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? "Salvando..." : "Salvar Configurações"}
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">
            Base Inicial das Planilhas Originais
          </h3>
          <p className="text-xs text-[#64748B] mt-1">
            Importe ou atualize os dados das planilhas anexadas (110 veículos e
            50 motoristas) diretamente na sua conta em nuvem.
          </p>
          <div className="mt-2 text-xs font-mono-tabular text-[#0F172A]">
            Cadastrados atualmente: {totalVeiculos} veículos · {totalMotoristas}{" "}
            motoristas
          </div>
        </div>
        <button
          type="button"
          onClick={onImportInitial}
          disabled={importingInitial}
          className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Database className="w-4 h-4" />
          {importingInitial
            ? "Importando..."
            : "Importar Planilhas Iniciais"}
        </button>
      </div>
    </div>
  );
};
