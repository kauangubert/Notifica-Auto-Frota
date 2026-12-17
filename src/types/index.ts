import type { Timestamp } from "firebase/firestore";

export type TabId =
  | "nova-notificacao"
  | "veiculos"
  | "motoristas"
  | "historico"
  | "configuracoes";

export interface Motorista {
  id: string;
  ownerId: string;
  nome: string;
  cpf: string;
  admissao: string;
  cargo: string;
  ctps: string;
  ativo: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MotoristaInput {
  nome: string;
  cpf: string;
  admissao: string;
  cargo: string;
  ctps: string;
  ativo: boolean;
}

export interface Veiculo {
  id: string;
  ownerId: string;
  placa: string;
  marca: string;
  modelo: string;
  ano: string;
  tipo: string;
  categoria: string;
  renavam: string;
  motoristaAtualId: string;
  motoristaAtualNome: string;
  cpfMotoristaAtual: string;
  cnpj: string;
  ativo: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VeiculoInput {
  placa: string;
  marca: string;
  modelo: string;
  ano: string;
  tipo: string;
  categoria: string;
  renavam: string;
  motoristaAtualId: string;
  motoristaAtualNome: string;
  cpfMotoristaAtual: string;
  cnpj: string;
  ativo: boolean;
}

export interface Notificacao {
  id: string;
  ownerId: string;
  funcionario: string;
  cpf: string;
  admissao: string;
  cargo: string;
  ctps: string;
  multaTransito: string;
  autoInfracao: string;
  codInfracao: string;
  tipoInfracao: string;
  dataInfracao: string;
  valorMulta: number;
  percentualDesconto: number;
  valorDesconto: number;
  placa: string;
  marca: string;
  modelo: string;
  ano: string;
  localInfracao: string;
  mesReferencia: string;
  cidadeDataCurta: string;
  cidadeDataExtenso: string;
  assinanteNome: string;
  assinanteCargo: string;
  status: "emitida" | "arquivada";
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificacaoDraft {
  id?: string;
  funcionario: string;
  cpf: string;
  admissao: string;
  cargo: string;
  ctps: string;
  multaTransito: string;
  autoInfracao: string;
  codInfracao: string;
  tipoInfracao: string;
  dataInfracao: string;
  valorMultaTexto: string;
  percentualDesconto: number;
  valorDescontoTexto: string;
  placa: string;
  marca: string;
  modelo: string;
  ano: string;
  localInfracao: string;
  mesReferencia: string;
  cidadeDataCurta: string;
  cidadeDataExtenso: string;
  assinanteNome: string;
  assinanteCargo: string;
}

export interface Configuracao {
  id: string;
  ownerId: string;
  cidadeUf: string;
  assinanteNome: string;
  assinanteCargo: string;
  percentualDescontoPadrao: number;
  multaTransitoPadrao: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ConfiguracaoInput {
  cidadeUf: string;
  assinanteNome: string;
  assinanteCargo: string;
  percentualDescontoPadrao: number;
  multaTransitoPadrao: string;
}
