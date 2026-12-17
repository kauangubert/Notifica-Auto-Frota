import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  FileText,
  Truck,
  Users,
  History,
  Settings,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { auth, signOutUser } from "./firebase";
import {
  DEFAULT_CONFIG,
  importarPlanilhasIniciais,
  loadOrCreateConfiguracao,
  subscribeMotoristas,
  subscribeNotificacoes,
  subscribeVeiculos,
} from "./services/firestoreService";
import type {
  Configuracao,
  ConfiguracaoInput,
  Motorista,
  Notificacao,
  NotificacaoDraft,
  TabId,
  Veiculo,
} from "./types";
import { LoginScreen } from "./components/LoginScreen";
import {
  createEmptyDraft,
  NovaNotificacaoTab,
} from "./components/NovaNotificacaoTab";
import { VeiculosTab } from "./components/VeiculosTab";
import { MotoristasTab } from "./components/MotoristasTab";
import { HistoricoTab } from "./components/HistoricoTab";
import { ConfiguracoesTab } from "./components/ConfiguracoesTab";

const NAV_ITEMS: { id: TabId; label: string; icon: typeof FileText }[] = [
  { id: "nova-notificacao", label: "Nova Notificação", icon: FileText },
  { id: "veiculos", label: "Veículos", icon: Truck },
  { id: "motoristas", label: "Motoristas", icon: Users },
  { id: "historico", label: "Histórico", icon: History },
  { id: "configuracoes", label: "Configurações", icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("nova-notificacao");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [importingInitial, setImportingInitial] = useState(false);

  const [config, setConfig] = useState<Configuracao>({
    id: "padrao",
    ownerId: "",
    ...DEFAULT_CONFIG,
  });

  const [draft, setDraft] = useState<NotificacaoDraft>(() =>
    createEmptyDraft({
      id: "padrao",
      ownerId: "",
      ...DEFAULT_CONFIG,
    })
  );

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);
  const [firestoreFatalError, setFirestoreFatalError] = useState<Error | null>(
    null
  );

  if (firestoreFatalError) {
    throw firestoreFatalError;
  }

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setMotoristas([]);
      setVeiculos([]);
      setNotificacoes([]);
      setLoadingData(false);
      return;
    }

    const uid = user.uid;
    setLoadingData(true);

    let loadedFlags = { mot: false, vei: false, not: false };
    const markLoaded = (key: "mot" | "vei" | "not") => {
      loadedFlags[key] = true;
      if (loadedFlags.mot && loadedFlags.vei && loadedFlags.not) {
        setLoadingData(false);
      }
    };

    loadOrCreateConfiguracao(uid)
      .then((cfg) => {
        setConfig(cfg);
        setDraft((prev) => ({
          ...prev,
          assinanteNome: prev.assinanteNome || cfg.assinanteNome,
          assinanteCargo: prev.assinanteCargo || cfg.assinanteCargo,
          percentualDesconto:
            prev.id ? prev.percentualDesconto : cfg.percentualDescontoPadrao,
        }));
      })
      .catch((err) => {
        setFirestoreFatalError(
          err instanceof Error ? err : new Error(String(err))
        );
      });

    const unsubMot = subscribeMotoristas(
      uid,
      (list) => {
        setMotoristas(list);
        markLoaded("mot");
      },
      (err) => setFirestoreFatalError(err)
    );

    const unsubVei = subscribeVeiculos(
      uid,
      (list) => {
        setVeiculos(list);
        markLoaded("vei");
      },
      (err) => setFirestoreFatalError(err)
    );

    const unsubNot = subscribeNotificacoes(
      uid,
      (list) => {
        setNotificacoes(list);
        markLoaded("not");
      },
      (err) => setFirestoreFatalError(err)
    );

    return () => {
      unsubMot();
      unsubVei();
      unsubNot();
    };
  }, [authReady, user]);

  const handleImportInitial = async () => {
    if (!user) return;
    setImportingInitial(true);
    try {
      const res = await importarPlanilhasIniciais(
        user.uid,
        motoristas,
        veiculos
      );
      notify(
        `Importação concluída: ${res.motoristas.criados} motoristas e ${res.veiculos.criados} veículos adicionados.`
      );
    } catch (err: unknown) {
      notify(
        err instanceof Error
          ? err.message
          : "Não foi possível importar as planilhas iniciais.",
        "error"
      );
    } finally {
      setImportingInitial(false);
    }
  };

  const handleConfigSaved = (updated: ConfiguracaoInput) => {
    setConfig((prev) => ({ ...prev, ...updated }));
    setDraft((prev) => ({
      ...prev,
      assinanteNome: updated.assinanteNome,
      assinanteCargo: updated.assinanteCargo,
      percentualDesconto: updated.percentualDescontoPadrao,
      multaTransito: updated.multaTransitoPadrao,
    }));
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm text-[#64748B]">Carregando...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const currentTabLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || "";
  const veiculosAtivosCount = veiculos.filter((v) => v.ativo).length;
  const motoristasAtivosCount = motoristas.filter((m) => m.ativo).length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200">
          <div className="text-lg font-bold tracking-tight text-[#4B1D70] whitespace-nowrap">
            NotificaFrota
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#4B1D70] text-white"
                    : "text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0F172A] truncate">
              {user.displayName || "Usuário"}
            </div>
            <div className="text-xs text-[#64748B] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair da conta
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex">
          <div className="w-64 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold text-[#4B1D70]">
                NotificaFrota
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? "bg-[#4B1D70] text-white"
                        : "text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <div className="text-xs text-[#64748B] truncate mb-2">
                {user.email}
              </div>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full px-3 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 rounded-lg flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>
          </div>
          <div
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline">
                NotificaFrota
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-bold text-[#0F172A] truncate">
                {currentTabLabel}
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
            <span>{veiculosAtivosCount} veículos ativos</span>
            <span aria-hidden="true">·</span>
            <span>{motoristasAtivosCount} motoristas ativos</span>
            <span aria-hidden="true">·</span>
            <span>{notificacoes.length} notificações</span>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === "nova-notificacao" && (
            <NovaNotificacaoTab
              uid={user.uid}
              draft={draft}
              setDraft={setDraft}
              motoristas={motoristas}
              veiculos={veiculos}
              config={config}
              onNotify={notify}
            />
          )}

          {activeTab === "veiculos" && (
            <VeiculosTab
              uid={user.uid}
              veiculos={veiculos}
              motoristas={motoristas}
              loading={loadingData}
              onNotify={notify}
              onImportInitial={handleImportInitial}
              importingInitial={importingInitial}
            />
          )}

          {activeTab === "motoristas" && (
            <MotoristasTab
              uid={user.uid}
              motoristas={motoristas}
              loading={loadingData}
              onNotify={notify}
              onImportInitial={handleImportInitial}
              importingInitial={importingInitial}
            />
          )}

          {activeTab === "historico" && (
            <HistoricoTab
              uid={user.uid}
              notificacoes={notificacoes}
              loading={loadingData}
              onOpenInEditor={(loadedDraft) => {
                setDraft(loadedDraft);
                setActiveTab("nova-notificacao");
                notify("Notificação carregada no editor.");
              }}
              onNotify={notify}
            />
          )}

          {activeTab === "configuracoes" && (
            <ConfiguracoesTab
              uid={user.uid}
              config={config}
              onConfigSaved={handleConfigSaved}
              onNotify={notify}
              onImportInitial={handleImportInitial}
              importingInitial={importingInitial}
              totalVeiculos={veiculos.length}
              totalMotoristas={motoristas.length}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-lg border shadow-sm flex items-center gap-2.5 text-sm font-medium transition-opacity ${
            toast.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-white border-slate-200 text-[#0F172A]"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
