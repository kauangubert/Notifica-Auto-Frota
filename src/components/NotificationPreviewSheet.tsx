import React from "react";
import type { NotificacaoDraft } from "../types";
import { COMPANY_LOGO_PATH } from "../utils/documentGenerators";
import {
  formatarMoeda,
  moedaExtenso,
  parseValorMonetario,
  titleCase,
} from "../utils/formatters";

interface NotificationPreviewSheetProps {
  draft: NotificacaoDraft;
  className?: string;
}

export const NotificationPreviewSheet: React.FC<
  NotificationPreviewSheetProps
> = ({ draft, className = "" }) => {
  const valorMultaNum = parseValorMonetario(draft.valorMultaTexto);
  const valorDescontoNum = parseValorMonetario(draft.valorDescontoTexto);
  const tipoComCod = (() => {
    const tipo = draft.tipoInfracao.trim().toUpperCase();
    const cod = draft.codInfracao.trim().toUpperCase();
    if (!cod) return tipo || "—";
    return tipo ? `${tipo} / COD INFRAÇÃO ${cod}` : `COD INFRAÇÃO ${cod}`;
  })();

  const mesRef = draft.mesReferencia.trim() || "____/____";
  const nomeAssinatura = titleCase(draft.funcionario || "Nome do Funcionário");

  return (
    <div
      className={`bg-white text-[#0F172A] border border-slate-300 rounded-lg p-6 md:p-8 text-[12px] leading-snug ${className}`}
    >
      <div className="flex items-center gap-4 mb-4">
        <img
          src={COMPANY_LOGO_PATH}
          alt="Logo EAP Transportes Ltda"
          referrerPolicy="no-referrer"
          className="h-12 w-auto object-contain shrink-0"
        />
        <h2 className="flex-1 text-center font-bold text-[14px] tracking-tight uppercase">
          Notificação de Desconto em Folha de Pagamento
        </h2>
      </div>

      <table className="w-full border-collapse border border-slate-700 text-[11px]">
        <tbody>
          <tr className="bg-slate-200/80">
            <td colSpan={4} className="border border-slate-700 px-2.5 py-1.5 font-bold">
              1 - IDENTIFICAÇÃO DO FUNCIONÁRIO
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold w-[22%]">
              Funcionário:
            </td>
            <td colSpan={3} className="border border-slate-700 px-2.5 py-1.5">
              {draft.funcionario.toUpperCase() || "—"}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              CPF:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular w-[33%]">
              {draft.cpf || "—"}
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold w-[18%]">
              Admissão:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular w-[27%]">
              {draft.admissao || "—"}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Cargo:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5">
              {draft.cargo.toUpperCase() || "—"}
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              CTPS:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular">
              {draft.ctps || "—"}
            </td>
          </tr>

          <tr className="bg-slate-200/80">
            <td colSpan={4} className="border border-slate-700 px-2.5 py-1.5 font-bold">
              2 - DESCRIÇÃO DO DESCONTO
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Multa de Trânsito:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5">
              {(draft.multaTransito || "SIM").toUpperCase()}
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Auto de Infração:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular">
              {draft.autoInfracao.toUpperCase() || "—"}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Tipo de Infração:
            </td>
            <td colSpan={3} className="border border-slate-700 px-2.5 py-1.5">
              {tipoComCod}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Data / Hora:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular">
              {draft.dataInfracao || "—"}
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Valor da Multa:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 tabular-nums">
              R$ {formatarMoeda(valorMultaNum)} ({moedaExtenso(valorMultaNum)})
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Placa:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular">
              {draft.placa.toUpperCase() || "—"}
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Marca:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5">
              {draft.marca.toUpperCase() || "—"}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Modelo:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5">
              {draft.modelo.toUpperCase() || "—"}
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Ano:
            </td>
            <td className="border border-slate-700 px-2.5 py-1.5 font-mono-tabular">
              {draft.ano || "—"}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-700 px-2.5 py-1.5 font-semibold">
              Local da Infração:
            </td>
            <td colSpan={3} className="border border-slate-700 px-2.5 py-1.5">
              {draft.localInfracao.toUpperCase() || "—"}
            </td>
          </tr>
          <tr>
            <td colSpan={4} className="border border-slate-700 px-3 py-4 text-center">
              <div className="mb-8">{draft.cidadeDataCurta}</div>
              <div className="w-56 mx-auto border-t border-slate-800 pt-1">
                <div className="font-semibold">{draft.assinanteNome}</div>
                <div className="text-[10.5px] text-slate-600">
                  {draft.assinanteCargo}
                </div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div className="mt-5">
        <div className="font-bold text-[12px] mb-2">3 - NOTIFICAÇÃO</div>
        <p className="text-justify leading-relaxed">
          Fica NOTIFICADO, para os devidos fins, o funcionário acima identificado
          (CAMPO 1), que será descontado em sua folha de pagamento ref ao mês de{" "}
          <strong>{mesRef}</strong>, o valor equivalente a{" "}
          <strong className="tabular-nums">
            R$ {formatarMoeda(valorDescontoNum)} (
            {moedaExtenso(valorDescontoNum).toLowerCase()})
          </strong>
          .
        </p>

        <div className="mt-5">{draft.cidadeDataExtenso}</div>

        <div className="mt-10 text-center">
          <div className="w-64 mx-auto border-t border-slate-800 pt-1.5 font-bold italic">
            <div>{nomeAssinatura}</div>
            <div className="font-mono-tabular">
              CPF: {draft.cpf || "___.___.___-__"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
