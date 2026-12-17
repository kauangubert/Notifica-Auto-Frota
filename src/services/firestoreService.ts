import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type {
  Configuracao,
  ConfiguracaoInput,
  Motorista,
  MotoristaInput,
  Notificacao,
  NotificacaoDraft,
  Veiculo,
  VeiculoInput,
} from "../types";
import {
  normalizarCpfDigits,
  normalizarPlaca,
  parseCsvRecords,
  parseValorMonetario,
} from "../utils/formatters";

export const DEFAULT_CONFIG: ConfiguracaoInput = {
  cidadeUf: "Santa Rosa do Sul/SC",
  assinanteNome: "Eliza de Matos Pereira",
  assinanteCargo: "Administradora",
  percentualDescontoPadrao: 60,
  multaTransitoPadrao: "SIM",
};

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? "").trim().slice(0, maxLen);
}

function generateDocId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 128);
}

export function subscribeMotoristas(
  uid: string,
  onData: (items: Motorista[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/motoristas`;
  const q = query(
    collection(db, path),
    where("ownerId", "==", uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Motorista[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Motorista, "id">),
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeVeiculos(
  uid: string,
  onData: (items: Veiculo[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/veiculos`;
  const q = query(
    collection(db, path),
    where("ownerId", "==", uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Veiculo[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Veiculo, "id">),
        }))
        .sort((a, b) => a.placa.localeCompare(b.placa, "pt-BR"));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeNotificacoes(
  uid: string,
  onData: (items: Notificacao[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/notificacoes`;
  const q = query(
    collection(db, path),
    where("ownerId", "==", uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Notificacao[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Notificacao, "id">),
        }))
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)
        );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function loadOrCreateConfiguracao(
  uid: string
): Promise<Configuracao> {
  const path = `users/${uid}/configuracoes`;
  const docRef = doc(db, path, "padrao");
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Configuracao, "id">) };
    }
    const payload = {
      ownerId: uid,
      cidadeUf: clampStr(DEFAULT_CONFIG.cidadeUf, 80),
      assinanteNome: clampStr(DEFAULT_CONFIG.assinanteNome, 120),
      assinanteCargo: clampStr(DEFAULT_CONFIG.assinanteCargo, 80),
      percentualDescontoPadrao: DEFAULT_CONFIG.percentualDescontoPadrao,
      multaTransitoPadrao: clampStr(DEFAULT_CONFIG.multaTransitoPadrao, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, payload);
    return {
      id: "padrao",
      ownerId: uid,
      ...DEFAULT_CONFIG,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${path}/padrao`);
  }
}

export async function saveConfiguracao(
  uid: string,
  input: ConfiguracaoInput
): Promise<void> {
  const path = `users/${uid}/configuracoes/padrao`;
  const docRef = doc(db, `users/${uid}/configuracoes`, "padrao");
  const pct = Math.min(100, Math.max(0, Number(input.percentualDescontoPadrao) || 0));
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        cidadeUf: clampStr(input.cidadeUf || DEFAULT_CONFIG.cidadeUf, 80),
        assinanteNome: clampStr(
          input.assinanteNome || DEFAULT_CONFIG.assinanteNome,
          120
        ),
        assinanteCargo: clampStr(
          input.assinanteCargo || DEFAULT_CONFIG.assinanteCargo,
          80
        ),
        percentualDescontoPadrao: pct,
        multaTransitoPadrao: clampStr(input.multaTransitoPadrao || "SIM", 20),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        cidadeUf: clampStr(input.cidadeUf || DEFAULT_CONFIG.cidadeUf, 80),
        assinanteNome: clampStr(
          input.assinanteNome || DEFAULT_CONFIG.assinanteNome,
          120
        ),
        assinanteCargo: clampStr(
          input.assinanteCargo || DEFAULT_CONFIG.assinanteCargo,
          80
        ),
        percentualDescontoPadrao: pct,
        multaTransitoPadrao: clampStr(input.multaTransitoPadrao || "SIM", 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createMotorista(
  uid: string,
  input: MotoristaInput
): Promise<string> {
  const id = generateDocId("mot");
  const path = `users/${uid}/motoristas/${id}`;
  try {
    await setDoc(doc(db, `users/${uid}/motoristas`, id), {
      ownerId: uid,
      nome: clampStr(input.nome, 160).toUpperCase(),
      cpf: clampStr(input.cpf, 20),
      admissao: clampStr(input.admissao, 20),
      cargo: clampStr(input.cargo, 100).toUpperCase(),
      ctps: clampStr(input.ctps, 60),
      ativo: Boolean(input.ativo),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMotorista(
  uid: string,
  id: string,
  input: MotoristaInput
): Promise<void> {
  const path = `users/${uid}/motoristas/${id}`;
  try {
    await updateDoc(doc(db, `users/${uid}/motoristas`, id), {
      nome: clampStr(input.nome, 160).toUpperCase(),
      cpf: clampStr(input.cpf, 20),
      admissao: clampStr(input.admissao, 20),
      cargo: clampStr(input.cargo, 100).toUpperCase(),
      ctps: clampStr(input.ctps, 60),
      ativo: Boolean(input.ativo),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleMotoristaAtivo(
  uid: string,
  id: string,
  ativo: boolean
): Promise<void> {
  const path = `users/${uid}/motoristas/${id}`;
  try {
    await updateDoc(doc(db, `users/${uid}/motoristas`, id), {
      ativo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createVeiculo(
  uid: string,
  input: VeiculoInput
): Promise<string> {
  const id = generateDocId("vei");
  const path = `users/${uid}/veiculos/${id}`;
  try {
    await setDoc(doc(db, `users/${uid}/veiculos`, id), {
      ownerId: uid,
      placa: normalizarPlaca(input.placa),
      marca: clampStr(input.marca, 80).toUpperCase(),
      modelo: clampStr(input.modelo, 120).toUpperCase(),
      ano: clampStr(input.ano, 10),
      tipo: clampStr(input.tipo, 80).toUpperCase(),
      categoria: clampStr(input.categoria, 60),
      renavam: clampStr(input.renavam, 30),
      motoristaAtualId: clampStr(input.motoristaAtualId, 128),
      motoristaAtualNome: clampStr(input.motoristaAtualNome, 160).toUpperCase(),
      cpfMotoristaAtual: clampStr(input.cpfMotoristaAtual, 20),
      cnpj: clampStr(input.cnpj, 25),
      ativo: Boolean(input.ativo),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVeiculo(
  uid: string,
  id: string,
  input: VeiculoInput
): Promise<void> {
  const path = `users/${uid}/veiculos/${id}`;
  try {
    await updateDoc(doc(db, `users/${uid}/veiculos`, id), {
      placa: normalizarPlaca(input.placa),
      marca: clampStr(input.marca, 80).toUpperCase(),
      modelo: clampStr(input.modelo, 120).toUpperCase(),
      ano: clampStr(input.ano, 10),
      tipo: clampStr(input.tipo, 80).toUpperCase(),
      categoria: clampStr(input.categoria, 60),
      renavam: clampStr(input.renavam, 30),
      motoristaAtualId: clampStr(input.motoristaAtualId, 128),
      motoristaAtualNome: clampStr(input.motoristaAtualNome, 160).toUpperCase(),
      cpfMotoristaAtual: clampStr(input.cpfMotoristaAtual, 20),
      cnpj: clampStr(input.cnpj, 25),
      ativo: Boolean(input.ativo),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleVeiculoAtivo(
  uid: string,
  id: string,
  ativo: boolean
): Promise<void> {
  const path = `users/${uid}/veiculos/${id}`;
  try {
    await updateDoc(doc(db, `users/${uid}/veiculos`, id), {
      ativo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveNotificacao(
  uid: string,
  draft: NotificacaoDraft
): Promise<string> {
  const valorMulta = parseValorMonetario(draft.valorMultaTexto);
  const valorDesconto = parseValorMonetario(draft.valorDescontoTexto);
  const pct = Math.min(100, Math.max(0, Number(draft.percentualDesconto) || 0));

  if (draft.id) {
    const path = `users/${uid}/notificacoes/${draft.id}`;
    try {
      await updateDoc(doc(db, `users/${uid}/notificacoes`, draft.id), {
        funcionario: clampStr(draft.funcionario, 160).toUpperCase(),
        cpf: clampStr(draft.cpf, 20),
        admissao: clampStr(draft.admissao, 20),
        cargo: clampStr(draft.cargo, 100).toUpperCase(),
        ctps: clampStr(draft.ctps, 60),
        multaTransito: clampStr(draft.multaTransito || "SIM", 20).toUpperCase(),
        autoInfracao: clampStr(draft.autoInfracao, 60).toUpperCase(),
        codInfracao: clampStr(draft.codInfracao, 30).toUpperCase(),
        tipoInfracao: clampStr(draft.tipoInfracao, 400).toUpperCase(),
        dataInfracao: clampStr(draft.dataInfracao, 40).toUpperCase(),
        valorMulta,
        percentualDesconto: pct,
        valorDesconto,
        placa: normalizarPlaca(draft.placa),
        marca: clampStr(draft.marca, 80).toUpperCase(),
        modelo: clampStr(draft.modelo, 120).toUpperCase(),
        ano: clampStr(draft.ano, 10),
        localInfracao: clampStr(draft.localInfracao, 250).toUpperCase(),
        mesReferencia: clampStr(draft.mesReferencia, 40),
        cidadeDataCurta: clampStr(draft.cidadeDataCurta, 80),
        cidadeDataExtenso: clampStr(draft.cidadeDataExtenso, 120),
        assinanteNome: clampStr(draft.assinanteNome, 120),
        assinanteCargo: clampStr(draft.assinanteCargo, 80),
        updatedAt: serverTimestamp(),
      });
      return draft.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const id = generateDocId("not");
  const path = `users/${uid}/notificacoes/${id}`;
  try {
    await setDoc(doc(db, `users/${uid}/notificacoes`, id), {
      ownerId: uid,
      funcionario: clampStr(draft.funcionario, 160).toUpperCase(),
      cpf: clampStr(draft.cpf, 20),
      admissao: clampStr(draft.admissao, 20),
      cargo: clampStr(draft.cargo, 100).toUpperCase(),
      ctps: clampStr(draft.ctps, 60),
      multaTransito: clampStr(draft.multaTransito || "SIM", 20).toUpperCase(),
      autoInfracao: clampStr(draft.autoInfracao, 60).toUpperCase(),
      codInfracao: clampStr(draft.codInfracao, 30).toUpperCase(),
      tipoInfracao: clampStr(draft.tipoInfracao, 400).toUpperCase(),
      dataInfracao: clampStr(draft.dataInfracao, 40).toUpperCase(),
      valorMulta,
      percentualDesconto: pct,
      valorDesconto,
      placa: normalizarPlaca(draft.placa),
      marca: clampStr(draft.marca, 80).toUpperCase(),
      modelo: clampStr(draft.modelo, 120).toUpperCase(),
      ano: clampStr(draft.ano, 10),
      localInfracao: clampStr(draft.localInfracao, 250).toUpperCase(),
      mesReferencia: clampStr(draft.mesReferencia, 40),
      cidadeDataCurta: clampStr(draft.cidadeDataCurta, 80),
      cidadeDataExtenso: clampStr(draft.cidadeDataExtenso, 120),
      assinanteNome: clampStr(draft.assinanteNome, 120),
      assinanteCargo: clampStr(draft.assinanteCargo, 80),
      status: "emitida",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteNotificacao(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/notificacoes/${id}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/notificacoes`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importarMotoristasCsv(
  uid: string,
  csvText: string,
  existingMotoristas: Motorista[]
): Promise<{ criados: number; atualizados: number }> {
  const registros = parseCsvRecords(csvText);
  const porCpf = new Map<string, Motorista>();
  const porNome = new Map<string, Motorista>();
  existingMotoristas.forEach((m) => {
    const cpfDig = normalizarCpfDigits(m.cpf);
    if (cpfDig) porCpf.set(cpfDig, m);
    porNome.set(m.nome.toUpperCase(), m);
  });

  let criados = 0;
  let atualizados = 0;
  const colPath = `users/${uid}/motoristas`;

  const chunkSize = 400;
  for (let i = 0; i < registros.length; i += chunkSize) {
    const slice = registros.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    let ops = 0;

    for (const r of slice) {
      const nome = clampStr(r.nome, 160).toUpperCase();
      const cpf = clampStr(r.cpf, 20);
      if (!nome || !cpf) continue;

      const ativoRaw = String(r.ativo ?? "true").toLowerCase();
      const ativo = !["false", "0", "nao", "não", "inativo"].includes(ativoRaw);
      const existente =
        porCpf.get(normalizarCpfDigits(cpf)) || porNome.get(nome);

      if (existente) {
        batch.update(doc(db, colPath, existente.id), {
          nome,
          cpf,
          admissao: clampStr(r.admissao, 20),
          cargo: clampStr(r.cargo, 100).toUpperCase(),
          ctps: clampStr(r.ctps, 60),
          ativo,
          updatedAt: serverTimestamp(),
        });
        atualizados++;
        ops++;
      } else {
        const id = generateDocId("mot");
        batch.set(doc(db, colPath, id), {
          ownerId: uid,
          nome,
          cpf,
          admissao: clampStr(r.admissao, 20),
          cargo: clampStr(r.cargo, 100).toUpperCase(),
          ctps: clampStr(r.ctps, 60),
          ativo,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        criados++;
        ops++;
      }
    }

    if (ops > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, colPath);
      }
    }
  }

  return { criados, atualizados };
}

export async function importarVeiculosCsv(
  uid: string,
  csvText: string,
  existingVeiculos: Veiculo[],
  motoristasAtuais?: Motorista[]
): Promise<{ criados: number; atualizados: number }> {
  const registros = parseCsvRecords(csvText);
  const porPlaca = new Map<string, Veiculo>();
  existingVeiculos.forEach((v) => porPlaca.set(normalizarPlaca(v.placa), v));

  let listaMotoristas = motoristasAtuais;
  if (!listaMotoristas) {
    const motPath = `users/${uid}/motoristas`;
    try {
      const snap = await getDocs(
        query(collection(db, motPath), where("ownerId", "==", uid), limit(500))
      );
      listaMotoristas = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Motorista, "id">),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, motPath);
    }
  }

  const motPorCpf = new Map<string, Motorista>();
  const motPorNome = new Map<string, Motorista>();
  listaMotoristas.forEach((m) => {
    const dig = normalizarCpfDigits(m.cpf);
    if (dig) motPorCpf.set(dig, m);
    motPorNome.set(m.nome.toUpperCase(), m);
  });

  let criados = 0;
  let atualizados = 0;
  const colPath = `users/${uid}/veiculos`;

  const chunkSize = 400;
  for (let i = 0; i < registros.length; i += chunkSize) {
    const slice = registros.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    let ops = 0;

    for (const r of slice) {
      const placa = normalizarPlaca(r.placa);
      if (!placa || placa.length < 4) continue;

      const motNomeRaw = clampStr(r.motorista_atual, 160).toUpperCase();
      const motCpfRaw = clampStr(r.cpf_motorista_atual, 20);
      const motMatch =
        (motCpfRaw ? motPorCpf.get(normalizarCpfDigits(motCpfRaw)) : undefined) ||
        (motNomeRaw ? motPorNome.get(motNomeRaw) : undefined);

      const ativoRaw = String(r.ativo ?? "true").toLowerCase();
      const ativo = !["false", "0", "nao", "não", "inativo"].includes(ativoRaw);
      const existente = porPlaca.get(placa);

      const payloadBase = {
        placa,
        marca: clampStr(r.marca, 80).toUpperCase(),
        modelo: clampStr(r.modelo, 120).toUpperCase(),
        ano: clampStr(r.ano, 10),
        tipo: clampStr(r.tipo, 80).toUpperCase(),
        categoria: clampStr(r.categoria, 60),
        renavam: clampStr(r.renavam, 30),
        motoristaAtualId: motMatch?.id ?? "",
        motoristaAtualNome: motMatch?.nome ?? motNomeRaw,
        cpfMotoristaAtual: motMatch?.cpf ?? motCpfRaw,
        cnpj: clampStr(r.cnpj, 25),
        ativo,
      };

      if (existente) {
        batch.update(doc(db, colPath, existente.id), {
          ...payloadBase,
          updatedAt: serverTimestamp(),
        });
        atualizados++;
        ops++;
      } else {
        const id = generateDocId("vei");
        batch.set(doc(db, colPath, id), {
          ownerId: uid,
          ...payloadBase,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        criados++;
        ops++;
      }
    }

    if (ops > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, colPath);
      }
    }
  }

  return { criados, atualizados };
}

export async function importarPlanilhasIniciais(
  uid: string,
  existingMotoristas: Motorista[],
  existingVeiculos: Veiculo[]
): Promise<{
  motoristas: { criados: number; atualizados: number };
  veiculos: { criados: number; atualizados: number };
}> {
  const [motRes, veiRes] = await Promise.all([
    fetch("/assets/aistudio/motoristas_d935e3dc.csv"),
    fetch("/assets/aistudio/veiculos_557ad865.csv"),
  ]);
  if (!motRes.ok || !veiRes.ok) {
    throw new Error("Não foi possível carregar os arquivos CSV iniciais.");
  }
  const [motCsv, veiCsv] = await Promise.all([motRes.text(), veiRes.text()]);

  const resMot = await importarMotoristasCsv(uid, motCsv, existingMotoristas);

  const motSnap = await getDocs(
    query(
      collection(db, `users/${uid}/motoristas`),
      where("ownerId", "==", uid),
      limit(500)
    )
  );
  const allMotoristas = motSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Motorista, "id">),
  }));

  const resVei = await importarVeiculosCsv(
    uid,
    veiCsv,
    existingVeiculos,
    allMotoristas
  );

  return { motoristas: resMot, veiculos: resVei };
}
