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

export async function deleteMotorista(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/motoristas/${id}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/motoristas`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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

export async function deleteVeiculo(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/veiculos/${id}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/veiculos`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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

function pickCsvField(
  row: Record<string, string>,
  aliases: string[]
): string {
  for (const key of aliases) {
    const val = row[key];
    if (val !== undefined && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
}

function parseAtivoCsv(rawVal: string): boolean {
  const s = String(rawVal || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!s) return true;
  return !["false", "0", "nao", "n", "inativo", "inativa", "desativado"].includes(s);
}

function inferCategoriaFromTipo(tipo: string): string {
  const t = tipo.toUpperCase();
  if (!t) return "";
  if (
    t.includes("CARRETA") ||
    t.includes("SEMI") ||
    t.includes("REBOQUE") ||
    t.includes("BITREM") ||
    t.includes("RODOTREM")
  ) {
    return "Carreta";
  }
  if (
    t.includes("CAVALO") ||
    t.includes("TRUCK") ||
    t.includes("BITRUCK") ||
    t.includes("TOCO") ||
    t.includes("CAMINH") ||
    t.includes("3/4")
  ) {
    return "Caminhão / Cavalo";
  }
  return "Outros";
}

function formatCpfPadrao(raw: string): string {
  const digits = normalizarCpfDigits(raw);
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  }
  return raw;
}

export async function importarMotoristasCsv(
  uid: string,
  csvTextOrRecords: string | Record<string, string>[],
  existingMotoristas: Motorista[]
): Promise<{ criados: number; atualizados: number; ignorados: number }> {
  const registros = Array.isArray(csvTextOrRecords)
    ? csvTextOrRecords
    : parseCsvRecords(csvTextOrRecords);
  if (registros.length === 0) {
    throw new Error(
      "A planilha está vazia ou não possui cabeçalho e linhas de dados."
    );
  }

  const porCpf = new Map<string, string>();
  const porNome = new Map<string, string>();
  existingMotoristas.forEach((m) => {
    const cpfDig = normalizarCpfDigits(m.cpf);
    if (cpfDig) porCpf.set(cpfDig, m.id);
    porNome.set(m.nome.toUpperCase(), m.id);
  });

  const validRows: {
    id: string;
    isUpdate: boolean;
    nome: string;
    cpf: string;
    admissao: string;
    cargo: string;
    ctps: string;
    ativo: boolean;
  }[] = [];

  let criados = 0;
  let atualizados = 0;
  let ignorados = 0;
  const seenIds = new Set<string>();

  for (const r of registros) {
    const nome = clampStr(
      pickCsvField(r, [
        "nome",
        "nm_pessoa",
        "nm_motorista",
        "nome_completo",
        "motorista",
        "funcionario",
        "colaborador",
      ]),
      160
    ).toUpperCase();
    const cpfRaw = clampStr(
      pickCsvField(r, [
        "cpf",
        "nr_cpf",
        "nr_cpf_motorista",
        "cpf_motorista",
        "documento",
      ]),
      20
    );
    if (nome.length < 2 || !cpfRaw) {
      ignorados++;
      continue;
    }

    const cpfDigits = normalizarCpfDigits(cpfRaw);
    const cpf = formatCpfPadrao(cpfRaw);

    const existingId =
      (cpfDigits ? porCpf.get(cpfDigits) : undefined) || porNome.get(nome);
    if (existingId && seenIds.has(existingId)) {
      ignorados++;
      continue;
    }

    const admissao = clampStr(
      pickCsvField(r, ["admissao", "dt_admissao", "data_admissao"]),
      20
    );
    const cargo = clampStr(
      pickCsvField(r, ["cargo", "nm_cargo", "ds_cargo", "funcao"]),
      100
    ).toUpperCase();
    const ctps = clampStr(
      pickCsvField(r, ["ctps", "nr_ctps", "ds_ctps", "carteira_trabalho"]),
      60
    );
    const ativo = parseAtivoCsv(
      pickCsvField(r, ["ativo", "id_ativo", "fl_ativo", "status", "situacao"])
    );

    const id = existingId || generateDocId("mot");
    seenIds.add(id);
    if (cpfDigits) porCpf.set(cpfDigits, id);
    porNome.set(nome, id);

    if (existingId) atualizados++;
    else criados++;

    validRows.push({
      id,
      isUpdate: Boolean(existingId),
      nome,
      cpf,
      admissao,
      cargo,
      ctps,
      ativo,
    });
  }

  if (validRows.length === 0) {
    throw new Error(
      "Nenhum motorista válido encontrado. Verifique se a planilha possui nome (nome / nm_pessoa) e CPF (cpf / nr_cpf)."
    );
  }

  const colPath = `users/${uid}/motoristas`;
  const chunkSize = 400;
  for (let i = 0; i < validRows.length; i += chunkSize) {
    const slice = validRows.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const row of slice) {
      if (row.isUpdate) {
        batch.update(doc(db, colPath, row.id), {
          nome: row.nome,
          cpf: row.cpf,
          admissao: row.admissao,
          cargo: row.cargo,
          ctps: row.ctps,
          ativo: row.ativo,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, colPath, row.id), {
          ownerId: uid,
          nome: row.nome,
          cpf: row.cpf,
          admissao: row.admissao,
          cargo: row.cargo,
          ctps: row.ctps,
          ativo: row.ativo,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, colPath);
    }
  }

  return { criados, atualizados, ignorados };
}

export async function importarVeiculosCsv(
  uid: string,
  csvTextOrRecords: string | Record<string, string>[],
  existingVeiculos: Veiculo[],
  motoristasAtuais?: Motorista[]
): Promise<{ criados: number; atualizados: number; ignorados: number }> {
  const registros = Array.isArray(csvTextOrRecords)
    ? csvTextOrRecords
    : parseCsvRecords(csvTextOrRecords);
  if (registros.length === 0) {
    throw new Error(
      "A planilha está vazia ou não possui cabeçalho e linhas de dados."
    );
  }

  const porPlaca = new Map<string, string>();
  existingVeiculos.forEach((v) =>
    porPlaca.set(normalizarPlaca(v.placa), v.id)
  );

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

  const validRows: {
    id: string;
    isUpdate: boolean;
    payloadBase: Omit<VeiculoInput, "placa"> & { placa: string };
  }[] = [];

  let criados = 0;
  let atualizados = 0;
  let ignorados = 0;
  const seenPlacas = new Set<string>();

  for (const r of registros) {
    const placa = normalizarPlaca(
      pickCsvField(r, [
        "placa",
        "ds_placa",
        "nr_placa",
        "placa_veiculo",
        "veiculo_placa",
        "veiculo",
      ])
    );
    if (!placa || !/^[A-Z0-9]{4,12}$/.test(placa) || seenPlacas.has(placa)) {
      ignorados++;
      continue;
    }
    seenPlacas.add(placa);

    const motNomeRaw = clampStr(
      pickCsvField(r, [
        "motorista_atual",
        "nm_motorista",
        "motorista",
        "nome_motorista",
        "condutor",
      ]),
      160
    ).toUpperCase();
    const motCpfInput = clampStr(
      pickCsvField(r, [
        "cpf_motorista_atual",
        "nr_cpf_motorista",
        "cpf_motorista",
        "cpf_condutor",
        "cpf",
        "nr_cpf",
      ]),
      20
    );
    const motCpfRaw = formatCpfPadrao(motCpfInput);
    const motMatch =
      (motCpfRaw ? motPorCpf.get(normalizarCpfDigits(motCpfRaw)) : undefined) ||
      (motNomeRaw ? motPorNome.get(motNomeRaw) : undefined);

    const ativo = parseAtivoCsv(
      pickCsvField(r, ["ativo", "id_ativo", "fl_ativo", "status", "situacao"])
    );
    const existingId = porPlaca.get(placa);
    const id = existingId || generateDocId("vei");

    if (existingId) atualizados++;
    else criados++;

    const tipo = clampStr(
      pickCsvField(r, ["tipo", "id_tipo", "ds_tipo", "tipo_veiculo"]),
      80
    ).toUpperCase();
    const categoriaCsv = clampStr(
      pickCsvField(r, ["categoria", "nm_categoria", "ds_categoria"]),
      60
    );

    validRows.push({
      id,
      isUpdate: Boolean(existingId),
      payloadBase: {
        placa,
        marca: clampStr(
          pickCsvField(r, ["marca", "nm_marca", "ds_marca", "fabricante"]),
          80
        ).toUpperCase(),
        modelo: clampStr(
          pickCsvField(r, ["modelo", "ds_modelo", "nm_modelo", "marca_modelo"]),
          120
        ).toUpperCase(),
        ano: clampStr(
          pickCsvField(r, [
            "ano",
            "dt_ano_fabricacao",
            "ano_fabricacao",
            "ano_modelo",
            "nr_ano",
          ]),
          10
        ),
        tipo,
        categoria: categoriaCsv || inferCategoriaFromTipo(tipo),
        renavam: clampStr(
          pickCsvField(r, ["renavam", "nr_renavam", "cod_renavam"]),
          30
        ),
        motoristaAtualId: motMatch?.id ?? "",
        motoristaAtualNome: motMatch?.nome ?? motNomeRaw,
        cpfMotoristaAtual: motMatch?.cpf ?? motCpfRaw,
        cnpj: clampStr(
          pickCsvField(r, ["cnpj", "nr_cnpj", "cnpj_proprietario"]),
          25
        ),
        ativo,
      },
    });
  }

  if (validRows.length === 0) {
    throw new Error(
      "Nenhum veículo válido encontrado. Verifique se a planilha possui a coluna de placa (placa / ds_placa)."
    );
  }

  const colPath = `users/${uid}/veiculos`;
  const chunkSize = 400;
  for (let i = 0; i < validRows.length; i += chunkSize) {
    const slice = validRows.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const row of slice) {
      if (row.isUpdate) {
        batch.update(doc(db, colPath, row.id), {
          ...row.payloadBase,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, colPath, row.id), {
          ownerId: uid,
          ...row.payloadBase,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, colPath);
    }
  }

  return { criados, atualizados, ignorados };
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
