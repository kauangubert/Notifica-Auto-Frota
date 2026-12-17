import csv
import re
import sys
import unicodedata
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

try:
    import fitz  # PyMuPDF
except ImportError:
    fitz = None

try:
    from docx import Document
    from docx.shared import Pt
except ImportError:
    Document = None

BASE_DIR = Path(__file__).resolve().parent
MODELO_DOCX = BASE_DIR / "modelo_base.docx"
MOTORISTAS_CSV = BASE_DIR / "data" / "motoristas.csv"
VEICULOS_CSV = BASE_DIR / "data" / "veiculos.csv"
SAIDA_DIR = BASE_DIR / "saida"
SAIDA_DIR.mkdir(exist_ok=True)

MESES = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
]


def normalizar_espacos(texto: str) -> str:
    texto = texto.replace("\xa0", " ")
    texto = re.sub(r"[ \t]+", " ", texto)
    texto = re.sub(r"\n{3,}", "\n\n", texto)
    return texto.strip()


def limpar_nome_arquivo(texto: str) -> str:
    texto = re.sub(r"[^A-Za-z0-9À-ÿ _.-]+", "", texto).strip()
    texto = re.sub(r"\s+", " ", texto)
    return texto[:120] or "notificacao"


def normalizar_placa(texto: str) -> str:
    """Remove hífen/espaços e deixa a placa em maiúsculas para busca no cadastro."""
    return re.sub(r"[^A-Za-z0-9]", "", str(texto or "")).upper()


def parse_decimal(valor: str) -> Decimal:
    if valor is None:
        return Decimal("0.00")
    if isinstance(valor, Decimal):
        return valor.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    valor = str(valor).strip()
    valor = valor.replace("R$", "").replace(" ", "")

    # Aceita tanto formato brasileiro (130,16 ou 1.234,56) quanto ponto decimal (130.16).
    if "," in valor:
        valor = valor.replace(".", "").replace(",", ".")

    try:
        return Decimal(valor).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        return Decimal("0.00")


def formatar_moeda(valor) -> str:
    valor = parse_decimal(valor)
    s = f"{valor:,.2f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"]
DEZ_A_DEZENOVE = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"]
DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"]


def inteiro_extenso(n: int) -> str:
    n = int(n)
    if n < 10:
        return UNIDADES[n]
    if n < 20:
        return DEZ_A_DEZENOVE[n - 10]
    if n < 100:
        dezena, unidade = divmod(n, 10)
        return DEZENAS[dezena] if unidade == 0 else f"{DEZENAS[dezena]} e {UNIDADES[unidade]}"
    if n == 100:
        return "cem"
    if n < 1000:
        centena, resto = divmod(n, 100)
        return CENTENAS[centena] if resto == 0 else f"{CENTENAS[centena]} e {inteiro_extenso(resto)}"
    if n < 1_000_000:
        milhares, resto = divmod(n, 1000)
        prefixo = "mil" if milhares == 1 else f"{inteiro_extenso(milhares)} mil"
        if resto == 0:
            return prefixo
        conector = " e " if resto < 100 or resto % 100 == 0 else " "
        return f"{prefixo}{conector}{inteiro_extenso(resto)}"
    milhoes, resto = divmod(n, 1_000_000)
    prefixo = "um milhão" if milhoes == 1 else f"{inteiro_extenso(milhoes)} milhões"
    if resto == 0:
        return prefixo
    conector = " e " if resto < 100 or resto % 100 == 0 else " "
    return f"{prefixo}{conector}{inteiro_extenso(resto)}"


def moeda_extenso(valor) -> str:
    valor = parse_decimal(valor)
    reais = int(valor)
    centavos = int((valor - Decimal(reais)) * 100)

    partes = []
    if reais > 0:
        partes.append(f"{inteiro_extenso(reais)} {'real' if reais == 1 else 'reais'}")
    if centavos > 0:
        partes.append(f"{inteiro_extenso(centavos)} {'centavo' if centavos == 1 else 'centavos'}")
    if not partes:
        partes.append("zero real")
    return " e ".join(partes).upper()


def data_curta_hoje() -> str:
    hoje = datetime.now()
    return f"Santa Rosa do Sul/SC, {hoje.strftime('%d/%m/%Y')}"


def data_extenso_hoje() -> str:
    hoje = datetime.now()
    mes = MESES[hoje.month - 1]
    return f"Santa Rosa do Sul/SC, {hoje.day:02d} de {mes} de {hoje.year}"


def extrair_texto_pdf(caminho_pdf: str) -> str:
    if fitz is None:
        raise RuntimeError("PyMuPDF não está instalado. Rode: pip install -r requirements.txt")
    texto = []
    with fitz.open(caminho_pdf) as pdf:
        for pagina in pdf:
            texto.append(pagina.get_text("text"))
    return normalizar_espacos("\n".join(texto))


def primeira_ocorrencia(texto: str, padroes) -> str:
    for padrao in padroes:
        m = re.search(padrao, texto, flags=re.IGNORECASE | re.MULTILINE | re.DOTALL)
        if m:
            for g in m.groups():
                if g:
                    return normalizar_espacos(str(g)).strip(" :-\n\t")
    return ""


def linhas_limpa(texto: str):
    return [normalizar_espacos(l) for l in texto.splitlines() if normalizar_espacos(l)]


def chave_busca(texto: str) -> str:
    """Normaliza texto para comparar rótulos de PDF com/sem acentos."""
    texto = unicodedata.normalize("NFD", str(texto or ""))
    texto = "".join(ch for ch in texto if unicodedata.category(ch) != "Mn")
    texto = texto.upper()
    texto = re.sub(r"\s+", " ", texto)
    return texto.strip(" :-\t\n")


