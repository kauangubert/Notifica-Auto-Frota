import React, { useState } from "react";
import { ShieldCheck, FileText, Truck, Users } from "lucide-react";
import { signInWithGoogle } from "../firebase";

export const LoginScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Não foi possível entrar com o Google.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-7 p-8 md:p-10 flex flex-col justify-between">
          <div>
            <div className="text-sm font-semibold tracking-tight text-[#4B1D70]">
              NotificaFrota
            </div>
            <h1 className="mt-3 text-2xl md:text-3xl font-bold text-[#0F172A] leading-tight">
              Gestão de Frota e Notificações de Infração
            </h1>
            <p className="mt-3 text-sm text-[#64748B] leading-relaxed">
              Acesse sua base de veículos e motoristas em nuvem, extraia dados
              de autos de infração digitais ou escaneados e emita notificações
              em DOCX e PDF de qualquer computador.
            </p>

            <div className="mt-8 space-y-4">
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-[#4B1D70] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    Leitura inteligente de autos de infração
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Suporte a PDFs do SENATRAN, documentos escaneados e imagens.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Truck className="w-5 h-5 text-[#4B1D70] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    Frota e motoristas com controle ativo/inativo
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Cadastre, edite, vincule motoristas por placa e importe CSVs.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Users className="w-5 h-5 text-[#4B1D70] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    Histórico salvo na nuvem
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Reabra notificações emitidas e baixe novamente em DOCX ou PDF.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 text-xs text-[#64748B] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
            <span>Dados protegidos e isolados por conta autenticada.</span>
          </div>
        </div>

        <div className="md:col-span-5 bg-slate-50 border-t md:border-t-0 md:border-l border-slate-200 p-8 md:p-10 flex flex-col justify-center">
          <h2 className="text-lg font-bold text-[#0F172A]">Entrar no sistema</h2>
          <p className="mt-2 text-sm text-[#64748B]">
            Use sua conta Google para sincronizar cadastros e histórico entre
            computadores.
          </p>

          {error && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="mt-6 w-full py-2.5 px-4 bg-[#4B1D70] hover:bg-[#5F2A8A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {loading ? "Conectando..." : "Entrar com Google"}
          </button>
        </div>
      </div>
    </div>
  );
};