def limpar_valor_extraido(valor: str) -> str:
    valor = normalizar_espacos(str(valor or "")).strip(" :-\t\n")
    if chave_busca(valor) in {"NAO DISPONIVEL", "NAO SE APLICA", ""}:
        return ""
    return valor


def valor_apos_label_exato(linhas: list[str], labels, deslocamento: int = 1) -> str:
    """Busca a próxima linha após um rótulo exato do layout SENATRAN/gov.br."""
    labels_norm = {chave_busca(label) for label in labels}
    for i, linha in enumerate(linhas):
        if chave_busca(linha) in labels_norm:
            j = i + deslocamento
            while j < len(linhas):
                valor = limpar_valor_extraido(linhas[j])
                if valor:
                    return valor
                j += 1
    return ""


def coletar_multilinha_apos_label(linhas: list[str], label: str, stop_labels: list[str]) -> str:
    """Coleta descrição que ocupa mais de uma linha, parando no próximo rótulo conhecido."""
    label_norm = chave_busca(label)
    stops = {chave_busca(s) for s in stop_labels}
    coletando = False
    partes = []
    for linha in linhas:
        k = chave_busca(linha)
        if not coletando:
            if k == label_norm:
                coletando = True
            continue
        if k in stops:
            break
        valor = limpar_valor_extraido(linha)
        if valor:
            partes.append(valor)
    return normalizar_espacos(" ".join(partes))


def extrair_campos_senatran(texto: str) -> dict:
    """Extrai campos do modelo gov.br/SENATRAN de Notificação de Autuação.

    Esse parser é mais rígido do que os regex genéricos para evitar confundir
    código do órgão autuador com número do AIT, data da notificação com data da
    infração, ou ano das datas com ano do veículo.
    """
    linhas = linhas_limpa(texto)
    campos = {}

    campos["auto_infracao"] = valor_apos_label_exato(linhas, [
        "IDENTIFICAÇÃO DO AUTO DE INFRAÇÃO (Número do AIT)",
        "IDENTIFICACAO DO AUTO DE INFRACAO (Numero do AIT)",
        "IDENTIFICAÇÃO DO AUTO DE INFRAÇÃO",
        "NÚMERO DO AIT",
        "NUMERO DO AIT",
    ])
    campos["placa"] = valor_apos_label_exato(linhas, ["PLACA"])

    marca_modelo = valor_apos_label_exato(linhas, [
        "MARCA/MODELO/VERSÃO",
        "MARCA/MODELO/VERSAO",
        "MARCA/MODELO",
    ])
    if marca_modelo:
        campos["marca"] = marca_modelo.split("/")[0].strip()
        campos["modelo"] = marca_modelo.strip()

    data = valor_apos_label_exato(linhas, ["DATA"])
    hora = valor_apos_label_exato(linhas, ["HORA"])
    if data and hora:
        campos["data_infracao"] = f"{data} {hora.replace(':', 'H').upper()}"
    elif data:
        campos["data_infracao"] = data

    campos["cod_infracao"] = valor_apos_label_exato(linhas, [
        "CÓDIGO DA INFRAÇÃO",
        "CODIGO DA INFRACAO",
    ])
    campos["valor_multa"] = valor_apos_label_exato(linhas, ["VALOR DA MULTA"])

    descricao = coletar_multilinha_apos_label(linhas, "DESCRIÇÃO DA INFRAÇÃO", [
        "MEDIÇÃO REALIZADA",
        "MEDICAO REALIZADA",
        "VALOR CONSIDERADO",
        "LIMITE REGULAMENTADO",
        "NÚMERO RENAINF",
        "NUMERO RENAINF",
    ])
    campos["tipo_infracao"] = descricao

    local = valor_apos_label_exato(linhas, ["LOCAL DA INFRAÇÃO", "LOCAL DA INFRACAO"])
    municipio = valor_apos_label_exato(linhas, ["NOME DO MUNICÍPIO", "NOME DO MUNICIPIO"])
    uf = valor_apos_label_exato(linhas, ["UF"])
    if local:
        partes_local = [local]
        if municipio and chave_busca(municipio) not in chave_busca(local):
            partes_local.append(municipio)
        if uf and not chave_busca(local).endswith(chave_busca(uf)):
            partes_local[-1] = f"{partes_local[-1]} - {uf}" if partes_local else uf
        campos["local_infracao"] = ", ".join(partes_local)

    # O modelo SENATRAN normalmente não traz o ano do veículo. Deixamos em branco
    # para evitar preencher 2026 por engano a partir das datas do auto.
    campos["ano"] = ""

    return {k: limpar_valor_extraido(v).upper() if k not in {"valor_multa", "data_infracao", "ano"} else limpar_valor_extraido(v)
            for k, v in campos.items() if limpar_valor_extraido(v)}


def valor_apos_label(texto: str, labels) -> str:
    linhas = linhas_limpa(texto)
    labels_norm = [l.upper() for l in labels]
    for i, linha in enumerate(linhas):
        up = linha.upper()
        for label in labels_norm:
            if label in up:
                # Tenta pegar valor na mesma linha, depois na próxima.
                idx = up.find(label) + len(label)
                val = linha[idx:].strip(" :.-")
                if val and len(val) > 1:
                    return val
                if i + 1 < len(linhas):
                    return linhas[i + 1].strip(" :.-")
    return ""


def extrair_campos_auto(texto: str) -> dict:
    """Extrai campos comuns de autos de infração. O resultado deve sempre ser conferido na tela."""
    texto = normalizar_espacos(texto)
    campos = extrair_campos_senatran(texto)

    if not campos.get("auto_infracao"):
        campos["auto_infracao"] = primeira_ocorrencia(texto, [
            r"(?:AUTO\s*(?:DE\s*)?INFRA[CÇ][AÃ]O|N[º°O]?\s*(?:DO\s*)?AUTO|AIT|N[º°O]?\s*(?:DO\s*)?AIT)\D{0,30}([A-Z0-9]{6,25})",
            r"\b([A-Z]{1,3}\d{6,12})\b",
        ])

    if not campos.get("placa"):
        placa = primeira_ocorrencia(texto, [
            r"(?:PLACA|VE[IÍ]CULO\s*/\s*PLACA)\D{0,20}([A-Z]{3}\d[A-Z0-9]\d{2})",
            r"\b([A-Z]{3}\d[A-Z0-9]\d{2})\b",
        ])
        campos["placa"] = normalizar_placa(placa)

    # Data/hora
    data = primeira_ocorrencia(texto, [
        r"(?:DATA\s*(?:DA\s*)?INFRA[CÇ][AÃ]O|DATA\s*/\s*HORA|DATA)\D{0,30}(\d{2}/\d{2}/\d{4})\D{0,10}(\d{1,2}[:Hh]\d{2})",
        r"(\d{2}/\d{2}/\d{4})\D{0,10}(\d{1,2}[:Hh]\d{2})",
    ])
    # A função primeira_ocorrencia retorna só o primeiro grupo; por isso tratamos data e hora direto.
    m = re.search(r"(?:DATA\s*(?:DA\s*)?INFRA[CÇ][AÃ]O|DATA\s*/\s*HORA|DATA)?\D{0,30}(\d{2}/\d{2}/\d{4})\D{0,10}(\d{1,2}[:Hh]\d{2})", texto, flags=re.IGNORECASE)
    if not campos.get("data_infracao") and m:
        hora = m.group(2).replace(":", "H").replace("h", "H")
        campos["data_infracao"] = f"{m.group(1)} {hora.upper()}"
    elif not campos.get("data_infracao"):
        campos["data_infracao"] = data

    # Valor da multa
    valor = primeira_ocorrencia(texto, [
        r"(?:VALOR\s*(?:DA\s*)?(?:MULTA|INFRA[CÇ][AÃ]O)?|VALOR\s*A\s*PAGAR)\D{0,40}R?\$?\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2}|[0-9]+,[0-9]{2})",
        r"R\$\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2}|[0-9]+,[0-9]{2})",
    ])
    if not campos.get("valor_multa"):
        campos["valor_multa"] = formatar_moeda(valor) if valor else ""

    if not campos.get("cod_infracao"):
        campos["cod_infracao"] = primeira_ocorrencia(texto, [
            r"(?:C[ÓO]D(?:IGO)?\s*(?:DA\s*)?INFRA[CÇ][AÃ]O|COD\.?\s*INFRA[CÇ][AÃ]O|ENQUADRAMENTO)\D{0,25}(\d{3,5}-?\d?)",
            r"\b(\d{4}-?\d)\b",
        ])

    # Tipo/descrição da infração
    if not campos.get("tipo_infracao"):
        tipo = valor_apos_label(texto, [
            "DESCRIÇÃO DA INFRAÇÃO",
            "DESCRICAO DA INFRACAO",
            "TIPO DE INFRAÇÃO",
            "TIPO DE INFRACAO",
            "INFRAÇÃO",
            "INFRACAO",
        ])
        # Remove código grudado ao fim, quando existir.
        tipo = re.sub(r"\s*/?\s*C[ÓO]D\.?\s*INFRA[CÇ][AÃ]O\s*\d+.*$", "", tipo, flags=re.IGNORECASE)
        campos["tipo_infracao"] = tipo.upper()

    if not campos.get("local_infracao"):
        local = valor_apos_label(texto, [
            "LOCAL DA INFRAÇÃO",
            "LOCAL DA INFRACAO",
            "LOCAL INFRAÇÃO",
            "LOCAL INFRACAO",
            "LOCAL",
        ])
        if not local:
            local = primeira_ocorrencia(texto, [
                r"\b((?:BR|SC|RS|PR|RO|RODOVIA|AVENIDA|RUA)\s*[-0-9A-Z,./ ]{5,80})"
            ])
        campos["local_infracao"] = local.upper()

    if not campos.get("modelo"):
        marca_modelo = valor_apos_label(texto, ["MARCA/MODELO", "MARCA E MODELO", "MARCA MODELO"])
        marca = valor_apos_label(texto, ["MARCA"])
        modelo = valor_apos_label(texto, ["MODELO"])
        if marca_modelo and not modelo:
            modelo = marca_modelo
        campos["marca"] = marca.upper()
        campos["modelo"] = modelo.upper()

    if not campos.get("ano"):
        # Não busca qualquer ano solto, pois datas do auto costumam gerar falso positivo.
        ano = primeira_ocorrencia(texto, [
            r"(?:ANO\s*(?:FABRICA[CÇ][AÃ]O|MODELO)?|ANO\s*DO\s*VE[IÍ]CULO|EXERC[IÍ]CIO)\D{0,20}(20\d{2}|19\d{2})",
        ])
        campos["ano"] = ano

    return campos


def carregar_motoristas() -> list[dict]:
    if not MOTORISTAS_CSV.exists():
        return []
    with MOTORISTAS_CSV.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def carregar_veiculos() -> list[dict]:
    if not VEICULOS_CSV.exists():
        return []
    with VEICULOS_CSV.open("r", encoding="utf-8-sig", newline="") as f:
        veiculos = []
        for linha in csv.DictReader(f):
            linha["placa"] = normalizar_placa(linha.get("placa", ""))
            linha["marca"] = str(linha.get("marca", "")).strip().upper()
            linha["modelo"] = str(linha.get("modelo", "")).strip().upper()
            linha["ano"] = str(linha.get("ano", "")).strip()
            if linha["placa"]:
                veiculos.append(linha)
        return veiculos


def descricao_veiculo(veiculo: dict) -> str:
    placa = veiculo.get("placa", "")
    marca = veiculo.get("marca", "")
    modelo = veiculo.get("modelo", "")
    ano = veiculo.get("ano", "")
    tipo = veiculo.get("tipo", "")
    partes = [placa]
    detalhe = " - ".join(p for p in [marca, modelo, ano] if p)
    if detalhe:
        partes.append(detalhe)
    if tipo:
        partes.append(tipo)
    return " | ".join(partes)


def set_cell_text(table, row, col, text):
    cell = table.rows[row].cells[col]
    cell.text = str(text or "")
    for p in cell.paragraphs:
        for run in p.runs:
            run.font.size = Pt(10)


def limpar_paragrafo(paragraph):
    for run in paragraph.runs:
        run.text = ""


def gerar_docx(dados: dict) -> Path:
    if Document is None:
        raise RuntimeError("python-docx não está instalado. Rode: pip install -r requirements.txt")
    if not MODELO_DOCX.exists():
        raise FileNotFoundError(f"Modelo não encontrado: {MODELO_DOCX}")

    doc = Document(str(MODELO_DOCX))
    tabela = doc.tables[0]

    valor_multa = parse_decimal(dados.get("valor_multa", "0"))
    valor_desconto = parse_decimal(dados.get("valor_desconto", "0"))

    tipo_cod = dados.get("tipo_infracao", "").upper().strip()
    cod = dados.get("cod_infracao", "").strip()
    if cod:
        tipo_cod = f"{tipo_cod} / COD INFRAÇÃO {cod}" if tipo_cod else f"COD INFRAÇÃO {cod}"

    # 1 - Identificação do funcionário
    set_cell_text(tabela, 1, 3, dados.get("funcionario", "").upper())
    set_cell_text(tabela, 2, 2, dados.get("cpf", ""))
    set_cell_text(tabela, 3, 3, dados.get("admissao", ""))
    set_cell_text(tabela, 4, 2, dados.get("cargo", "").upper())
    set_cell_text(tabela, 5, 3, dados.get("ctps", ""))

    # 2 - Descrição do desconto
    set_cell_text(tabela, 7, 6, dados.get("multa_transito", "SIM"))
    set_cell_text(tabela, 8, 6, dados.get("auto_infracao", "").upper())
    set_cell_text(tabela, 9, 5, tipo_cod)
    set_cell_text(tabela, 10, 2, dados.get("data_infracao", ""))
    set_cell_text(tabela, 11, 2, f"R$ {formatar_moeda(valor_multa)} ({moeda_extenso(valor_multa)})")
    set_cell_text(tabela, 12, 4, dados.get("placa", "").upper())
    set_cell_text(tabela, 13, 4, dados.get("marca", "").upper())
    set_cell_text(tabela, 14, 4, dados.get("modelo", "").upper())
    set_cell_text(tabela, 15, 4, dados.get("ano", ""))
    set_cell_text(tabela, 16, 6, dados.get("local_infracao", "").upper())
    set_cell_text(
        tabela,
        17,
        1,
        f"\n{dados.get('cidade_data_curta', data_curta_hoje())}\n\n\n\n______________________________\nEliza de Matos Pereira\nAdministradora",
    )

    # 3 - Notificação
    mes_ref = dados.get("mes_referencia", "").strip()
    texto_notificacao = (
        "Fica NOTIFICADO, para os devidos fins, o funcionário acima identificado (CAMPO 1), "
        f"que será descontado em sua folha de pagamento ref ao mês de {mes_ref}, "
        f"o valor equivalente a R$ {formatar_moeda(valor_desconto)} ({moeda_extenso(valor_desconto).lower()}),"
    )
    doc.paragraphs[6].text = texto_notificacao
    doc.paragraphs[12].text = dados.get("cidade_data_extenso", data_extenso_hoje())
    # Assinatura do funcionário: nome em uma linha e CPF abaixo, mantendo negrito/itálico.
    p_assinatura_funcionario = doc.paragraphs[17]
    p_assinatura_funcionario.paragraph_format.right_indent = None
    p_assinatura_funcionario.paragraph_format.left_indent = None
    p_assinatura_funcionario.paragraph_format.space_before = Pt(0)
    p_assinatura_funcionario.paragraph_format.space_after = Pt(0)
    p_assinatura_funcionario.paragraph_format.line_spacing = 1
    limpar_paragrafo(p_assinatura_funcionario)

    nome_assinatura = dados.get("funcionario", "").title()
    cpf_assinatura = str(dados.get("cpf", "")).replace("-", "‑")  # hífen não quebrável

    run_nome = p_assinatura_funcionario.add_run(nome_assinatura)
    run_nome.bold = True
    run_nome.italic = True
    run_nome.font.size = Pt(10)

    run_quebra = p_assinatura_funcionario.add_run()
    run_quebra.add_break()

    run_cpf = p_assinatura_funcionario.add_run(f"CPF: {cpf_assinatura}")
    run_cpf.bold = True
    run_cpf.italic = True
    run_cpf.font.size = Pt(10)

    funcionario = limpar_nome_arquivo(dados.get("funcionario", "funcionario"))
    auto = limpar_nome_arquivo(dados.get("auto_infracao", "auto"))
    nome_saida = f"Notificacao - {funcionario} - {auto}.docx"
    caminho_saida = SAIDA_DIR / nome_saida
    doc.save(str(caminho_saida))
    return caminho_saida



class Aplicacao(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Gerador de Notificação - Auto de Infração")
        self.geometry("1120x780")
        self.minsize(980, 680)

        self.cores = {
            "fundo": "#f4f6fb",
            "card": "#ffffff",
            "card_borda": "#dfe3eb",
            "primaria": "#4b1d70",
            "primaria_hover": "#5f2a8a",
            "texto": "#1f2937",
            "texto_suave": "#6b7280",
            "linha": "#e5e7eb",
            "sucesso": "#0f766e",
            "alerta": "#92400e",
        }

        self.configure(bg=self.cores["fundo"])
        self.motoristas = carregar_motoristas()
        self.veiculos = carregar_veiculos()
        self.veiculos_por_placa = {v.get("placa", ""): v for v in self.veiculos}
        self.vars = {}
        self.caminho_pdf_var = tk.StringVar(value="Nenhum PDF selecionado")
        self._configurar_estilo()
        self._criar_interface()

    def _configurar_estilo(self):
        self.style = ttk.Style(self)
        try:
            self.style.theme_use("clam")
        except tk.TclError:
            pass

        self.style.configure("Root.TFrame", background=self.cores["fundo"])
        self.style.configure("Card.TFrame", background=self.cores["card"], relief="flat")
        self.style.configure("Section.TFrame", background=self.cores["card"])
        self.style.configure("Header.TFrame", background=self.cores["primaria"])
        self.style.configure("Footer.TFrame", background=self.cores["fundo"])

        self.style.configure(
            "Title.TLabel",
            background=self.cores["primaria"],
            foreground="white",
            font=("Segoe UI", 17, "bold"),
        )
        self.style.configure(
            "Subtitle.TLabel",
            background=self.cores["primaria"],
            foreground="#e9d5ff",
            font=("Segoe UI", 9),
        )
        self.style.configure(
            "SectionTitle.TLabel",
            background=self.cores["card"],
            foreground=self.cores["primaria"],
            font=("Segoe UI", 11, "bold"),
        )
        self.style.configure(
            "Small.TLabel",
            background=self.cores["card"],
            foreground=self.cores["texto_suave"],
            font=("Segoe UI", 8),
        )
        self.style.configure(
            "TLabel",
            background=self.cores["card"],
            foreground=self.cores["texto"],
            font=("Segoe UI", 9),
        )
        self.style.configure(
            "Status.TLabel",
            background=self.cores["fundo"],
            foreground=self.cores["texto_suave"],
            font=("Segoe UI", 9),
        )
        self.style.configure(
            "TEntry",
            fieldbackground="white",
            bordercolor=self.cores["card_borda"],
            lightcolor=self.cores["card_borda"],
            darkcolor=self.cores["card_borda"],
            padding=5,
            font=("Segoe UI", 9),
        )
        self.style.configure(
            "TCombobox",
            fieldbackground="white",
            bordercolor=self.cores["card_borda"],
            lightcolor=self.cores["card_borda"],
            darkcolor=self.cores["card_borda"],
            padding=4,
            font=("Segoe UI", 9),
        )
        self.style.configure(
            "Primary.TButton",
            font=("Segoe UI", 10, "bold"),
            foreground="white",
            background=self.cores["primaria"],
            bordercolor=self.cores["primaria"],
            padding=(14, 8),
        )
        self.style.map(
            "Primary.TButton",
            background=[("active", self.cores["primaria_hover"]), ("pressed", self.cores["primaria_hover"])],
            foreground=[("disabled", "#d1d5db"), ("active", "white")],
        )
        self.style.configure(
            "Secondary.TButton",
            font=("Segoe UI", 9),
            foreground=self.cores["texto"],
            background="#eef2f7",
            bordercolor="#d8dde7",
            padding=(12, 7),
        )
        self.style.map(
            "Secondary.TButton",
            background=[("active", "#e2e8f0"), ("pressed", "#dbe2ea")],
        )

    def _criar_interface(self):
        container = ttk.Frame(self, style="Root.TFrame", padding=14)
        container.pack(fill="both", expand=True)

        self._criar_cabecalho(container)
        self._criar_barra_acoes(container)

        corpo = ttk.Frame(container, style="Root.TFrame")
        corpo.pack(fill="both", expand=True, pady=(12, 0))
        corpo.columnconfigure(0, weight=3)
        corpo.columnconfigure(1, weight=2)
        corpo.rowconfigure(0, weight=1)

        form_card = self._card(corpo)
        form_card.grid(row=0, column=0, sticky="nsew", padx=(0, 10))

        texto_card = self._card(corpo)
        texto_card.grid(row=0, column=1, sticky="nsew", padx=(10, 0))

        self._criar_area_formulario(form_card)
        self._criar_area_texto(texto_card)
        self._criar_rodape(container)

    def _criar_cabecalho(self, parent):
        header = ttk.Frame(parent, style="Header.TFrame", padding=(18, 14))
        header.pack(fill="x")

        ttk.Label(
            header,
            text="Gerador de Notificação de Desconto",
            style="Title.TLabel",
        ).pack(anchor="w")
        ttk.Label(
            header,
            text="Leitura de auto de infração, preenchimento automático e geração do DOCX",
            style="Subtitle.TLabel",
        ).pack(anchor="w", pady=(2, 0))

    def _criar_barra_acoes(self, parent):
        barra = self._card(parent, padding=(14, 12))
        barra.pack(fill="x", pady=(12, 0))
        barra.columnconfigure(1, weight=1)

        ttk.Button(
            barra,
            text="Selecionar PDF do Auto",
            style="Primary.TButton",
            command=self.selecionar_pdf,
        ).grid(row=0, column=0, sticky="w")

        arquivo_box = ttk.Frame(barra, style="Card.TFrame")
        arquivo_box.grid(row=0, column=1, sticky="ew", padx=12)
        ttk.Label(arquivo_box, text="Arquivo atual", style="Small.TLabel").pack(anchor="w")
        ttk.Label(arquivo_box, textvariable=self.caminho_pdf_var).pack(anchor="w")

        ttk.Button(
            barra,
            text="Limpar campos",
            style="Secondary.TButton",
            command=self.limpar_campos,
        ).grid(row=0, column=2, sticky="e", padx=(0, 8))

        ttk.Button(
            barra,
            text="Gerar Notificação DOCX",
            style="Primary.TButton",
            command=self.gerar,
        ).grid(row=0, column=3, sticky="e")

    def _criar_area_formulario(self, parent):
        parent.rowconfigure(1, weight=1)
        parent.columnconfigure(0, weight=1)

        topo = ttk.Frame(parent, style="Card.TFrame", padding=(14, 12, 14, 6))
        topo.grid(row=0, column=0, sticky="ew")
        ttk.Label(topo, text="Campos da notificação", style="SectionTitle.TLabel").pack(anchor="w")
        ttk.Label(
            topo,
            text="Confira os dados extraídos antes de gerar o documento.",
            style="Small.TLabel",
        ).pack(anchor="w", pady=(2, 0))

        canvas = tk.Canvas(parent, bg=self.cores["card"], highlightthickness=0)
        self.form_canvas = canvas
        scrollbar = ttk.Scrollbar(parent, orient="vertical", command=canvas.yview)
        self.form_scroll = ttk.Frame(canvas, style="Card.TFrame", padding=(14, 4, 14, 14))

        janela = canvas.create_window((0, 0), window=self.form_scroll, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.grid(row=1, column=0, sticky="nsew")
        scrollbar.grid(row=1, column=1, sticky="ns")

        def ajustar_scroll(_event=None):
            canvas.configure(scrollregion=canvas.bbox("all"))

        def ajustar_largura(event):
            canvas.itemconfigure(janela, width=event.width)

        self.form_scroll.bind("<Configure>", ajustar_scroll)
        canvas.bind("<Configure>", ajustar_largura)
        canvas.bind_all("<MouseWheel>", self._rolar_formulario)

        self._secao_pdf(self.form_scroll)
        self._secao_motorista(self.form_scroll)
        self._secao_auto(self.form_scroll)
        self._secao_geracao(self.form_scroll)

    def _rolar_formulario(self, event):
        widget = self.focus_get()
        if isinstance(widget, tk.Text):
            return
        try:
            self.form_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        except Exception:
            pass

    def _criar_area_texto(self, parent):
        parent.rowconfigure(1, weight=1)
        parent.columnconfigure(0, weight=1)

        topo = ttk.Frame(parent, style="Card.TFrame", padding=(14, 12, 14, 6))
        topo.grid(row=0, column=0, sticky="ew")
        ttk.Label(topo, text="Texto extraído do PDF", style="SectionTitle.TLabel").pack(anchor="w")
        ttk.Label(
            topo,
            text="Área de conferência do conteúdo lido no auto de infração.",
            style="Small.TLabel",
        ).pack(anchor="w", pady=(2, 0))

        texto_frame = ttk.Frame(parent, style="Card.TFrame", padding=(14, 6, 14, 14))
        texto_frame.grid(row=1, column=0, sticky="nsew")
        texto_frame.rowconfigure(0, weight=1)
        texto_frame.columnconfigure(0, weight=1)

        self.texto_extraido = tk.Text(
            texto_frame,
            wrap="word",
            height=20,
            bg="#fbfdff",
            fg=self.cores["texto"],
            insertbackground=self.cores["primaria"],
            relief="solid",
            bd=1,
            padx=10,
            pady=10,
            font=("Consolas", 9),
        )
        texto_scroll = ttk.Scrollbar(texto_frame, orient="vertical", command=self.texto_extraido.yview)
        self.texto_extraido.configure(yscrollcommand=texto_scroll.set)
        self.texto_extraido.grid(row=0, column=0, sticky="nsew")
        texto_scroll.grid(row=0, column=1, sticky="ns")

    def _criar_rodape(self, parent):
        footer = ttk.Frame(parent, style="Footer.TFrame")
        footer.pack(fill="x", pady=(10, 0))
        self.status = tk.StringVar(value="Selecione um PDF para começar.")
        ttk.Label(footer, textvariable=self.status, style="Status.TLabel").pack(anchor="w")

    def _card(self, parent, padding=0):
        externo = tk.Frame(
            parent,
            bg=self.cores["card"],
            highlightthickness=1,
            highlightbackground=self.cores["card_borda"],
            highlightcolor=self.cores["card_borda"],
            bd=0,
        )
        if padding:
            interno = ttk.Frame(externo, style="Card.TFrame", padding=padding)
            interno.pack(fill="both", expand=True)
            return interno
        return externo

    def _separador(self, parent):
        sep = tk.Frame(parent, bg=self.cores["linha"], height=1)
        sep.pack(fill="x", pady=(10, 10))

    def _titulo_secao(self, parent, numero, titulo, descricao=None):
        cab = ttk.Frame(parent, style="Card.TFrame")
        cab.pack(fill="x", pady=(8, 2))
        ttk.Label(cab, text=f"{numero} - {titulo}", style="SectionTitle.TLabel").pack(anchor="w")
        if descricao:
            ttk.Label(cab, text=descricao, style="Small.TLabel").pack(anchor="w", pady=(1, 0))

    def _entry(self, parent, label, key, row, col=0, width=34, colspan=1):
        ttk.Label(parent, text=label).grid(row=row, column=col, sticky="w", padx=(0, 6), pady=5)
        var = tk.StringVar()
        ent = ttk.Entry(parent, textvariable=var, width=width)
        ent.grid(row=row, column=col + 1, columnspan=colspan, sticky="ew", pady=5, padx=(0, 10))
        self.vars[key] = var
        return ent


    def _secao_pdf(self, parent):
        self._titulo_secao(parent, "1", "Arquivo do Auto de Infração", "Anexe o PDF para o sistema ler os dados automaticamente.")
        box = ttk.Frame(parent, style="Section.TFrame")
        box.pack(fill="x")
        box.columnconfigure(1, weight=1)

        ttk.Label(box, text="PDF selecionado:").grid(row=0, column=0, sticky="w", padx=(0, 6), pady=5)
        ent_pdf = ttk.Entry(box, textvariable=self.caminho_pdf_var, state="readonly")
        ent_pdf.grid(row=0, column=1, sticky="ew", pady=5, padx=(0, 10))

        ttk.Button(
            box,
            text="Anexar / Selecionar PDF",
            style="Primary.TButton",
            command=self.selecionar_pdf,
        ).grid(row=0, column=2, sticky="ew", pady=5)

        ttk.Label(
            box,
            text="Após selecionar o PDF, confira os campos preenchidos abaixo antes de gerar o documento.",
            style="Small.TLabel",
        ).grid(row=1, column=0, columnspan=3, sticky="w", pady=(0, 4))
        self._separador(parent)

    def _secao_motorista(self, parent):
        self._titulo_secao(parent, "2", "Funcionário / Motorista", "Selecione um cadastro ou preencha manualmente.")
        box = ttk.Frame(parent, style="Section.TFrame")
        box.pack(fill="x")
        box.columnconfigure(1, weight=1)
        box.columnconfigure(3, weight=1)

        ttk.Label(box, text="Selecionar cadastro:").grid(row=0, column=0, sticky="w", padx=(0, 6), pady=5)
        self.combo_motorista = ttk.Combobox(
            box,
            values=[m.get("nome", "") for m in self.motoristas],
            state="readonly",
            width=34,
        )
        self.combo_motorista.grid(row=0, column=1, columnspan=3, sticky="ew", pady=5, padx=(0, 10))
        self.combo_motorista.bind("<<ComboboxSelected>>", self.preencher_motorista)

        self._entry(box, "Funcionário:", "funcionario", 1, 0, colspan=3)
        self._entry(box, "CPF:", "cpf", 2, 0)
        self._entry(box, "Admissão:", "admissao", 2, 2)
        self._entry(box, "Cargo:", "cargo", 3, 0)
        self._entry(box, "CTPS:", "ctps", 3, 2)
        self._separador(parent)

    def _secao_auto(self, parent):
        self._titulo_secao(parent, "3", "Auto de Infração", "Dados extraídos do PDF e corrigidos pelo cadastro de veículos quando houver placa.")
        box = ttk.Frame(parent, style="Section.TFrame")
        box.pack(fill="x")
        box.columnconfigure(1, weight=1)
        box.columnconfigure(3, weight=1)

        self._entry(box, "Auto de infração:", "auto_infracao", 0, 0)
        self._entry(box, "Código:", "cod_infracao", 0, 2)
        self._entry(box, "Tipo de infração:", "tipo_infracao", 1, 0, width=80, colspan=3)
        self._entry(box, "Data/hora:", "data_infracao", 2, 0)
        self._entry(box, "Valor multa:", "valor_multa", 2, 2)
        self._entry(box, "Placa:", "placa", 3, 0)
        self._entry(box, "Marca:", "marca", 3, 2)
        self._entry(box, "Modelo:", "modelo", 4, 0)
        self._entry(box, "Ano:", "ano", 4, 2)
        self._entry(box, "Local infração:", "local_infracao", 5, 0, width=80, colspan=3)

        ttk.Label(box, text="Selecionar veículo:").grid(row=6, column=0, sticky="w", padx=(0, 6), pady=5)
        self.combo_veiculo = ttk.Combobox(
            box,
            values=[descricao_veiculo(v) for v in self.veiculos],
            state="readonly",
            width=70,
        )
        self.combo_veiculo.grid(row=6, column=1, columnspan=2, sticky="ew", pady=5, padx=(0, 10))
        self.combo_veiculo.bind("<<ComboboxSelected>>", self.preencher_veiculo_selecionado)
        ttk.Button(
            box,
            text="Buscar pela placa",
            style="Secondary.TButton",
            command=self.buscar_veiculo_por_placa,
        ).grid(row=6, column=3, sticky="ew", pady=5)
        self._separador(parent)

    def _secao_geracao(self, parent):
        self._titulo_secao(parent, "4", "Geração da Notificação", "Revise o valor de desconto e as datas antes de gerar.")
        box = ttk.Frame(parent, style="Section.TFrame")
        box.pack(fill="x")
        box.columnconfigure(1, weight=1)
        box.columnconfigure(3, weight=1)

        self._entry(box, "Mês referência:", "mes_referencia", 0, 0)
        self._entry(box, "Valor desconto:", "valor_desconto", 0, 2)
        self._entry(box, "Data curta:", "cidade_data_curta", 1, 0)
        self._entry(box, "Data extenso:", "cidade_data_extenso", 1, 2)

        self.vars["cidade_data_curta"].set(data_curta_hoje())
        self.vars["cidade_data_extenso"].set(data_extenso_hoje())

        botoes = ttk.Frame(parent, style="Card.TFrame")
        botoes.pack(fill="x", pady=(8, 0))
        ttk.Button(
            botoes,
            text="Calcular 60% da multa",
            style="Secondary.TButton",
            command=self.calcular_desconto,
        ).pack(side="left")
        ttk.Button(
            botoes,
            text="Gerar Notificação DOCX",
            style="Primary.TButton",
            command=self.gerar,
        ).pack(side="right")

    def selecionar_pdf(self):
        caminho = filedialog.askopenfilename(
            title="Selecione o PDF do auto de infração",
            filetypes=[("Arquivos PDF", "*.pdf")],
        )
        if not caminho:
            return
        try:
            texto = extrair_texto_pdf(caminho)
        except Exception as e:
            messagebox.showerror("Erro ao ler PDF", str(e))
            return

        self.caminho_pdf_var.set(Path(caminho).name)
        self.texto_extraido.delete("1.0", "end")
        self.texto_extraido.insert("1.0", texto)

        if len(texto) < 30:
            messagebox.showwarning(
                "Pouco texto encontrado",
                "O PDF parece ser escaneado ou imagem. Preencha os campos manualmente ou use OCR em uma versão futura.",
            )
            self.status.set("PDF carregado, mas pouco texto foi encontrado.")
            return

        campos = extrair_campos_auto(texto)
        for k, v in campos.items():
            if k in self.vars and v:
                self.vars[k].set(v)

        veiculo_encontrado = self.buscar_veiculo_por_placa(exibir_aviso=False)
        self.calcular_desconto()

        if veiculo_encontrado:
            self.status.set(
                f"PDF lido: {Path(caminho).name}. Veículo localizado pelo cadastro; "
                "marca/modelo/ano foram atualizados pela placa. Confira os campos antes de gerar."
            )
        else:
            self.status.set(f"PDF lido: {Path(caminho).name}. Confira os campos antes de gerar.")

    def preencher_motorista(self, event=None):
        idx = self.combo_motorista.current()
        if idx < 0 or idx >= len(self.motoristas):
            return
        m = self.motoristas[idx]
        for campo in ["funcionario", "cpf", "admissao", "cargo", "ctps"]:
            if campo in self.vars:
                self.vars[campo].set(m.get(campo if campo != "funcionario" else "nome", ""))

    def aplicar_dados_veiculo(self, veiculo: dict):
        """Preenche marca/modelo/ano usando o cadastro interno de veículos."""
        if not veiculo:
            return
        campos = {
            "placa": veiculo.get("placa", ""),
            "marca": veiculo.get("marca", ""),
            "modelo": veiculo.get("modelo", ""),
            "ano": veiculo.get("ano", ""),
        }
        for campo, valor in campos.items():
            if campo in self.vars and valor:
                self.vars[campo].set(valor)

    def preencher_veiculo_selecionado(self, event=None):
        idx = self.combo_veiculo.current()
        if idx < 0 or idx >= len(self.veiculos):
            return
        veiculo = self.veiculos[idx]
        self.aplicar_dados_veiculo(veiculo)
        self.status.set(
            f"Veículo selecionado: {veiculo.get('placa', '')} - "
            f"{veiculo.get('marca', '')} {veiculo.get('modelo', '')} {veiculo.get('ano', '')}"
        )

    def buscar_veiculo_por_placa(self, exibir_aviso=True):
        placa = normalizar_placa(self.vars.get("placa", tk.StringVar()).get())
        if not placa:
            if exibir_aviso:
                messagebox.showwarning("Placa não informada", "Preencha ou extraia a placa antes de buscar no cadastro de veículos.")
            return False

        veiculo = self.veiculos_por_placa.get(placa)
        if not veiculo:
            if exibir_aviso:
                messagebox.showinfo("Veículo não encontrado", f"A placa {placa} não foi encontrada em data/veiculos.csv.")
            return False

        self.aplicar_dados_veiculo(veiculo)

        # Atualiza a seleção visual do combobox, quando possível.
        try:
            idx = self.veiculos.index(veiculo)
            self.combo_veiculo.current(idx)
        except Exception:
            pass

        self.status.set(
            f"Veículo encontrado pelo cadastro: {placa} - "
            f"marca {veiculo.get('marca', '')}, modelo {veiculo.get('modelo', '')}, ano {veiculo.get('ano', '')}."
        )
        return True

    def calcular_desconto(self):
        valor = parse_decimal(self.vars.get("valor_multa", tk.StringVar(value="0")).get())
        desconto = (valor * Decimal("0.60")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if desconto > 0:
            self.vars["valor_desconto"].set(formatar_moeda(desconto))

    def limpar_campos(self):
        for key, var in self.vars.items():
            var.set("")
        self.vars["cidade_data_curta"].set(data_curta_hoje())
        self.vars["cidade_data_extenso"].set(data_extenso_hoje())
        self.caminho_pdf_var.set("Nenhum PDF selecionado")
        try:
            self.combo_motorista.set("")
            self.combo_veiculo.set("")
        except Exception:
            pass
        self.texto_extraido.delete("1.0", "end")
        self.status.set("Campos limpos.")

    def gerar(self):
        dados = {k: v.get().strip() for k, v in self.vars.items()}
        obrigatorios = ["funcionario", "cpf", "auto_infracao", "valor_multa", "valor_desconto"]
        faltando = [c for c in obrigatorios if not dados.get(c)]
        if faltando:
            messagebox.showwarning("Campos obrigatórios", "Preencha: " + ", ".join(faltando))
            return
        try:
            caminho = gerar_docx(dados)
        except Exception as e:
            messagebox.showerror("Erro ao gerar DOCX", str(e))
            return
        self.status.set(f"Arquivo gerado: {caminho}")
        messagebox.showinfo("Documento gerado", f"Arquivo criado com sucesso:\n{caminho}")


if __name__ == "__main__":
    app = Aplicacao()
    app.mainloop()
