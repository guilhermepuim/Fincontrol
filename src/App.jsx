import React, { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from "firebase/auth";
import { db, auth, googleProvider } from "./firebase";

/* ══ PRUMO BRANDBOOK — AZUL ══ */
var BL = "var(--brand)";
var BD = "var(--ink)";
var BG = "var(--surface-2)";
var TX = "var(--ink)";
var T2 = "var(--ink-2)";
var T3 = "var(--ink-2)";
var TM = "var(--ink-3)";
var BR = "var(--line)";
var OK = "var(--pos)";
var ER = "var(--neg)";
var WN = "var(--accent-2)";
var CARD = "var(--surface)";
var BGMAIN = "var(--bg)";

var DS = 14000;
var DP = { essenciais: 50, investimentos: 25, desejos: 25 };
var GR = [
  { id: "essenciais", label: "Essenciais", color: "var(--g-ess)" },
  { id: "investimentos", label: "Investimentos", color: "var(--g-inv)" },
  { id: "desejos", label: "Não Essenciais", color: "var(--g-des)" },
];
var DC = [
  // ESSENCIAIS
  { id: "moradia", name: "Moradia", icon: "🏠", group: "essenciais" },
  { id: "alimentacao", name: "Alimentação", icon: "🛒", group: "essenciais" },
  { id: "bernardo", name: "Filho", icon: "👶", group: "essenciais" },
  { id: "transporte", name: "Transporte", icon: "🚗", group: "essenciais" },
  { id: "saude", name: "Saúde", icon: "🏥", group: "essenciais" },
  { id: "educacao", name: "Educação", icon: "📚", group: "essenciais" },
  { id: "financiamento", name: "Financiamento / Dívida", icon: "💳", group: "essenciais" },
  { id: "impostos", name: "Impostos / Contador", icon: "📋", group: "essenciais" },
  { id: "pets", name: "Pets", icon: "🐾", group: "essenciais" },
  { id: "comerfora_suno", name: "Comer fora Suno", icon: "🍽️", group: "essenciais" },
  // INVESTIMENTOS
  { id: "investimentos_cat", name: "Investimentos", icon: "📈", group: "investimentos" },
  { id: "reservas", name: "Reservas e Metas", icon: "🎯", group: "investimentos" },
  // NÃO ESSENCIAIS
  { id: "compras", name: "Compras", icon: "🛍️", group: "desejos" },
  { id: "viagem", name: "Viagem", icon: "✈️", group: "desejos" },
  { id: "comerfora", name: "Comer fora / iFood", icon: "🍔", group: "desejos" },
  { id: "lazer", name: "Lazer", icon: "🎉", group: "desejos" },
  { id: "lazer_suno", name: "Lazer Suno", icon: "🏢", group: "desejos" },
  { id: "assinaturas", name: "Assinaturas", icon: "📺", group: "desejos" },
  { id: "beleza", name: "Beleza / Cuidado pessoal", icon: "💅", group: "desejos" },
  { id: "presentes", name: "Presentes", icon: "🎁", group: "desejos" },
  { id: "doacoes", name: "Doações / Caridade", icon: "❤️", group: "desejos" },
];
var PAYS = ["Cartão Nubank", "PIX", "Boleto", "Dinheiro", "Cartão Porto", "Cartão Itaú", "Cartão Inter"]; // mantido só pra fallback
var DEFAULT_PAYMENTS = [
  { id: "pix", name: "PIX", type: "pix" },
  { id: "boleto", name: "Boleto", type: "boleto" },
  { id: "dinheiro", name: "Dinheiro", type: "dinheiro" },
  { id: "debito", name: "Débito", type: "debito" },
  { id: "cartao_nubank", name: "Cartão Nubank", type: "credito", closing: 2 },
];
var PAYMENT_TYPES = [
  { id: "pix", label: "PIX" },
  { id: "boleto", label: "Boleto" },
  { id: "dinheiro", label: "Dinheiro" },
  { id: "debito", label: "Débito" },
  { id: "credito", label: "Cartão de crédito" },
];
function inferPaymentType(name) {
  var n = String(name || "").toLowerCase();
  if (n.indexOf("pix") >= 0) return "pix";
  if (n.indexOf("boleto") >= 0) return "boleto";
  if (n.indexOf("dinheiro") >= 0 || n.indexOf("espécie") >= 0) return "dinheiro";
  if (n.indexOf("débito") >= 0 || n.indexOf("debito") >= 0) return "debito";
  return "credito"; // default
}
var MS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
var MA = MS.map(function(m) { return m.slice(0, 3); });

/* ══ HELPERS ══ */

// Resolve o valor de uma conta fixa para um mês específico (YYYY-MM), levando em conta startDate + endDate + amountHistory + overrides
function resolveFixedValueForMonth(fx, yyyymm) {
  // startDate: se mês < startDate, fixa ainda não existia (retorna null)
  if (fx.startDate && String(yyyymm) < String(fx.startDate)) return null;
  // endDate: se mês > endDate, fixa não existe mais (retorna null)
  if (fx.endDate && String(yyyymm) > String(fx.endDate)) return null;
  // override pontual: mês específico tem valor diferente
  if (fx.overrides && fx.overrides[yyyymm] !== undefined) return fx.overrides[yyyymm];
  // amountHistory: pega a mudança mais recente que começa em ou antes desse mês
  if (fx.amountHistory && fx.amountHistory.length > 0) {
    var sorted = fx.amountHistory.slice().sort(function(a, b) { return String(a.from).localeCompare(String(b.from)); });
    var applicable = null;
    sorted.forEach(function(h) { if (String(h.from) <= String(yyyymm)) applicable = h; });
    if (applicable) return applicable.amount;
  }
  return fx.amount;
}

function resolveFixedListForMonth(fxdList, yyyymm) {
  return (fxdList || []).map(function(fx) {
    var v = resolveFixedValueForMonth(fx, yyyymm);
    if (v === null) return null;
    return { ...fx, amount: v };
  }).filter(function(x) { return x !== null; });
}
/* ══ FIXA "TETO" ══
   Ex.: "iFood ou comer fora — R$600/mês". Não é uma conta a pagar, é um limite de gasto da categoria:
   os lançamentos do mês nessa categoria (ou subs, qualquer forma de pagamento) consomem o valor, e nas
   projeções só entra o que AINDA falta gastar. Sem isso o gasto real e a fixa contavam em dobro. */
function fxMine(f) { return f.hasSplit ? f.amount - spt(f) : f.amount; }
function fxTetoUsado(f, mTx, cats) {
  if (!f || !f.teto || !f.cat) return 0;
  return (mTx || []).reduce(function(a, t) {
    if (t.reimbursed) return a;
    if (t.cat !== f.cat) {
      var c = (cats || []).find(function(c2) { return c2.id === t.cat; });
      if (!c || c.parent !== f.cat) return a;
    }
    return a + myP(t);
  }, 0);
}
// Quanto a fixa ainda pesa no mês (minha parte): valor cheio, ou o saldo do teto
function fxRestante(f, mTx, cats) {
  var my = fxMine(f);
  if (!f.teto) return my;
  return Math.max(0, my - fxTetoUsado(f, mTx, cats));
}
function fmt(v) { return (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
function pct(v) { return String(((v || 0) * 100).toFixed(1)) + "%"; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
// Aceita mês fora de 0..11 e vira o ano sozinho: tk(2026, 12) = "2027-01", tk(2027, -1) = "2026-12".
function tk(y, m) {
  if (m < 0 || m > 11) { y = y + Math.floor(m / 12); m = ((m % 12) + 12) % 12; }
  return String(y) + "-" + String(m + 1).padStart(2, "0");
}
/* ══ JANELA DE MESES (virada de ano, 2026-11-21) ══
   As contas de fatura/caixa recebem uma lista de meses onde o ÍNDICE é o mês contado a partir de janeiro do ano
   aberto (yr): 0..11 = o próprio ano, 12..23 = o ano seguinte. Os últimos meses do ano anterior vão em D.prev,
   de trás pra frente (prev[0] = dezembro = índice −1). Uma lista comum de 12 meses continua valendo — é a janela
   sem vizinhos. Só leitura: nada aqui grava no banco. */
function bkt(D, i) { if (!D) return null; return i >= 0 ? (D[i] || null) : ((D.prev || [])[-i - 1] || null); }
function eachBkt(D, fn) {
  if (!D) return;
  (D.prev || []).forEach(function(b, j) { if (b) fn(b, -j - 1); });
  D.forEach(function(b, i) { if (b) fn(b, i); });
}
function mIdx(i) { return ((i % 12) + 12) % 12; }
// Nome do mês de um índice da janela; fora do ano aberto leva o ano junto ("Janeiro 2027" / "Jan/27")
function mLbl(yr, i, curto) {
  var nome = (curto ? MA : MS)[mIdx(i)];
  if (i >= 0 && i <= 11) return nome;
  var y = yr + Math.floor(i / 12);
  return curto ? nome + "/" + String(y).slice(2) : nome + " " + String(y);
}
// Dada uma chave "YYYY-MM", retorna a do mês seguinte (com virada de ano). Usado como default de settleMonth.
function nextMonthOfKey(key) {
  var parts = String(key || "").split("-");
  var y = parseInt(parts[0], 10);
  var m0 = parseInt(parts[1], 10) - 1;
  if (isNaN(y) || isNaN(m0)) return "";
  m0 = m0 + 1;
  if (m0 > 11) { m0 = 0; y = y + 1; }
  return tk(y, m0);
}
function sd(d) { try { return new Date(d).toLocaleDateString("pt-BR"); } catch (e) { return String(d || ""); } }
function fK(v) { var a = Math.abs(v || 0); if (a >= 1000) return (v < 0 ? "-" : "") + (a / 1000).toFixed(1) + "k"; return String(Math.round(v || 0)); }
// Como fK, mas com "mi" acima de 1 milhão — escalas de longo prazo (Ciclo de Vida)
function fKmi(v) { var a = Math.abs(v || 0); if (a >= 1000000) return (v < 0 ? "-" : "") + (a / 1000000).toFixed(a >= 10000000 ? 0 : 1) + " mi"; return fK(v); }

/* ══ INPUT SANITIZATION ══
   Defense-in-depth helpers. React already escapes output, mas estes garantem que
   payloads maliciosos não persistam no Firestore (XSS armazenado, injeção via OFX, etc).
   - cln: limpa strings (tags HTML, javascript:/data: URIs, caracteres de controle)
   - cnum: valida números (NaN, Infinity, bounds)
*/
function cln(s, maxLen) {
  if (s == null) return "";
  if (typeof s !== "string") s = String(s);
  // Remove tags HTML completas
  s = s.replace(/<[^>]*>/g, "");
  // Remove javascript: e data: URIs (case-insensitive)
  s = s.replace(/javascript\s*:/gi, "").replace(/data\s*:/gi, "");
  // Remove vbscript:, file:, about: (defesa extra contra protocolos perigosos)
  s = s.replace(/vbscript\s*:/gi, "").replace(/file\s*:/gi, "").replace(/about\s*:/gi, "");
  // Remove caracteres de controle (preserva \n e \t)
  s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  // Trim
  s = s.trim();
  // Trunca
  var mx = typeof maxLen === "number" && maxLen > 0 ? maxLen : 500;
  if (s.length > mx) s = s.slice(0, mx);
  return s;
}
function cnum(v, max) {
  var n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  if (!isFinite(n) || isNaN(n)) return 0;
  var mx = typeof max === "number" && max > 0 ? max : 999999999;
  if (n > mx) return mx;
  if (n < -mx) return -mx;
  return n;
}

/* ══ OFX PARSER ══ */
// Mapeamento FID (código COMPE do Banco Central) → nome amigável + hints para match contra cfg.payments
var BANK_FID_MAP = {
  "260": { name: "Nubank", hints: ["nubank", "nu pagamentos", "nu "] },
  "341": { name: "Itaú", hints: ["itau", "itaú"] },
  "237": { name: "Bradesco", hints: ["bradesco"] },
  "033": { name: "Santander", hints: ["santander"] },
  "077": { name: "Inter", hints: ["inter"] },
  "336": { name: "C6", hints: ["c6"] },
  "208": { name: "BTG", hints: ["btg"] },
  "102": { name: "XP", hints: ["xp"] },
};

// Decodifica ArrayBuffer respeitando o CHARSET declarado no header OFX (1252, UTF-8, USASCII)
function decodeOfxBuffer(buf) {
  // Lê primeiros 512 bytes como ASCII pra inspecionar header
  var head = new TextDecoder("ascii").decode(buf.slice(0, 512));
  var charset = "utf-8";
  var mC = head.match(/CHARSET:\s*([^\s\r\n]+)/i);
  if (mC) {
    var c = String(mC[1]).toLowerCase().trim();
    if (c === "1252" || c === "windows-1252") charset = "windows-1252";
    else if (c === "8859-1" || c === "iso-8859-1" || c === "latin1") charset = "iso-8859-1";
    else if (c === "utf-8" || c === "utf8") charset = "utf-8";
    else if (c === "usascii" || c === "ascii") charset = "ascii";
  }
  try { return new TextDecoder(charset).decode(buf); }
  catch (e) { return new TextDecoder("utf-8").decode(buf); }
}

// Extrai conteúdo de uma tag OFX (suporta SGML 1.x sem closing tag e XML 2.x)
function ofxTag(text, tag) {
  var re1 = new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "i");
  var m = text.match(re1);
  if (m) return String(m[1]).trim();
  // SGML sem closing: pega até próxima tag ou nova linha
  var re2 = new RegExp("<" + tag + ">([^<\\r\\n]*)", "i");
  m = text.match(re2);
  return m ? String(m[1]).trim() : null;
}

// Converte data OFX (YYYYMMDDHHMMSS[+/-TZ]) pra ISO simples
function parseOfxDate(s) {
  if (!s) return null;
  var clean = String(s).replace(/[^0-9]/g, "").slice(0, 14);
  if (clean.length < 8) return null;
  var y = clean.slice(0, 4); var mo = clean.slice(4, 6); var d = clean.slice(6, 8);
  return y + "-" + mo + "-" + d + "T12:00:00.000Z";
}

// Parser principal: recebe texto OFX, retorna { bank, fid, org, accountId, transactions, creditsSkipped, paymentsSkipped }
function parseOFX(text) {
  if (!text || typeof text !== "string") return null;
  var fid = ofxTag(text, "FID");
  var org = ofxTag(text, "ORG");
  var accountId = ofxTag(text, "ACCTID");
  var bank = null;
  if (fid && BANK_FID_MAP[fid]) bank = { fid: fid, name: BANK_FID_MAP[fid].name, hints: BANK_FID_MAP[fid].hints };
  if (!bank && org) {
    var orgL = String(org).toLowerCase();
    var keys = Object.keys(BANK_FID_MAP);
    for (var ki = 0; ki < keys.length; ki++) {
      var entry = BANK_FID_MAP[keys[ki]];
      for (var hi = 0; hi < entry.hints.length; hi++) {
        if (orgL.indexOf(entry.hints[hi]) >= 0) { bank = { fid: keys[ki], name: entry.name, hints: entry.hints }; break; }
      }
      if (bank) break;
    }
  }
  // Extrai todos os blocos STMTTRN
  var blocks = text.split(/<STMTTRN>/i).slice(1);
  var txns = []; var creditsSkipped = 0; var paymentsSkipped = 0;
  blocks.forEach(function(b, idx) {
    var trnType = ofxTag(b, "TRNTYPE");
    var dtPosted = ofxTag(b, "DTPOSTED");
    var trnAmt = ofxTag(b, "TRNAMT");
    var fitid = ofxTag(b, "FITID");
    var memo = ofxTag(b, "MEMO");
    if (!trnAmt) return;
    var amt = parseFloat(String(trnAmt).replace(",", "."));
    if (isNaN(amt)) return;
    var memoL = String(memo || "").toLowerCase();
    // Filtro 1: pagamento da fatura (CREDIT grande) — ignora silenciosamente
    if (memoL.indexOf("pagamento recebido") >= 0 || memoL.indexOf("pagamento de fatura") >= 0) { paymentsSkipped++; return; }
    // Filtro 2: créditos genéricos (estornos de IOF, devoluções) — ignora na v1 (opção A acordada)
    if (String(trnType).toUpperCase() === "CREDIT" || amt > 0) { creditsSkipped++; return; }
    txns.push({
      _idx: idx,
      fitid: cln(fitid || "", 200),
      trnType: String(trnType || "DEBIT").toUpperCase(),
      desc: cln(memo || "Importado", 500),
      amount: Math.abs(cnum(amt)),
      date: parseOfxDate(dtPosted) || "",
    });
  });
  return { bank: bank, fid: fid, org: org, accountId: accountId, transactions: txns, creditsSkipped: creditsSkipped, paymentsSkipped: paymentsSkipped };
}

// Sugere paymentId de cfg.payments que melhor combina com o banco detectado
function matchPaymentForBank(bank, payments) {
  if (!bank || !payments || !payments.length) return "";
  var hints = bank.hints || [];
  // 1. tenta match em payments do tipo credito por nome
  for (var i = 0; i < payments.length; i++) {
    var p = payments[i];
    if (p.type !== "credito") continue;
    var nameL = String(p.name || "").toLowerCase();
    for (var j = 0; j < hints.length; j++) {
      if (nameL.indexOf(hints[j]) >= 0) return p.id;
    }
  }
  // 2. nenhum credito bate: tenta qualquer payment
  for (var k = 0; k < payments.length; k++) {
    var p2 = payments[k];
    var n2 = String(p2.name || "").toLowerCase();
    for (var m = 0; m < hints.length; m++) {
      if (n2.indexOf(hints[m]) >= 0) return p2.id;
    }
  }
  return "";
}

function gsp(tx) {
  if (tx.splits && tx.splits.length > 0) return tx.splits;
  if (tx.split && tx.splitPerson) return [{ person: tx.splitPerson, pct: tx.splitPct || 30 }];
  return [];
}
function spt(tx) { return gsp(tx).reduce(function(a, s) { return a + tx.amount * (s.pct / 100); }, 0); }
function myP(tx) { if (tx.reimbursed) return 0; return tx.amount - spt(tx); }
function pi(d) { var m = d.match(/(\d+)\s*\/\s*(\d+)/); return m ? { c: +m[1], t: +m[2] } : null; }
function nd(d) { return d.toLowerCase().replace(/\s*\d+\s*\/\s*\d+\s*/g, "").replace(/parcela\s*/gi, "").trim(); }

/* ══ CHAT PARSER — assistente de lançamentos por linguagem natural ══ */
function chatNorm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
function ymdLocal(d) { return String(d.getFullYear()) + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
// Palavra-chave (normalizada, sem acento) → id de categoria. Só aplica se a categoria existir no cfg do usuário.
var CHAT_KW = [
  { cat: "comerfora", kw: ["ifood", "restaurante", "lanche", "pizza", "hamburguer", "burger", "sushi", "almoco", "jantar", "cafe", "padoca"] },
  { cat: "alimentacao", kw: ["mercado", "supermercado", "feira", "padaria", "acougue", "hortifruti", "sacolao", "atacadao"] },
  { cat: "transporte", kw: ["uber", "99", "taxi", "gasolina", "combustivel", "etanol", "estacionamento", "pedagio", "onibus", "metro"] },
  { cat: "saude", kw: ["farmacia", "remedio", "medico", "dentista", "consulta", "exame", "psicologo", "terapia"] },
  { cat: "moradia", kw: ["aluguel", "condominio", "luz", "energia", "agua", "internet", "gas", "iptu", "faxina", "diarista"] },
  { cat: "pets", kw: ["pet", "racao", "veterinario", "vet", "tosa"] },
  { cat: "bernardo", kw: ["fralda", "bebe", "filho", "escola", "crianca", "bernardo"] },
  { cat: "educacao", kw: ["curso", "livro", "faculdade", "mensalidade"] },
  { cat: "impostos", kw: ["imposto", "contador", "darf", "ipva"] },
  { cat: "financiamento", kw: ["financiamento", "emprestimo", "consorcio", "divida"] },
  { cat: "investimentos_cat", kw: ["aporte", "investimento", "investi", "cdb", "tesouro", "acoes", "fii", "cripto", "bitcoin"] },
  { cat: "compras", kw: ["roupa", "tenis", "sapato", "amazon", "shopee", "shein", "aliexpress", "eletronico", "celular"] },
  { cat: "viagem", kw: ["viagem", "hotel", "passagem", "airbnb", "pousada", "voo"] },
  { cat: "lazer", kw: ["cinema", "show", "bar", "cerveja", "balada", "festa", "ingresso"] },
  { cat: "assinaturas", kw: ["netflix", "spotify", "assinatura", "disney", "prime", "youtube", "hbo", "globoplay", "icloud", "chatgpt", "claude"] },
  { cat: "beleza", kw: ["cabelo", "cabeleireiro", "barbearia", "barbeiro", "manicure", "salao", "skincare"] },
  { cat: "presentes", kw: ["presente", "aniversario", "mimo"] },
  { cat: "doacoes", kw: ["doacao", "dizimo", "caridade", "vaquinha"] },
];
// Interpreta a frase. Retorna null se não achar valor. Função pura: não toca em estado.
function parseChatEntry(raw, cats, payments, maps, ctx) {
  var msg = String(raw || "").trim();
  if (!msg) return null;
  var rest = " " + msg + " ";
  var normMsg = chatNorm(msg);
  var out = { kind: "gasto", desc: "", valor: 0, total: 0, pay: (ctx && ctx.defaultPay) || "PIX", dateYMD: "", splits: [], ic: "", it: "", cat: "", catSource: "", crType: "" };

  // Receita? ("recebi 500 de bônus", "caiu 300 de reembolso")
  if (/(^|\s)(recebi|ganhei|caiu|entrou)(\s|$)/.test(normMsg)) {
    out.kind = "credito";
    out.crType = /reembolso|estorno/.test(normMsg) ? "Reembolso" : (/bonus/.test(normMsg) ? "Bônus" : (/variavel/.test(normMsg) ? "Variável" : "Outro"));
    rest = rest.replace(/(^|\s)(recebi|ganhei|caiu|entrou)(\s)/i, "$1$3");
  }

  // Parcelado: "10x de 300" (valor por parcela) | "em 10x" (valor total) | "2/6" (por parcela, padrão de fatura)
  var m1 = rest.match(/(\d{1,2})\s*x\s+de\s+(?:R\$\s*)?(\d+(?:[.,]\d{1,2})?)/i);
  var m2 = rest.match(/\bem\s+(\d{1,2})\s*x\b/i);
  // Não confundir parcela "2/6" com data: ignora se vier "dia" antes ou mais uma barra depois ("13/07/2026")
  var m3 = rest.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*\/)/);
  if (m3 && /\bdia\s*$/i.test(rest.slice(0, m3.index))) m3 = null;
  var totalMode = false;
  if (m1 && parseInt(m1[1], 10) >= 2) {
    out.ic = "1"; out.it = m1[1]; out.valor = cnum(m1[2]);
    rest = rest.replace(m1[0], " ");
  } else if (m2 && parseInt(m2[1], 10) >= 2) {
    out.ic = "1"; out.it = m2[1]; totalMode = true;
    rest = rest.replace(m2[0], " ");
  } else if (m3) {
    var pA = parseInt(m3[1], 10); var pB = parseInt(m3[2], 10);
    if (pA >= 1 && pB > pA && pB <= 48) { out.ic = m3[1]; out.it = m3[2]; rest = rest.replace(m3[0], " "); }
  }

  // Data: hoje (default) | ontem | anteontem | "13 de julho [de 2026]" | "13/07[/2026]" | "dia 12" (do mês aberto)
  var today = new Date();
  var CHAT_MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
  var mkYMD = function(y, mm, dd) {
    if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return "";
    if (y < 100) y += 2000;
    return String(y) + "-" + String(mm).padStart(2, "0") + "-" + String(dd).padStart(2, "0");
  };
  if (/\bontem\b/i.test(rest)) { out.dateYMD = ymdLocal(new Date(today.getTime() - 86400000)); rest = rest.replace(/\bontem\b/i, " "); }
  else if (/\banteontem\b/i.test(rest)) { out.dateYMD = ymdLocal(new Date(today.getTime() - 2 * 86400000)); rest = rest.replace(/\banteontem\b/i, " "); }
  else if (/\bhoje\b/i.test(rest)) { out.dateYMD = ymdLocal(today); rest = rest.replace(/\bhoje\b/i, " "); }
  else {
    var mMes = rest.match(/\b(?:dia\s+)?(\d{1,2})\s+de\s+(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+(\d{2,4}))?\b/i);
    var mBar = rest.match(/\b(?:dia\s+)?(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?\b/);
    var mD = rest.match(/\bdia\s+(\d{1,2})\b/i);
    if (mMes) {
      var dt1 = mkYMD(mMes[3] ? parseInt(mMes[3], 10) : today.getFullYear(), CHAT_MESES[chatNorm(mMes[2])] || 0, parseInt(mMes[1], 10));
      if (dt1) { out.dateYMD = dt1; rest = rest.replace(mMes[0], " "); }
    } else if (mBar) {
      var dt2 = mkYMD(mBar[3] ? parseInt(mBar[3], 10) : today.getFullYear(), parseInt(mBar[2], 10), parseInt(mBar[1], 10));
      if (dt2) { out.dateYMD = dt2; rest = rest.replace(mBar[0], " "); }
    } else if (mD && ctx) {
      var dd = parseInt(mD[1], 10);
      if (dd >= 1 && dd <= 31) { out.dateYMD = tk(ctx.yr, ctx.mo) + "-" + String(dd).padStart(2, "0"); rest = rest.replace(mD[0], " "); }
    }
  }

  // Dividir: "dividir Duda" (50%) | "dividi com a Duda 30"
  var mS = rest.match(/\b(?:dividir|dividi|dividido|divide)\s+(?:com\s+)?(?:a\s+|o\s+)?([A-Za-zÀ-ÖØ-öø-ÿ]+)(?:\s+(\d{1,2}))?\s*%?/i);
  if (mS) {
    var person = mS[1].charAt(0).toUpperCase() + mS[1].slice(1);
    var pctSp = mS[2] ? parseInt(mS[2], 10) : 50;
    if (pctSp >= 1 && pctSp <= 99) out.splits = [{ person: person, pct: pctSp }];
    rest = rest.replace(mS[0], " ");
  }

  // Valor: primeiro número restante
  if (!out.valor) {
    var mV = rest.match(/(?:R\$\s*)?(\d+(?:[.,]\d{1,2})?)/);
    if (!mV) return null;
    out.valor = cnum(mV[1]);
    rest = rest.replace(mV[0], " ");
  }
  if (out.valor <= 0) return null;
  // "em 10x" com valor total → divide pelo nº de parcelas
  if (totalMode && out.it) { out.total = out.valor; out.valor = Math.round((out.valor / parseInt(out.it, 10)) * 100) / 100; }

  // Forma de pagamento: casa palavras da frase com os nomes dos pagamentos cadastrados
  var payTokens = [];
  (payments || []).forEach(function(p) {
    chatNorm(p.name).split(/\s+/).forEach(function(t) { if (t.length >= 3 && t !== "cartao") payTokens.push({ t: t, name: p.name }); });
  });
  var kept = [];
  var payFound = "";
  rest.split(/\s+/).forEach(function(w) {
    if (!w) return;
    var n = chatNorm(w).replace(/[^a-z0-9]/g, "");
    if (!payFound) {
      for (var ti = 0; ti < payTokens.length; ti++) {
        if (payTokens[ti].t === n) { payFound = payTokens[ti].name; return; }
      }
    }
    kept.push(w);
  });
  if (payFound) out.pay = payFound;

  // Limpa verbos e conectores nas bordas; o que sobra é a descrição (acentos preservados)
  var FILL = { gastei: 1, paguei: 1, comprei: 1, lancei: 1, foi: 1, no: 1, na: 1, em: 1, de: 1, do: 1, da: 1, com: 1, pelo: 1, pela: 1, via: 1, reais: 1, cartao: 1 };
  while (kept.length && FILL[chatNorm(kept[0]).replace(/[^a-z0-9]/g, "")]) kept.shift();
  while (kept.length && FILL[chatNorm(kept[kept.length - 1]).replace(/[^a-z0-9]/g, "")]) kept.pop();
  var desc = kept.join(" ").replace(/\s+/g, " ").trim();
  if (desc) desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  out.desc = desc || (out.kind === "credito" ? "Recebido" : "Lançamento");

  // Categoria (só gasto): histórico (maps) → nome de categoria na frase → dicionário de palavras-chave
  if (out.kind === "gasto") {
    var dL = out.desc.toLowerCase().trim();
    var hist = (maps && (maps[nd(dL)] || maps[dL])) || "";
    if (hist && cats.some(function(c) { return c.id === hist; })) { out.cat = hist; out.catSource = "hist"; }
    if (!out.cat) {
      var msgWords = {};
      normMsg.split(/\s+/).forEach(function(w2) { var n2 = w2.replace(/[^a-z0-9]/g, ""); if (n2) msgWords[n2] = 1; });
      for (var ci2 = 0; ci2 < cats.length && !out.cat; ci2++) {
        var cw = chatNorm(cats[ci2].name).split(/\s+/);
        for (var wi = 0; wi < cw.length; wi++) {
          if (cw[wi].length >= 4 && msgWords[cw[wi]]) { out.cat = cats[ci2].id; out.catSource = "nome"; break; }
        }
      }
      if (!out.cat) {
        for (var ki = 0; ki < CHAT_KW.length && !out.cat; ki++) {
          var entryKw = CHAT_KW[ki];
          if (!cats.some(function(c) { return c.id === entryKw.cat; })) continue;
          for (var kj = 0; kj < entryKw.kw.length; kj++) {
            if (msgWords[entryKw.kw[kj]]) { out.cat = entryKw.cat; out.catSource = "kw"; break; }
          }
        }
      }
    }
  }
  return out;
}

/* ══ FATURA DE CARTÃO (REGIME DE CAIXA) ══
   Resolve em qual fatura (mês de vencimento) uma compra de cartão cai, dado o dia de fechamento.
   Regra: compra no dia D > fechamento → fatura do mês seguinte; senão, mês corrente.
   Ex.: Nubank fecha dia 2. Compra 29/jun (29 > 2) → fatura de julho. Compra 01/jun (1 ≤ 2) → fatura de junho.
   Isso espelha a leitura do app do banco ("Fatura atual"), sem alterar onde a transação é armazenada (competência preservada). */
function invoiceKeyForYMD(y, mo0, day, closingDay) {
  var cd = (typeof closingDay === "number" && closingDay >= 1 && closingDay <= 31) ? closingDay : 1;
  // Borda: o próprio dia do fechamento já pertence à fatura do mês seguinte.
  // Confirmado pelo OFX do Nubank (fatura vai de DTSTART=dia-fechamento a DTEND=dia-fechamento do mês seguinte).
  if (day >= cd) mo0 = mo0 + 1;
  return tk(y, mo0); // tk vira o ano quando passa de dezembro
}
// Retorna o dia de fechamento se o nome bater com um pagamento tipo crédito; senão null (não é cartão).
function creditClosingFor(paymentName, payments) {
  if (!paymentName) return null;
  var list = payments || DEFAULT_PAYMENTS;
  var nameL = String(paymentName).toLowerCase().trim();
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (!p || p.type !== "credito") continue;
    if (String(p.name).toLowerCase().trim() === nameL) {
      return (typeof p.closing === "number" && p.closing >= 1 && p.closing <= 31) ? p.closing : 1;
    }
  }
  return null;
}
// Varre a janela de meses (yrD — ver "JANELA DE MESES") e consolida as faturas de cartão por mês de vencimento.
// Retorna { "YYYY-MM": { gross, net } }. gross = total que sai da conta; net = parte própria (myP, após splits/reembolsos).
// Transações projetadas (src:proj, sem data) assumem dia 15 do balde como referência — limitação conhecida.
function calcInvoices(yrD, year, payments) {
  var byMonth = {};
  if (!yrD || yrD.length === 0) return byMonth;
  eachBkt(yrD, function(mData, bucketMo) {
    var txList = (mData && mData.tx) || [];
    txList.forEach(function(t) {
      var closing = creditClosingFor(t.payment, payments);
      if (closing === null) return; // não é cartão de crédito
      var y, mo0, day;
      if (t.date) {
        var dt = new Date(t.date);
        if (!isNaN(dt.getTime())) { y = dt.getFullYear(); mo0 = dt.getMonth(); day = dt.getDate(); }
      }
      if (y === undefined) { y = year; mo0 = bucketMo; day = 15; } // proj/sem data: assume meio do mês
      var key = invoiceKeyForYMD(y, mo0, day, closing);
      if (!byMonth[key]) byMonth[key] = { gross: 0, net: 0, parc: 0 };
      byMonth[key].gross += (t.amount || 0);
      byMonth[key].net += myP(t);
      // Parcelado: projeções (src proj) ou desc com "N/M" (padrão de import "Parcela 1/10")
      if (t.src === "proj" || pi(t.desc || "")) byMonth[key].parc += (t.amount || 0);
    });
  });
  return byMonth;
}

// Saída de caixa REAL de um mês (fatura que vence nele + fixas não-cartão + variável não-cartão lançado),
// com a mesma anti-duplicação fixa-cartão do calcCashOut do Dashboard. Função pura pra Análise reusar.
function calcCashOutMonth(yrD, cfg, yr, monthIdx) {
  var paysList = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  var creditNames = paysList.filter(function(p) { return p && p.type === "credito"; }).map(function(p) { return String(p.name).toLowerCase().trim(); });
  var isCredit = function(name) { return creditNames.indexOf(String(name || "").toLowerCase().trim()) >= 0; };
  var invByMonth = calcInvoices(yrD, yr, paysList);
  var realInvoiceMonths = {};
  eachBkt(yrD, function(mb2, bidx) {
    (mb2.tx || []).forEach(function(t) {
      if (t.src === "proj" || !isCredit(t.payment)) return;
      var yy, mm, dd;
      if (t.date) { var dt = new Date(t.date); if (!isNaN(dt.getTime())) { yy = dt.getFullYear(); mm = dt.getMonth(); dd = dt.getDate(); } }
      if (yy === undefined) { yy = yr; mm = bidx; dd = 15; }
      realInvoiceMonths[invoiceKeyForYMD(yy, mm, dd, creditClosingFor(t.payment, paysList) || 1)] = true;
    });
  });
  var key = tk(yr, monthIdx);
  var mb = bkt(yrD, monthIdx) || { tx: [], cr: [] };
  // net = só a minha parte da fatura (splits/reembolsos fora) — a visão é "o que é realmente meu"
  var cartao = (invByMonth[key] || { net: 0 }).net;
  var fxList = resolveFixedListForMonth((cfg && cfg.fixed) || [], key);
  if (!realInvoiceMonths[key]) {
    cartao += fxList.filter(function(f) { return isCredit(f.payment); }).reduce(function(a, f) { return a + (f.hasSplit ? f.amount - spt(f) : f.amount); }, 0);
  }
  var catsL = (cfg && cfg.categories) ? cfg.categories : DC;
  var fixasNaoCartao = fxList.filter(function(f) { return !isCredit(f.payment); }).reduce(function(a, f) { return a + fxRestante(f, mb.tx, catsL); }, 0);
  var varNaoCartao = (mb.tx || []).filter(function(t) { return !isCredit(t.payment); }).reduce(function(a, t) { return a + myP(t); }, 0);
  return cartao + fixasNaoCartao + varNaoCartao;
}

// Itemização do calcCashOutMonth — MESMAS regras e totais, mas devolvendo as listas (fatura, fixas, variável)
// que alimentam o popup "extrato caixa" da Análise. Se mudar uma regra aqui, mudar lá (e vice-versa).
function calcCashDetailMonth(yrD, cfg, yr, monthIdx) {
  var paysList = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  var creditNames = paysList.filter(function(p) { return p && p.type === "credito"; }).map(function(p) { return String(p.name).toLowerCase().trim(); });
  var isCredit = function(name) { return creditNames.indexOf(String(name || "").toLowerCase().trim()) >= 0; };
  var key = tk(yr, monthIdx);
  var myFx = function(f) { return f.hasSplit ? f.amount - spt(f) : f.amount; };
  // Fatura: toda tx de cartão (de qualquer mês) cuja fatura vence neste mês
  var cardTx = [];
  var realInvoice = false;
  eachBkt(yrD, function(mb2, bidx) {
    (((mb2 || {}).tx) || []).forEach(function(t) {
      var closing = creditClosingFor(t.payment, paysList);
      if (closing === null) return;
      var y, mo0, day;
      if (t.date) { var dt = new Date(t.date); if (!isNaN(dt.getTime())) { y = dt.getFullYear(); mo0 = dt.getMonth(); day = dt.getDate(); } }
      if (y === undefined) { y = yr; mo0 = bidx; day = 15; }
      if (invoiceKeyForYMD(y, mo0, day, closing) !== key) return;
      cardTx.push(t);
      if (t.src !== "proj") realInvoice = true;
    });
  });
  var fxList = resolveFixedListForMonth((cfg && cfg.fixed) || [], key);
  var fxCartao = realInvoice ? [] : fxList.filter(function(f) { return isCredit(f.payment); });
  var mb = bkt(yrD, monthIdx) || { tx: [], cr: [] };
  var catsL = (cfg && cfg.categories) ? cfg.categories : DC;
  // Fixa teto: leva junto quanto já foi gasto e quanto ainda entra (o popup mostra o saldo, não o valor cheio)
  var fxCaixa = fxList.filter(function(f) { return !isCredit(f.payment); }).map(function(f) {
    return f.teto ? { ...f, tetoUsado: fxTetoUsado(f, mb.tx, catsL), resta: fxRestante(f, mb.tx, catsL) } : { ...f, resta: myFx(f) };
  });
  var varCaixa = (mb.tx || []).filter(function(t) { return !isCredit(t.payment); });
  // Totais = só a minha parte (myP); "terceiros" = o que eu adianto de splits/reembolsos e volta em A receber
  var cartaoTot = cardTx.reduce(function(a, t) { return a + myP(t); }, 0) + fxCartao.reduce(function(a, f) { return a + myFx(f); }, 0);
  var cartaoTerceiros = cardTx.reduce(function(a, t) { return a + ((t.amount || 0) - myP(t)); }, 0);
  var fixasTot = fxCaixa.reduce(function(a, f) { return a + f.resta; }, 0);
  var fixasTerceiros = fxCaixa.reduce(function(a, f) { return a + (f.hasSplit ? spt(f) : 0); }, 0);
  var varTot = varCaixa.reduce(function(a, t) { return a + myP(t); }, 0);
  var varTerceiros = varCaixa.reduce(function(a, t) { return a + ((t.amount || 0) - myP(t)); }, 0);
  return { cardTx: cardTx, fxCartao: fxCartao, fxCaixa: fxCaixa, varCaixa: varCaixa, cartaoTot: cartaoTot, fixasTot: fixasTot, varTot: varTot, totalOut: cartaoTot + fixasTot + varTot, realInvoice: realInvoice, cartaoTerceiros: cartaoTerceiros, terceirosTot: cartaoTerceiros + fixasTerceiros + varTerceiros };
}

// Média do variável dos últimos 3 meses fechados, ABERTA POR CATEGORIA (sub soma na principal, só a minha parte).
// Fica de fora o que os meses futuros já trazem por outro caminho — senão conta em dobro:
//   • parcelas ("x/y" na descrição): já estão na fatura futura como projeção
//   • investimentos/reserva: é aporte, não gasto
//   • fixas de cartão e o que uma fixa "teto" fora do cartão já cobre (ex.: iFood até R$600)
// Cada categoria tem piso 0 no mês. (Revisto 2026-11-01: antes somava tudo e a média do usuário dava R$12,2k em vez de ~R$5k.)
function calcEstVarDetalhe(yrD, cfg, yr, mo) {
  var res = { total: 0, cats: [], meses: [] };
  if (!yrD || !cfg) return res;
  var paysList = cfg.payments ? cfg.payments : DEFAULT_PAYMENTS;
  var creditNames = paysList.filter(function(p) { return p && p.type === "credito"; }).map(function(p) { return String(p.name).toLowerCase().trim(); });
  var isCredit = function(name) { return creditNames.indexOf(String(name || "").toLowerCase().trim()) >= 0; };
  var catsL = cfg.categories ? cfg.categories : DC;
  var byId = {};
  catsL.forEach(function(c) { byId[c.id] = c; });
  var raizDe = function(cid) { var c = byId[cid]; return (c && c.parent && byId[c.parent]) ? c.parent : (cid || "_sem"); };
  var ehInvest = function(rid) { var c = byId[rid]; return !!(c && c.group === "investimentos"); };
  var porMes = [];
  // Em jan–mar os meses fechados estão no ano anterior (yrD.prev) — antes a média ficava vazia na virada
  for (var hmi = mo - 1; hmi >= -((yrD.prev || []).length) && porMes.length < 3; hmi--) {
    var hmb = bkt(yrD, hmi);
    if (!hmb || !(hmb.tx || []).length) continue; // mês sem lançamento não conta como fechado
    var pc = {};
    (hmb.tx || []).forEach(function(t) {
      if (t.src === "proj" || pi(t.desc || "")) return;
      var rid = raizDe(t.cat);
      if (ehInvest(rid)) return;
      pc[rid] = (pc[rid] || 0) + myP(t);
    });
    resolveFixedListForMonth(cfg.fixed || [], tk(yr, hmi)).forEach(function(f) {
      var rid = raizDe(f.cat);
      if (pc[rid] === undefined) return;
      if (isCredit(f.payment)) pc[rid] -= fxMine(f);
      else if (f.teto) pc[rid] -= Math.min(fxMine(f), fxTetoUsado(f, hmb.tx, catsL));
    });
    Object.keys(pc).forEach(function(k) { if (pc[k] < 0) pc[k] = 0; });
    porMes.push({ mi: hmi, pc: pc });
  }
  if (porMes.length === 0) return res;
  porMes.reverse(); // mais antigo primeiro
  var ids = {};
  porMes.forEach(function(m) { Object.keys(m.pc).forEach(function(k) { ids[k] = true; }); });
  res.meses = porMes.map(function(m) { return m.mi; });
  res.cats = Object.keys(ids).map(function(rid) {
    var vals = porMes.map(function(m) { return m.pc[rid] || 0; });
    var c = byId[rid];
    return { id: rid, name: c ? c.name : "Sem categoria", icon: c ? c.icon : "🏷️", vals: vals, avg: vals.reduce(function(a, v) { return a + v; }, 0) / porMes.length };
  }).filter(function(x) { return x.avg >= 0.5; }).sort(function(a, b) { return b.avg - a.avg; });
  res.total = res.cats.reduce(function(a, x) { return a + x.avg; }, 0);
  return res;
}

/* ══ A CONTA DO MÊS — fonte ÚNICA do "pode gastar" (decidido 2026-10-01) ══
   Antes havia 3 respostas pra "quanto sobra" (saldo livre, fluxo do Dashboard, fluxo da Análise), cada uma
   com uma régua. Agora: COMPETÊNCIA (o gasto conta no dia em que aconteceu, cartão inclusive) e só a minha parte.
     Renda − fixas do mês (todas, pagas ou não) − parcelas − variável já lançado = PODE GASTAR
   As fixas de investimento (poupança da casa) estão dentro das fixas: o "pode gastar" nunca come o aporte.
   O regime de caixa (calcCaixaMes) não concorre com esse número — vira só o alerta "sua conta aguenta?". */
function calcMes(yrD, cfg, yr, mo, hoje) {
  var cats = (cfg && cfg.categories) ? cfg.categories : DC;
  var paysList = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  var creditNames = paysList.filter(function(p) { return p && p.type === "credito"; }).map(function(p) { return String(p.name).toLowerCase().trim(); });
  var isCredit = function(name) { return creditNames.indexOf(String(name || "").toLowerCase().trim()) >= 0; };
  var mb = bkt(yrD, mo) || { tx: [], cr: [], fs: {} };
  var txs = mb.tx || [];
  var fs = mb.fs || {};
  var sal = (cfg && cfg.salary) || 0;
  var extra = (mb.cr || []).reduce(function(a, c) { return a + (c.amount || 0); }, 0);
  var renda = sal + extra;

  // Uso de uma fixa de cartão (checklist) pelas compras da categoria no cartão — o gasto real já está no variável
  var usoCartao = function(f) {
    return txs.reduce(function(a, t) {
      if (t.reimbursed || !isCredit(t.payment)) return a;
      if (t.cat !== f.cat) {
        var cSub = cats.find(function(c6) { return c6.id === t.cat; });
        if (!cSub || cSub.parent !== f.cat) return a;
      }
      return a + myP(t);
    }, 0);
  };
  var fixas = resolveFixedListForMonth((cfg && cfg.fixed) || [], tk(yr, mo)).map(function(f) {
    var resta;
    if (f.teto) resta = fxRestante(f, txs, cats);
    else if ((f.mode || "budget") === "checklist" && f.cat) resta = fs[f.id] === "paid" ? 0 : Math.max(0, fxMine(f) - usoCartao(f));
    else resta = fxMine(f);
    var c = cats.find(function(c2) { return c2.id === f.cat; });
    return { f: f, resta: resta, invest: !!(c && c.group === "investimentos") };
  });
  var fixasTot = fixas.reduce(function(a, x) { return a + x.resta; }, 0);
  var poupanca = fixas.filter(function(x) { return x.invest; }).reduce(function(a, x) { return a + x.resta; }, 0);
  var parcelas = txs.filter(function(t) { return t.src === "proj"; }).reduce(function(a, t) { return a + myP(t); }, 0);
  var variavel = txs.filter(function(t) { return t.src !== "proj"; }).reduce(function(a, t) { return a + myP(t); }, 0);
  var livreVar = renda - fixasTot - parcelas; // o que o mês deixa pro variável
  var podeGastar = livreVar - variavel;

  // Tempo: mês aberto (hoje), já fechado ou ainda por vir
  var h = hoje || new Date();
  var diasMes = new Date(yr, mo + 1, 0).getDate();
  var hojeIdx = h.getFullYear() * 12 + h.getMonth();
  var mesIdx = yr * 12 + mo;
  var estado = mesIdx === hojeIdx ? "atual" : (mesIdx < hojeIdx ? "fechado" : "futuro");
  var dia = estado === "atual" ? h.getDate() : (estado === "fechado" ? diasMes : 0);
  var diasRest = estado === "atual" ? diasMes - dia + 1 : (estado === "futuro" ? diasMes : 0);
  var porDia = diasRest > 0 ? Math.max(0, podeGastar) / diasRest : 0;
  // Ritmo: quanto do variável "caberia" até hoje se o mês fosse gasto por igual.
  // Gasto coberto por fixa teto (iFood até R$600) tem orçamento próprio — fica fora dos dois lados, senão
  // um iFood no dia 1 acusaria "acima do ritmo" mesmo dentro do teto.
  var tetoCoberto = fixas.filter(function(x) { return x.f.teto; }).reduce(function(a, x) { return a + Math.min(fxMine(x.f), fxTetoUsado(x.f, txs, cats)); }, 0);
  var idealAteHoje = Math.max(0, livreVar - tetoCoberto) * (dia / diasMes);
  var ritmo = (variavel - tetoCoberto) - idealAteHoje; // > 0 = acima do ritmo

  return {
    renda: renda, salario: sal, extra: extra, fixas: fixas, fixasTot: fixasTot, poupanca: poupanca,
    parcelas: parcelas, variavel: variavel, livreVar: livreVar, podeGastar: podeGastar,
    estado: estado, dia: dia, diasMes: diasMes, diasRest: diasRest, porDia: porDia, idealAteHoje: idealAteHoje, ritmo: ritmo,
  };
}

/* ══ ANO MÊS A MÊS — a conta do gráfico anual (Projeção/Análise), agora reaproveitada no "Ano a ano" ══
   Extraída do App sem mudar a regra (2026-11-21). data = 12 meses do ano; moRef = mês de referência:
   antes dele, mês sem lançamento fica zerado; dele em diante, sem lançamento, entra a projeção das fixas.
   Ano fechado → moRef 12; ano que vem → moRef 0. */
function calcAnoMeses(data, cfg, yr, mo) {
  var out = [];
  if (!data || !cfg) return out;
  var sal = cfg.salary || DS;
  var cR = cfg.categories || DC;
  var fRRaw = cfg.fixed || [];
  for (var ci = 0; ci < 12; ci++) {
    // Mês aberto vem ao vivo (md) — yrD é o retrato do banco e não reflete o que acabou de ser pago/lançado
    var mDt = (data[ci]) || { tx: [], cr: [], fs: {} };
    var mTx = mDt.tx || [];
    var mCr = mDt.cr || [];
    var mFs = mDt.fs || {};
    var fR = resolveFixedListForMonth(fRRaw, tk(yr, ci));
    var es = 0; var iv = 0; var de = 0;
    var mC = sal + mCr.reduce(function(a2, c2) { return a2 + c2.amount; }, 0);
    var catBk = {};
    function aCB(cid, val) { if (!catBk[cid]) catBk[cid] = 0; catBk[cid] += val; }
    var hasRT = mTx.some(function(t2) { return t2.src !== "proj"; });
    var hasRFs = Object.keys(mFs).filter(function(k) { return !k.endsWith("_p") && !k.endsWith("_r"); }).length > 0;
    var hasR = hasRT || hasRFs;
    var isPastNoData = ci < mo && !hasR;
    mTx.forEach(function(t2) {
      var ct = cR.find(function(c2) { return c2.id === t2.cat; });
      if (ct && !t2.reimbursed) {
        var v2 = myP(t2);
        if (ct.group === "essenciais") es += v2;
        else if (ct.group === "investimentos") iv += v2;
        else de += v2;
        aCB(ct.id, v2);
      }
    });
    if (hasR && !isPastNoData) {
      fR.forEach(function(f2) {
        if ((f2.mode || "budget") !== "budget") return;
        var ct = cR.find(function(c2) { return c2.id === f2.cat; });
        if (!ct) return;
        var parts = mFs[f2.id + "_p"] || [];
        var pS = parts.reduce(function(a3, p3) { return a3 + p3.amount; }, 0);
        var v2 = 0;
        if (mFs[f2.id] === "paid" && !f2.teto) { // teto: o gasto real já veio dos lançamentos (mesma regra do calcSpent)
          v2 = f2.hasSplit ? f2.amount - spt(f2) : f2.amount;
        } else if (pS > 0) {
          // pagamento parcial: mesma regra do ranking (calcSpent), senão gráfico e ranking divergem
          var myPc = f2.hasSplit ? (1 - gsp(f2).reduce(function(a4, s) { return a4 + s.pct / 100; }, 0)) : 1;
          v2 = pS * myPc;
        }
        if (v2 > 0) {
          if (ct.group === "essenciais") es += v2;
          else if (ct.group === "investimentos") iv += v2;
          else de += v2;
          aCB(ct.id, v2);
        }
      });
    } else if (!isPastNoData && ci >= mo) {
      fR.forEach(function(f2) {
        var ct = cR.find(function(c2) { return c2.id === f2.cat; });
        if (ct) {
          var v2 = f2.hasSplit ? f2.amount - spt(f2) : f2.amount;
          if (ct.group === "essenciais") es += v2;
          else if (ct.group === "investimentos") iv += v2;
          else de += v2;
          aCB(ct.id, v2);
        }
      });
    }
    var tD = Math.round(es + iv + de);
    out.push({ mes: MA[ci], e: Math.round(es), i: Math.round(iv), d: Math.round(de), td: tD, cr: Math.round(mC), s: Math.round(mC - tD), real: hasR, cats: catBk });
  }
  return out;
}

// Variável lançado (sem parcelas) até o dia N do mês — pra comparar períodos iguais, não 1 dia × mês fechado
function calcVarAteDia(mData, dia) {
  return ((mData && mData.tx) || []).reduce(function(a, t) {
    if (t.src === "proj") return a;
    if (dia !== null && t.date) {
      var d = parseInt(String(t.date).slice(8, 10), 10);
      if (!isNaN(d) && d > dia) return a;
    }
    return a + myP(t);
  }, 0);
}

/* A receber por mês (caixa): partes divididas de compras no CARTÃO, no mês do settleMonth, + devedores manuais.
   Só cartão: a fatura sai CHEIA (gross) da conta e o reembolso entra depois. Não-cartão e fixas divididas já entram
   netados (myP / amount−spt) na despesa, então somar recebível deles duplicaria. */
function calcRecvByMonth(yrD, cfg, yr) {
  var paysList = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  var recv = {};
  eachBkt(yrD, function(mb3, bidx3) {
    ((mb3 && mb3.tx) || []).forEach(function(t) {
      if (creditClosingFor(t.payment, paysList) === null) return;
      if (gsp(t).length === 0) return;
      var smk = t.settleMonth || tk(yr, bidx3);
      recv[smk] = (recv[smk] || 0) + spt(t);
    });
    ((mb3 && mb3.debts) || []).forEach(function(d5) {
      recv[tk(yr, bidx3)] = (recv[tk(yr, bidx3)] || 0) + (d5.amount || 0);
    });
  });
  return recv;
}

// Caixa do mês (o que entra e sai da CONTA) — fonte única do fluxo de caixa no Dashboard e na Análise
function calcCaixaMes(yrD, cfg, yr, mi, recvMap) {
  var mb = bkt(yrD, mi) || { tx: [], cr: [] };
  var rec = ((cfg && cfg.salary) || 0) + (mb.cr || []).reduce(function(a, c) { return a + (c.amount || 0); }, 0);
  var recv = (recvMap || {})[tk(yr, mi)] || 0;
  var out = calcCashOutMonth(yrD, cfg, yr, mi);
  return { rec: rec, recv: recv, out: out, saldo: rec + recv - out };
}

/* ══ ASSISTENTE (Claude) — ferramentas que rodam no NAVEGADOR ══
   O servidor (api/assistente.js) só repassa a conversa; quando o Claude pede uma ferramenta, ela roda aqui,
   com o mesmo motor da tela (calcMes / calcCaixaMes / calcCicloVida). Assim a resposta nunca diverge do app.
   Tudo devolve objetos pequenos e arredondados — vão como texto pro modelo. */
function r2(v) { return Math.round((v || 0) * 100) / 100; }
function assistCatInfo(cats, id) {
  var c = (cats || []).find(function(x) { return x.id === id; });
  var p = c && c.parent ? (cats || []).find(function(x) { return x.id === c.parent; }) : null;
  return { nome: c ? (p ? p.name + " › " : "") + c.name : "Sem categoria", grupo: c ? c.group : "", pai: p ? p.id : (c ? c.id : "") };
}
// Fatura do cartão que VENCE no mês — mesmos números do Dashboard (calcInvoices) e do extrato caixa (calcCashDetailMonth).
// null quando não há cartão de crédito cadastrado. (2026-11-21: antes o assistente estimava a fatura por subtração.)
function assistFaturaMes(yrD, cfg, yr, mi) {
  var pays = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  if (!pays.some(function(p) { return p && p.type === "credito"; })) return null;
  var inv = calcInvoices(yrD, yr, pays)[tk(yr, mi)] || { gross: 0, net: 0, parc: 0 };
  var det = calcCashDetailMonth(yrD, cfg, yr, mi);
  var fxCartao = (det.fxCartao || []).reduce(function(a, f) { return a + fxMine(f); }, 0);
  return {
    vence_em: tk(yr, mi),
    valor_cheio: r2(inv.gross), // o que o banco cobra
    sua_parte: r2(inv.net), // sem as partes divididas e os reembolsos
    parcelado: r2(inv.parc || 0),
    fixas_no_cartao_previstas: fxCartao > 0 ? r2(fxCartao) : null, // fatura ainda sem compra real: o caixa soma as fixas de cartão
    sua_parte_no_caixa: r2(det.cartaoTot), // o que o "sai" do caixa conta para o cartão neste mês
  };
}
function assistContaMes(yrD, cfg, yr, mi, recvMap) {
  var cats = (cfg && cfg.categories) ? cfg.categories : DC;
  var cm = calcMes(yrD, cfg, yr, mi);
  var cx = calcCaixaMes(yrD, cfg, yr, mi, recvMap);
  var porCat = {};
  (((bkt(yrD, mi) || {}).tx) || []).forEach(function(t) {
    var info = assistCatInfo(cats, t.cat);
    var pc = (cats.find(function(x) { return x.id === info.pai; }) || {}).name || info.nome;
    porCat[pc] = (porCat[pc] || 0) + myP(t);
  });
  return {
    mes: tk(yr, mi), situacao: cm.estado === "atual" ? "mês em andamento" : cm.estado === "fechado" ? "mês fechado" : "mês futuro",
    renda: r2(cm.renda), fixas: r2(cm.fixasTot), poupanca_dentro_das_fixas: r2(cm.poupanca), parcelas: r2(cm.parcelas),
    variavel_lancado: r2(cm.variavel), pode_gastar: r2(cm.podeGastar),
    por_dia: cm.diasRest > 0 ? r2(cm.porDia) : null, dias_restantes: cm.diasRest,
    ritmo: cm.estado === "atual" ? (cm.ritmo > 1 ? "acima do ritmo em " + fmt(cm.ritmo) : "no ritmo, folga de " + fmt(-cm.ritmo)) : null,
    caixa: { entra: r2(cx.rec), a_receber: r2(cx.recv), sai: r2(cx.out), saldo_na_conta: r2(cx.saldo) },
    fatura_cartao: assistFaturaMes(yrD, cfg, yr, mi),
    gasto_por_categoria: Object.keys(porCat).map(function(k) { return { categoria: k, valor: r2(porCat[k]) }; })
      .filter(function(x) { return x.valor > 0; }).sort(function(a, b) { return b.valor - a.valor; }).slice(0, 15),
    fixas_detalhe: cm.fixas.map(function(x) {
      return { nome: x.f.name, valor_no_mes: r2(x.resta), valor_cheio: r2(fxMine(x.f)), teto: !!x.f.teto, investimento: x.invest };
    }),
  };
}
function assistLancamentos(mData, cfg, categoria, busca) {
  var cats = (cfg && cfg.categories) ? cfg.categories : DC;
  var cq = categoria ? chatNorm(categoria).trim() : "";
  var bq = busca ? chatNorm(busca).trim() : "";
  var lista = ((mData && mData.tx) || []).filter(function(t) {
    if (cq) {
      var c = cats.find(function(x) { return x.id === t.cat; });
      var p = c && c.parent ? cats.find(function(x) { return x.id === c.parent; }) : null;
      var alvo = [t.cat, c && c.name, p && p.id, p && p.name].filter(Boolean).map(function(s) { return chatNorm(s); });
      if (!alvo.some(function(s) { return s === cq || s.indexOf(cq) >= 0; })) return false;
    }
    if (bq && chatNorm(t.desc).indexOf(bq) < 0) return false;
    return true;
  });
  var total = lista.reduce(function(a, t) { return a + myP(t); }, 0);
  var itens = lista.slice().sort(function(a, b) { return myP(b) - myP(a); }).slice(0, 60).map(function(t) {
    return { data: t.date ? String(t.date).slice(0, 10) : null, descricao: t.desc, valor_sua_parte: r2(myP(t)), valor_total: r2(t.amount),
      categoria: assistCatInfo(cats, t.cat).nome, pagamento: t.payment || "", parcela_projetada: t.src === "proj", reembolsado: !!t.reimbursed };
  });
  return { quantidade: lista.length, total_sua_parte: r2(total), lancamentos: itens, observacao: lista.length > 60 ? "Mostrando os 60 maiores." : null };
}
function assistResumoCiclo(r, cv) {
  var serie5 = r.serie.filter(function(s, i) { return i === r.serie.length - 1 || Math.round(s.idade) % 5 === 0; })
    .map(function(s) { return { idade: Math.floor(s.idade), patrimonio: Math.round(s.saldo) }; });
  return {
    premissas: { idade_atual: r.idade0, idade_aposentadoria: r.idadeApos, expectativa_de_vida: r.idadeFim, retorno_real_aa: cvNum(cv.retornoReal), yield_aa: cvNum(cv.yieldPct),
      renda_desejada_mes: cvNum(cv.rendaDesejada), renda_residual_mes: cvNum(cv.rendaResidual), aporte_mensal_hoje: r2(cvNum(cv.aporteBase)), patrimonio_inicial: r2(r.plInicial),
      estrategia: cv.estrategia, fases_de_aporte: (cv.aporteFases || []).length, eventos_programados: (cv.eventos || []).length },
    patrimonio_na_aposentadoria: Math.round(r.plApos), capital_necessario: Math.round(r.capitalNec), distancia_do_necessario: Math.round(r.distancia),
    meta_atingida_pct: Math.round(r.metaPct * 1000) / 10,
    idade_em_que_atinge_a_meta: r.idadeMeta === null ? null : Math.round(r.idadeMeta * 10) / 10,
    idade_em_que_o_dinheiro_acaba: r.idadeZera === null ? null : Math.round(r.idadeZera * 10) / 10,
    aporte_mensal_necessario: r.aporteExtra === null ? null : Math.round(Math.max(0, cvNum(cv.aporteBase) + r.aporteExtra)),
    retorno_real_necessario_aa: r.retornoNec === null ? null : Math.round(r.retornoNec * 1000) / 10,
    renda_sustentavel_mes: Math.round(r.rendaSustentavel), patrimonio_no_fim: Math.round(r.capitalFinal), total_aportado: Math.round(r.totalAportes),
    trajetoria: serie5,
  };
}
function assistCicloVida(cvBase, ov, refY, refM) {
  var base = calcCicloVida(cvBase, refY, refM);
  if (!ov) return assistResumoCiclo(base, cvBase);
  var cv2 = { ...cvBase };
  if (ov.idade_aposentadoria != null) cv2.idadeApos = ov.idade_aposentadoria;
  if (ov.renda_desejada != null) cv2.rendaDesejada = ov.renda_desejada;
  if (ov.aporte_mensal != null) cv2.aporteBase = ov.aporte_mensal;
  if (ov.retorno_real != null) cv2.retornoReal = ov.retorno_real;
  if (ov.yield != null) cv2.yieldPct = ov.yield;
  if (ov.patrimonio_inicial != null) cv2.plInicialResolvido = ov.patrimonio_inicial;
  if (ov.estrategia) cv2.estrategia = ov.estrategia;
  var sim = calcCicloVida(cv2, refY, refM);
  return {
    atual: assistResumoCiclo(base, cvBase), simulado: assistResumoCiclo(sim, { ...cv2, aporteBase: cv2.aporteBase }),
    observacao: (cvBase.aporteFases || []).length > 0 ? "As fases de aporte cadastradas continuam valendo a partir das datas delas." : null,
  };
}
function assistSimularCompra(yrD, cfg, yr, mo, inp) {
  var valor = Number(inp.valor_total); var n = Math.round(Number(inp.parcelas));
  if (!(valor > 0)) throw new Error("valor_total precisa ser maior que zero");
  if (!(n >= 1 && n <= 48)) throw new Error("parcelas precisa estar entre 1 e 48");
  var m = /^(\d{4})-(\d{2})$/.exec(String(inp.ano_mes_inicio || ""));
  // ini/i são índices da janela de meses: 0..11 = ano aberto, 12+ = ano seguinte (até onde o app carregou)
  var fim = yrD.length - 1;
  var mesIni = m ? parseInt(m[2], 10) - 1 : -1;
  var ini = (m && mesIni >= 0 && mesIni <= 11) ? (parseInt(m[1], 10) - yr) * 12 + mesIni : NaN;
  if (!(ini >= 0 && ini <= fim)) throw new Error("ano_mes_inicio precisa estar entre " + tk(yr, mo) + " e " + tk(yr, fim) + " (é até onde o app projeta)");
  if (ini < mo) throw new Error("o mês da compra não pode ser anterior ao mês aberto (" + tk(yr, mo) + ")");
  var pays = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  var cartao = pays.find(function(p) { return p && p.type === "credito"; });
  var usaCartao = inp.forma === "cartao" && !!cartao;
  var hoje = new Date();
  var dia = (tk(yr, ini) === tk(hoje.getFullYear(), hoje.getMonth())) ? hoje.getDate() : 10;
  var parcela = valor / n;
  var simD = yrD.map(function(mb, i) {
    var k = i - ini;
    if (k < 0 || k >= n) return mb;
    var t = { id: "sim-" + String(k), desc: "Simulação de compra", amount: parcela, cat: "compras", payment: usaCartao ? cartao.name : "PIX",
      date: tk(yr, i) + "-" + String(dia).padStart(2, "0") };
    if (k > 0) t.src = "proj";
    return { ...(mb || { cr: [], fs: {} }), tx: ((mb && mb.tx) || []).concat([t]) };
  });
  simD.prev = yrD.prev; // .map não leva os meses do ano anterior junto
  var recvMap = calcRecvByMonth(yrD, cfg, yr);
  var meses = [];
  // Até dezembro do ano aberto, ou um mês depois da última parcela (a fatura dela) se a compra cruza o ano
  var ate = Math.min(fim, Math.max(11, ini + n));
  for (var i = mo; i <= ate; i++) {
    var a = calcMes(yrD, cfg, yr, i); var b = calcMes(simD, cfg, yr, i);
    var ca = calcCaixaMes(yrD, cfg, yr, i, recvMap); var cb = calcCaixaMes(simD, cfg, yr, i, recvMap);
    meses.push({ mes: tk(yr, i), pode_gastar_antes: r2(a.podeGastar), pode_gastar_depois: r2(b.podeGastar),
      saldo_na_conta_antes: r2(ca.saldo), saldo_na_conta_depois: r2(cb.saldo) });
  }
  var pior = meses.reduce(function(p, x) { return !p || x.saldo_na_conta_depois < p.saldo_na_conta_depois ? x : p; }, null);
  var fora = Math.max(0, ini + n - yrD.length);
  return {
    compra: { valor_total: r2(valor), parcelas: n, valor_parcela: r2(parcela), forma: usaCartao ? "cartão (" + cartao.name + ")" : "pix/débito" },
    meses: meses, mes_mais_apertado_na_conta: pior,
    observacao: [fora > 0 ? String(fora) + " parcela(s) caem depois de " + tk(yr, fim) + " e não entram na projeção." : null,
      inp.forma === "cartao" && !cartao ? "Não há cartão de crédito cadastrado — simulei como pix." : null,
      "Os meses futuros ainda não têm gasto variável lançado; o pode gastar deles é o teto antes do dia a dia."].filter(Boolean).join(" "),
  };
}
// Fallback por recusa no meio da resposta: o que veio antes do último bloco "fallback" (pensamento e chamadas
// de ferramenta do modelo que recusou) não volta no histórico, conforme a regra da API
function assistLimparFallback(content) {
  var ult = -1;
  (content || []).forEach(function(b, i) { if (b && b.type === "fallback") ult = i; });
  if (ult < 0) return content || [];
  return content.filter(function(b, i) {
    return i > ult || !(b.type === "thinking" || b.type === "redacted_thinking" || b.type === "tool_use" || b.type === "server_tool_use");
  });
}
// Markdown mínimo da resposta (parágrafos, "- " em lista, **negrito**) montado como elementos React — sem innerHTML
function MdLite(props) {
  var inline = function(s, k) {
    return String(s).split(/(\*\*[^*]+\*\*)/g).map(function(part, j) {
      return /^\*\*[^*]+\*\*$/.test(part) ? <b key={k + "-" + j}>{part.slice(2, -2)}</b> : part;
    });
  };
  var out = []; var itens = [];
  var fecha = function(k) { if (itens.length) { out.push(<ul key={"u" + k} style={{ margin: "2px 0", paddingLeft: 18 }}>{itens}</ul>); itens = []; } };
  String(props.text || "").split("\n").forEach(function(l, i) {
    var b = /^\s*[-•]\s+(.*)$/.exec(l);
    if (b) { itens.push(<li key={i}>{inline(b[1], i)}</li>); return; }
    fecha(i);
    if (!l.trim()) { out.push(<div key={i} style={{ height: 6 }} />); return; }
    out.push(<div key={i}>{inline(l.replace(/^#+\s*/, ""), i)}</div>);
  });
  fecha("fim");
  return <>{out}</>;
}

/* ══ CICLO DE VIDA — motor de projeção patrimonial de longo prazo ══
   Tudo em valores REAIS (líquidos de inflação), capitalização MENSAL.
   Ordem dentro do mês: rende → aporta (ou saca) → aplica eventos do mês.
   Fases de aporte: a partir do mês `fromM` (offset a partir de hoje) vale aquele aporte/mês —
   é o que permite "zerei o aporte em 2028 pro financiamento e volto a investir em 2038".
   Eventos: impacto único no mês `atM` (entrada +, saída −), tipo a entrada do apartamento.
   Referência de modelo: relatório Ciclo de Vida (Suno) — mesmas fórmulas de renda/capital. */
var CV_DEFAULT = {
  idadeAtual: 33, idadeApos: 60, expectativa: 95,
  retornoReal: 7, yieldPct: 6,
  plInicial: "", // vazio = usa os ativos financeiros do PL
  aporteFases: [], eventos: [],
  rendaDesejada: 20000, rendaResidual: 0,
  estrategia: "preservacao", legadoValor: 0,
};
// Perfis de investidor do Ciclo de Vida da Suno (retorno real e yield, % a.a.). Conferidos em 2026-10-01
// reproduzindo os 4 exemplos do guia (Ana/Carlos/Regina/João) com este motor — batem na casa do milhar.
var CV_PERFIS = [
  { id: "conservador", nome: "Conservador", ret: 4, yld: 4 },
  { id: "moderado", nome: "Moderado", ret: 5, yld: 4.5 },
  { id: "arrojado", nome: "Arrojado", ret: 6.5, yld: 5.5 },
  { id: "sofisticado", nome: "Sofisticado", ret: 7, yld: 6 },
];
function cvMonthlyRate(annualPct) { return Math.pow(1 + (annualPct || 0) / 100, 1 / 12) - 1; }
// Offset em meses de uma chave "YYYY-MM" em relação ao mês de referência (hoje)
function cvOffsetOf(ym, refY, refM) {
  var s = String(ym || "");
  var p = s.split("-");
  if (p.length < 2) return null;
  var y = parseInt(p[0], 10); var m = parseInt(p[1], 10) - 1;
  if (isNaN(y) || isNaN(m)) return null;
  return (y - refY) * 12 + (m - refM);
}
function calcCicloVida(p, refY, refM) {
  var cv = { ...CV_DEFAULT, ...(p || {}) };
  var clampIdade = function(v, lo, hi) { var n = cvNum(v); if (n < lo) return lo; if (n > hi) return hi; return n; };
  var idade0 = clampIdade(cv.idadeAtual, 0, 110);
  var idadeApos = clampIdade(cv.idadeApos, idade0, 115);
  var idadeFim = Math.max(idadeApos + 1, clampIdade(cv.expectativa, idadeApos + 1, 120));
  var ir = cvMonthlyRate(cvNum(cv.retornoReal));
  var iy = cvMonthlyRate(cvNum(cv.yieldPct));
  var mApos = Math.round((idadeApos - idade0) * 12);
  var mFim = Math.round((idadeFim - idade0) * 12);
  var aporteBase = cvNum(cv.aporteBase);
  var saqueMes = Math.max(0, cvNum(cv.rendaDesejada) - cvNum(cv.rendaResidual));

  // Fases ordenadas por mês de início; antes da 1ª fase vale o aporte base
  var fases = (cv.aporteFases || []).map(function(f) {
    return { m: cvOffsetOf(f.ym, refY, refM), valor: cvNum(f.valor) };
  }).filter(function(f) { return f.m !== null; }).sort(function(a, b) { return a.m - b.m; });
  var aporteEmM = function(m) {
    var v = aporteBase;
    for (var i = 0; i < fases.length; i++) { if (fases[i].m <= m) v = fases[i].valor; else break; }
    return v;
  };
  // Eventos por mês
  var evPorM = {};
  var evList = (cv.eventos || []).map(function(e) {
    var m = cvOffsetOf(e.ym, refY, refM);
    var sinal = e.tipo === "entrada" ? 1 : -1;
    return { id: e.id, nome: e.nome, tipo: e.tipo, ym: e.ym, valor: cvNum(e.valor), m: m, sinal: sinal, idade: m === null ? null : idade0 + m / 12 };
  }).filter(function(e) { return e.m !== null && e.m >= 0 && e.m <= mFim; });
  evList.forEach(function(e) { evPorM[e.m] = (evPorM[e.m] || 0) + e.sinal * e.valor; });

  // Capital necessário na aposentadoria, conforme a estratégia de herança
  var nApos = mFim - mApos;
  var capitalNec;
  if (cv.estrategia === "consumir") {
    capitalNec = ir > 0 ? saqueMes * (1 - Math.pow(1 + ir, -nApos)) / ir : saqueMes * nApos;
  } else if (cv.estrategia === "legado") {
    var pvRenda = ir > 0 ? saqueMes * (1 - Math.pow(1 + ir, -nApos)) / ir : saqueMes * nApos;
    capitalNec = pvRenda + cvNum(cv.legadoValor) / Math.pow(1 + ir, nApos);
  } else {
    // preservação: vive só do rendimento (perpetuidade sobre o yield) — capital intacto pra herança
    capitalNec = iy > 0 ? saqueMes / iy : 0;
  }

  // Simulação (usada também pelas buscas de aporte/retorno necessários)
  var simular = function(pl0, aporteExtra, taxaMensal) {
    var saldo = pl0;
    var serie = [];
    var totalAp = 0; var totalRend = 0;
    // Já aposentado (mApos = 0): o loop começa em m = 1 e nunca passaria pelo mês da aposentadoria —
    // o patrimônio "na aposentadoria" é o de hoje, não o saldo do fim do horizonte
    var plNoApos = mApos <= 0 ? pl0 : null; var idadeZera = null;
    // "Idade p/ meta" (Suno): quando o patrimônio alcança o capital necessário, até a aposentadoria
    var idadeMeta = (capitalNec > 0 && pl0 >= capitalNec) ? idade0 : null;
    var anoAp = 0; var anoEv = 0;
    for (var m = 1; m <= mFim; m++) {
      var rend = saldo * taxaMensal;
      saldo += rend; totalRend += rend;
      if (m <= mApos) {
        var ap = Math.max(0, aporteEmM(m) + aporteExtra);
        saldo += ap; totalAp += ap; anoAp += ap;
      } else {
        // Não dá pra sacar o que não existe: o saldo para no zero em vez de virar dívida imaginária
        saldo -= Math.min(Math.max(saldo, 0), saqueMes);
      }
      if (evPorM[m]) { saldo += evPorM[m]; anoEv += evPorM[m]; }
      if (idadeMeta === null && m <= mApos && capitalNec > 0 && saldo >= capitalNec) idadeMeta = idade0 + m / 12;
      if (saldo <= 0 && idadeZera === null && m > mApos) idadeZera = idade0 + m / 12;
      if (m === mApos) plNoApos = saldo;
      if (m % 12 === 0 || m === mFim) {
        serie.push({ m: m, idade: idade0 + m / 12, ano: refY + Math.floor((refM + m) / 12), saldo: saldo, aportes: anoAp, eventos: anoEv });
        anoAp = 0; anoEv = 0;
      }
    }
    if (plNoApos === null) plNoApos = saldo;
    return { serie: serie, plApos: plNoApos, capitalFinal: saldo, totalAportes: totalAp, totalRend: totalRend, idadeZera: idadeZera, idadeMeta: idadeMeta };
  };

  var pl0 = cvNum(cv.plInicialResolvido);
  var base = simular(pl0, 0, ir);
  var rendaSustentavel = base.plApos * iy;

  // Aporte extra (constante, na fase de acumulação) que fecha a conta — busca binária
  var aporteExtra = null;
  if (mApos > 0) {
    var lo = -100000; var hi = 500000;
    for (var it = 0; it < 60; it++) {
      var mid = (lo + hi) / 2;
      if (simular(pl0, mid, ir).plApos < capitalNec) lo = mid; else hi = mid;
    }
    aporteExtra = (lo + hi) / 2;
  }
  // Retorno real que fecharia a conta mantendo o aporte atual
  var retornoNec = null;
  if (mApos > 0) {
    var rlo = 0; var rhi = 0.40;
    for (var it2 = 0; it2 < 60; it2++) {
      var rmid = (rlo + rhi) / 2;
      if (simular(pl0, 0, cvMonthlyRate(rmid * 100)).plApos < capitalNec) rlo = rmid; else rhi = rmid;
    }
    retornoNec = (rlo + rhi) / 2;
  }

  // Trajetória "no alvo": mesmo plano com o aporte extra que faz bater o capital necessário
  var serieIdeal = (aporteExtra !== null) ? simular(pl0, aporteExtra, ir).serie : [];

  return {
    idade0: idade0, idadeApos: idadeApos, idadeFim: idadeFim,
    serie: base.serie, serieIdeal: serieIdeal, plInicial: pl0, plApos: base.plApos, capitalFinal: base.capitalFinal,
    totalAportes: base.totalAportes, totalRend: base.totalRend, idadeZera: base.idadeZera, idadeMeta: base.idadeMeta,
    capitalNec: capitalNec, distancia: base.plApos - capitalNec,
    metaPct: capitalNec > 0 ? base.plApos / capitalNec : 0,
    rendaSustentavel: rendaSustentavel, saqueMes: saqueMes,
    aporteExtra: aporteExtra, retornoNec: retornoNec,
    eventos: evList.sort(function(a, b) { return a.m - b.m; }),
    aporteEmM: aporteEmM, mApos: mApos, mFim: mFim,
  };
}
function cvNum(v) {
  if (typeof v === "number") return isNaN(v) ? 0 : v;
  var n = parseFloat(String(v == null ? "" : v).replace(/\./g, "").replace(",", "."));
  return isNaN(n) ? 0 : n;
}

/* ══ PRUMO DESIGN SYSTEM — TOKENS + CLASSES ══ */
var PRUMO_TOKENS = `
:root {
  --bg: oklch(0.985 0.004 80);
  --surface: oklch(1 0 0);
  --surface-2: oklch(0.965 0.006 80);
  --ink: oklch(0.22 0.02 250);
  --ink-2: oklch(0.42 0.025 250);
  --ink-3: oklch(0.62 0.02 250);
  --ink-4: oklch(0.82 0.012 250);
  --line: oklch(0.92 0.008 80);
  --line-2: oklch(0.88 0.01 80);
  --brand: oklch(0.38 0.07 235);
  --brand-2: oklch(0.30 0.075 235);
  --brand-tint: oklch(0.96 0.022 235);
  --accent: oklch(0.72 0.13 75);
  --accent-2: oklch(0.62 0.14 65);
  --accent-tint: oklch(0.96 0.04 75);
  --pos: oklch(0.58 0.13 155);
  --pos-tint: oklch(0.96 0.035 155);
  --warn: oklch(0.72 0.13 75);
  --neg: oklch(0.58 0.16 25);
  --neg-tint: oklch(0.96 0.035 25);
  --r-s: 10px; --r-m: 14px; --r-l: 20px; --r-pill: 999px;
  --shadow-1: 0 1px 2px oklch(0.22 0.02 250 / 0.04);
  --shadow-2: 0 4px 14px oklch(0.22 0.02 250 / 0.06);
  --shadow-3: 0 12px 40px oklch(0.22 0.02 250 / 0.10);
  --brand-line: oklch(0.38 0.07 235 / .2);
  --pos-line: oklch(0.58 0.13 155 / .2);
  --pos-line-strong: oklch(0.58 0.13 155 / .3);
  --neg-line: oklch(0.58 0.16 25 / .2);
  --warn-line: oklch(0.62 0.14 65 / .2);
  --glass: oklch(1 0 0 / .92);
  --scrim: oklch(0.22 0.02 250 / .35);
  --sheet-shadow: 0 -10px 40px oklch(0.22 0.02 250 / .15);
  --focus-ring: oklch(0.38 0.07 235 / .12);
  --on-accent: oklch(0.22 0.04 60);
  --surface-warn: #FFF8E7;
  --brand-soft: oklch(0.78 0.04 235);
  --ink-soft: oklch(0.78 0.015 250);
  --accent-soft: oklch(0.88 0.06 75);
  --g-ess: #1B5FAA; --g-inv: #1A3A5C; --g-des: #9A7420;
  --cat-0: #1B5FAA; --cat-1: #9A7420; --cat-2: #B0532F; --cat-3: #4C7A4C; --cat-4: #1A3A5C;
  --cat-5: #7A4C7A; --cat-6: #2F7E78; --cat-7: #A84860; --cat-8: #6E7F3C; --cat-9: #8A6FB0;
  --cat-outros: #94A3B8;
  --f-ui: 'Inter', system-ui, sans-serif;
  --f-display: 'Inter', system-ui, sans-serif;
  --f-mono: 'JetBrains Mono', ui-monospace, monospace;
  --sb: 240px;
  color-scheme: light;
}
[data-theme="dark"] {
  --bg: oklch(0.16 0.02 250);
  --surface: oklch(0.205 0.025 250);
  --surface-2: oklch(0.255 0.027 250);
  --ink: oklch(0.93 0.01 250);
  --ink-2: oklch(0.78 0.018 250);
  --ink-3: oklch(0.60 0.022 250);
  --ink-4: oklch(0.40 0.02 250);
  --line: oklch(0.28 0.025 250);
  --line-2: oklch(0.33 0.025 250);
  --brand: oklch(0.72 0.09 235);
  --brand-2: oklch(0.80 0.08 235);
  --brand-tint: oklch(0.26 0.05 235);
  --accent: oklch(0.78 0.12 80);
  --accent-2: oklch(0.83 0.12 85);
  --accent-tint: oklch(0.27 0.05 80);
  --pos: oklch(0.74 0.13 155);
  --pos-tint: oklch(0.25 0.045 155);
  --warn: oklch(0.78 0.12 80);
  --neg: oklch(0.72 0.15 25);
  --neg-tint: oklch(0.26 0.05 25);
  --shadow-1: 0 1px 2px oklch(0 0 0 / 0.3);
  --shadow-2: 0 4px 14px oklch(0 0 0 / 0.35);
  --shadow-3: 0 12px 40px oklch(0 0 0 / 0.45);
  --brand-line: oklch(0.72 0.09 235 / .3);
  --pos-line: oklch(0.74 0.13 155 / .3);
  --pos-line-strong: oklch(0.74 0.13 155 / .4);
  --neg-line: oklch(0.72 0.15 25 / .3);
  --warn-line: oklch(0.78 0.12 80 / .3);
  --glass: oklch(0.16 0.02 250 / .88);
  --scrim: oklch(0 0 0 / .5);
  --sheet-shadow: 0 -10px 40px oklch(0 0 0 / .5);
  --focus-ring: oklch(0.72 0.09 235 / .25);
  --on-accent: oklch(0.20 0.045 80);
  --surface-warn: oklch(0.26 0.05 80);
  --brand-soft: oklch(0.42 0.05 235);
  --ink-soft: oklch(0.42 0.02 250);
  --accent-soft: oklch(0.45 0.06 80);
  --g-ess: #5D9BE0; --g-inv: #7E9FC7; --g-des: #D4A94E;
  --cat-0: #5D9BE0; --cat-1: #D4A94E; --cat-2: #E08A63; --cat-3: #7FB57F; --cat-4: #7E9FC7;
  --cat-5: #B585B5; --cat-6: #63B5AE; --cat-7: #D9829A; --cat-8: #A6B96E; --cat-9: #B49FD6;
  --cat-outros: #7C8BA1;
  color-scheme: dark;
}
[data-theme="dark"] .prumo-root { color: var(--ink); }
html { background: var(--bg, #F5F0E8); }
.prumo-root, .prumo-root * { box-sizing: border-box; }
.prumo-root { font-family: var(--f-ui); color: var(--ink); -webkit-font-smoothing: antialiased; }
.prumo-root button { font-family: var(--f-ui); }

/* SHELL ──────────────────────────────────────────── */
.prumo-shell { display: grid; grid-template-columns: 1fr; min-height: 100vh; background: var(--bg); }
.prumo-sidebar { display: none; }
.prumo-main { padding: 18px 16px 100px; min-width: 0; }
.prumo-mobile-header { display: flex; justify-content: space-between; align-items: center; padding: 18px 18px 8px; background: var(--bg); }
.prumo-mobile-header .greet { font-size: 11px; color: var(--ink-3); font-weight: 500; }
.prumo-mobile-header .title { font-family: var(--f-display); font-size: 26px; font-weight: 500; letter-spacing: -.015em; line-height: 1.1; color: var(--ink); }
.prumo-avatar { width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(135deg, var(--brand) 0%, var(--accent) 100%); display: flex; align-items: center; justify-content: center; color: var(--surface); font-weight: 700; font-size: 13px; flex-shrink: 0; cursor: pointer; box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--accent); }
.prumo-theme-btn { width: 34px; height: 34px; border-radius: 50%; background: var(--surface); border: 1px solid var(--line); color: var(--ink-2); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; font-size: 15px; line-height: 1; flex-shrink: 0; transition: background .15s; }
.prumo-theme-btn:hover { background: var(--surface-2); }
.prumo-topbar { display: none; }
.prumo-month-mobile { display: flex; align-items: center; justify-content: center; gap: 14px; margin: 0 18px 14px; padding: 8px 12px; background: var(--surface); border-radius: var(--r-pill); border: 1px solid var(--line); }
.prumo-month-mobile button { background: var(--surface-2); border: none; width: 26px; height: 26px; border-radius: 50%; cursor: pointer; color: var(--ink-2); font-size: 12px; font-weight: 700; }
.prumo-month-mobile span { font-family: var(--f-mono); font-size: 11px; letter-spacing: .12em; color: var(--ink); font-weight: 600; text-transform: uppercase; }
.prumo-quick-add { display: none; }

/* TABBAR / FAB MOBILE ───────────────────────────── */
.prumo-tabbar { position: fixed; bottom: 0; left: 0; right: 0; height: 76px; padding: 8px 8px 18px; background: var(--glass); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-top: 1px solid var(--line); display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; z-index: 40; }
.prumo-tab { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; cursor: pointer; color: var(--ink-3); padding: 4px 0; background: transparent; border: none; }
.prumo-tab .ico { font-size: 18px; line-height: 1; }
.prumo-tab .lbl-t { font-size: 9px; font-weight: 600; }
.prumo-tab.active { color: var(--accent-2); }
.prumo-tab.active::after { content: ''; width: 16px; height: 2px; background: var(--accent-2); border-radius: 1px; margin-top: 1px; }

/* CARDS ─────────────────────────────────────────── */
.prumo-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-l); padding: 18px; margin-bottom: 12px; }
.prumo-card.l-brand { border-left: 3px solid var(--brand); }
.prumo-card.l-pos { border-left: 3px solid var(--pos); }
.prumo-card.l-warn { border-left: 3px solid var(--warn); }
.prumo-card.l-neg { border-left: 3px solid var(--neg); }
.prumo-card.l-accent { border-left: 3px solid var(--accent); }
.prumo-card-hd { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; }

/* TYPO ──────────────────────────────────────────── */
.prumo-lbl { font-family: var(--f-mono); font-size: 9px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-3); font-weight: 500; margin-bottom: 4px; }
.prumo-cap { font-size: 12px; color: var(--ink-3); font-family: var(--f-ui); }
.prumo-big { font-family: var(--f-display); font-size: 30px; font-weight: 700; font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; letter-spacing: -.02em; line-height: 1; color: var(--ink); }
.prumo-big.brand { color: var(--brand); }
.prumo-big.pos { color: var(--pos); }
.prumo-big.neg { color: var(--neg); }
.prumo-big.accent { color: var(--accent-2); }
.prumo-big sup { font-size: 60%; color: var(--ink-3); font-weight: 500; }
.prumo-num { font-family: var(--f-mono); font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; font-weight: 600; }

/* CHIPS ─────────────────────────────────────────── */
.prumo-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: var(--r-pill); font-size: 11px; font-weight: 600; background: var(--surface-2); color: var(--ink-2); border: 1px solid var(--line); white-space: nowrap; }
.prumo-chip.pos { background: var(--pos-tint); color: var(--pos); border-color: var(--pos-line); }
.prumo-chip.neg { background: var(--neg-tint); color: var(--neg); border-color: var(--neg-line); }
.prumo-chip.warn { background: var(--accent-tint); color: var(--accent-2); border-color: var(--warn-line); }
.prumo-chip.brand { background: var(--brand-tint); color: var(--brand); border-color: var(--brand-line); }

/* METER ─────────────────────────────────────────── */
.prumo-meter { height: 6px; background: var(--surface-2); border-radius: 3px; overflow: hidden; }
.prumo-meter > i { display: block; height: 100%; border-radius: 3px; transition: width .4s ease; }

/* RING / DONUT ──────────────────────────────────── */
.prumo-ring-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.prumo-ring-card { background: var(--surface-2); border-radius: var(--r-m); padding: 11px 8px; text-align: center; border: 1px solid var(--line); }
.prumo-ring-svg { width: 56px; height: 56px; margin: 0 auto 4px; display: block; }
.prumo-ring-lbl { font-size: 10px; color: var(--ink-3); font-weight: 600; }
.prumo-ring-val { font-family: var(--f-display); font-size: 16px; font-weight: 600; color: var(--ink); }

/* TX ROW ────────────────────────────────────────── */
.prumo-tx { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.prumo-tx:last-child { border-bottom: none; }
.prumo-tx-icon { width: 36px; height: 36px; border-radius: var(--r-s); background: var(--surface-2); display: flex; align-items: center; justify-content: center; font-size: 15px; flex-shrink: 0; }
.prumo-tx-meat { flex: 1; min-width: 0; }
.prumo-tx-desc { font-size: 13px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.prumo-tx-meta { font-size: 10px; color: var(--ink-3); margin-top: 1px; }
.prumo-tx-amt { font-family: var(--f-mono); font-size: 13px; font-weight: 600; color: var(--ink); font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; }
.prumo-tx-amt.in { color: var(--pos); }
.prumo-section-h { font-family: var(--f-mono); font-size: 9px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-3); margin: 14px 0 4px; display: flex; justify-content: space-between; font-weight: 500; }

/* BUTTONS ───────────────────────────────────────── */
.prumo-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 14px; border-radius: var(--r-pill); font-size: 12px; font-weight: 600; border: 1px solid transparent; cursor: pointer; font-family: var(--f-ui); }
.prumo-btn.brand { background: var(--ink); color: var(--surface); }
.prumo-btn.ghost { background: transparent; color: var(--ink); border-color: var(--line-2); }
.prumo-btn.accent { background: var(--accent); color: var(--on-accent); }

/* MOBILE MORE SHEET ─────────────────────────────── */
.prumo-sheet-overlay { position: fixed; inset: 0; background: var(--scrim); z-index: 50; }
.prumo-sheet { position: fixed; left: 0; right: 0; bottom: 0; background: var(--surface); border-radius: 28px 28px 0 0; padding: 6px 18px 28px; box-shadow: var(--sheet-shadow); z-index: 51; max-height: 80vh; overflow-y: auto; }
.prumo-sheet-handle { width: 36px; height: 4px; background: var(--line-2); border-radius: 2px; margin: 4px auto 14px; }
.prumo-sheet-h { font-family: var(--f-display); font-size: 20px; font-weight: 500; margin-bottom: 4px; color: var(--ink); }
.prumo-sheet-sub { font-size: 11px; color: var(--ink-3); margin-bottom: 14px; }
.prumo-sheet-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.prumo-sheet-item { display: flex; align-items: center; gap: 10px; padding: 12px 14px; background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--r-m); cursor: pointer; font-size: 13px; font-weight: 600; color: var(--ink); font-family: var(--f-ui); text-align: left; }
.prumo-sheet-item.active { background: var(--ink); color: var(--surface); border-color: var(--ink); }

/* DEVEDOR ROW ────────────────────────────────────── */
.prumo-dev { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.prumo-dev:last-child { border-bottom: none; }
.prumo-dev-av { width: 32px; height: 32px; border-radius: 50%; background: var(--brand-tint); color: var(--brand); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12px; flex-shrink: 0; }

/* ANNUAL CHART ────────────────────────────────── */
.prumo-yr { display: flex; align-items: stretch; gap: 4px; height: 200px; padding: 22px 0 0; }
.prumo-yr-col { flex: 1; display: flex; flex-direction: column; align-items: center; cursor: pointer; position: relative; height: 100%; min-width: 0; }
.prumo-yr-col .prumo-yr-spacer { flex: 1; width: 100%; display: flex; flex-direction: column; justify-content: flex-end; min-height: 0; }
.prumo-yr-stack { width: 100%; display: flex; flex-direction: column-reverse; border-radius: 4px 4px 0 0; overflow: hidden; transition: outline 120ms; min-height: 4px; }
.prumo-yr-stack > i { display: block; min-height: 1px; }
.prumo-yr-col:hover .prumo-yr-stack, .prumo-yr-col.active .prumo-yr-stack { outline: 2px solid var(--ink); outline-offset: 1px; }
.prumo-yr-mes { font-size: 9px; color: var(--ink-3); margin-top: 4px; font-weight: 600; }
.prumo-yr-mes.cur { color: var(--ink); font-weight: 800; }
.prumo-yr-val { font-family: var(--f-mono); font-size: 9px; color: var(--ink-3); margin-bottom: 4px; font-weight: 500; font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; min-height: 12px; visibility: hidden; }
.prumo-yr-val.show { visibility: visible; }

/* DASH GRID — mobile first (DECLARADO ANTES de qualquer media query) */
.prumo-dash-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
.prumo-dash-grid .full { grid-column: 1 / -1; }
.prumo-dash-grid .span2 { grid-column: 1 / -1; }

/* DESKTOP ≥ 1100px ──────────────────────────────── */
@media (min-width: 1100px) {
  .prumo-shell { grid-template-columns: var(--sb) 1fr; }
  .prumo-sidebar { display: block; background: var(--surface); border-right: 1px solid var(--line); padding: 22px 14px; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
  .prumo-sb-logo { display: flex; align-items: baseline; gap: 8px; padding: 0 8px 22px; }
  .prumo-sb-logo .glyph { width: 18px; height: 18px; border-radius: 50%; background: var(--ink); display: inline-flex; align-items: center; justify-content: center; }
  .prumo-sb-logo .glyph::after { content: ''; width: 5px; height: 5px; background: var(--accent); border-radius: 50%; }
  .prumo-sb-logo .word { font-family: var(--f-display); font-size: 20px; font-weight: 500; letter-spacing: -.015em; color: var(--ink); }
  .prumo-sb-section { font-family: var(--f-mono); font-size: 9px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-3); padding: 12px 10px 6px; font-weight: 500; }
  .prumo-sb-item { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 8px; color: var(--ink-2); cursor: pointer; font-size: 13px; font-weight: 500; background: transparent; border: none; width: 100%; text-align: left; font-family: var(--f-ui); }
  .prumo-sb-item:hover { background: var(--surface-2); color: var(--ink); }
  .prumo-sb-item.active { background: var(--ink); color: var(--surface); }
  .prumo-sb-item .ico { font-size: 14px; width: 18px; text-align: center; }
  .prumo-sb-item .badge { margin-left: auto; background: var(--accent); color: var(--on-accent); font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; }
  .prumo-sb-foot { margin-top: 18px; padding: 12px; background: var(--surface-2); border-radius: 12px; display: flex; align-items: center; gap: 10px; }
  .prumo-sb-foot .av { width: 32px; height: 32px; border-radius: 50%; background: linear-gradient(135deg, var(--brand), var(--accent)); color: var(--surface); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; box-shadow: 0 0 0 2px var(--surface-2), 0 0 0 3.5px var(--accent); }
  .prumo-sb-foot .nm { font-size: 12px; font-weight: 600; color: var(--ink); }
  .prumo-sb-foot .em { font-size: 10px; color: var(--ink-3); }

  .prumo-main { padding: 26px 36px 40px; }
  .prumo-mobile-header { display: none; }
  .prumo-month-mobile { display: none; }
  .prumo-tabbar { display: none; }
  .prumo-topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 22px; }
  .prumo-topbar h1 { font-family: var(--f-display); font-size: 32px; font-weight: 700; letter-spacing: -.02em; margin: 0; color: var(--ink); }
  .prumo-topbar .greet { font-size: 12px; color: var(--ink-3); margin-bottom: 2px; }
  .prumo-topbar-r { display: flex; gap: 12px; align-items: center; }
  .prumo-month-pill { display: inline-flex; align-items: center; gap: 14px; padding: 7px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-pill); }
  .prumo-month-pill button { background: var(--surface-2); border: none; width: 24px; height: 24px; border-radius: 50%; cursor: pointer; color: var(--ink-2); font-weight: 700; font-size: 11px; }
  .prumo-month-pill span { font-family: var(--f-mono); font-size: 11px; letter-spacing: .12em; font-weight: 600; text-transform: uppercase; color: var(--ink); }
  .prumo-quick-add { display: flex; align-items: center; gap: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-pill); padding: 4px 4px 4px 16px; margin-bottom: 22px; box-shadow: var(--shadow-1); cursor: pointer; }
  .prumo-quick-add .ico-q { color: var(--ink-3); font-size: 16px; }
  .prumo-quick-add .qa-text { flex: 1; font-size: 13px; color: var(--ink-3); padding: 10px 0; }
  .prumo-quick-add .kbd { font-family: var(--f-mono); font-size: 10px; padding: 3px 6px; background: var(--surface-2); border: 1px solid var(--line); border-radius: 5px; color: var(--ink-3); }

  /* DASHBOARD GRID DESKTOP — overrides do mobile */
  .prumo-dash-grid { grid-template-columns: 2fr 1fr 1fr; gap: 16px; align-items: start; }
  .prumo-dash-grid .span2 { grid-column: span 2; }
  .prumo-card { padding: 20px; }
  .prumo-big { font-size: 38px; }
  .prumo-ring-svg { width: 64px; height: 64px; margin: 0 auto 6px; }
  .prumo-ring-card { padding: 14px 10px; }
  .prumo-ring-lbl { font-size: 11px; }
  .prumo-ring-val { font-size: 22px; font-weight: 600; }
  .prumo-yr { height: 280px; padding-top: 30px; gap: 8px; }
  .prumo-yr-mes { font-size: 11px; }
  .prumo-yr-val { font-size: 11px; min-height: 14px; visibility: visible; }
}

/* TOOLTIP ──────────────────────────────────────── */
.prumo-tip { position: absolute; bottom: 100%; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 10px 12px; box-shadow: var(--shadow-2); z-index: 20; min-width: 200px; white-space: nowrap; margin-bottom: 6px; pointer-events: auto; }

/* INPUTS PRUMO ──────────────────────────────────── */
.prumo-input { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 11px 13px; font-family: var(--f-ui); font-size: 14px; color: var(--ink); outline: none; transition: border-color .15s, box-shadow .15s; width: 100%; -webkit-appearance: none; appearance: none; }
.prumo-input:focus { border-color: var(--brand); box-shadow: 0 0 0 3px var(--focus-ring); }
.prumo-input::placeholder { color: var(--ink-3); }
.prumo-input.mono { font-family: var(--f-mono); font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; }
.prumo-input.right { text-align: right; }
select.prumo-input { background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='%2362728a' d='M0 0l5 6 5-6z'/></svg>"); background-repeat: no-repeat; background-position: right 14px center; padding-right: 32px; cursor: pointer; }
/* Combobox de categoria: digita pra filtrar em vez de rolar o select nativo */
.prumo-combo-input { background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='%2362728a' d='M0 0l5 6 5-6z'/></svg>"); background-repeat: no-repeat; background-position: right 14px center; padding-right: 32px; text-overflow: ellipsis; }
.prumo-combo-list { position: fixed; z-index: 200; background: var(--surface); border: 1px solid var(--line-2); border-radius: 12px; box-shadow: var(--shadow-3); overflow-y: auto; padding: 4px; font-family: var(--f-ui); }
.prumo-combo-grp { font-family: var(--f-mono); font-size: 9px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-3); padding: 8px 10px 4px; font-weight: 600; }
.prumo-combo-opt { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; font-size: 13px; color: var(--ink); cursor: pointer; }
.prumo-combo-opt.sub { padding-left: 26px; color: var(--ink-2); }
.prumo-combo-opt.main { font-weight: 600; }
.prumo-combo-opt.active { background: var(--brand-tint); color: var(--brand); }
.prumo-combo-opt.sel { box-shadow: inset 3px 0 0 var(--brand); }
.prumo-combo-empty { padding: 12px 10px; font-size: 12px; color: var(--ink-3); }

.prumo-form { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
.prumo-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.prumo-grid-3 { display: grid; grid-template-columns: 2fr 1fr 1.2fr auto; gap: 8px; align-items: stretch; }
@media (max-width: 600px) { .prumo-grid-3 { grid-template-columns: 1fr 1fr; } }

.prumo-check { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; color: var(--ink-2); font-family: var(--f-ui); user-select: none; }
.prumo-check input { width: 18px; height: 18px; accent-color: var(--brand); cursor: pointer; margin: 0; }

.prumo-form-err { font-size: 12px; font-weight: 600; color: var(--neg); padding: 6px 10px; background: var(--neg-tint); border-radius: 8px; }

.prumo-cred-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
.prumo-cred-row:last-child { border-bottom: none; }
.prumo-cred-tag { display: inline-block; padding: 2px 8px; background: var(--brand-tint); color: var(--brand); border-radius: 999px; font-size: 10px; font-weight: 600; font-family: var(--f-mono); letter-spacing: .05em; text-transform: uppercase; }

.prumo-csv-row { padding: 14px 0; border-bottom: 1px solid var(--line); }
.prumo-csv-row:last-child { border-bottom: none; }
.prumo-tag-mono { display: inline-block; padding: 2px 7px; background: var(--surface-2); color: var(--ink-3); border-radius: 6px; font-size: 10px; font-weight: 500; font-family: var(--f-mono); margin-right: 4px; }
.prumo-tag-mono.acc { background: var(--accent-tint); color: var(--accent-2); }

.prumo-btn-add { width: 44px; height: 44px; border-radius: 50%; background: var(--brand); color: var(--surface); border: none; font-size: 22px; font-weight: 300; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; align-self: stretch; }
.prumo-btn-add:disabled { opacity: .4; cursor: not-allowed; }

.prumo-icon-x { cursor: pointer; color: var(--neg); width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; line-height: 1; background: transparent; border: 1px solid transparent; transition: background .15s; }
.prumo-icon-x:hover { background: var(--neg-tint); border-color: var(--neg-line); }

@media (min-width: 1100px) {
  .prumo-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; align-items: start; }
  .prumo-form-grid .full { grid-column: 1 / -1; }
}

/* MINI STAT (caixinha de número compacta) ─────── */
.prumo-mini-stat { background: var(--surface-2); border: 1px solid var(--line); border-radius: 10px; padding: 9px 11px; text-align: center; }
.prumo-mini-stat .lbl { font-family: var(--f-mono); font-size: 9px; color: var(--ink-3); letter-spacing: .12em; text-transform: uppercase; font-weight: 500; margin-bottom: 3px; }
.prumo-mini-stat .val { font-family: var(--f-display); font-size: 14px; font-weight: 700; color: var(--ink); font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; }
.prumo-mini-stat .val.pos { color: var(--pos); }
.prumo-mini-stat .val.neg { color: var(--neg); }
.prumo-mini-stat .val.brand { color: var(--brand); }
.prumo-mini-stat .val.warn { color: var(--accent-2); }
.prumo-mini-stat-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.prumo-mini-stat-row.cols-2 { grid-template-columns: 1fr 1fr; }

/* DATA TABLE (tabela anual) ────────────────────── */
.prumo-data-table { width: 100%; border-collapse: collapse; font-size: 11px; font-family: var(--f-mono); font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; }
.prumo-data-table th { padding: 6px 4px; text-align: center; color: var(--ink-3); border-bottom: 1px solid var(--line); font-weight: 500; letter-spacing: .05em; text-transform: uppercase; font-size: 9px; }
.prumo-data-table td { padding: 6px 4px; text-align: center; border-bottom: 1px solid var(--line); color: var(--ink-2); }
.prumo-data-table th.cur, .prumo-data-table td.cur { color: var(--ink); font-weight: 700; }
.prumo-data-table .row-lbl { font-family: var(--f-ui); text-align: left; font-weight: 600; font-size: 10px; }
.prumo-data-table .pos { color: var(--pos); }
.prumo-data-table .neg { color: var(--neg); }
.prumo-data-table .brand { color: var(--brand); }

/* COMPARE ROWS (barras horizontais comparativo) ─ */
.prumo-cmp-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.prumo-cmp-row:last-child { border-bottom: none; }
.prumo-cmp-bar-wrap { flex: 1; height: 22px; background: var(--surface-2); border-radius: 5px; overflow: hidden; position: relative; min-width: 110px; }
.prumo-cmp-bar { height: 100%; border-radius: 5px; display: flex; align-items: center; padding-left: 8px; transition: width .4s ease; min-width: 100px; box-sizing: border-box; }
.prumo-cmp-bar-lbl { font-size: 10px; color: var(--surface); font-weight: 600; font-family: var(--f-mono); white-space: nowrap; }

/* SIM CHART (saldo positivo/negativo) ──────────── */
.prumo-sim-bars { display: flex; align-items: center; gap: 2px; height: 80px; }
.prumo-sim-col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: center; }
.prumo-sim-half { width: 100%; display: flex; flex-direction: column; }
.prumo-sim-axis { width: 100%; height: 1px; background: var(--line-2); }
.prumo-sim-bar-pos { width: 100%; background: var(--pos); border-radius: 2px 2px 0 0; }
.prumo-sim-bar-neg { width: 100%; background: var(--neg); border-radius: 0 0 2px 2px; }

/* IF MILESTONES (refeito v2 — limpo e bem posicionado) ─ */
.prumo-if-wrap { padding: 4px 0 0; }
.prumo-if-bar { position: relative; height: 14px; background: var(--surface-2); border-radius: 7px; overflow: visible; }
.prumo-if-track { position: absolute; inset: 0; border-radius: 7px; overflow: hidden; }
.prumo-if-fill { height: 100%; background: linear-gradient(90deg, var(--brand), var(--accent)); border-radius: 7px; transition: width .8s ease; }
.prumo-if-fill.full { background: var(--pos); }
.prumo-if-pointer { position: absolute; top: -4px; bottom: -4px; width: 4px; background: var(--ink); border-radius: 2px; transform: translateX(-50%); transition: left .8s ease; box-shadow: 0 0 0 3px var(--surface); z-index: 2; }
.prumo-if-marks { position: relative; height: 28px; margin-top: 10px; }
.prumo-if-mark-pos { position: absolute; top: 0; transform: translateX(-50%); text-align: center; }
.prumo-if-mark-pos .tick { width: 1px; height: 5px; background: var(--line-2); margin: 0 auto 3px; }
.prumo-if-mark-pos .lbl { font-family: var(--f-mono); font-size: 9px; letter-spacing: .08em; color: var(--ink-3); font-weight: 600; white-space: nowrap; }
.prumo-if-mark-pos.reached .lbl { color: var(--pos); }
.prumo-if-mark-pos.reached .tick { background: var(--pos); }

/* MONTH BLOCK (análise visual mensal) ──────────── */
.prumo-month-block { padding: 10px 0; border-bottom: 1px solid var(--line); }
.prumo-month-block:last-child { border-bottom: none; }
.prumo-month-block.cur { background: var(--surface-2); border: 1px solid var(--line); border-radius: 12px; padding: 12px; margin-bottom: 8px; }
.prumo-month-hd { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.prumo-month-name { font-family: var(--f-display); font-size: 14px; font-weight: 700; color: var(--ink); }
.prumo-month-name.muted { color: var(--ink-2); }
.prumo-month-stats { display: flex; gap: 14px; }
.prumo-month-stat .lbl { font-family: var(--f-mono); font-size: 9px; color: var(--ink-3); letter-spacing: .1em; text-transform: uppercase; }
.prumo-month-stat .v { font-family: var(--f-mono); font-size: 12px; font-weight: 700; font-feature-settings: 'tnum'; font-variant-numeric: tabular-nums; }

/* INPUT WITH PREFIX/SUFFIX ─────────────────────── */
.prumo-input-affix { position: relative; }
.prumo-input-affix .prefix, .prumo-input-affix .suffix { position: absolute; top: 50%; transform: translateY(-50%); font-size: 12px; color: var(--ink-3); font-weight: 600; font-family: var(--f-mono); pointer-events: none; }
.prumo-input-affix .prefix { left: 12px; }
.prumo-input-affix .suffix { right: 12px; }
.prumo-input-affix .prumo-input.with-prefix { padding-left: 32px; }
.prumo-input-affix .prumo-input.with-suffix { padding-right: 28px; }

/* SUCCESS BANNER ────────────────────────────────── */
.prumo-success { background: var(--pos-tint); border: 1px solid var(--pos-line-strong); border-radius: 10px; padding: 10px 12px; }
.prumo-success-strong { font-size: 12px; font-weight: 700; color: var(--pos); }

/* LEGACY CHAT FAB — só aparece em desktop */
.prumo-legacy-chat-fab { display: none !important; }
@media (min-width: 1100px) { .prumo-legacy-chat-fab { display: flex !important; } }
`;

/* ══ TEMA (claro/escuro) ══ */
var THEME_KEY = "prumo-theme";
function getThemePref() {
  try { var v = localStorage.getItem(THEME_KEY); return (v === "light" || v === "dark" || v === "auto") ? v : "auto"; } catch (e) { return "auto"; }
}
function resolveTheme(pref) {
  if (pref === "light" || pref === "dark") return pref;
  try { return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; } catch (e) { return "light"; }
}
function applyTheme(pref) {
  var t = resolveTheme(pref);
  document.documentElement.setAttribute("data-theme", t);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "theme-color"); document.head.appendChild(meta); }
  meta.setAttribute("content", t === "dark" ? "#131c29" : "#F5F0E8");
}
applyTheme(getThemePref());

var _uid = null;
// ld devolve `fb` SÓ quando o documento não existe (usuário novo / mês vazio). Falha de leitura (rede instável,
// "client is offline", App Check, permissão, JSON corrompido) tenta 3x e depois LANÇA. Antes devolvia `fb` também
// na falha — e o app gravava os defaults por cima dos dados reais (incidente 2026-10-16: fixas/projeção zeradas).
async function ld(k, fb) {
  var key = (_uid ? _uid + "__" : "") + k;
  var lastErr;
  for (var at = 0; at < 3; at++) {
    try {
      var snap = await getDoc(doc(db, "userdata", key));
      return snap.exists() ? JSON.parse(snap.data().value) : fb;
    } catch (e) {
      lastErr = e;
      if (at < 2) await new Promise(function(r) { setTimeout(r, 800 * (at + 1)); });
    }
  }
  console.error("[ld] falha ao ler " + k, lastErr);
  throw lastErr;
}
// Para os ld(...).then(sv) de outros meses: se a leitura falhou, nada foi gravado — avisa uma vez só.
var _ldFailAt = 0;
function avisaFalhaLeitura(e) {
  console.error("[ld]", e);
  if (Date.now() - _ldFailAt < 5000) return;
  _ldFailAt = Date.now();
  alert("⚠️ Não consegui falar com o servidor agora, então os outros meses não foram atualizados. Confira a internet e tente de novo.");
}
// Backups: 7 slots rotativos por dia da semana no Firestore ("<chave>-bkp-0..6") + 1 cópia do cfg no aparelho.
var CFG_BKP_LOCAL = "prumo-cfg-bkp-";
function bkpKey(k, dow) { return k + "-bkp-" + String(dow); }
function cfgBkpKey(dow) { return bkpKey("fc2-cfg", dow); }
async function sv(k, d) {
  try {
    var key = (_uid ? _uid + "__" : "") + k;
    await setDoc(doc(db, "userdata", key), { value: JSON.stringify(d) });
    return true;
  } catch (e) { console.error(e); return false; }
}
// Grava o backup do dia UMA vez por dia por documento (marca no aparelho). A 1ª cópia do dia fica: se algo
// zerar os dados à tarde, o backup da manhã e os dos 6 dias anteriores continuam intactos.
// Só chamar com dado que veio de verdade do servidor.
function bkpDiario(k, payload) {
  var flag = "prumo-bkp-dia-" + _uid + "-" + k;
  var hoje = ymdLocal(new Date());
  try { if (localStorage.getItem(flag) === hoje) return; } catch (e) {}
  sv(bkpKey(k, new Date().getDay()), payload).then(function(ok) {
    if (ok) { try { localStorage.setItem(flag, hoje); } catch (e) {} }
  });
}

function calcSpent(mData, cats, fxd) {
  var sp = { essenciais: 0, investimentos: 0, desejos: 0 };
  var sc = {};
  cats.forEach(function(c) { sc[c.id] = 0; });
  var txs = mData.tx || [];
  var fs2 = mData.fs || {};
  txs.forEach(function(tx) {
    var cat = cats.find(function(c) { return c.id === tx.cat; });
    if (cat) { var v = myP(tx); sp[cat.group] += v; sc[cat.id] += v; }
  });
  fxd.forEach(function(f) {
    if ((f.mode || "budget") !== "budget") return;
    var cat = cats.find(function(c) { return c.id === f.cat; });
    if (!cat) return;
    var parts = fs2[f.id + "_p"] || [];
    var pS = parts.reduce(function(a, p) { return a + p.amount; }, 0);
    // Fixa teto: o gasto real já está nos lançamentos — marcar "paga" não soma o valor cheio de novo
    if (fs2[f.id] === "paid" && !f.teto) {
      var v = f.hasSplit ? f.amount - spt(f) : f.amount;
      sp[cat.group] += v; sc[cat.id] += v;
    } else if (pS > 0) {
      var myPc = f.hasSplit ? (1 - gsp(f).reduce(function(a2, s) { return a2 + s.pct / 100; }, 0)) : 1;
      sp[cat.group] += pS * myPc; sc[cat.id] += pS * myPc;
    }
  });
  return { spent: sp, spentByCat: sc };
}

/* ══ STYLES ══ */
var S = {
  card: { background: CARD, borderRadius: 8, padding: 16, marginBottom: 10, border: "1px solid " + BR },
  inp: { background: BG, border: "1px solid " + BR, borderRadius: 6, padding: "10px 12px", color: TX, fontSize: 14, fontFamily: "'Inter',sans-serif", width: "100%", outline: "none", boxSizing: "border-box" },
  btn: function(c) { return { background: c, border: "none", borderRadius: 6, padding: "10px 18px", color: "var(--surface)", fontWeight: 700, fontSize: 13, cursor: "pointer" }; },
  btnO: { background: CARD, border: "1px solid " + BR, borderRadius: 6, padding: "10px 18px", color: T3, fontWeight: 600, fontSize: 13, cursor: "pointer" },
  tag: function(c) { return { display: "inline-block", padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 600, background: "color-mix(in oklch, " + c + " 14%, var(--surface))", color: "color-mix(in oklch, " + c + " 60%, var(--ink))", whiteSpace: "nowrap", marginRight: 3 }; },
  g2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 },
  lbl: { fontSize: 11, fontWeight: 600, letterSpacing: "0.5px", color: TM, textTransform: "uppercase", marginBottom: 4 },
  h2: { fontFamily: "'Montserrat',sans-serif", fontSize: 14, fontWeight: 700, color: BD },
  cap: { fontSize: 11, color: TM, fontFamily: "'Inter',sans-serif" },
};

/* ══ COMPONENTS ══ */
function PB(props) {
  var r = props.max > 0 ? props.value / props.max : 0;
  var c = props.noWarn ? (props.color || BL) : (r > 1 ? ER : r > 0.85 ? WN : (props.color || BL));
  return (
    <div style={{ background: "var(--surface-2)", borderRadius: 4, height: 6, overflow: "hidden", width: "100%" }}>
      <div style={{ width: String(Math.min(r * 100, 100)) + "%", height: "100%", borderRadius: 4, background: c, transition: "width 0.4s" }} />
    </div>
  );
}

function SE(props) {
  var splits = props.splits;
  var onChange = props.onChange;
  var compact = props.compact;
  var pr = props.prumo;
  var tp = splits.reduce(function(a, s) { return a + (s.pct || 0); }, 0);
  if (pr) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "8px 0" }}>
        {splits.map(function(s, i) {
          return (
            <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input className="prumo-input" style={{ flex: 1, fontSize: compact ? 12 : 13 }} placeholder="Com quem?" value={s.person}
                onChange={function(e) { var n = splits.slice(); n[i] = { ...n[i], person: e.target.value }; onChange(n); }} />
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <input className="prumo-input mono right" style={{ width: 64 }} type="number" value={s.pct}
                  onChange={function(e) { var n = splits.slice(); n[i] = { ...n[i], pct: parseInt(e.target.value) || 0 }; onChange(n); }} />
                <span style={{ fontSize: 12, color: "var(--ink-3)", fontWeight: 600 }}>%</span>
              </div>
              {splits.length > 1 && (
                <button className="prumo-icon-x" onClick={function() { onChange(splits.filter(function(_, j) { return j !== i; })); }}>{"×"}</button>
              )}
            </div>
          );
        })}
        <button onClick={function() { onChange(splits.concat([{ person: "", pct: 0 }])); }}
          style={{ background: "transparent", border: "1px dashed var(--line-2)", borderRadius: 8, color: "var(--ink-3)", padding: "7px", cursor: "pointer", fontSize: 12, fontFamily: "var(--f-ui)", fontWeight: 600 }}>
          {"+ Pessoa"}
        </button>
        <div style={{ fontSize: 11, color: tp > 100 ? "var(--neg)" : "var(--ink-3)", fontFamily: "var(--f-mono)", letterSpacing: ".05em" }}>{"DIVIDIDO: " + String(tp) + "% — VOCÊ: " + String(100 - tp) + "%"}</div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "6px 0" }}>
      {splits.map(function(s, i) {
        return (
          <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input style={{ ...S.inp, flex: 1, fontSize: compact ? 12 : 14 }} placeholder="Com quem?" value={s.person}
              onChange={function(e) { var n = splits.slice(); n[i] = { ...n[i], person: e.target.value }; onChange(n); }} />
            <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <input style={{ ...S.inp, width: 56, textAlign: "center" }} type="number" value={s.pct}
                onChange={function(e) { var n = splits.slice(); n[i] = { ...n[i], pct: parseInt(e.target.value) || 0 }; onChange(n); }} />
              <span style={{ fontSize: 12, color: TM, fontWeight: 700 }}>%</span>
            </div>
            {splits.length > 1 && (
              <span onClick={function() { onChange(splits.filter(function(_, j) { return j !== i; })); }}
                style={{ cursor: "pointer", color: ER, fontSize: 15 }}>{"×"}</span>
            )}
          </div>
        );
      })}
      <button onClick={function() { onChange(splits.concat([{ person: "", pct: 0 }])); }}
        style={{ background: "transparent", border: "1px dashed " + BR, borderRadius: 6, color: TM, padding: "5px", cursor: "pointer", fontSize: 11 }}>
        {"+ Pessoa"}
      </button>
      <div style={{ ...S.cap, color: tp > 100 ? ER : TM }}>{"Dividido: " + String(tp) + "% — Você: " + String(100 - tp) + "%"}</div>
    </div>
  );
}

/* Seletor de categoria com busca: clica, digita ("ifo", "mercado"…) e escolhe — sem rolar a lista inteira.
   Mantém a API do <select> (onChange recebe { target: { value } }) pra não mexer em quem usa o CatS.
   A lista vai pra um portal no body (position: fixed) pra não ser cortada por sheets/tabelas com overflow. */
function CatCombo(props) {
  var allCats = props.cats || [];
  var groupDot = { essenciais: "🔵", desejos: "🔴", investimentos: "🟢" };
  var [open, sOpen] = useState(false);
  var [q, sQ] = useState("");
  var [act, sAct] = useState(0);
  var [pos, sPos] = useState(null);
  var inpRef = useRef(null);
  var listRef = useRef(null);

  var byId = {};
  allCats.forEach(function(c) { byId[c.id] = c; });
  var labelOf = function(c) {
    if (!c) return "";
    var par = c.parent ? byId[c.parent] : null;
    return (c.icon ? c.icon + " " : "") + (par ? par.name + " › " : "") + c.name;
  };
  var selCat = byId[props.value];

  // Lista plana na ordem de exibição (grupo → principal → subs), já filtrada pela busca
  var qn = chatNorm(q).trim();
  var hit = function(c) { return !qn || chatNorm(c.name).indexOf(qn) >= 0; };
  var rows = [];
  var flat = [];
  GR.forEach(function(g) {
    var grpRows = [];
    allCats.filter(function(c) { return c.group === g.id && !c.parent; }).forEach(function(p) {
      var subs = allCats.filter(function(c) { return c.parent === p.id; });
      var pHit = hit(p);
      // Busca pelo nome da principal também mostra as subs dela (ex.: "comer" → Comer fora e subs)
      var subsHit = subs.filter(function(s) { return pHit || hit(s); });
      if (!pHit && subsHit.length === 0) return;
      grpRows.push({ cat: p, sub: false });
      subsHit.forEach(function(s) { grpRows.push({ cat: s, sub: true }); });
    });
    if (grpRows.length === 0) return;
    rows.push({ hdr: g, n: grpRows.length });
    grpRows.forEach(function(r) { r.i = flat.length; flat.push(r); rows.push(r); });
  });

  var place = function() {
    var el = inpRef.current;
    if (!el) return;
    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || 800;
    var below = vh - r.bottom - 8;
    var above = r.top - 8;
    var up = below < 220 && above > below;
    var maxH = Math.max(140, Math.min(320, up ? above : below));
    sPos({ left: r.left, width: Math.max(r.width, 240), top: up ? null : r.bottom + 4, bottom: up ? vh - r.top + 4 : null, maxH: maxH });
  };
  var openList = function() {
    if (open) return;
    sQ(""); sAct(0); place(); sOpen(true);
  };
  var close = function() { sOpen(false); sQ(""); };
  var pick = function(c) {
    if (props.onChange) props.onChange({ target: { value: c.id } });
    close();
    if (inpRef.current) inpRef.current.blur();
  };

  useEffect(function() {
    if (!open) return undefined;
    var onDown = function(e) {
      if (inpRef.current && inpRef.current.contains(e.target)) return;
      if (listRef.current && listRef.current.contains(e.target)) return;
      close();
    };
    var onMove = function(e) {
      // rolar a própria lista não reposiciona; rolar a página/sheet acompanha o input
      if (listRef.current && e && e.target && listRef.current.contains(e.target)) return;
      place();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return function() {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  // Mantém a opção ativa visível ao navegar com as setas
  useEffect(function() {
    if (!open || !listRef.current) return;
    var el = listRef.current.querySelector("[data-i='" + String(act) + "']");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }, [act, open]);

  var onKey = function(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) { openList(); return; } sAct(Math.min(act + 1, flat.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sAct(Math.max(act - 1, 0)); }
    else if (e.key === "Enter") { if (open && flat[act]) { e.preventDefault(); pick(flat[act].cat); } }
    else if (e.key === "Escape") { if (open) { e.preventDefault(); close(); } }
    else if (e.key === "Tab") { close(); }
  };

  var list = open && pos ? createPortal(
    <div ref={listRef} className="prumo-combo-list" role="listbox"
      style={{ left: pos.left, width: pos.width, top: pos.top === null ? "auto" : pos.top, bottom: pos.bottom === null ? "auto" : pos.bottom, maxHeight: pos.maxH }}>
      {flat.length === 0 && <div className="prumo-combo-empty">{"Nenhuma categoria com \"" + q + "\""}</div>}
      {rows.map(function(r) {
        if (r.hdr) {
          var pc = props.pcts && props.pcts[r.hdr.id] !== undefined ? " (" + String(props.pcts[r.hdr.id]) + "%)" : "";
          return <div key={"g-" + r.hdr.id} className="prumo-combo-grp">{(groupDot[r.hdr.id] ? groupDot[r.hdr.id] + " " : "") + r.hdr.label + pc}</div>;
        }
        var cls = "prumo-combo-opt " + (r.sub ? "sub" : "main") + (r.i === act ? " active" : "") + (r.cat.id === props.value ? " sel" : "");
        return (
          <div key={r.cat.id} data-i={r.i} role="option" aria-selected={r.cat.id === props.value} className={cls}
            onMouseDown={function(e) { e.preventDefault(); }}
            onMouseEnter={function() { sAct(r.i); }}
            onClick={function() { pick(r.cat); }}>
            {r.sub && <span style={{ color: "var(--ink-4)" }}>{"└"}</span>}
            <span>{r.cat.icon || "🏷️"}</span>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.cat.name}</span>
          </div>
        );
      })}
    </div>,
    document.body
  ) : null;

  return (
    <>
      <input ref={inpRef} className="prumo-input prumo-combo-input" style={props.sx || null}
        role="combobox" aria-expanded={open} autoComplete="off" spellCheck={false}
        value={open ? q : labelOf(selCat)}
        placeholder={open ? (selCat ? labelOf(selCat) : "Buscar categoria…") : "Categoria"}
        onFocus={openList}
        onClick={openList}
        onChange={function(e) { sQ(e.target.value); sAct(0); if (!open) { place(); sOpen(true); } }}
        onKeyDown={onKey} />
      {list}
    </>
  );
}

function CatS(props) {
  // Categorias sem parent são principais; com parent são subcategorias
  var allCats = props.cats || [];
  // option nativo não aceita cor/negrito no mobile → usamos bolinha colorida por grupo + CAIXA ALTA nas principais
  var groupDot = { essenciais: "\uD83D\uDD35", desejos: "\uD83D\uDD34", investimentos: "\uD83D\uDFE2" };
  var renderOptions = function(groupId) {
    var dot = groupDot[groupId] || "";
    var principais = allCats.filter(function(c) { return c.group === groupId && !c.parent; });
    var nodes = [];
    principais.forEach(function(p) {
      // Principal: bolinha do grupo + ícone + NOME EM CAIXA ALTA (destaque)
      nodes.push(<option key={p.id} value={p.id}>{(dot ? dot + " " : "") + (p.icon ? p.icon + " " : "") + String(p.name).toUpperCase()}</option>);
      // Subcategorias indentadas, em caixa normal
      var subs = allCats.filter(function(c) { return c.parent === p.id; });
      subs.forEach(function(s) {
        nodes.push(<option key={s.id} value={s.id}>{"\u00A0\u00A0\u00A0\u00A0\u2514 " + (s.icon ? s.icon + " " : "") + s.name}</option>);
      });
    });
    return nodes;
  };

  if (props.prumo) return <CatCombo {...props} />;
  return (
    <select style={{ ...S.inp, ...props.sx }} value={props.value} onChange={props.onChange}>
      <option value="">{"Categoria"}</option>
      {GR.map(function(g) {
        return (
          <optgroup key={g.id} label={(groupDot[g.id] ? groupDot[g.id] + " " : "") + g.label + " (" + String(props.pcts[g.id]) + "%)"}>
            {renderOptions(g.id)}
          </optgroup>
        );
      })}
    </select>
  );
}

function ChartTip(props) {
  var d = props.d;
  var i = props.i;
  var cats2 = props.cats;
  // Pega tudo que tem valor no mês
  var raw = Object.entries(d.cats || {}).map(function(e2) {
    var co = cats2.find(function(c) { return c.id === e2[0]; });
    return { id: e2[0], name: co ? co.name : e2[0], icon: co ? co.icon : "", group: co ? co.group : "", parent: co ? (co.parent || null) : null, value: e2[1] };
  }).filter(function(x) { return x.value > 0; });
  // Agrupa: principal recebe own + soma das subs; subs ficam como children
  var byPrincipal = {};
  var orphans = [];
  raw.forEach(function(x) {
    if (x.parent) {
      if (!byPrincipal[x.parent]) {
        var parentCat = cats2.find(function(c) { return c.id === x.parent; });
        byPrincipal[x.parent] = parentCat
          ? { id: parentCat.id, name: parentCat.name, icon: parentCat.icon || "", group: parentCat.group, own: 0, subs: [], total: 0 }
          : { id: x.parent, name: x.parent, icon: "", group: x.group, own: 0, subs: [], total: 0 };
      }
      byPrincipal[x.parent].subs.push(x);
      byPrincipal[x.parent].total += x.value;
    } else {
      // Categoria principal (sem parent)
      if (!byPrincipal[x.id]) byPrincipal[x.id] = { id: x.id, name: x.name, icon: x.icon, group: x.group, own: 0, subs: [], total: 0 };
      byPrincipal[x.id].own = x.value;
      byPrincipal[x.id].total += x.value;
    }
  });
  var items = Object.values(byPrincipal).filter(function(x) { return x.total > 0; }).sort(function(a, b) { return b.total - a.total; });
  var left = i < 6 ? 0 : "auto";
  var right = i >= 6 ? 0 : "auto";
  return (
    <div style={{ position: "absolute", bottom: "100%", left: left, right: right, marginBottom: 8, background: "var(--surface)", border: "1px solid " + BR, borderRadius: 8, padding: "10px 12px", boxShadow: "var(--shadow-2)", zIndex: 20, minWidth: 220, whiteSpace: "nowrap", maxHeight: "70vh", overflowY: "auto" }}
      onClick={function(e) { e.stopPropagation(); }}>
      <div style={{ ...S.h2, fontSize: 12, marginBottom: 6, borderBottom: "1px solid var(--line)", paddingBottom: 4 }}>{MS[i] + (d.real ? "" : " (projeção)")}</div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3, ...S.cap }}>
        <span>{"Débitos"}</span><span style={{ fontWeight: 700, color: ER }}>{fmt(d.td)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, ...S.cap }}>
        <span>{"Créditos"}</span><span style={{ fontWeight: 700, color: OK }}>{fmt(d.cr)}</span>
      </div>
      {GR.map(function(g) {
        var gi = items.filter(function(x) { return x.group === g.id; });
        if (gi.length === 0) return null;
        var gt = gi.reduce(function(a, x) { return a + x.total; }, 0);
        return (
          <div key={g.id} style={{ marginBottom: 4 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: g.color, textTransform: "uppercase", marginBottom: 2 }}>{g.label + " " + fmt(gt)}</div>
            {gi.map(function(it) {
              return (
                <div key={it.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T3, padding: "1px 0 1px 8px" }}>
                    <span>{(it.icon ? it.icon + " " : "") + it.name}</span>
                    <span style={{ fontWeight: 600, color: TX }}>{fmt(it.total)}</span>
                  </div>
                  {it.subs.map(function(sub) {
                    return (
                      <div key={sub.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: TM, padding: "1px 0 1px 22px", fontWeight: 400 }}>
                        <span>{"└ " + (sub.icon ? sub.icon + " " : "") + sub.name}</span>
                        <span>{fmt(sub.value)}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        );
      })}
      <div style={{ borderTop: "1px solid var(--line)", paddingTop: 4, marginTop: 2, display: "flex", justifyContent: "space-between", ...S.cap }}>
        <span style={{ fontWeight: 700, color: BD }}>{"Saldo"}</span>
        <span style={{ fontWeight: 700, color: d.s >= 0 ? OK : ER }}>{fmt(d.s)}</span>
      </div>
      {/* Ponte com o hero: no mês atual, soma o que os devedores já devolveram (dRcv) — mesma régua do "Saldo livre" */}
      {(props.rcv || 0) > 0 && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3, ...S.cap }}>
            <span>{"↩ Devedores (recebido)"}</span><span style={{ fontWeight: 700, color: OK }}>{"+ " + fmt(props.rcv)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2, ...S.cap }}>
            <span style={{ fontWeight: 700, color: BD }}>{"Saldo livre"}</span>
            <span style={{ fontWeight: 700, color: (d.s + props.rcv) >= 0 ? OK : ER }}>{fmt(d.s + props.rcv)}</span>
          </div>
        </div>
      )}

    </div>
  );
}

/* ══ DONUT (PRUMO RING) ══ */
function Donut(props) {
  var pct = Math.max(0, Math.min(100, props.pct || 0));
  var color = props.color || "var(--brand)";
  var size = props.size || 56;
  var stroke = props.stroke || 6;
  var r = (size - stroke) / 2;
  var c = 2 * Math.PI * r;
  var off = c * (1 - pct / 100);
  return (
    <svg className="prumo-ring-svg" viewBox={"0 0 " + String(size) + " " + String(size)} style={{ width: size, height: size }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={String(c)} strokeDashoffset={String(off)} strokeLinecap="round"
        transform={"rotate(-90 " + String(size / 2) + " " + String(size / 2) + ")"}
        style={{ transition: "stroke-dashoffset 0.6s ease" }} />
    </svg>
  );
}

/* ══ DASHBOARD PRUMO ══ */
function DashboardPrumo(props) {
  var [editPctId, sEditPctId] = useState(null);
  var [pctDraft, sPctDraft] = useState("");
  var [hoverRingId, sHoverRingId] = useState(null);
  var cfg = props.cfg;
  var sal = props.sal;
  var totalInc = props.totalInc;
  var extraCr = props.extraCr;
  var bud = props.bud;
  var budWithRollover = props.budWithRollover;
  var spent = props.spent;
  var prevSp = props.prevSp;
  var GR = props.GR;
  var cats = props.cats;
  var spC = props.spC;
  var totDb = props.totDb;
  var savR = props.savR;
  var dRcv = props.dRcv;
  var debtors = props.debtors;
  var txs = props.txs;
  var crs = props.crs;
  var fxd = props.fxd;
  var catLimits = props.catLimits;
  var goals = props.goals;
  var chD = props.chD;
  var chMx = props.chMx;
  var hovM = props.hovM;
  var sHM = props.sHM;
  var mo = props.mo;
  var yr = props.yr;
  var sTab = props.sTab;
  var eSal = props.eSal;
  var sES = props.sES;
  var salI = props.salI;
  var sSI = props.sSI;
  var saveCfg = props.saveCfg;
  var yrD = props.yrD;
  var myP = props.myP;
  var pvMd = props.pvMd;

  var paysList = (cfg && cfg.payments) ? cfg.payments : DEFAULT_PAYMENTS;
  var hasAnyCard = paysList.some(function(p) { return p && p.type === "credito"; });
  var creditNames = paysList.filter(function(p) { return p && p.type === "credito"; }).map(function(p) { return String(p.name).toLowerCase().trim(); });
  var isCreditPay = function(name) { return creditNames.indexOf(String(name || "").toLowerCase().trim()) >= 0; };
  // Janela de meses (ano aberto + seguinte + fim do anterior) — fatura e caixa cruzam a virada do ano por ela
  var yrX = props.yrX || yrD;
  var winLen = yrX ? yrX.length : 12;
  var invByMonth = calcInvoices(yrX, yr, paysList);

  /* ─── Hero: UM número — "pode gastar" (calcMes, competência). O antigo seletor caixa/competência saiu:
     duas réguas no mesmo lugar davam respostas diferentes pra mesma pergunta. ─── */
  var cm = yrD ? calcMes(yrD, cfg, yr, mo) : null;
  var pode = cm ? cm.podeGastar : totalInc - totDb;
  var podeSinal = pode >= 0;
  var podeCents = Math.round((Math.abs(pode) % 1) * 100);
  var podeIntStr = Math.floor(Math.abs(pode)).toLocaleString("pt-BR");
  var podeCentsStr = (podeCents < 10 ? "0" : "") + String(podeCents);
  var MES_ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  var prevMo = mo === 0 ? 11 : mo - 1;
  // Comparação JUSTA: variável do mesmo período (dia 1..N) nos dois meses — 1 dia × mês fechado enganava.
  // Mês fechado compara mês inteiro com mês inteiro.
  var cmpDia = cm && cm.estado === "atual" ? cm.dia : null;
  var gastoDelta = (cm && pvMd && cm.estado !== "futuro") ? calcVarAteDia({ tx: txs }, cmpDia) - calcVarAteDia(pvMd, cmpDia) : null;
  var gastoDeltaLbl = cmpDia !== null ? " vs. mesmo período de " + MES_ABBR[prevMo] : " vs. " + MES_ABBR[prevMo];

  /* ─── Reserva: configurável (atual / média 6m / média 12m / manual) ─── */
  var pat = (cfg && cfg.patrimonio) ? cfg.patrimonio : {};
  var reservaModo = (cfg && cfg.reservaModo) ? cfg.reservaModo : "current";
  var reservaManual = (cfg && cfg.reservaManual) ? cfg.reservaManual : 0;

  var calcEssMes = function(mData) {
    if (!mData) return 0;
    var txList = mData.tx || [];
    var sum = 0;
    txList.forEach(function(t) {
      if (t.reimbursed || t.src === "proj") return;
      var c = cats.find(function(cc) { return cc.id === t.cat; });
      if (c && c.group === "essenciais") sum += myP ? myP(t) : t.amount;
    });
    return sum;
  };

  var avgRecent = function(nMonths) {
    if (!yrD || yrD.length === 0) return 0;
    var monthsWithData = yrD.map(calcEssMes).filter(function(v) { return v > 0; });
    if (monthsWithData.length === 0) return 0;
    var slice = monthsWithData.slice(-nMonths);
    return slice.reduce(function(a, v) { return a + v; }, 0) / slice.length;
  };

  // RESERVA puramente de patrimonio.reserva (não usa PL total)
  var reservaTotal = pat.reserva || 0;
  // Base que gera renda passiva no termômetro IF: pat.invVariable
  var pBaseIncome = pat.invVariable || 0;

  var despEssMensal;
  if (reservaModo === "avg6") despEssMensal = avgRecent(6);
  else if (reservaModo === "avg12") despEssMensal = avgRecent(12);
  else if (reservaModo === "manual" && reservaManual > 0) despEssMensal = reservaManual;
  else despEssMensal = spent.essenciais;
  if (!despEssMensal || despEssMensal <= 0) despEssMensal = totalInc * 0.5;

  var mesesCobertos = despEssMensal > 0 ? reservaTotal / despEssMensal : 0;
  var reservaPct = Math.min(mesesCobertos / 12, 1) * 100;
  var reservaStatus = "Insuficiente";
  var reservaChipKind = "neg";
  if (mesesCobertos >= 12) { reservaStatus = "Excelente"; reservaChipKind = "pos"; }
  else if (mesesCobertos >= 6) { reservaStatus = "Razoável"; reservaChipKind = "pos"; }
  else if (mesesCobertos >= 3) { reservaStatus = "Atenção"; reservaChipKind = "warn"; }

  /* ─── Score (mantido do código original) ─── */
  var scoreS = Math.min(savR / 0.25, 1) * 40;
  var limCats = cats.filter(function(c) { return catLimits[c.id]; });
  var limOk = limCats.filter(function(c) { return (spC[c.id] || 0) <= catLimits[c.id]; }).length;
  var scoreL = limCats.length > 0 ? (limOk / limCats.length) * 30 : 30;
  var goalsTotal = goals.length;
  var avgGP = goalsTotal > 0 ? goals.reduce(function(a, g) { return a + Math.min((g.saved || 0) / g.target, 1); }, 0) / goalsTotal : 1;
  var scoreG = avgGP * 30;
  var scoreNum = Math.round(scoreS + scoreL + scoreG);
  var scoreColor = scoreNum >= 80 ? "var(--pos)" : scoreNum >= 60 ? "var(--warn)" : scoreNum >= 40 ? "var(--accent-2)" : "var(--neg)";
  var scoreLbl = scoreNum >= 80 ? "Excelente" : scoreNum >= 60 ? "Bom" : scoreNum >= 40 ? "Regular" : "Atenção";

  /* ─── Anéis 50/25/25 ─── */
  var rings = GR.map(function(g) {
    var b = budWithRollover[g.id] || bud[g.id] || 0;
    var s = spent[g.id] || 0;
    var p = b > 0 ? Math.round((s / b) * 100) : 0;
    var color = "var(--brand)";
    if (g.id === "investimentos") color = "var(--pos)";
    if (g.id === "desejos") color = "var(--warn)";
    return { id: g.id, label: g.label, pct: cfg.pcts[g.id] || 0, used: p, color: color, b: b, s: s };
  });

  /* ─── Devedores top ─── */
  var devList = Object.entries(debtors).map(function(e2) { return { name: e2[0], pending: e2[1].pending, total: e2[1].total }; });
  devList.sort(function(a, b) { return b.pending - a.pending; });
  var devTop = devList.slice(0, 3);
  var devTotalPending = devList.reduce(function(a, d) { return a + d.pending; }, 0);

  /* ─── Atividade recente (txs do mês atual + crs) — agrupada por dia ─── */
  var recentItems = [];
  txs.forEach(function(t) {
    if (t.src === "proj") return;
    var c = cats.find(function(cc) { return cc.id === t.cat; });
    recentItems.push({ id: t.id, kind: "tx", date: t.date || "", desc: t.desc, amount: t.amount, icon: c ? c.icon : "💸", catName: c ? c.name : "" });
  });
  crs.forEach(function(c) {
    recentItems.push({ id: c.id, kind: "cr", date: c.dateAdded || c.date || "", desc: c.desc, amount: c.amount, icon: "💼", catName: c.type || "Crédito extra" });
  });
  recentItems.sort(function(a, b) { return String(b.date).localeCompare(String(a.date)); });
  var recentTop = recentItems.slice(0, 8);
  var groupedRecent = [];
  var seenDays = {};
  recentTop.forEach(function(it) {
    var dkey = String(it.date).slice(0, 10);
    if (!dkey) dkey = "sem-data";
    if (!seenDays[dkey]) {
      seenDays[dkey] = { key: dkey, items: [], totalDb: 0, totalCr: 0 };
      groupedRecent.push(seenDays[dkey]);
    }
    seenDays[dkey].items.push(it);
    if (it.kind === "cr") seenDays[dkey].totalCr += it.amount;
    else seenDays[dkey].totalDb += it.amount;
  });
  var todayKey = new Date().toISOString().slice(0, 10);
  var yKey = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  var dayLabel = function(k) {
    if (k === "sem-data") return "Sem data";
    if (k === todayKey) return "Hoje";
    if (k === yKey) return "Ontem";
    var d = new Date(k);
    if (isNaN(d.getTime())) return k;
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
  };

  /* ─── Termômetro IF ─── */
  var rendaPassiva = pBaseIncome * 0.007;
  var ifPct = despEssMensal > 0 ? Math.min(rendaPassiva / despEssMensal, 1) * 100 : 0;
  var ifFillPct = Math.max(0, Math.min(100, ifPct));

  /* ─── Renda salário inline edit ─── */
  var saveSalary = function() {
    var raw = String(salI).replace(/\./g, "").replace(",", ".");
    var v = parseFloat(raw);
    if (!isNaN(v) && v > 0) saveCfg({ ...cfg, salary: v });
    sES(false);
  };
  var renderRendaEdit = function() {
    if (eSal) {
      return (
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
          <input style={{ background: "var(--surface)", border: "1px solid var(--line-2)", borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: "var(--f-ui)", width: 130, textAlign: "right", outline: "none", color: "var(--ink)" }}
            autoFocus
            value={salI}
            inputMode="decimal"
            onChange={function(e) { sSI(e.target.value); }}
            onBlur={saveSalary}
            onKeyDown={function(e) { if (e.key === "Enter") saveSalary(); }} />
          <button className="prumo-btn brand" onMouseDown={function(e) { e.preventDefault(); }} onClick={saveSalary}>{"OK"}</button>
        </div>
      );
    }
    return null;
  };

  /* ─── Faturas do cartão (espelha o app do banco: atual + próximas) ─── */
  // Lista a partir da próxima fatura a fechar (mês visualizado + 1), igual à tela "Selecione uma fatura" do banco
  var invoiceList = [];
  for (var ik = 1; ik <= 6; ik++) {
    var imo = mo + ik;
    if (imo >= winLen) break; // só vai até onde a janela carregou (normalmente dezembro do ano seguinte)
    var inv = invByMonth[tk(yr, imo)] || { gross: 0, net: 0, parc: 0 };
    invoiceList.push({ mo0: imo, label: mLbl(yr, imo), gross: inv.gross, net: inv.net, parc: inv.parc || 0 });
  }
  var curInvoice = invoiceList.length > 0 ? invoiceList[0] : null;
  var nextInvoices = invoiceList.slice(1);
  var pctCur = (curInvoice && sal > 0) ? Math.min(curInvoice.gross / sal, 1) : 0;
  // dez → a próxima fatura vence em janeiro. Só vira aviso se o ano seguinte não carregou (janela de 12 meses).
  var curCrossesYear = (mo === 11) && winLen <= 12;

  /* ─── A receber por mês (caixa): partes divididas de compras no CARTÃO, no mês do settleMonth.
     Só cartão: a fatura sai CHEIA (gross) da conta e o reembolso entra depois — sem isso os meses
     ficam artificialmente piores que a realidade. Não-cartão e fixas divididas já entram netados
     (myP / amount−spt) na despesa, então somar recebível deles duplicaria. Parcelas projetadas
     divididas (src proj) contam: são compromisso real de quem dividiu. ─── */
  /* ─── Caixa: deixou de ser um segundo "quanto sobra" no Dashboard. Só aparece como ALERTA quando algum dos
     próximos meses fecha negativo na conta (mesma conta da Análise: calcCaixaMes), explicando por que difere
     do "pode gastar" — normalmente é a fatura do mês anterior, que já foi contada lá. ─── */
  var caixaAlerta = null;
  if (yrX && cfg) {
    var recvMap = calcRecvByMonth(yrX, cfg, yr);
    for (var cfi = 0; cfi < 4 && !caixaAlerta; cfi++) {
      var tgtMo = mo + cfi; // índice da janela: passa de 11 quando entra no ano seguinte
      if (tgtMo >= winLen) break;
      var cx = calcCaixaMes(yrX, cfg, yr, tgtMo, recvMap);
      if (cx.saldo < 0) {
        var tgtKey = tk(yr, tgtMo);
        var det = calcCashDetailMonth(yrX, cfg, yr, tgtMo);
        // Fatura que vence no mês, só a parte de compras de meses anteriores (as do próprio mês antes do fechamento ficam fora)
        var faturaAntes = det.cardTx.filter(function(t) { return !t.date || String(t.date).slice(0, 7) < tgtKey; }).reduce(function(a, t) { return a + myP(t); }, 0);
        // Compras no cartão deste mês que caem numa fatura posterior (depois do fechamento)
        var cartaoDepois = ((bkt(yrX, tgtMo) || {}).tx || []).filter(function(t) {
          var cl = creditClosingFor(t.payment, paysList);
          if (cl === null || !t.date) return false;
          var dt = new Date(t.date);
          if (isNaN(dt.getTime())) return false;
          return invoiceKeyForYMD(dt.getFullYear(), dt.getMonth(), dt.getDate(), cl) !== tgtKey;
        }).reduce(function(a, t) { return a + myP(t); }, 0);
        caixaAlerta = { mo0: tgtMo, label: mLbl(yr, tgtMo), saldo: cx.saldo, fatura: faturaAntes, cartaoDoMes: cartaoDepois };
      }
    }
  }

  /* ─── Ranking de maiores gastos do mês (subs agregam na principal) ─── */
  var rankColor = function(grp) {
    if (grp === "essenciais") return "var(--brand)";
    if (grp === "investimentos") return "var(--pos)";
    return "var(--neg)"; // desejos / não-essenciais
  };
  var topSpend = [];
  // Investimentos entra como UMA linha (Investimentos + Reservas e Metas + o que mais for do grupo),
  // com o mesmo total do anel do meio — senão a reserva some do ranking.
  var invRaiz = (cats || []).filter(function(c) { return !c.parent && c.group === "investimentos"; });
  var invTot = spent.investimentos || 0;
  if (invRaiz.length > 0 && invTot > 0) {
    var invCat = invRaiz.filter(function(c) { return c.id === "investimentos_cat"; })[0] || invRaiz[0];
    topSpend.push({ cat: { id: "grp_investimentos", name: invCat.name, icon: invCat.icon, group: "investimentos" }, total: invTot });
  }
  (cats || []).filter(function(c) { return !c.parent && c.group !== "investimentos"; }).forEach(function(p) {
    var own = spC[p.id] || 0;
    var subTotal = (cats || []).filter(function(c) { return c.parent === p.id && c.group !== "investimentos"; }).reduce(function(a, s) { return a + (spC[s.id] || 0); }, 0);
    var tot = own + subTotal;
    if (tot > 0) topSpend.push({ cat: p, total: tot });
  });
  topSpend.sort(function(a, b) { return b.total - a.total; });
  var topSpendMax = topSpend.length > 0 ? topSpend[0].total : 1;
  topSpend = topSpend.slice(0, 6);

  /* ─── Alertas do mês: limites estourados (spC, mesma régua da aba Metas), gastos fora da
     média (só tx do mês vs tx históricas — fixas fora pra comparar igual com igual) e fatura pesada ─── */
  var alertas = [];
  cats.forEach(function(c) {
    if (c.group === "investimentos") return;
    var limA = catLimits[c.id];
    var spA = spC[c.id] || 0;
    if (limA && spA > limA) {
      alertas.push({ sev: 0, ico: "🚨", txt: c.name + " estourou o limite: " + fmt(spA) + " de " + fmt(limA) + " (+" + fmt(spA - limA) + ")." });
    }
  });
  if (yrD) {
    cats.forEach(function(c) {
      if (c.group === "investimentos") return;
      var histA = [];
      yrD.forEach(function(mDt4, mi4) {
        if (mi4 === mo) return;
        var tot5 = ((mDt4 && mDt4.tx) || []).filter(function(t) { return t.cat === c.id && !t.reimbursed && t.src !== "proj"; }).reduce(function(a, t) { return a + myP(t); }, 0);
        if (tot5 > 0) histA.push(tot5);
      });
      if (histA.length < 2) return;
      var avgA = histA.reduce(function(a, v) { return a + v; }, 0) / histA.length;
      var curA = txs.filter(function(t) { return t.cat === c.id && !t.reimbursed && t.src !== "proj"; }).reduce(function(a, t) { return a + myP(t); }, 0);
      if (avgA > 50 && curA > avgA * 1.5) {
        alertas.push({ sev: 1, ico: "📈", txt: c.name + " está " + String(Math.round(((curA - avgA) / avgA) * 100)) + "% acima da sua média: " + fmt(curA) + " vs " + fmt(avgA) + "/mês." });
      }
    });
  }
  if (curInvoice && sal > 0 && curInvoice.gross > sal * 0.3) {
    alertas.push({ sev: 2, ico: "💳", txt: "Fatura de " + curInvoice.label + " já em " + fmt(curInvoice.gross) + " — " + String(Math.round((curInvoice.gross / sal) * 100)) + "% da sua renda." });
  }
  alertas.sort(function(a, b) { return a.sev - b.sev; });
  alertas = alertas.slice(0, 4);

  return (
    <div className="prumo-dash-grid">
      {/* HERO ─ Saldo + Score + Anéis ─ span2 */}
      <div className="prumo-card l-brand span2">
        <div className="prumo-card-hd">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="prumo-lbl">{!cm || cm.estado === "atual" ? "Pode gastar até o fim do mês" : cm.estado === "fechado" ? "Sobrou no mês" : "Pode gastar no mês"}</div>
            <div className={"prumo-big " + (podeSinal ? "pos" : "neg")} style={{ marginTop: 6 }}>
              {(podeSinal ? "" : "−") + "R$ " + podeIntStr}<sup>{"," + podeCentsStr}</sup>
            </div>
            {cm && cm.diasRest > 0 && (
              <div style={{ fontSize: 13, color: "var(--ink-2)", marginTop: 4 }}>
                {podeSinal
                  ? <span>{"≈ "}<b className="prumo-num" style={{ color: "var(--ink)" }}>{fmt(cm.porDia)}</b>{" por dia · " + String(cm.diasRest) + (cm.diasRest === 1 ? " dia" : " dias") + (cm.estado === "atual" ? " até o fim do mês (contando hoje)" : " no mês")}</span>
                  : <span style={{ color: "var(--neg)" }}>{"O mês já passou do limite — cada gasto agora sai da poupança ou da reserva."}</span>}
              </div>
            )}
            {/* A conta inteira, à vista: é ela que dá confiança no número de cima */}
            {cm && (
              <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 14, rowGap: 2, fontSize: 11, fontFamily: "var(--f-mono)", color: "var(--ink-3)", maxWidth: 360 }}>
                <span>{"Renda"}</span><span style={{ textAlign: "right", color: "var(--ink-2)" }}>{fmt(cm.renda)}</span>
                <span title="Todas as fixas do mês, pagas ou não. Fixa teto entra só pelo que ainda falta gastar.">{"− Fixas" + (cm.poupanca > 0 ? " (inclui " + fmt(cm.poupanca) + " de poupança)" : "")}</span><span style={{ textAlign: "right", color: "var(--ink-2)" }}>{fmt(cm.fixasTot)}</span>
                {cm.parcelas > 0 && <><span>{"− Parcelas"}</span><span style={{ textAlign: "right", color: "var(--ink-2)" }}>{fmt(cm.parcelas)}</span></>}
                <span>{cm.estado === "fechado" ? "− Gasto no mês" : "− Já gasto no mês"}</span><span style={{ textAlign: "right", color: "var(--ink-2)" }}>{fmt(cm.variavel)}</span>
                <span style={{ borderTop: "1px solid var(--line)", paddingTop: 2, color: "var(--ink-2)", fontWeight: 700 }}>{"= " + (cm.estado === "fechado" ? "Sobrou" : "Pode gastar")}</span>
                <span style={{ borderTop: "1px solid var(--line)", paddingTop: 2, textAlign: "right", fontWeight: 700, color: podeSinal ? "var(--pos)" : "var(--neg)" }}>{fmt(pode)}</span>
              </div>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
              {cm && cm.estado === "atual" && cm.livreVar > 0 && (
                cm.ritmo > 1
                  ? <span className="prumo-chip neg" title={"Se o mês fosse gasto por igual, até hoje caberiam " + fmt(cm.idealAteHoje) + "."}>{"▲ " + fmt(cm.ritmo) + " acima do ritmo"}</span>
                  : <span className="prumo-chip pos" title={"Se o mês fosse gasto por igual, até hoje caberiam " + fmt(cm.idealAteHoje) + "."}>{"✓ No ritmo · " + fmt(-cm.ritmo) + " de folga"}</span>
              )}
              {gastoDelta !== null && (
                <span className={"prumo-chip " + (gastoDelta <= 0 ? "pos" : "neg")} title="Variável lançado (sua parte, sem parcelas) no mesmo intervalo de dias dos dois meses.">
                  {(gastoDelta > 0 ? "▲ " : "▼ ") + fmt(Math.abs(gastoDelta)) + gastoDeltaLbl}
                </span>
              )}
              <span className="prumo-cap" onClick={function() { sSI(String(sal)); sES(true); }} style={{ cursor: "pointer" }}>
                {"Renda " + fmt(totalInc) + " · " + pct(savR) + " poupado"}
              </span>
            </div>
            {renderRendaEdit()}
            {extraCr > 0 && !eSal && (
              <div className="prumo-cap" style={{ marginTop: 4, fontSize: 11 }}>{"Salário " + fmt(sal) + " + Extra " + fmt(extraCr)}</div>
            )}
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div className="prumo-lbl">{"Score do mês"}</div>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 30, fontWeight: 700, color: scoreColor, lineHeight: 1, marginTop: 4, fontFeatureSettings: "'tnum'", fontVariantNumeric: "tabular-nums" }}>{String(scoreNum)}</div>
            <div style={{ fontSize: 12, color: scoreColor, fontWeight: 700, marginTop: 2 }}>{scoreLbl}</div>
          </div>
        </div>
        <div className="prumo-ring-row">
          {rings.map(function(r) {
            var isEditing = editPctId === r.id;
            var isHover = hoverRingId === r.id;
            // Agrega: principais com soma das subs
            var groupCats = cats.filter(function(c) { return c.group === r.id && !c.parent; });
            var agg = groupCats.map(function(p) {
              var ownVal = spC[p.id] || 0;
              var subs = cats.filter(function(c) { return c.parent === p.id; });
              var subVal = subs.reduce(function(a, s) { return a + (spC[s.id] || 0); }, 0);
              return { cat: p, total: ownVal + subVal };
            }).filter(function(x) { return x.total > 0; }).sort(function(a, b) { return b.total - a.total; });
            var savePct = function() {
              var v = parseInt(pctDraft, 10);
              if (!isNaN(v) && v >= 0 && v <= 100) {
                var newPcts = { ...cfg.pcts, [r.id]: v };
                saveCfg({ ...cfg, pcts: newPcts });
              }
              sEditPctId(null);
            };
            return (
              <div key={r.id} className="prumo-ring-card" style={{ position: "relative", cursor: agg.length > 0 ? "pointer" : "default" }}
                onMouseEnter={function() { if (agg.length > 0) sHoverRingId(r.id); }}
                onMouseLeave={function() { sHoverRingId(null); }}
                onClick={function() { if (agg.length > 0) sHoverRingId(isHover ? null : r.id); }}>
                <Donut pct={r.used} color={r.color} />
                {isEditing ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "center", margin: "6px 0 2px" }} onClick={function(e) { e.stopPropagation(); }}>
                    <span style={{ fontSize: 10, color: "var(--ink-3)", fontWeight: 600 }}>{r.label + " ·"}</span>
                    <input
                      autoFocus
                      type="number"
                      min="0"
                      max="100"
                      value={pctDraft}
                      onChange={function(e) { sPctDraft(e.target.value); }}
                      onBlur={savePct}
                      onKeyDown={function(e) { if (e.key === "Enter") savePct(); if (e.key === "Escape") sEditPctId(null); }}
                      style={{ width: 38, padding: "2px 4px", border: "1px solid var(--brand)", borderRadius: 5, fontSize: 11, textAlign: "center", fontFamily: "var(--f-mono)", outline: "none" }}
                    />
                    <span style={{ fontSize: 10, color: "var(--ink-3)", fontWeight: 600 }}>{"%"}</span>
                  </div>
                ) : (
                  <div className="prumo-ring-lbl" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
                    <span>{r.label + " · " + String(r.pct) + "%"}</span>
                    <button
                      onClick={function(e) { e.stopPropagation(); sEditPctId(r.id); sPctDraft(String(r.pct)); }}
                      style={{ background: "transparent", border: "none", padding: 0, cursor: "pointer", color: "var(--ink-4)", fontSize: 10, lineHeight: 1 }}
                      title="Editar meta"
                    >{"✎"}</button>
                  </div>
                )}
                <div className="prumo-ring-val">{String(r.used) + "%"}</div>
                <div className="prumo-cap" style={{ fontSize: 10, marginTop: 2 }}>{fmt(r.s) + " / " + fmt(r.b)}</div>
                {isHover && agg.length > 0 && (
                  <div style={{ position: "absolute", top: "100%", left: "50%", transform: "translateX(-50%)", marginTop: 8, background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px", boxShadow: "var(--shadow-2)", zIndex: 30, minWidth: 220, textAlign: "left", maxHeight: "60vh", overflowY: "auto" }} onClick={function(e) { e.stopPropagation(); }}>
                    <div className="prumo-lbl" style={{ marginBottom: 6 }}>{r.label + " · " + fmt(r.s)}</div>
                    {agg.map(function(item) {
                      var subs = cats.filter(function(c) { return c.parent === item.cat.id && (spC[c.id] || 0) > 0; }).sort(function(a, b) { return (spC[b.id] || 0) - (spC[a.id] || 0); });
                      return (
                        <div key={item.cat.id}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 0", fontSize: 12, color: "var(--ink-2)" }}>
                            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span>{item.cat.icon}</span>
                              <span style={{ fontWeight: 600 }}>{item.cat.name}</span>
                            </span>
                            <span className="prumo-num" style={{ fontSize: 11 }}>{fmt(item.total)}</span>
                          </div>
                          {subs.map(function(s) {
                            return (
                              <div key={s.id} style={{ display: "flex", justifyContent: "space-between", padding: "1px 0 1px 22px", fontSize: 10, color: "var(--ink-3)" }}>
                                <span>{"└ " + (s.icon ? s.icon + " " : "") + s.name}</span>
                                <span className="prumo-num">{fmt(spC[s.id] || 0)}</span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                    <div style={{ borderTop: "1px solid var(--line)", marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                      <span className="prumo-cap">{"Orçado"}</span>
                      <span className="prumo-num">{fmt(r.b)}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ═══ CAIXA · SÓ COMO ALERTA — aparece quando algum dos próximos meses fecha negativo na conta ═══ */}
      {caixaAlerta && (
        <div className="prumo-card l-neg span2">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Sua conta aguenta?"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 17, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>
                {"Em " + caixaAlerta.label + " sai mais do que entra: " + fmt(caixaAlerta.saldo)}
              </h2>
            </div>
            <span style={{ fontSize: 22 }}>{"⚠️"}</span>
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6 }}>
            {"Isso é o dinheiro saindo da conta, não o seu orçamento. A diferença pro \"pode gastar\" é o cartão: "}
            {caixaAlerta.fatura > 0 && <span>{"a fatura que vence em " + caixaAlerta.label + " traz " + fmt(caixaAlerta.fatura) + " de compras de meses anteriores — já contadas no mês em que aconteceram"}</span>}
            {caixaAlerta.fatura > 0 && caixaAlerta.cartaoDoMes > 0 && <span>{"; "}</span>}
            {caixaAlerta.cartaoDoMes > 0 && <span>{"já " + fmt(caixaAlerta.cartaoDoMes) + " do cartão deste mês só sai da conta na próxima fatura"}</span>}
            {"."}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
            <span className="prumo-cap" style={{ fontSize: 11 }}>{"Garanta saldo em conta pra cobrir esse mês — sem mexer no aporte."}</span>
            <button className="prumo-btn ghost" style={{ fontSize: 11, padding: "6px 10px" }} onClick={function() { if (sTab) sTab("analise"); }}>{"Ver fluxo de caixa →"}</button>
          </div>
        </div>
      )}

      {/* ═══ COMPARATIVO MÊS ANTERIOR → ATUAL (mudou da aba Projeção pra cá) ═══ */}
      {prevSp && (
        <div className="prumo-card span2">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Comparativo"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{MA[mo === 0 ? 11 : mo - 1] + " → " + MA[mo]}</h2>
            </div>
          </div>
          {GR.map(function(g) {
            var cmpCur = spent[g.id]; var cmpPv = prevSp[g.id]; var cmpDiff = cmpCur - cmpPv;
            var cmpPD = cmpPv > 0 ? cmpDiff / cmpPv : 0;
            var cmpGood = g.id === "investimentos" ? cmpDiff > 0 : cmpDiff < 0;
            return (
              <div key={g.id} className="prumo-cmp-row">
                <div style={{ width: 4, height: 32, borderRadius: 2, background: g.color, flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: 13, color: "var(--ink-2)", fontWeight: 600 }}>{g.label}</span>
                <span className="prumo-num" style={{ minWidth: 80, textAlign: "right", fontSize: 12, color: "var(--ink-3)" }}>{fmt(cmpPv)}</span>
                <span style={{ color: "var(--ink-4)" }}>{"→"}</span>
                <span className="prumo-num" style={{ minWidth: 80, textAlign: "right", fontSize: 13 }}>{fmt(cmpCur)}</span>
                <span className={"prumo-chip " + (cmpGood ? "pos" : "neg")} style={{ minWidth: 70, justifyContent: "center" }}>{(cmpDiff > 0 ? "▲ " : "▼ ") + pct(Math.abs(cmpPD))}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ FATURA DO CARTÃO (espelha o app do banco: atual + próximas) ═══ */}
      {hasAnyCard && (
        <div className="prumo-card l-accent span2">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Fatura do cartão"}</div>
              <div className="prumo-cap">{"A próxima a fechar e as seguintes — como no app do banco"}</div>
            </div>
          </div>

          {(curCrossesYear || !curInvoice) ? (
            <div className="prumo-cap" style={{ padding: "12px 0" }}>{curCrossesYear ? "⚠ A próxima fatura vence em janeiro e os dados do ano seguinte não carregaram agora — navegue até janeiro pra ver o detalhe." : "Sem próximas faturas pra mostrar a partir deste mês."}</div>
          ) : (
            <div>
              {/* FATURA ATUAL — a próxima a fechar/vencer (destaque) */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 12, color: "var(--ink-2)", fontWeight: 700 }}>{"Fatura atual · vence em " + curInvoice.label}</span>
                <span className="prumo-chip warn">{pct(pctCur) + " do salário"}</span>
              </div>
              <div className="prumo-big accent" style={{ marginTop: 2 }}>{fmt(curInvoice.gross)}</div>
              <div className="prumo-meter" style={{ height: 8, marginTop: 8 }}>
                <i style={{ width: pct(pctCur), background: "var(--accent)" }} />
              </div>
              <div className="prumo-cap" style={{ marginTop: 6 }}>{"Líquido após reembolsos: " + fmt(curInvoice.net)}</div>
              {curInvoice.parc > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                  <span className="prumo-cap" style={{ fontSize: 11 }}>{"📅 Parcelado nesta fatura: " + fmt(curInvoice.parc)}</span>
                  <span className="prumo-chip" style={{ fontSize: 10 }}>{pct(sal > 0 ? curInvoice.parc / sal : 0) + " do salário"}</span>
                </div>
              )}

              {/* PRÓXIMAS FATURAS — parcelas já comprometidas, estilo "Selecione uma fatura" */}
              {nextInvoices.length > 0 && (
                <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                  <div className="prumo-lbl" style={{ marginBottom: 6 }}>{"Próximas faturas"}</div>
                  {nextInvoices.map(function(iv) {
                    return (
                      <div key={iv.mo0} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: "1px solid var(--line)", gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", flexShrink: 0 }}>{iv.label}</span>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontFamily: "var(--f-display)", fontSize: 14, fontWeight: 700, color: "var(--ink-2)", fontVariantNumeric: "tabular-nums" }}>{fmt(iv.gross)}</div>
                          {iv.parc > 0 && (
                            <div className="prumo-cap" style={{ fontSize: 10 }}>{"📅 " + fmt(iv.parc) + " parcelado · " + pct(sal > 0 ? iv.parc / sal : 0) + " do salário"}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ALERTAS DO MÊS — a luz vermelha do painel */}
      {alertas.length > 0 && (
        <div className="prumo-card l-neg span2">
          <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Alertas do mês"}</div>
          {alertas.map(function(al, ai) {
            return (
              <div key={ai} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "6px 0", borderBottom: ai < alertas.length - 1 ? "1px solid var(--line)" : "none" }}>
                <span style={{ fontSize: 14, flexShrink: 0 }}>{al.ico}</span>
                <span style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.5 }}>{al.txt}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* RESERVA */}
      <div className="prumo-card l-pos">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div className="prumo-lbl">{"Reserva de emergência"}</div>
          <select
            value={reservaModo}
            onChange={function(e) { saveCfg({ ...cfg, reservaModo: e.target.value }); }}
            style={{ fontSize: 9, padding: "3px 18px 3px 7px", border: "1px solid var(--line-2)", borderRadius: 6, background: "var(--surface)", color: "var(--ink-3)", fontFamily: "var(--f-mono)", letterSpacing: ".08em", textTransform: "uppercase", fontWeight: 600, cursor: "pointer", outline: "none", appearance: "none", backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='5' viewBox='0 0 8 5'><path fill='%2362728a' d='M0 0l4 5 4-5z'/></svg>\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 6px center" }}
          >
            <option value="current">{"MÊS ATUAL"}</option>
            <option value="avg6">{"MÉDIA 6M"}</option>
            <option value="avg12">{"MÉDIA 12M"}</option>
            <option value="manual">{"MANUAL"}</option>
          </select>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
          <span style={{ fontFamily: "var(--f-display)", fontSize: 38, fontWeight: 500, color: "var(--pos)", lineHeight: 1, fontFeatureSettings: "'tnum'", fontVariantNumeric: "tabular-nums" }}>
            {mesesCobertos.toFixed(1).replace(".", ",")}
          </span>
          <span className="prumo-cap">{"meses"}</span>
        </div>
        <div className={"prumo-chip " + reservaChipKind} style={{ marginTop: 8 }}>{"⚡ " + reservaStatus}</div>
        <div className="prumo-meter" style={{ marginTop: 14, height: 10 }}>
          <i style={{ width: String(reservaPct) + "%", background: "linear-gradient(90deg, var(--warn), var(--pos))" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
          <span className="prumo-cap">{"0m"}</span>
          <span className="prumo-cap">{"3m"}</span>
          <span className="prumo-cap">{"6m"}</span>
          <span className="prumo-cap" style={{ color: "var(--pos)", fontWeight: 700 }}>{"12m+"}</span>
        </div>
        {reservaModo === "manual" && (
          <div style={{ marginTop: 10 }}>
            <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Definir essencial/mês (manual)"}</div>
            <div className="prumo-input-affix">
              <span className="prefix">{"R$"}</span>
              <input
                className="prumo-input mono right with-prefix"
                placeholder="0"
                inputMode="decimal"
                defaultValue={reservaManual > 0 ? String(reservaManual).replace(".", ",") : ""}
                onBlur={function(e) {
                  var raw = String(e.target.value).replace(/\./g, "").replace(",", ".");
                  var v = parseFloat(raw);
                  saveCfg({ ...cfg, reservaManual: isNaN(v) ? 0 : v });
                }}
                style={{ fontSize: 12, padding: "8px 11px 8px 30px" }}
              />
            </div>
          </div>
        )}
        <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 12, display: "flex", justifyContent: "space-between" }}>
          <div>
            <div className="prumo-cap">{"Reserva"}</div>
            <div className="prumo-num" style={{ fontSize: 13 }}>{fmt(reservaTotal)}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="prumo-cap">{reservaModo === "avg6" ? "Média 6m" : reservaModo === "avg12" ? "Média 12m" : reservaModo === "manual" ? "Manual" : "Mês atual"}</div>
            <div className="prumo-num" style={{ fontSize: 13 }}>{fmt(despEssMensal)}</div>
          </div>
        </div>
      </div>

      {/* TAXA DE POUPANÇA */}
      <div className="prumo-card l-brand">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Taxa de poupança"}</div>
            <div className="prumo-cap">{"Investido / Renda do mês"}</div>
          </div>
          <div className="prumo-big" style={{ color: savR >= 0.25 ? "var(--pos)" : savR >= 0.1 ? "var(--accent)" : "var(--neg)" }}>{pct(savR)}</div>
        </div>
        <div className="prumo-meter" style={{ height: 8, marginTop: 8 }}>
          <i style={{ width: pct(Math.min((spent.investimentos || 0) / Math.max(totalInc, 1), 1)), background: "var(--brand)" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11 }}>
          <span className="prumo-num">{fmt(spent.investimentos || 0)}</span>
          <span className="prumo-cap">{"Meta 25%: " + fmt(totalInc * 0.25)}</span>
        </div>
      </div>

      {/* A RECEBER */}
      <div className="prumo-card l-warn" style={{ cursor: "pointer" }} onClick={function() { sTab("deve"); }}>
        <div className="prumo-lbl">{"A receber"}</div>
        <div className="prumo-big accent" style={{ fontSize: 30, marginTop: 4 }}>{fmt(devTotalPending)}</div>
        <div className="prumo-cap" style={{ marginTop: 4 }}>
          {String(devList.length) + " " + (devList.length === 1 ? "pessoa" : "pessoas") + " · " + String(Object.values(debtors).reduce(function(a, d) { return a + d.items.length; }, 0)) + " lançamentos"}
        </div>
        {devTop.length === 0 ? (
          <div className="prumo-cap" style={{ marginTop: 14, padding: "10px 0", textAlign: "center" }}>{"Nenhum devedor neste mês 👍"}</div>
        ) : devTop.map(function(d, i) {
          var initial = String(d.name || "?").charAt(0).toUpperCase();
          return (
            <div key={i} className="prumo-dev">
              <div className="prumo-dev-av">{initial}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{d.name}</div>
                <div className="prumo-cap">{d.pending > 0 ? "pendente" : "✓ quitado"}</div>
              </div>
              <div className="prumo-num" style={{ color: d.pending > 0 ? "var(--accent-2)" : "var(--pos)" }}>{d.pending > 0 ? fmt(d.pending) : "✓"}</div>
            </div>
          );
        })}
      </div>

      {/* ═══ MAIORES GASTOS DO MÊS ─ span2 ═══ */}
      <div className="prumo-card span2">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Maiores gastos do mês"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{"Ranking de consumo · " + MS[mo]}</h2>
          </div>
          <button className="prumo-btn ghost" onClick={function() { sTab("input"); }}>{"Ver lançamentos →"}</button>
        </div>
        {topSpend.length === 0 ? (
          <div className="prumo-cap" style={{ padding: "20px 0", textAlign: "center" }}>{"Nenhum gasto lançado neste mês ainda. Use o botão + para começar."}</div>
        ) : topSpend.map(function(item, idx) {
          var grpColor = rankColor(item.cat.group);
          var w = pct(item.total / topSpendMax);
          return (
            <div key={item.cat.id} style={{ padding: "11px 0", borderBottom: idx < topSpend.length - 1 ? "1px solid var(--line)" : "none" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6, gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span style={{ fontFamily: "var(--f-mono)", fontSize: 12, color: "var(--ink-3)", fontWeight: 700, width: 14, textAlign: "right" }}>{String(idx + 1)}</span>
                  <span style={{ fontSize: 16 }}>{item.cat.icon}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.cat.name}</span>
                </div>
                <span style={{ fontFamily: "var(--f-display)", fontSize: 15, fontWeight: 700, color: "var(--ink)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmt(item.total)}</span>
              </div>
              <div className="prumo-meter" style={{ height: 6 }}>
                <i style={{ width: w, background: grpColor }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* TERMÔMETRO IF */}
      <div className="prumo-card">
        <div className="prumo-lbl">{"Termômetro de IF"}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, margin: "8px 0 12px" }}>
          <span style={{ fontFamily: "var(--f-display)", fontSize: 38, fontWeight: 500, color: "var(--brand)", lineHeight: 1, fontFeatureSettings: "'tnum'", fontVariantNumeric: "tabular-nums" }}>{ifPct.toFixed(0) + "%"}</span>
          <div style={{ fontSize: 12, lineHeight: 1.3 }}>
            <div className="prumo-num" style={{ fontSize: 13 }}>{fmt(rendaPassiva) + "/m"}</div>
            <div className="prumo-cap" style={{ fontSize: 11 }}>{"renda passiva (0,7%)"}</div>
          </div>
        </div>
        <div style={{ position: "relative", height: 14, background: "var(--surface-2)", borderRadius: 7, overflow: "hidden" }}>
          <div style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: String(ifFillPct) + "%", background: "linear-gradient(90deg, var(--brand), var(--accent))" }} />
          <div style={{ position: "absolute", left: "25%", top: 0, bottom: 0, width: 2, background: "oklch(1 0 0 / .6)" }} />
          <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 2, background: "oklch(1 0 0 / .6)" }} />
          <div style={{ position: "absolute", left: "75%", top: 0, bottom: 0, width: 2, background: "oklch(1 0 0 / .6)" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
          <span className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)" }}>{"25%"}</span>
          <span className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)", color: "var(--brand)", fontWeight: 700 }}>{"50%"}</span>
          <span className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)" }}>{"75%"}</span>
          <span className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)" }}>{"IF"}</span>
        </div>
      </div>

      {/* PROJEÇÃO ANUAL ─ full */}
      <div className="prumo-card full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Projeção anual"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{"Despesa mensal · 12 meses"}</h2>
          </div>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--ink-2)" }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "var(--brand)" }}></span>{"Essenciais"}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--ink-2)" }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "var(--ink-2)" }}></span>{"Investim."}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--ink-2)" }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "var(--accent)" }}></span>{"Não-ess."}</div>
          </div>
        </div>
        {chD && chD.length > 0 ? (
          <div className="prumo-yr">
            {chD.map(function(d, i) {
              var total = d.e + d.i + d.d;
              var h = chMx > 0 ? (total / chMx) * 100 : 0;
              var cur = i === mo;
              var real = d.real;
              var brandCol = real ? "var(--brand)" : "var(--brand-soft)";
              var inkCol = real ? "var(--ink-2)" : "var(--ink-soft)";
              var accCol = real ? "var(--accent)" : "var(--accent-soft)";
              return (
                <div key={i} className={"prumo-yr-col" + (hovM === i ? " active" : "")} onMouseEnter={function() { sHM(i); }} onMouseLeave={function() { sHM(null); }} onClick={function() { sHM(hovM === i ? null : i); }}>
                  <div className={"prumo-yr-val" + ((cur || hovM === i) ? " show" : "")}>{total > 0 ? fK(total) : ""}</div>
                  <div className="prumo-yr-spacer">
                    <div className="prumo-yr-stack" style={{ height: String(h) + "%" }}>
                      <i style={{ flex: String(d.e) + " 0 0", background: brandCol }} />
                      <i style={{ flex: String(d.i) + " 0 0", background: inkCol }} />
                      <i style={{ flex: String(d.d) + " 0 0", background: accCol }} />
                    </div>
                  </div>
                  <div className={"prumo-yr-mes" + (cur ? " cur" : "")}>{d.mes}</div>
                  {hovM === i && <ChartTip d={d} i={i} cats={cats} rcv={cur ? dRcv : 0} />}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="prumo-cap" style={{ padding: "30px 0", textAlign: "center" }}>{"Carregando dados anuais..."}</div>
        )}
      </div>
    </div>
  );
}

/* ══ ANÁLISE PRUMO ══ */
/* ══ ANO A ANO (2026-11-21) ══
   Compara os anos lado a lado com a MESMA conta do gráfico anual (calcAnoMeses). O ano aberto e o seguinte vêm ao
   vivo (props); os anteriores são lidos do banco — SÓ LEITURA, nada é gravado — e os já encerrados ficam em cache
   na sessão. Anos sem lançamento ficam de fora. Renda não entra: o app só guarda o salário atual, sem histórico.
   Ano que ainda não começou entra só como comprometido (fixas + parcelas), tracejado no gráfico. */
var ANO_A_ANO_DESDE = 2023; // mesmo início do "Exportar tudo"
var _yoyCache = {}; // "uid|ano" → 12 meses (só anos encerrados)
// Cores dos anos: fora do azul/dourado/marinho dos grupos (essenciais/não essenciais/investido) da barra empilhada
var YOY_CORES = ["var(--cat-3)", "var(--cat-2)", "var(--cat-5)", "var(--cat-6)", "var(--cat-7)", "var(--cat-9)"];
function AnoAAnoPrumo(props) {
  var yr = props.yr;
  var cfg = props.cfg;
  var cats = props.cats || DC;
  var hoje = new Date();
  var anoHoje = hoje.getFullYear();
  var mesHoje = hoje.getMonth();
  var [lidos, sLidos] = useState({}); // ano → 12 meses lidos do banco
  var [carregando, sCarregando] = useState(false);
  var [falhou, sFalhou] = useState(false);

  // Anos a ler: do início até o ano de hoje, menos os que já chegam ao vivo (o aberto e o seguinte)
  var anosLer = [];
  for (var y0 = ANO_A_ANO_DESDE; y0 <= anoHoje; y0++) { if (y0 !== yr && y0 !== yr + 1) anosLer.push(y0); }
  var chaveLer = anosLer.join(",");
  useEffect(function() {
    if (!_uid) return;
    var ativo = true;
    var jaTem = {};
    var faltam = [];
    anosLer.forEach(function(y) {
      var ck = _uid + "|" + String(y);
      if (y < anoHoje && _yoyCache[ck]) jaTem[y] = _yoyCache[ck]; else faltam.push(y);
    });
    sLidos(jaTem);
    sFalhou(false);
    if (!faltam.length) { sCarregando(false); return; }
    sCarregando(true);
    var proms = [];
    faltam.forEach(function(y) { for (var m = 0; m < 12; m++) proms.push(ld("fc2-m-" + tk(y, m), null)); });
    Promise.all(proms).then(function(r) {
      if (!ativo) return;
      var nv = Object.assign({}, jaTem);
      faltam.forEach(function(y, yi) {
        var meses = r.slice(yi * 12, yi * 12 + 12).map(function(b) { return b || { tx: [], cr: [], fs: {} }; });
        nv[y] = meses;
        if (y < anoHoje) _yoyCache[_uid + "|" + String(y)] = meses;
      });
      sLidos(nv);
      sCarregando(false);
    }).catch(function() { if (ativo) { sCarregando(false); sFalhou(true); } });
    return function() { ativo = false; };
  }, [chaveLer]);

  if (!cfg) return null;

  // Fontes: anos lidos + o aberto (ao vivo) + o seguinte (janela)
  var fontes = {};
  Object.keys(lidos).forEach(function(k) { fontes[k] = lidos[k]; });
  if (props.yrD && props.yrD.length >= 12) fontes[yr] = props.yrD.slice(0, 12);
  if (props.yrNext && props.yrNext.length === 12) fontes[yr + 1] = props.yrNext;

  var byId = {};
  cats.forEach(function(c) { byId[c.id] = c; });
  var raiz = function(cid) { var c = byId[cid]; return (c && c.parent && byId[c.parent]) ? c.parent : cid; };

  // Até o ano que vem: com 2027 aberto a janela também traz 2028, que só teria fixas repetidas
  var anos = Object.keys(fontes).map(Number).filter(function(y) { return y <= anoHoje + 1; }).sort(function(a, b) { return a - b; }).map(function(y) {
    var futuro = y > anoHoje;
    var moRef = y < anoHoje ? 12 : (y === anoHoje ? mesHoje : 0);
    var meses = calcAnoMeses(fontes[y], cfg, y, moRef);
    // Ano real: só meses com lançamento (o ano em curso para no mês de hoje — compra lançada adiantada não conta).
    // Ano futuro: o que já está comprometido em cada mês.
    var usa = meses.map(function(d, i) { return futuro ? d.td > 0 : (!!d.real && (y !== anoHoje || i <= mesHoje)); });
    var a = { ano: y, futuro: futuro, emCurso: y === anoHoje, meses: meses, usa: usa, n: 0, ess: 0, des: 0, inv: 0, cats: {}, ultimo: -1 };
    meses.forEach(function(d, i) {
      if (!usa[i]) return;
      a.n += 1; a.ess += d.e; a.des += d.d; a.inv += d.i; a.ultimo = i;
      Object.keys(d.cats || {}).forEach(function(cid) {
        var c = byId[cid];
        if (c && c.group === "investimentos") return;
        var rid = raiz(cid);
        a.cats[rid] = (a.cats[rid] || 0) + d.cats[cid];
      });
    });
    a.gasto = a.ess + a.des;
    return a;
  }).filter(function(a) { return a.n > 0; });

  var reais = anos.filter(function(a) { return !a.futuro; });
  // Mesmo período: compara com o ano anterior nos mesmos meses (ano em curso: jan até o mês de hoje)
  var porAno = {};
  anos.forEach(function(a) { porAno[a.ano] = a; });
  anos.forEach(function(a) {
    var p = porAno[a.ano - 1];
    if (a.futuro || !p || p.futuro) return;
    var ate = a.emCurso ? mesHoje : 11;
    var sA = 0; var sP = 0;
    for (var i = 0; i <= ate; i++) {
      if (a.usa[i]) sA += a.meses[i].e + a.meses[i].d;
      if (p.usa[i]) sP += p.meses[i].e + p.meses[i].d;
    }
    if (sP > 0) a.vsAnt = { pct: (sA - sP) / sP, ate: ate, ano: p.ano };
  });

  // Gráfico mês a mês: gasto (sem investimentos) de cada ano
  var gMax = 1;
  anos.forEach(function(a) { a.meses.forEach(function(d, i) { if (a.usa[i] && d.e + d.d > gMax) gMax = d.e + d.d; }); });
  var gx = function(i) { return 30 + i * (300 / 11); };
  var gy = function(v) { return 124 - (v / gMax) * 108; };
  var segmentos = function(a) {
    var segs = []; var cur = [];
    a.meses.forEach(function(d, i) {
      if (a.usa[i]) cur.push(String(Math.round(gx(i))) + "," + String(Math.round(gy(d.e + d.d))));
      else if (cur.length) { segs.push(cur); cur = []; }
    });
    if (cur.length) segs.push(cur);
    return segs;
  };

  // Categorias: média por mês com lançamento (anos parciais ficam comparáveis), últimos 3 anos reais
  var anosCat = reais.slice(-3);
  var ultReal = anosCat.length ? anosCat[anosCat.length - 1] : null;
  var penReal = anosCat.length > 1 ? anosCat[anosCat.length - 2] : null;
  var catRows = [];
  if (ultReal && anosCat.length > 1) {
    var ids = {};
    anosCat.forEach(function(a) { Object.keys(a.cats).forEach(function(k) { ids[k] = true; }); });
    catRows = Object.keys(ids).map(function(cid) {
      var c = byId[cid];
      var vals = anosCat.map(function(a) { return a.n > 0 ? (a.cats[cid] || 0) / a.n : 0; });
      var vU = vals[vals.length - 1]; var vP = vals[vals.length - 2];
      return { id: cid, name: c ? c.name : "Sem categoria", icon: c && c.icon ? c.icon : "🏷️", vals: vals, delta: vP > 0 ? (vU - vP) / vP : null, peso: Math.max(vU, vP) };
    }).filter(function(r) { return r.peso >= 1; }).sort(function(a, b) { return b.peso - a.peso; }).slice(0, 8);
  }

  var maxTot = Math.max.apply(null, anos.map(function(a) { return a.gasto + a.inv; }).concat([1]));
  var corDe = function(idx) { return YOY_CORES[idx % YOY_CORES.length]; };
  var perLbl = function(ate) { return ate >= 11 ? "o ano todo" : "jan–" + MA[ate].toLowerCase(); };

  return (
    <div className="prumo-card l-brand full">
      <div className="prumo-card-hd">
        <div>
          <div className="prumo-lbl">{"Ano a ano"}</div>
          <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Como os anos se comparam"}</h2>
        </div>
        <span style={{ fontSize: 22 }}>{"📆"}</span>
      </div>
      <div className="prumo-cap" style={{ marginBottom: 12, lineHeight: 1.5 }}>
        {"Gasto é a sua parte, sem investimentos. O ano em curso conta até " + MS[mesHoje].toLowerCase() + "; o ano que vem entra só com o que já está comprometido."}
        {carregando ? " Buscando anos anteriores…" : ""}
        {falhou ? " Não consegui ler os anos anteriores agora." : ""}
      </div>

      {anos.length === 0 && <div className="prumo-cap">{"Ainda não há lançamentos pra comparar."}</div>}

      {/* Resumo por ano */}
      {anos.map(function(a, ai) {
        var tot = a.gasto + a.inv;
        var w = function(v) { return String(Math.max(0, (v / maxTot) * 100)) + "%"; };
        var piorou = a.vsAnt && a.vsAnt.pct > 0;
        return (
          <div key={a.ano} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: corDe(ai), flexShrink: 0 }}></span>
                <span className="prumo-num" style={{ fontSize: 15, color: "var(--ink)" }}>{String(a.ano)}</span>
                <span className={"prumo-chip" + (a.futuro ? " warn" : a.emCurso ? " brand" : "")} style={{ fontSize: 10 }}>{a.futuro ? "comprometido" : a.emCurso ? "até " + MA[mesHoje].toLowerCase() : "fechado"}</span>
              </div>
              <span className="prumo-num" style={{ fontSize: 15, color: "var(--ink)" }}>{fmt(a.gasto)}</span>
            </div>
            <div style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", background: "var(--surface-2)", margin: "7px 0 5px" }}>
              <div title={"Essenciais " + fmt(a.ess)} style={{ width: w(a.ess), background: GR[0].color }}></div>
              <div title={"Não essenciais " + fmt(a.des)} style={{ width: w(a.des), background: GR[2].color }}></div>
              <div title={"Investido " + fmt(a.inv)} style={{ width: w(a.inv), background: GR[1].color }}></div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span className="prumo-cap" style={{ fontSize: 11 }}>{fmt(a.gasto / a.n) + " por mês · " + String(a.n) + (a.n === 1 ? " mês" : " meses") + " · investido " + fmt(a.inv)}</span>
              {a.vsAnt && (
                <span className={"prumo-chip " + (piorou ? "neg" : "pos")} style={{ fontSize: 10 }} title={"Gasto de " + perLbl(a.vsAnt.ate) + " comparado com o mesmo período de " + String(a.vsAnt.ano)}>
                  {(piorou ? "▲ " : "▼ ") + String(Math.abs(Math.round(a.vsAnt.pct * 100))) + "% vs " + String(a.vsAnt.ano) + (a.vsAnt.ate < 11 ? " (" + perLbl(a.vsAnt.ate) + ")" : "")}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {anos.length > 0 && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
          {[{ l: "Essenciais", c: GR[0].color }, { l: "Não essenciais", c: GR[2].color }, { l: "Investido", c: GR[1].color }].map(function(lg) {
            return <span key={lg.l} className="prumo-cap" style={{ fontSize: 10, display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: lg.c }}></span>{lg.l}</span>;
          })}
        </div>
      )}

      {/* Mês a mês, um traço por ano */}
      {anos.length > 0 && (
        <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <div className="prumo-lbl">{"Mês a mês"}</div>
          <svg viewBox="0 0 340 146" style={{ width: "100%", maxWidth: 460, height: "auto", display: "block", margin: "4px auto 0" }} role="img"
            aria-label={"Gasto por mês de cada ano: " + anos.map(function(a) { return String(a.ano) + " " + fmt(a.gasto); }).join(", ")}>
            {[0, 0.5, 1].map(function(f) {
              var yv = gy(gMax * f);
              return (
                <g key={f}>
                  <line x1="30" x2="330" y1={yv} y2={yv} stroke="var(--line)" strokeWidth="1" />
                  <text x="26" y={yv + 3} textAnchor="end" fontSize="8" fill="var(--ink-4)" fontFamily="var(--f-mono)">{fK(gMax * f)}</text>
                </g>
              );
            })}
            {MA.map(function(m, i) {
              return <text key={m} x={gx(i)} y="140" textAnchor="middle" fontSize="8" fill="var(--ink-3)" fontFamily="var(--f-mono)">{m.slice(0, 1)}</text>;
            })}
            {anos.map(function(a, ai) {
              return segmentos(a).map(function(sg, si) {
                return sg.length > 1
                  ? <polyline key={String(a.ano) + "-" + String(si)} points={sg.join(" ")} fill="none" stroke={corDe(ai)} strokeWidth="2" strokeDasharray={a.futuro ? "4 3" : "none"} strokeLinejoin="round" strokeLinecap="round" />
                  : <circle key={String(a.ano) + "-" + String(si)} cx={sg[0].split(",")[0]} cy={sg[0].split(",")[1]} r="2.5" fill={corDe(ai)} />;
              });
            })}
          </svg>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {anos.map(function(a, ai) {
              return <span key={a.ano} className="prumo-cap" style={{ fontSize: 11, display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 14, height: 0, borderTop: "2px " + (a.futuro ? "dashed " : "solid ") + corDe(ai) }}></span>{String(a.ano) + (a.futuro ? " (comprometido)" : "")}</span>;
            })}
          </div>
        </div>
      )}

      {/* Por categoria: média por mês */}
      {catRows.length > 0 && (
        <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <div className="prumo-lbl">{"Por categoria · média por mês"}</div>
          <div className="prumo-cap" style={{ marginBottom: 6 }}>{"Média dos meses com lançamento, pra comparar ano fechado com ano em curso."}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 0", borderBottom: "1px solid var(--line)" }}>
            <span style={{ flex: 1 }}></span>
            {anosCat.map(function(a) { return <span key={a.ano} className="prumo-lbl" style={{ width: 52, textAlign: "right", margin: 0 }}>{String(a.ano)}</span>; })}
            <span className="prumo-lbl" style={{ width: 50, textAlign: "right", margin: 0 }}>{"Δ"}</span>
          </div>
          {catRows.map(function(r) {
            var sobe = r.delta !== null && r.delta > 0;
            return (
              <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: "var(--ink-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.icon + " " + r.name}</span>
                {r.vals.map(function(v, vi) {
                  return <span key={vi} className="prumo-num" style={{ width: 52, textAlign: "right", fontSize: 11, color: vi === r.vals.length - 1 ? "var(--ink)" : "var(--ink-3)" }}>{v > 0 ? fK(v) : "—"}</span>;
                })}
                <span className="prumo-num" style={{ width: 50, textAlign: "right", fontSize: 11, color: r.delta === null ? "var(--ink-4)" : sobe ? "var(--neg)" : "var(--pos)" }}>
                  {r.delta === null ? "novo" : (sobe ? "▲" : "▼") + String(Math.abs(Math.round(r.delta * 100))) + "%"}
                </span>
              </div>
            );
          })}
          {penReal && <div className="prumo-cap" style={{ fontSize: 10, marginTop: 6 }}>{"Δ = " + String(ultReal.ano) + " contra " + String(penReal.ano) + "."}</div>}
        </div>
      )}
    </div>
  );
}

function AnalisePrumo(props) {
  var chD = props.chD;
  var mo = props.mo;
  var yr = props.yr;
  var yrD = props.yrD;
  // Janela de meses (ano aberto + seguinte + fim do anterior): só o fluxo de caixa usa — o resto da Análise é "do ano"
  var yrX = props.yrX || yrD;
  var cats = props.cats;
  var myP = props.myP;
  var cfg = props.cfg;
  var activeInst = props.activeInst || [];
  var totalInstMonthly = props.totalInstMonthly || 0;
  var instCheio = activeInst.reduce(function(a, it) { return a + it.amount; }, 0); // valor cheio no cartão
  var rmInst = props.rmInst;
  var [selCat, sSelCat] = useState(null); // categoria isolada no gráfico "Categorias mês a mês"
  var [fluxoSel, sFluxoSel] = useState(null); // mês aberto no popup "extrato caixa" do fluxo
  var [fluxoView, sFluxoView] = useState("caixa"); // popup: "caixa" (extrato) | "cenario" (real × média 3m)
  var [fluxoFora, sFluxoFora] = useState({}); // cenário: categorias desmarcadas (id → true)
  var [pieSel, sPieSel] = useState(null); // grupo expandido no card Real vs Meta
  var [paceSelMap, sPaceSelMap] = useState({}); // meses passados visíveis no Ritmo do mês (mi → true)
  var [rvSel, sRvSel] = useState(null); // mês expandido no card Recorrente vs Variável
  var [catPieMo, sCatPieMo] = useState(null); // pizza "onde o dinheiro foi": null = mês aberto, -1 = ano, 0..11 = mês

  /* Fluxo de caixa: saldo caixa dos próximos meses (linhas clicáveis → popup extrato) + cenário média 3m */
  var fluxoEstVar = 0;
  var fluxoMeses = [];
  var fluxoEstDet = { total: 0, cats: [], meses: [] };
  if (yrX && cfg) {
    fluxoEstDet = calcEstVarDetalhe(yrX, cfg, yr, mo);
    // categorias que o usuário tirou do cenário (gasto pontual, ex.: viagem)
    fluxoEstVar = fluxoEstDet.cats.reduce(function(a, x) { return a + (fluxoFora[x.id] ? 0 : x.avg); }, 0);
    // Mesma conta do alerta do Dashboard (calcCaixaMes) — inclui o "a receber" do cartão dividido, que antes só o Dashboard somava
    var fluxoRecv = calcRecvByMonth(yrX, cfg, yr);
    // fmi é índice da janela: passa de 11 quando o fluxo entra no ano seguinte (ex.: nov, dez, jan/27, fev/27)
    for (var fmi = mo; fmi < yrX.length && fluxoMeses.length < 4; fmi++) {
      var fcx = calcCaixaMes(yrX, cfg, yr, fmi, fluxoRecv);
      var fIsCur = fmi === mo;
      fluxoMeses.push({ mo0: fmi, label: mLbl(yr, fmi, true), rec: fcx.rec + fcx.recv, recv: fcx.recv, out: fcx.out, real: fcx.saldo, comMedia: fIsCur ? fcx.saldo : fcx.saldo - fluxoEstVar, isCur: fIsCur });
    }
  }
  var fluxoDet = (fluxoSel !== null && yrX && cfg) ? calcCashDetailMonth(yrX, cfg, yr, fluxoSel) : null;
  var fluxoSelMes = fluxoSel !== null ? fluxoMeses.find(function(f2) { return f2.mo0 === fluxoSel; }) : null;
  // Agrupa lançamentos por categoria principal (sub soma na mãe, igual ChartTip); vFn = valor bruto (fatura) ou minha parte (caixa)
  var groupCashTx = function(txList, vFn) {
    var by = {};
    txList.forEach(function(t) {
      var c = cats.find(function(c2) { return c2.id === t.cat; });
      var pid = c ? (c.parent || c.id) : "_semcat";
      if (!by[pid]) {
        var pc = cats.find(function(c2) { return c2.id === pid; }) || c;
        by[pid] = { id: pid, name: pc ? pc.name : "Sem categoria", icon: pc && pc.icon ? pc.icon : "▫️", total: 0, items: [] };
      }
      var v = vFn(t);
      if (v <= 0) return;
      by[pid].total += v;
      by[pid].items.push({ id: t.id, desc: t.desc || "Lançamento", val: v, proj: t.src === "proj" });
    });
    return Object.values(by).filter(function(g) { return g.total > 0; }).sort(function(a, b) { return b.total - a.total; });
  };

  /* Gastos por dia da semana (ano todo) */
  var dowStats = [
    { name: "Dom", total: 0, count: 0, avg: 0 },
    { name: "Seg", total: 0, count: 0, avg: 0 },
    { name: "Ter", total: 0, count: 0, avg: 0 },
    { name: "Qua", total: 0, count: 0, avg: 0 },
    { name: "Qui", total: 0, count: 0, avg: 0 },
    { name: "Sex", total: 0, count: 0, avg: 0 },
    { name: "Sáb", total: 0, count: 0, avg: 0 },
  ];
  if (yrD) {
    yrD.forEach(function(mDt) {
      (mDt.tx || []).forEach(function(t) {
        if (t.reimbursed || t.src === "proj" || !t.date) return;
        var c = cats.find(function(cc) { return cc.id === t.cat; });
        if (c && c.group === "investimentos") return;
        var d = new Date(t.date);
        if (isNaN(d.getTime())) return;
        var dow = d.getDay();
        var v = myP(t);
        dowStats[dow].total += v;
        dowStats[dow].count += 1;
      });
    });
    dowStats.forEach(function(s) { s.avg = s.count > 0 ? s.total / s.count : 0; });
  }
  var dowMax = Math.max.apply(null, dowStats.map(function(d) { return d.total; }).concat([1]));
  var dowTopIdx = dowStats.reduce(function(idx, d, i) { return d.total > dowStats[idx].total ? i : idx; }, 0);

  /* Destaques por categoria */
  var catStats = [];
  if (yrD) {
    catStats = cats.map(function(cat2) {
      var months = yrD.map(function(mDt) {
        return (mDt.tx || []).filter(function(t) { return t.cat === cat2.id && !t.reimbursed; })
          .reduce(function(a, t) { return a + myP(t); }, 0);
      }).filter(function(v) { return v > 0; });
      if (months.length < 3) return null;
      var avg2 = months.reduce(function(a, v) { return a + v; }, 0) / months.length;
      var max2 = Math.max.apply(null, months);
      var min2 = Math.min.apply(null, months);
      var variance = max2 - min2;
      var maxMo = yrD.findIndex(function(mDt) {
        return (mDt.tx || []).filter(function(t) { return t.cat === cat2.id && !t.reimbursed; })
          .reduce(function(a, t) { return a + myP(t); }, 0) === max2;
      });
      return { cat: cat2, avg: avg2, max: max2, min: min2, variance: variance, maxMo: maxMo };
    }).filter(Boolean).sort(function(a, b) { return b.variance - a.variance; });
  }

  /* ── Categorias do grupo investimentos (aporte não é consumo — fica fora de heatmap/ritmo/ticket/top compras) ── */
  var invCat = {};
  (cats || []).forEach(function(c) { if (c.group === "investimentos") invCat[c.id] = true; });

  /* ── ① Distribuição do ano: real vs a META CONFIGURADA (cfg.pcts — segue o que o Gui definir no Dash/Config) ── */
  var pieMonths = chD.filter(function(d) { return d.real; });
  var pieE = pieMonths.reduce(function(a, d) { return a + d.e; }, 0);
  var pieI = pieMonths.reduce(function(a, d) { return a + d.i; }, 0);
  var pieDe = pieMonths.reduce(function(a, d) { return a + d.d; }, 0);
  var pieT = pieE + pieI + pieDe;
  var metaPcts = (cfg && cfg.pcts) || DP;
  var pieParts = [
    { id: "essenciais", label: "Essenciais", meta: metaPcts.essenciais || 0, val: pieE, pct: pieT > 0 ? (pieE / pieT) * 100 : 0, color: GR[0].color, goodAbove: false },
    { id: "investimentos", label: "Investimentos", meta: metaPcts.investimentos || 0, val: pieI, pct: pieT > 0 ? (pieI / pieT) * 100 : 0, color: GR[1].color, goodAbove: true },
    { id: "desejos", label: "Não Essenciais", meta: metaPcts.desejos || 0, val: pieDe, pct: pieT > 0 ? (pieDe / pieT) * 100 : 0, color: GR[2].color, goodAbove: false },
  ];
  var metaLbl = String(metaPcts.essenciais || 0) + " · " + String(metaPcts.investimentos || 0) + " · " + String(metaPcts.desejos || 0);
  var conicOf = function(parts) {
    var acc = 0;
    var segs = parts.map(function(p) {
      var s2 = p.color + " " + String(acc) + "% " + String(acc + p.pct) + "%";
      acc += p.pct;
      return s2;
    });
    return "conic-gradient(" + segs.join(", ") + ")";
  };
  var pieRealBg = conicOf(pieParts);
  var pieMetaBg = conicOf(pieParts.map(function(p) { return { color: p.color, pct: p.meta }; }));

  /* ── ② Taxa de poupança = investido ÷ renda (definição do Gui: aporte, não sobra) ── */
  var savData = chD.map(function(d, i2) { return { mes: MA[i2], rate: (d.real && d.cr > 0) ? d.i / d.cr : null }; }).filter(function(s) { return s.rate !== null; });
  var savTotI = pieMonths.reduce(function(a, d) { return a + d.i; }, 0);
  var savTotC = pieMonths.reduce(function(a, d) { return a + d.cr; }, 0);
  var savAvg = savTotC > 0 ? savTotI / savTotC : 0;
  var savMax = Math.max.apply(null, savData.map(function(s) { return s.rate; }).concat([0.3]));

  /* ── ③ Recorrente (fixas + parcelas projetadas) vs variável (escolha do mês) ── */
  var rvData = [];
  var rvMax = 1; var rvTotComp = 0; var rvTotVar = 0;
  if (yrD && cfg && chD.length === 12) {
    rvData = chD.map(function(d, i2) {
      var mTx2 = ((yrD[i2] || {}).tx) || [];
      var mFs3 = ((yrD[i2] || {}).fs) || {};
      // Fixa checklist (cartão) paga: o gasto real dela já está nos lançamentos do cartão (variável) — sai do comprometido pra não contar em dobro
      var fxSum2 = resolveFixedListForMonth(cfg.fixed || [], tk(yr, i2)).filter(function(f) {
        return (f.mode || "budget") === "budget" || mFs3[f.id] !== "paid";
      }).reduce(function(a, f) { return a + fxRestante(f, mTx2, cats); }, 0); // teto: só o saldo — o gasto já está no variável
      var parcSum = mTx2.filter(function(t) { return t.src === "proj" && !t.reimbursed; }).reduce(function(a, t) { return a + myP(t); }, 0);
      var varSum2 = mTx2.filter(function(t) { return t.src !== "proj" && !t.reimbursed; }).reduce(function(a, t) { return a + myP(t); }, 0);
      return { mes: MA[i2], comp: fxSum2 + parcSum, vari: varSum2, real: d.real };
    });
    rvData.forEach(function(r) {
      if (r.real) { rvTotComp += r.comp; rvTotVar += r.vari; }
      if (r.comp + r.vari > rvMax) rvMax = r.comp + r.vari;
    });
  }
  var rvCompPct = (rvTotComp + rvTotVar) > 0 ? rvTotComp / (rvTotComp + rvTotVar) : 0;

  /* ── ④/⑧ Total anual por categoria (só meses reais; subcategoria agrega na principal, igual ao ranking do Dashboard) ── */
  var CATP = ["var(--cat-0)", "var(--cat-1)", "var(--cat-2)", "var(--cat-3)", "var(--cat-4)", "var(--cat-5)", "var(--cat-6)", "var(--cat-7)", "var(--cat-8)", "var(--cat-9)"];
  var catParentOf = {};
  cats.forEach(function(c) { if (c.parent && cats.some(function(p) { return p.id === c.parent; })) catParentOf[c.id] = c.parent; });
  // Investimentos é uma fatia só (Reservas e Metas e o resto do grupo entram nela), igual ao anel do Dashboard
  var invRaizes = cats.filter(function(c) { return !c.parent && c.group === "investimentos"; });
  var invRaiz = invRaizes.filter(function(c) { return c.id === "investimentos_cat"; })[0] || invRaizes[0];
  if (invRaiz) cats.forEach(function(c) { if (c.group === "investimentos" && c.id !== invRaiz.id) catParentOf[c.id] = invRaiz.id; });
  var rollCats = function(obj) {
    var out = {};
    Object.keys(obj || {}).forEach(function(cid) { var rid = catParentOf[cid] || cid; out[rid] = (out[rid] || 0) + obj[cid]; });
    return out;
  };
  var catYear = {};
  pieMonths.forEach(function(d) {
    var rolledY = rollCats(d.cats);
    Object.keys(rolledY).forEach(function(cid) { catYear[cid] = (catYear[cid] || 0) + rolledY[cid]; });
  });
  var catYearList = Object.keys(catYear).map(function(cid) {
    var c = cats.find(function(cc) { return cc.id === cid; });
    return { id: cid, name: c ? c.name : cid, icon: c ? c.icon : "🏷️", group: c ? c.group : "", total: catYear[cid] };
  }).filter(function(c) { return c.total > 0; }).sort(function(a, b) { return b.total - a.total; });
  var catYearTot = catYearList.reduce(function(a, c) { return a + c.total; }, 0);
  var topCats = catYearList.slice(0, CATP.length);

  /* ── ④ Pizza "onde o dinheiro foi": mês escolhido (padrão: o aberto) ou ano inteiro ── */
  var pieScope = catPieMo === null ? mo : catPieMo; // -1 = ano
  var pieScopeList = [];
  if (pieScope === -1) {
    pieScopeList = catYearList.map(function(c) { return { id: c.id, name: c.name, icon: c.icon, total: c.total }; });
  } else if (chD.length === 12 && chD[pieScope]) {
    var rolledM = rollCats(chD[pieScope].cats || {});
    pieScopeList = Object.keys(rolledM).map(function(cid) {
      var c = cats.find(function(cc) { return cc.id === cid; });
      return { id: cid, name: c ? c.name : cid, icon: c ? c.icon : "🏷️", total: rolledM[cid] };
    }).filter(function(c) { return c.total > 0; }).sort(function(a, b) { return b.total - a.total; });
  }
  var pieScopeTot = pieScopeList.reduce(function(a, c) { return a + c.total; }, 0);
  var pieScopeParts = pieScopeList.map(function(c, ci4) {
    return { id: c.id, name: c.name, icon: c.icon, val: c.total, color: CATP[ci4 % CATP.length], pct: pieScopeTot > 0 ? (c.total / pieScopeTot) * 100 : 0 };
  });
  var pieScopeBg = pieScopeParts.length > 0 ? conicOf(pieScopeParts) : "";
  var pieMonthOpts = chD.map(function(d, i4) { return { idx: i4, mes: MA[i4], tot: d.td, real: d.real }; }).filter(function(o) { return o.tot > 0; });

  /* ── ⑤ Heatmap: semana do mês × dia da semana (ano, sem investimentos) ── */
  var hmRowLbl = ["1–7", "8–14", "15–21", "22–28", "29–31"];
  var hmGrid = hmRowLbl.map(function() { return [0, 0, 0, 0, 0, 0, 0]; });
  if (yrD) {
    yrD.forEach(function(mDt2) {
      (mDt2.tx || []).forEach(function(t) {
        if (t.reimbursed || t.src === "proj" || !t.date || invCat[t.cat]) return;
        var d3 = new Date(t.date);
        if (isNaN(d3.getTime())) return;
        var wk = Math.min(Math.floor((d3.getDate() - 1) / 7), 4);
        hmGrid[wk][d3.getDay()] += myP(t);
      });
    });
  }
  var hmMax = 1; var hmPeak = { wk: -1, dow: -1, val: 0 };
  hmGrid.forEach(function(row, wi) {
    row.forEach(function(v, di) {
      if (v > hmMax) hmMax = v;
      if (v > hmPeak.val) hmPeak = { wk: wi, dow: di, val: v };
    });
  });
  var DOWL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  /* ── ⑥ Ritmo do mês: acumulado dia a dia vs média dos meses anteriores ── */
  var cumOf = function(mIdx) {
    var arr = [];
    for (var di2 = 0; di2 < 31; di2++) arr.push(0);
    (((yrD && yrD[mIdx]) || {}).tx || []).forEach(function(t) {
      if (t.reimbursed || t.src === "proj" || !t.date || invCat[t.cat]) return;
      var d4 = new Date(t.date);
      if (isNaN(d4.getTime())) return;
      arr[d4.getDate() - 1] += myP(t);
    });
    for (var di3 = 1; di3 < 31; di3++) arr[di3] += arr[di3 - 1];
    return arr;
  };
  var nowDt = new Date();
  var isCurMonthReal = nowDt.getFullYear() === yr && nowDt.getMonth() === mo;
  var paceDays = isCurMonthReal ? Math.min(nowDt.getDate(), 31) : 31;
  var curCum = null; var avgCum = null; var paceMax = 1;
  var pacePrev = []; // meses passados com dado real: { mi, cum, color } — selecionáveis no card
  if (yrD && chD.length === 12) {
    curCum = cumOf(mo);
    for (var pm = 0; pm < mo; pm++) {
      if (chD[pm].real) pacePrev.push({ mi: pm, cum: cumOf(pm), color: CATP[pacePrev.length % CATP.length] });
    }
    if (pacePrev.length > 0) {
      avgCum = [];
      for (var di4 = 0; di4 < 31; di4++) {
        var s3 = 0;
        pacePrev.forEach(function(pc) { s3 += pc.cum[di4]; });
        avgCum.push(s3 / pacePrev.length);
      }
      paceMax = Math.max(curCum[30], avgCum[30], 1);
      pacePrev.forEach(function(pc) { if (paceSelMap[pc.mi] && pc.cum[30] > paceMax) paceMax = pc.cum[30]; });
    }
  }
  var pacePts = function(arr, upto) {
    var pts = [];
    for (var di5 = 0; di5 < upto; di5++) {
      var x2 = 12 + (di5 / 30) * 316;
      var y2 = 132 - (arr[di5] / paceMax) * 116;
      pts.push(String(Math.round(x2)) + "," + String(Math.round(y2)));
    }
    return pts.join(" ");
  };
  var paceCurNow = curCum ? curCum[paceDays - 1] : 0;
  var paceAvgNow = avgCum ? avgCum[paceDays - 1] : 0;

  /* ── ⑦ Ticket médio + nº de compras por mês (variável, sem investimentos) ── */
  var tickData = [];
  if (yrD) {
    tickData = chD.map(function(d, i2) {
      if (!d.real) return null;
      var n2 = 0; var tot3 = 0;
      (((yrD[i2]) || {}).tx || []).forEach(function(t) {
        if (t.reimbursed || t.src === "proj" || invCat[t.cat]) return;
        n2 += 1; tot3 += myP(t);
      });
      return { mes: MA[i2], n: n2, avg: n2 > 0 ? tot3 / n2 : 0 };
    }).filter(Boolean);
  }
  var tickMax = Math.max.apply(null, tickData.map(function(s) { return s.avg; }).concat([1]));

  /* ── ⑨ Sobe & desce: mês atual vs média dos últimos 3 meses reais ── */
  var prevRealIdx = [];
  if (chD.length === 12) {
    for (var pm2 = mo - 1; pm2 >= 0 && prevRealIdx.length < 3; pm2--) { if (chD[pm2].real) prevRealIdx.push(pm2); }
  }
  var movers = [];
  if (chD.length === 12 && prevRealIdx.length > 0) {
    var curCats = rollCats(chD[mo].cats || {});
    var prevRolledCats = prevRealIdx.map(function(pi2) { return rollCats(chD[pi2].cats || {}); });
    var moverIds = {};
    Object.keys(catYear).forEach(function(cid) { moverIds[cid] = true; });
    Object.keys(curCats).forEach(function(cid) { moverIds[cid] = true; });
    Object.keys(moverIds).forEach(function(cid) {
      var cur2 = curCats[cid] || 0;
      var s4 = 0;
      prevRolledCats.forEach(function(pc) { s4 += pc[cid] || 0; });
      var avg3 = s4 / prevRealIdx.length;
      if (cur2 === 0 && avg3 === 0) return;
      var c = cats.find(function(cc) { return cc.id === cid; });
      movers.push({ id: cid, name: c ? c.name : cid, icon: c ? c.icon : "🏷️", cur: cur2, avg: avg3, delta: cur2 - avg3 });
    });
  }
  var moverUps = movers.filter(function(m2) { return m2.delta > 0; }).sort(function(a, b) { return b.delta - a.delta; }).slice(0, 3);
  var moverDowns = movers.filter(function(m2) { return m2.delta < 0; }).sort(function(a, b) { return a.delta - b.delta; }).slice(0, 3);
  // Guardar/investir mais é bom: em categorias do grupo investimentos a leitura inverte (subir = verde ▲, cair = vermelho ▼)
  var moverIsGood = function(m2, isUp) { return invCat[m2.id] ? isUp : !isUp; };

  /* ── ⑩ Top 10 compras do ano (variável real, sem investimentos) ──
     Parcelado entra pelo VALOR CHEIO da compra (parcela × total), uma vez só,
     com mês de referência da 1ª parcela. Dedup por descrição normalizada + valor da parcela. */
  var bigBuys = [];
  if (yrD) {
    var seenBuys = {};
    yrD.forEach(function(mDt3, mi3) {
      (mDt3.tx || []).forEach(function(t) {
        if (t.reimbursed || t.src === "proj" || invCat[t.cat]) return;
        var c = cats.find(function(cc) { return cc.id === t.cat; });
        var inst = pi(t.desc);
        if (inst && inst.t > 1) {
          var buyKey = nd(t.desc) + "|" + String(Math.round(t.amount));
          var firstMo = mi3 - (inst.c - 1); // mês (índice) da 1ª parcela; negativo = começou ano passado
          var buy = seenBuys[buyKey];
          if (!buy) {
            var cleanDesc = t.desc.replace(/\s*[-–—]?\s*Parcela\s*\d+\s*\/\s*\d+/i, "").replace(/\s*\d+\s*\/\s*\d+\s*/g, " ").replace(/\s+/g, " ").trim() || t.desc;
            buy = { id: t.id, desc: cleanDesc, icon: c ? c.icon : "🏷️", firstMo: firstMo, val: myP(t) * inst.t, parc: inst.t, parcVal: myP(t) };
            seenBuys[buyKey] = buy;
            bigBuys.push(buy);
          } else if (firstMo < buy.firstMo) {
            buy.firstMo = firstMo;
          }
        } else {
          bigBuys.push({ id: t.id, desc: t.desc, icon: c ? c.icon : "🏷️", firstMo: mi3, val: myP(t), parc: 0, parcVal: 0 });
        }
      });
    });
    bigBuys.forEach(function(b2) { b2.mes = b2.firstMo >= 0 ? MA[b2.firstMo] : MA[(b2.firstMo + 12) % 12] + "/" + String(yr - 1).slice(2); });
    bigBuys.sort(function(a, b) { return b.val - a.val; });
    bigBuys = bigBuys.slice(0, 10);
  }

  /* ── ⑪ Insights por regras (sem IA): resumo executivo do que os cards da aba detalham.
     ATENÇÃO à ordem: precisa ficar DEPOIS de bigBuys/movers/dowStats (var hoisting — ver memória do projeto). */
  var insights = [];
  if (moverUps.length > 0 && moverUps[0].delta > 50) {
    insights.push({ ico: "📈", txt: moverUps[0].name + " está " + fmt(moverUps[0].delta) + " acima da sua média dos últimos 3 meses (" + fmt(moverUps[0].avg) + "/mês)." });
  }
  if (moverDowns.length > 0 && moverDowns[0].delta < -50) {
    insights.push({ ico: "📉", txt: moverDowns[0].name + " caiu " + fmt(Math.abs(moverDowns[0].delta)) + " vs sua média recente — bom sinal." });
  }
  var pieWorst = null;
  pieParts.forEach(function(pp2) {
    var dv2 = pp2.pct - pp2.meta;
    var bad2 = pp2.goodAbove ? -dv2 : dv2; // desvio na direção ruim
    if (bad2 > 3 && (!pieWorst || bad2 > pieWorst.bad)) pieWorst = { p: pp2, bad: bad2, dv: dv2 };
  });
  if (pieWorst && pieT > 0) { // sem gasto real no ano (ex.: ano que ainda não começou) toda meta daria "−X pp"
    insights.push({ ico: "🎯", txt: pieWorst.p.label + " está " + (pieWorst.dv >= 0 ? "+" : "") + String(pieWorst.dv.toFixed(0)) + "pp fora da meta de " + String(pieWorst.p.meta) + "% no acumulado do ano." });
  }
  if (savData.length > 0) {
    var metaInv2 = (metaPcts.investimentos || 0) / 100;
    insights.push({ ico: savAvg >= metaInv2 ? "💰" : "⚠️", txt: "Você investiu em média " + String((savAvg * 100).toFixed(0)) + "% da renda" + (metaInv2 > 0 ? " — meta: " + String((metaInv2 * 100).toFixed(0)) + "%" + (savAvg >= metaInv2 ? " ✓" : "") : "") + "." });
  }
  if (rvTotComp + rvTotVar > 0) {
    insights.push({ ico: "🔒", txt: String((rvCompPct * 100).toFixed(0)) + "% do gasto do ano já estava comprometido (fixas + parcelas) antes de cada mês começar." });
  }
  if (dowStats[dowTopIdx] && dowStats[dowTopIdx].count > 0) {
    insights.push({ ico: "📅", txt: "Seu dia de maior gasto é " + dowStats[dowTopIdx].name + ": " + fmt(dowStats[dowTopIdx].total) + " no ano, média de " + fmt(dowStats[dowTopIdx].avg) + " por compra." });
  }
  if (bigBuys.length > 0) {
    insights.push({ ico: "🛍️", txt: "Maior compra do ano: " + bigBuys[0].desc + " (" + fmt(bigBuys[0].val) + (bigBuys[0].parc > 1 ? " em " + String(bigBuys[0].parc) + "×" : "") + ")." });
  }
  insights = insights.slice(0, 6);

  /* ── Seletor de ano + ano futuro (virada de ano, 2026-11-21) ──
     Trocar o ano muda o mês aberto no app (irAno). Num ano que ainda não começou não há gasto real — os cards de
     gasto somem sozinhos (dependem de meses reais) e entra o "em perspectiva": fixas + parcelas + faturas. */
  var anoHoje = props.anoHoje || nowDt.getFullYear();
  var anosSel = [];
  if (props.temAnoAnt) anosSel.push(anoHoje - 1);
  anosSel.push(anoHoje, anoHoje + 1);
  if (anosSel.indexOf(yr) < 0) { anosSel.push(yr); anosSel.sort(function(a, b) { return a - b; }); }
  var anoFuturo = yr > anoHoje;
  var anoSemDado = !anoFuturo && chD.length === 12 && !chD.some(function(d) { return d.real; });
  var compAno = null;
  if (anoFuturo && yrD && cfg) {
    var paysA = cfg.payments || DEFAULT_PAYMENTS;
    var invA = calcInvoices(yrX, yr, paysA); // janela: a fatura de janeiro já traz as compras de dezembro
    compAno = { fixas: 0, parc: 0, renda: 0, ultParc: -1, faturas: [], temCartao: paysA.some(function(p) { return p && p.type === "credito"; }) };
    for (var ai = 0; ai < 12; ai++) {
      var amb = yrD[ai] || {};
      compAno.fixas += resolveFixedListForMonth(cfg.fixed || [], tk(yr, ai)).reduce(function(a, f) { return a + fxMine(f); }, 0);
      var pcM = (amb.tx || []).filter(function(t) { return t.src === "proj" && !t.reimbursed; }).reduce(function(a, t) { return a + myP(t); }, 0);
      compAno.parc += pcM;
      if (pcM > 0) compAno.ultParc = ai;
      compAno.renda += (cfg.salary || 0) + (amb.cr || []).reduce(function(a, c) { return a + (c.amount || 0); }, 0);
      var fa = invA[tk(yr, ai)];
      compAno.faturas.push({ mi: ai, val: fa ? fa.gross : 0, parc: fa ? (fa.parc || 0) : 0 });
    }
    compAno.total = compAno.fixas + compAno.parc;
    compAno.sobra = compAno.renda - compAno.total;
    compAno.fatMax = Math.max.apply(null, compAno.faturas.map(function(f) { return f.val; }).concat([1]));
    compAno.fatTot = compAno.faturas.reduce(function(a, f) { return a + f.val; }, 0);
    // Alguma parcela já projetada passa de dezembro? (só dá pra saber se o ano seguinte carregou na janela)
    compAno.parcDepois = !!(yrX && yrX.length > 12 && yrX.slice(12).some(function(b) { return ((b && b.tx) || []).some(function(t) { return t.src === "proj"; }); }));
  }

  return (
    <div className="prumo-form-grid">
      {/* ⓪a ANO DA ANÁLISE — seletor (muda o mês aberto no app) */}
      {props.irAno && (
        <div className="prumo-card full" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ minWidth: 0 }}>
            <div className="prumo-lbl">{"Ano da análise"}</div>
            <div className="prumo-cap">{anoFuturo ? "Ainda não começou — mostra só o que já está comprometido" : anoSemDado ? "Sem lançamentos neste ano" : yr === anoHoje ? "Ano corrente" : "Ano encerrado"}</div>
          </div>
          <div role="group" aria-label="Escolher o ano da análise" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {anosSel.map(function(ay) {
              var on = ay === yr;
              return (
                <button key={ay} type="button" className={"prumo-chip" + (on ? " brand" : "")} aria-pressed={on}
                  onClick={function() { if (!on) props.irAno(ay); }}
                  style={{ cursor: on ? "default" : "pointer", fontSize: 13, padding: "7px 16px", fontFamily: "var(--f-mono)", fontWeight: on ? 800 : 600 }}>
                  {String(ay)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ⓪a′ ANO FUTURO EM PERSPECTIVA — fixas + parcelas + faturas do cartão (sem gasto real ainda) */}
      {compAno && (
        <div className="prumo-card l-accent full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{String(yr) + " em perspectiva"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"O que já está comprometido"}</h2>
            </div>
            <span style={{ fontSize: 22 }}>{"🔭"}</span>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 12, lineHeight: 1.5 }}>{"O ano ainda não começou: aqui entram só as fixas cadastradas e as parcelas já lançadas. Ranking, top compras e os outros gráficos de gasto aparecem conforme você lançar."}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
            {[
              { l: "Comprometido no ano", v: compAno.total, s: compAno.renda > 0 ? pct(compAno.total / compAno.renda) + " da renda prevista" : "" },
              { l: "Fixas", v: compAno.fixas, s: fmt(compAno.fixas / 12) + " por mês" },
              { l: "Parcelas", v: compAno.parc, s: compAno.ultParc < 0 ? "nenhuma lançada" : compAno.parcDepois ? "seguem para " + String(yr + 1) : "a última cai em " + MS[compAno.ultParc].toLowerCase() },
              { l: "Sobra pro variável", v: compAno.sobra, s: fmt(compAno.sobra / 12) + " por mês", neg: compAno.sobra < 0 },
            ].map(function(tl) {
              return (
                <div key={tl.l} style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px", minWidth: 0 }}>
                  <div className="prumo-lbl">{tl.l}</div>
                  <div className="prumo-num" style={{ fontSize: 17, color: tl.neg ? "var(--neg)" : "var(--ink)" }}>{fmt(tl.v)}</div>
                  {tl.s && <div className="prumo-cap" style={{ fontSize: 11, marginTop: 2 }}>{tl.s}</div>}
                </div>
              );
            })}
          </div>
          {compAno.temCartao && compAno.fatTot > 0 && (
            <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <div className="prumo-lbl">{"Faturas do cartão em " + String(yr)}</div>
              <div className="prumo-cap" style={{ marginBottom: 8 }}>{"Pelo mês em que vencem. Janeiro já traz as compras de dezembro."}</div>
              {compAno.faturas.map(function(fa2) {
                return (
                  <div key={fa2.mi} style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 0" }}>
                    <span style={{ width: 34, flexShrink: 0, fontFamily: "var(--f-mono)", fontSize: 11, fontWeight: 600, color: "var(--ink-3)", textTransform: "uppercase" }}>{MA[fa2.mi]}</span>
                    <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--surface-2)", overflow: "hidden" }}>
                      <div style={{ width: String(Math.round((fa2.val / compAno.fatMax) * 100)) + "%", height: "100%", background: "var(--accent)", borderRadius: 4 }}></div>
                    </div>
                    <span className="prumo-num" style={{ width: 96, flexShrink: 0, textAlign: "right", fontSize: 12, color: fa2.val > 0 ? "var(--ink-2)" : "var(--ink-4)" }}>{fa2.val > 0 ? fmt(fa2.val) : "—"}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ⓪a″ ANO A ANO — os anos lado a lado (anteriores lidos sob demanda, só leitura) */}
      <AnoAAnoPrumo yr={yr} yrD={yrD} yrNext={yrX && yrX.length >= 24 ? yrX.slice(12, 24) : null} cfg={cfg} cats={cats} />

      {/* ⓪ FLUXO DE CAIXA · EXTRATO POR MÊS (popup) + CENÁRIO REAL × MÉDIA 3M */}
      <div className="prumo-card l-brand full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Fluxo de caixa · próximos meses"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Sua conta aguenta?"}</h2>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 6 }}>{"O dinheiro entrando e saindo da conta (fatura no mês em que vence). Não é o seu orçamento — quanto você pode gastar está no Dashboard. Toque num mês pra abrir o extrato."}</div>
        {fluxoMeses.map(function(fx2) {
          var colR = fx2.real >= 0 ? "var(--pos)" : "var(--neg)";
          var usoPct = fx2.rec > 0 ? Math.min(fx2.out / fx2.rec, 1) : (fx2.out > 0 ? 1 : 0);
          return (
            <div key={fx2.mo0} onClick={function() { sFluxoSel(fx2.mo0); sFluxoView("caixa"); }}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 4px", borderBottom: "1px solid var(--line)", cursor: "pointer" }}>
              <span style={{ width: fx2.label.length > 3 ? 50 : 38, flexShrink: 0, fontFamily: "var(--f-mono)", fontSize: 11, fontWeight: fx2.isCur ? 800 : 600, color: fx2.isCur ? "var(--ink)" : "var(--ink-3)", textTransform: "uppercase" }}>{fx2.label}</span>
              {fx2.isCur && <span className="prumo-chip brand" style={{ fontSize: 9, flexShrink: 0 }}>{"agora"}</span>}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                  <span style={{ color: "var(--pos)", fontFamily: "var(--f-mono)" }}>{"entra " + fK(fx2.rec)}</span>
                  <span style={{ color: "var(--neg)", fontFamily: "var(--f-mono)" }}>{"sai " + fK(fx2.out)}</span>
                </div>
                <div style={{ display: "flex", height: 6, borderRadius: 3, overflow: "hidden", background: "var(--surface-2)", marginTop: 4 }}>
                  <div style={{ width: pct(usoPct), background: fx2.out > fx2.rec ? "var(--neg)" : "var(--accent)", borderRadius: 3 }} />
                </div>
              </div>
              <div style={{ textAlign: "right", width: 92, flexShrink: 0 }}>
                <div className="prumo-cap" style={{ fontSize: 9 }}>{"saldo na conta"}</div>
                <div className="prumo-num" style={{ fontSize: 14, color: colR }}>{fmt(fx2.real)}</div>
              </div>
              <span style={{ color: "var(--ink-3)", flexShrink: 0 }}>{"›"}</span>
            </div>
          );
        })}
        <div className="prumo-cap" style={{ marginTop: 8, fontSize: 10 }}>{"Saldo na conta = entradas (+ a receber) − saídas de caixa. Difere do \"pode gastar\" por causa do cartão: a fatura que vence no mês é de compras de antes. Nos meses futuros o variável ainda não aconteceu — no extrato tem o cenário ≈ com sua média dos últimos 3 meses."}</div>
      </div>

      {/* POPUP EXTRATO CAIXA DO MÊS */}
      {fluxoSel !== null && fluxoDet && fluxoSelMes && (
        <>
          <div className="prumo-sheet-overlay" onClick={function() { sFluxoSel(null); }}></div>
          <div className="prumo-sheet" style={{ maxWidth: 560, margin: "0 auto", left: 16, right: 16 }}>
            <div className="prumo-sheet-handle"></div>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
              <div>
                <div className="prumo-sheet-h">{mLbl(yr, fluxoSel) + " · regime caixa"}</div>
                <div className="prumo-sheet-sub">{fluxoSelMes.isCur ? "Mês atual — o que já entrou e o que sai da conta" : "Projeção — fatura, fixas e parcelas já conhecidas"}</div>
              </div>
              <button className="prumo-btn ghost" onClick={function() { sFluxoSel(null); }} style={{ padding: "6px 12px", fontSize: 12, flexShrink: 0 }}>{"Fechar"}</button>
            </div>

            {fluxoView === "caixa" ? (
              <div>
                {/* ENTRADAS */}
                <div style={{ marginTop: 4 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: "var(--pos)", textTransform: "uppercase", letterSpacing: ".05em", borderBottom: "1px solid var(--line)", paddingBottom: 4, marginBottom: 4 }}>
                    <span>{"Entradas"}</span><span className="prumo-num">{fmt(fluxoSelMes.rec)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink-2)", padding: "2px 0" }}>
                    <span>{"💼 Salário"}</span><span className="prumo-num">{fmt((cfg && cfg.salary) || 0)}</span>
                  </div>
                  {((bkt(yrX, fluxoSel) || {}).cr || []).map(function(c3, ci3) {
                    return (
                      <div key={ci3} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink-2)", padding: "2px 0" }}>
                        <span>{"➕ " + (c3.desc || c3.type || "Crédito")}</span><span className="prumo-num">{fmt(c3.amount || 0)}</span>
                      </div>
                    );
                  })}
                  {fluxoSelMes.recv > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink-2)", padding: "2px 0" }}>
                      <span>{"🤝 A receber (cartão dividido + devedores)"}</span><span className="prumo-num">{fmt(fluxoSelMes.recv)}</span>
                    </div>
                  )}
                </div>

                {/* SAÍDA: FATURA DO CARTÃO */}
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: "var(--neg)", textTransform: "uppercase", letterSpacing: ".05em", borderBottom: "1px solid var(--line)", paddingBottom: 4, marginBottom: 4 }}>
                    <span>{"💳 Fatura do cartão · sua parte" + (fluxoDet.realInvoice ? "" : " · estimada")}</span><span className="prumo-num">{fmt(fluxoDet.cartaoTot)}</span>
                  </div>
                  {fluxoDet.cartaoTerceiros > 0 && (
                    <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 4 }}>{"+ " + fmt(fluxoDet.cartaoTerceiros) + " de terceiros na fatura — você adianta e recebe de volta (A receber)."}</div>
                  )}
                  {fluxoDet.cartaoTot <= 0 && <div className="prumo-cap" style={{ fontSize: 11 }}>{"Nenhuma fatura vencendo neste mês."}</div>}
                  {groupCashTx(fluxoDet.cardTx, myP).map(function(g3) {
                    return (
                      <div key={g3.id} style={{ marginBottom: 2 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink)", fontWeight: 600, padding: "2px 0" }}>
                          <span>{(g3.icon ? g3.icon + " " : "") + g3.name}</span><span className="prumo-num">{fmt(g3.total)}</span>
                        </div>
                        {g3.items.map(function(it3, ii3) {
                          return (
                            <div key={it3.id || ii3} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--ink-3)", padding: "1px 0 1px 16px" }}>
                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: 8 }}>{"└ " + it3.desc + (it3.proj ? " · parcela" : "")}</span>
                              <span className="prumo-num" style={{ flexShrink: 0 }}>{fmt(it3.val)}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                  {fluxoDet.fxCartao.length > 0 && (
                    <div style={{ marginTop: 4 }}>
                      <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 2 }}>{"Fixas no cartão (fatura ainda sem lançamentos — entra a estimativa):"}</div>
                      {fluxoDet.fxCartao.map(function(f3) {
                        return (
                          <div key={f3.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--ink-3)", padding: "1px 0 1px 16px" }}>
                            <span>{"└ " + f3.name}</span><span className="prumo-num">{fmt(f3.hasSplit ? f3.amount - spt(f3) : f3.amount)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* SAÍDA: FIXAS FORA DO CARTÃO */}
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: "var(--neg)", textTransform: "uppercase", letterSpacing: ".05em", borderBottom: "1px solid var(--line)", paddingBottom: 4, marginBottom: 4 }}>
                    <span>{"📌 Fixas · PIX / boleto / débito"}</span><span className="prumo-num">{fmt(fluxoDet.fixasTot)}</span>
                  </div>
                  {fluxoDet.fxCaixa.length === 0 && <div className="prumo-cap" style={{ fontSize: 11 }}>{"Nenhuma fixa fora do cartão neste mês."}</div>}
                  {fluxoDet.fxCaixa.map(function(f3) {
                    var catF = cats.find(function(c4) { return c4.id === f3.cat; });
                    return (
                      <div key={f3.id} style={{ padding: "2px 0" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: f3.teto && f3.resta <= 0 ? "var(--ink-3)" : "var(--ink-2)" }}>
                          <span>{(catF && catF.icon ? catF.icon + " " : "") + f3.name + (f3.hasSplit ? " · sua parte" : "")}</span>
                          <span className="prumo-num">{fmt(f3.resta)}</span>
                        </div>
                        {f3.teto && f3.tetoUsado > 0 && (
                          <div className="prumo-cap" style={{ fontSize: 10, paddingLeft: 16 }}>
                            {"└ teto " + fmt(fxMine(f3)) + " · já gasto " + fmt(f3.tetoUsado) + " nos lançamentos" + (f3.resta <= 0 ? " — esgotado" : "")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* SAÍDA: VARIÁVEL FORA DO CARTÃO */}
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: "var(--neg)", textTransform: "uppercase", letterSpacing: ".05em", borderBottom: "1px solid var(--line)", paddingBottom: 4, marginBottom: 4 }}>
                    <span>{"🛒 Variável · PIX / débito / dinheiro"}</span><span className="prumo-num">{fmt(fluxoDet.varTot)}</span>
                  </div>
                  {fluxoDet.varTot <= 0 && <div className="prumo-cap" style={{ fontSize: 11 }}>{fluxoSelMes.isCur ? "Nenhum gasto variável fora do cartão até agora." : "Ainda sem lançamentos — veja o cenário ≈ abaixo."}</div>}
                  {groupCashTx(fluxoDet.varCaixa, myP).map(function(g3) {
                    return (
                      <div key={g3.id} style={{ marginBottom: 2 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink)", fontWeight: 600, padding: "2px 0" }}>
                          <span>{(g3.icon ? g3.icon + " " : "") + g3.name}</span><span className="prumo-num">{fmt(g3.total)}</span>
                        </div>
                        {g3.items.map(function(it3, ii3) {
                          return (
                            <div key={it3.id || ii3} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--ink-3)", padding: "1px 0 1px 16px" }}>
                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: 8 }}>{"└ " + it3.desc + (it3.proj ? " · parcela" : "")}</span>
                              <span className="prumo-num" style={{ flexShrink: 0 }}>{fmt(it3.val)}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>

                {/* SOBRA */}
                <div style={{ borderTop: "2px solid var(--line-2)", marginTop: 14, paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 700, fontSize: 13, color: "var(--ink)" }}>{"Saldo na conta no mês (caixa · sua parte)"}</span>
                  <span className="prumo-num" style={{ fontSize: 20, color: fluxoSelMes.real >= 0 ? "var(--pos)" : "var(--neg)" }}>{fmt(fluxoSelMes.real)}</span>
                </div>
                {fluxoDet.terceirosTot > 0 && (
                  <div className="prumo-cap" style={{ fontSize: 10, marginTop: 6 }}>{"Fora isso, você adianta " + fmt(fluxoDet.terceirosTot) + " de terceiros no mês (splits/reembolsos) — esse valor volta pra você em A receber."}</div>
                )}

                <button className="prumo-btn brand" style={{ width: "100%", marginTop: 12, padding: "10px 14px" }} onClick={function() { sFluxoView("cenario"); }}>
                  {"📊 E se eu gastar como nos últimos 3 meses?"}
                </button>
              </div>
            ) : (
              <div style={{ marginTop: 4 }}>
                <div className="prumo-cap" style={{ marginBottom: 8 }}>
                  {"Seu gasto variável médio dos últimos 3 meses fechados" + (fluxoEstDet.meses.length ? " (" + fluxoEstDet.meses.map(function(m9) { return MA[mIdx(m9)]; }).join(", ") + ")" : "") + ", por categoria. Desmarque o que foi pontual."}
                </div>
                <div style={{ marginBottom: 12 }}>
                  {fluxoEstDet.cats.length === 0 && <div className="prumo-cap" style={{ fontSize: 11 }}>{"Ainda não há meses fechados com lançamentos."}</div>}
                  {fluxoEstDet.cats.map(function(c9) {
                    var dentro = !fluxoFora[c9.id];
                    return (
                      <label key={c9.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: "1px solid var(--line)", cursor: "pointer", opacity: dentro ? 1 : 0.45 }}>
                        <input type="checkbox" checked={dentro} onChange={function() { var nx = { ...fluxoFora }; if (dentro) nx[c9.id] = true; else delete nx[c9.id]; sFluxoFora(nx); }} />
                        <span style={{ fontSize: 14 }}>{c9.icon}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c9.name}</div>
                          <div className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)" }}>{c9.vals.map(function(v9, i9) { return MA[mIdx(fluxoEstDet.meses[i9])] + " " + fK(v9); }).join(" · ")}</div>
                        </div>
                        <span className="prumo-num" style={{ fontSize: 13, textDecoration: dentro ? "none" : "line-through" }}>{fmt(c9.avg)}</span>
                      </label>
                    );
                  })}
                  <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 8, fontSize: 12, fontWeight: 700, color: "var(--ink)" }}>
                    <span>{"Variável médio no cenário"}</span><span className="prumo-num">{fmt(fluxoEstVar) + "/mês"}</span>
                  </div>
                  <div className="prumo-cap" style={{ fontSize: 10, marginTop: 4 }}>{"Fora da média, porque o mês futuro já traz por outro caminho: parcelas (já estão na fatura), investimentos e reserva (são aporte) e o que as fixas já cobrem (ex.: teto do iFood)."}</div>
                </div>
                <div className="prumo-mini-stat-row cols-2">
                  <div className="prumo-mini-stat" style={{ textAlign: "left" }}>
                    <div className="lbl">{"Real · fixas + parcelas"}</div>
                    <div className="val" style={{ color: fluxoSelMes.real >= 0 ? "var(--pos)" : "var(--neg)", fontSize: 16 }}>{fmt(fluxoSelMes.real)}</div>
                  </div>
                  <div className="prumo-mini-stat" style={{ textAlign: "left", opacity: fluxoSelMes.isCur ? 0.55 : 0.9 }}>
                    <div className="lbl">{fluxoSelMes.isCur ? "Mês atual já é real" : "≈ c/ variável médio"}</div>
                    <div className="val" style={{ color: fluxoSelMes.isCur ? "var(--ink-3)" : (fluxoSelMes.comMedia >= 0 ? "var(--pos)" : "var(--neg)"), fontSize: 16 }}>{fluxoSelMes.isCur ? "—" : "≈ " + fmt(fluxoSelMes.comMedia)}</div>
                  </div>
                </div>
                <div className="prumo-cap" style={{ marginTop: 12, fontSize: 11 }}>{"≈ cenário = sobra real − variável médio. Se o ≈ fica negativo, seu padrão de gasto atual não cabe naquele mês — segura o variável ou remaneja parcela."}</div>
                <button className="prumo-btn ghost" style={{ width: "100%", marginTop: 12, padding: "10px 14px" }} onClick={function() { sFluxoView("caixa"); }}>
                  {"← Voltar ao extrato"}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ⓪b INSIGHTS DO ANO — resumo executivo por regras locais */}
      {insights.length > 0 && !anoFuturo && (
        <div className="prumo-card l-accent full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Insights"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"O que os números estão dizendo"}</h2>
            </div>
            <span style={{ fontSize: 22 }}>{"🧠"}</span>
          </div>
          {insights.map(function(ins, ii3) {
            return (
              <div key={ii3} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "7px 0", borderBottom: ii3 < insights.length - 1 ? "1px solid var(--line)" : "none" }}>
                <span style={{ fontSize: 15, flexShrink: 0 }}>{ins.ico}</span>
                <span style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.5 }}>{ins.txt}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* ① DISTRIBUIÇÃO DO ANO · REAL VS META 50/25/25 */}
      {pieT > 0 && (
        <div className="prumo-card l-brand">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Distribuição do ano"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Real vs meta " + String(metaPcts.essenciais || 0) + "/" + String(metaPcts.investimentos || 0) + "/" + String(metaPcts.desejos || 0)}</h2>
            </div>
          </div>
          <div style={{ display: "flex", gap: 22, justifyContent: "center", flexWrap: "wrap", padding: "12px 0 16px" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ width: 112, height: 112, borderRadius: "50%", background: pieRealBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto" }}>
                <div style={{ width: 68, height: 68, borderRadius: "50%", background: "var(--surface)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "var(--ink-2)" }}>{"Real"}</div>
              </div>
              <div className="prumo-cap" style={{ marginTop: 8 }}>{"Como foi até agora"}</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ width: 112, height: 112, borderRadius: "50%", background: pieMetaBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto" }}>
                <div style={{ width: 68, height: 68, borderRadius: "50%", background: "var(--surface)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "var(--ink-2)" }}>{"Meta"}</div>
              </div>
              <div className="prumo-cap" style={{ marginTop: 8 }}>{metaLbl}</div>
            </div>
          </div>
          {pieParts.map(function(p) {
            var diff = p.pct - p.meta;
            var onTrack = Math.abs(diff) <= 2 || ((diff > 0) === p.goodAbove);
            var isOpen2 = pieSel === p.id;
            var grpCats = catYearList.filter(function(c) { return c.group === p.id; });
            return (
              <div key={p.id} style={{ borderBottom: "1px solid var(--line)" }}>
                <div onClick={function() { sPieSel(isOpen2 ? null : p.id); }} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", cursor: "pointer" }}>
                  <span style={{ fontSize: 10, color: "var(--ink-3)", width: 10 }}>{isOpen2 ? "▾" : "▸"}</span>
                  <div style={{ width: 10, height: 10, borderRadius: 2, background: p.color, flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{p.label}</span>
                  <span className="prumo-num" style={{ fontSize: 12 }}>{String(p.pct.toFixed(0)) + "%"}</span>
                  <span className="prumo-cap" style={{ fontSize: 10 }}>{"meta " + String(p.meta) + "%"}</span>
                  <span className={"prumo-chip " + (onTrack ? "pos" : "warn")} style={{ fontSize: 9 }}>{(diff >= 0 ? "+" : "") + String(diff.toFixed(0)) + "pp"}</span>
                </div>
                {isOpen2 && (
                  <div style={{ padding: "0 0 10px 28px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--ink-3)", fontFamily: "var(--f-mono)", letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 4 }}>
                      <span>{"Gastos do ano"}</span><span>{fmt(p.val)}</span>
                    </div>
                    {grpCats.length === 0 && <div className="prumo-cap" style={{ fontSize: 11 }}>{"Nenhum gasto registrado neste grupo."}</div>}
                    {grpCats.map(function(c) {
                      return (
                        <div key={c.id} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 11, color: "var(--ink-2)" }}>
                          <span>{(c.icon ? c.icon + " " : "") + c.name}</span>
                          <span className="prumo-num" style={{ fontSize: 11 }}>{fmt(c.total)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          <div className="prumo-cap" style={{ marginTop: 8, fontSize: 10 }}>{"Toque num grupo pra ver os gastos que o compõem · toque de novo pra fechar"}</div>
        </div>
      )}

      {/* ② TAXA DE POUPANÇA · INVESTIDO ÷ RENDA */}
      {savData.length > 0 && (
        <div className="prumo-card l-pos">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Taxa de poupança"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Investido ÷ renda"}</h2>
            </div>
            <div className={"prumo-chip " + (savAvg >= 0.25 ? "pos" : "warn")}>{"média: " + String((savAvg * 100).toFixed(0)) + "%"}</div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Meta: 25% da renda investida todo mês (linha tracejada)"}</div>
          <div style={{ position: "relative", height: 150 }}>
            <div style={{ position: "absolute", left: 0, right: 0, bottom: String(20 + (0.25 / savMax) * 110) + "px", borderTop: "2px dashed var(--ink-3)", opacity: 0.5, zIndex: 1 }} />
            <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 150, padding: "20px 0 0", position: "relative" }}>
              {savData.map(function(s, idx) {
                var bH2 = (s.rate / savMax) * 110;
                var hit = s.rate >= 0.25;
                return (
                  <div key={idx} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", minWidth: 0, height: "100%" }}>
                    <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, color: hit ? "var(--pos)" : "var(--ink-3)", fontWeight: hit ? 700 : 500, marginBottom: 4 }}>{String(Math.round(s.rate * 100)) + "%"}</div>
                    <div style={{ width: "100%", height: bH2, minHeight: 3, background: hit ? "var(--pos)" : "var(--accent)", borderRadius: "4px 4px 0 0", opacity: hit ? 1 : 0.8 }} />
                    <div style={{ fontSize: 10, color: "var(--ink-3)", marginTop: 5, fontWeight: 600 }}>{s.mes}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ③ RECORRENTE VS VARIÁVEL */}
      {rvData.some(function(r) { return r.comp + r.vari > 0; }) && (
        <div className="prumo-card l-brand full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Recorrente vs variável"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Quanto do gasto já está comprometido"}</h2>
            </div>
            {(rvTotComp + rvTotVar) > 0 && <div className="prumo-chip">{"comprometido: " + String((rvCompPct * 100).toFixed(0)) + "% do ano"}</div>}
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><div style={{ width: 10, height: 10, borderRadius: 2, background: "var(--brand)" }} /><span>{"Comprometido (fixas + parcelas)"}</span></div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><div style={{ width: 10, height: 10, borderRadius: 2, background: "var(--accent)" }} /><span>{"Variável (escolha do mês)"}</span></div>
          </div>
          {rvData.map(function(r, idx) {
            var tot4 = r.comp + r.vari;
            if (tot4 <= 0) return null;
            var rvOpen = rvSel === idx;
            return (
              <div key={idx} onClick={function() { sRvSel(rvOpen ? null : idx); }}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 4px", position: "relative", cursor: "pointer", borderRadius: 6, background: rvOpen ? "var(--surface-2)" : "transparent" }}>
                <span style={{ width: 34, fontSize: 10, color: idx === mo ? "var(--ink)" : "var(--ink-3)", fontWeight: idx === mo ? 800 : 600, fontFamily: "var(--f-mono)", textTransform: "uppercase", flexShrink: 0 }}>{r.mes}</span>
                <div style={{ flex: 1, display: "flex", height: 18, borderRadius: 5, overflow: "hidden", background: "var(--surface-2)" }}>
                  <div style={{ width: String((r.comp / rvMax) * 100) + "%", background: "var(--brand)", opacity: r.real ? 1 : 0.45 }} />
                  <div style={{ width: String((r.vari / rvMax) * 100) + "%", background: "var(--accent)", opacity: r.real ? 1 : 0.45 }} />
                </div>
                <span style={{ width: 52, textAlign: "right", fontFamily: "var(--f-mono)", fontSize: 10, color: "var(--ink-2)", flexShrink: 0 }}>{fK(tot4)}</span>
                {rvOpen && chD[idx] && <ChartTip d={chD[idx]} i={idx} cats={cats} />}
              </div>
            );
          })}
          <div className="prumo-cap" style={{ marginTop: 8, fontSize: 10 }}>{"Toque num mês pra ver o detalhamento por categoria · toque de novo pra fechar. Meses futuros (mais claros) mostram só o já comprometido."}</div>
        </div>
      )}

      {/* ③b PARCELAS ATIVAS (mudou da aba Projeção pra cá) */}
      {activeInst.length > 0 && (
        <div className="prumo-card l-warn full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Parcelas ativas"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Compromissos parcelados"}</h2>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="prumo-cap">{"Sua parte por mês"}</div>
              <div className="prumo-big accent" style={{ fontSize: 22 }}>{fmt(totalInstMonthly)}</div>
              {instCheio - totalInstMonthly > 0.005 && (
                <div className="prumo-cap" style={{ fontSize: 10 }}>{"no cartão: " + fmt(instCheio) + " · " + fmt(instCheio - totalInstMonthly) + " é de terceiros"}</div>
              )}
            </div>
          </div>
          {activeInst.map(function(it, idx) {
            var catI = cats.find(function(c) { return c.id === it.cat; });
            return (
              <div key={idx} className="prumo-tx">
                <div className="prumo-tx-icon">{catI ? catI.icon : "💳"}</div>
                <div className="prumo-tx-meat">
                  <div className="prumo-tx-desc">{it.desc}</div>
                  <div className="prumo-tx-meta">{String(it.remaining) + " parcelas restantes"}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="prumo-tx-amt" style={{ color: it.mine > 0 ? "var(--accent-2)" : "var(--ink-3)" }}>{fmt(it.mine) + "/m"}</div>
                  {it.amount - it.mine > 0.005 && (
                    <div className="prumo-cap" style={{ fontSize: 10 }}>{"de " + fmt(it.amount) + (it.quem.length ? " · " + it.quem.join(", ") : "")}</div>
                  )}
                  <div className="prumo-cap" style={{ fontSize: 10 }}>{"Total: " + fmt(it.mine * it.remaining)}</div>
                </div>
                {rmInst && (
                  <button onClick={function() { rmInst(it); }} className="prumo-icon-x" title="Remover esta parcela de todas as projeções" style={{ width: 28, height: 28, fontSize: 14, marginLeft: 8, flexShrink: 0 }}>{"×"}</button>
                )}
              </div>
            );
          })}
          <div style={{ borderTop: "1px solid var(--line-2)", paddingTop: 10, marginTop: 4, display: "flex", justifyContent: "space-between" }}>
            <span className="prumo-lbl" style={{ marginBottom: 0, color: "var(--ink)" }}>{"Compromisso total"}</span>
            <span className="prumo-num" style={{ color: "var(--accent-2)", fontSize: 14 }}>{fmt(activeInst.reduce(function(a, it) { return a + it.mine * it.remaining; }, 0))}</span>
          </div>
        </div>
      )}

      {/* ④ CATEGORIAS MÊS A MÊS */}
      {topCats.length > 0 && (
        <div className="prumo-card l-accent full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Categorias mês a mês"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{selCat ? "Evolução de uma categoria" : "Onde o dinheiro foi, em cada mês"}</h2>
            </div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Escolha o mês (ou o ano todo) · toque numa fatia pra ver a evolução daquela categoria"}</div>

          {/* Seletor de escopo: cada mês com gasto + o ano inteiro */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
            {pieMonthOpts.map(function(o) {
              var on = pieScope === o.idx;
              return (
                <button key={o.idx} onClick={function() { sCatPieMo(o.idx); sSelCat(null); }}
                  style={{ fontSize: 11, fontFamily: "var(--f-mono)", textTransform: "uppercase", fontWeight: on ? 800 : 600, color: on ? "var(--on-accent, var(--surface))" : "var(--ink-2)", background: on ? "var(--accent)" : "transparent", border: "1px solid " + (on ? "var(--accent)" : "var(--line)"), borderRadius: 20, padding: "4px 11px", cursor: "pointer", opacity: o.real ? 1 : 0.65 }}>
                  {o.mes + (o.real ? "" : " ·")}
                </button>
              );
            })}
            <button onClick={function() { sCatPieMo(-1); sSelCat(null); }}
              style={{ fontSize: 11, fontFamily: "var(--f-mono)", textTransform: "uppercase", fontWeight: pieScope === -1 ? 800 : 600, color: pieScope === -1 ? "var(--on-accent, var(--surface))" : "var(--ink-2)", background: pieScope === -1 ? "var(--brand)" : "transparent", border: "1px solid " + (pieScope === -1 ? "var(--brand)" : "var(--line)"), borderRadius: 20, padding: "4px 11px", cursor: "pointer" }}>
              {"Ano"}
            </button>
          </div>

          {pieScopeTot <= 0 ? (
            <div className="prumo-cap" style={{ padding: "10px 0" }}>{"Nenhum gasto registrado neste período."}</div>
          ) : (
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
              {/* PIZZA */}
              <div style={{ flexShrink: 0, margin: "0 auto" }}>
                <div style={{ width: 208, height: 208, borderRadius: "50%", background: pieScopeBg, display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                  <div style={{ width: 126, height: 126, borderRadius: "50%", background: "var(--surface)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
                    <div className="prumo-cap" style={{ fontSize: 9 }}>{pieScope === -1 ? "Ano" : MS[pieScope]}</div>
                    <div className="prumo-num" style={{ fontSize: 15, color: "var(--ink)" }}>{fK(pieScopeTot)}</div>
                    <div className="prumo-cap" style={{ fontSize: 9 }}>{String(pieScopeParts.length) + " categorias"}</div>
                  </div>
                </div>
              </div>

              {/* LEGENDA COM % — todas as categorias, sem corte */}
              <div style={{ flex: 1, minWidth: 240 }}>
                {pieScopeParts.map(function(p4) {
                  var active = selCat === p4.id;
                  return (
                    <div key={p4.id} onClick={function() { sSelCat(active ? null : p4.id); }}
                      style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 6px", borderBottom: "1px solid var(--line)", cursor: "pointer", borderRadius: 6, background: active ? "var(--surface-2)" : "transparent", opacity: selCat && !active ? 0.5 : 1 }}>
                      <div style={{ width: 10, height: 10, borderRadius: 3, background: p4.color, flexShrink: 0 }} />
                      <span style={{ fontSize: 13, flexShrink: 0 }}>{p4.icon}</span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: active ? 700 : 500, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p4.name}</span>
                      <span className="prumo-num" style={{ fontSize: 12, color: "var(--ink-2)", flexShrink: 0 }}>{fmt(p4.val)}</span>
                      <span className="prumo-num" style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)", width: 52, textAlign: "right", flexShrink: 0 }}>{p4.pct.toFixed(1) + "%"}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* EVOLUÇÃO DA CATEGORIA ESCOLHIDA — mês a mês */}
          {selCat && (
            <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Evolução mês a mês · " + ((pieScopeParts.find(function(p5) { return p5.id === selCat; }) || {}).name || "")}</div>
              {(function() {
                var evo = chD.map(function(d, i5) {
                  var rolled5 = rollCats(d.cats || {});
                  return { mes: MA[i5], idx: i5, val: rolled5[selCat] || 0, real: d.real };
                });
                var evoMax = Math.max.apply(null, evo.map(function(e5) { return e5.val; }).concat([1]));
                return evo.filter(function(e5) { return e5.val > 0; }).map(function(e5) {
                  return (
                    <div key={e5.idx} style={{ display: "flex", alignItems: "center", gap: 8, padding: "3px 0" }}>
                      <span style={{ width: 34, fontSize: 10, color: e5.idx === mo ? "var(--ink)" : "var(--ink-3)", fontWeight: e5.idx === mo ? 800 : 600, fontFamily: "var(--f-mono)", textTransform: "uppercase", flexShrink: 0 }}>{e5.mes}</span>
                      <div style={{ flex: 1, height: 14, borderRadius: 4, overflow: "hidden", background: "var(--surface-2)" }}>
                        <div style={{ width: String((e5.val / evoMax) * 100) + "%", height: "100%", background: "var(--accent)", opacity: e5.real ? 1 : 0.45 }} />
                      </div>
                      <span style={{ width: 62, textAlign: "right", fontFamily: "var(--f-mono)", fontSize: 10, color: "var(--ink-2)", flexShrink: 0 }}>{fmt(e5.val)}</span>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}

      {/* ⑤ HEATMAP · SEMANA DO MÊS × DIA DA SEMANA */}
      {hmPeak.val > 0 && (
        <div className="prumo-card l-warn full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Mapa de calor do gasto"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Semana do mês × dia da semana"}</h2>
            </div>
            <div className="prumo-chip warn">{"pico: " + DOWL[hmPeak.dow] + " · dias " + hmRowLbl[hmPeak.wk]}</div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 12 }}>{"Ano inteiro · quanto mais escuro, mais você gastou · investimentos não contam"}</div>
          <div style={{ display: "grid", gridTemplateColumns: "48px repeat(7, 1fr)", gap: 4 }}>
            <div />
            {DOWL.map(function(dl) { return <div key={dl} style={{ fontSize: 9, color: "var(--ink-3)", textAlign: "center", fontFamily: "var(--f-mono)", textTransform: "uppercase", fontWeight: 600 }}>{dl}</div>; })}
            {hmGrid.map(function(row, wi) {
              var cells = [<div key={"lbl" + String(wi)} style={{ fontSize: 9, color: "var(--ink-3)", fontFamily: "var(--f-mono)", display: "flex", alignItems: "center" }}>{hmRowLbl[wi]}</div>];
              row.forEach(function(v, di) {
                var mixPct = v > 0 ? 10 + (v / hmMax) * 62 : 0;
                var isPk = wi === hmPeak.wk && di === hmPeak.dow;
                cells.push(
                  <div key={String(wi) + "-" + String(di)} style={{ height: 34, borderRadius: 6, background: v > 0 ? "color-mix(in oklch, var(--accent) " + String(Math.round(mixPct)) + "%, var(--surface))" : "var(--surface-2)", border: isPk ? "2px solid var(--accent-2, var(--accent))" : "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--f-mono)", fontSize: 9, color: (v / hmMax) > 0.55 ? "var(--on-accent)" : "var(--ink-2)", fontWeight: isPk ? 800 : 500 }}>
                    {v > 0 ? fK(v) : ""}
                  </div>
                );
              });
              return cells;
            })}
          </div>
        </div>
      )}

      {/* ⑥ RITMO DO MÊS · ACUMULADO VS MÉDIA */}
      {curCum && avgCum && (
        <div className="prumo-card l-brand full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Ritmo do mês"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{MS[mo] + " dia a dia vs sua média"}</h2>
            </div>
            <div className={"prumo-chip " + (paceCurNow <= paceAvgNow ? "pos" : "neg")}>
              {(paceCurNow <= paceAvgNow ? "abaixo" : "acima") + " da média no dia " + String(paceDays)}
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><div style={{ width: 14, height: 3, borderRadius: 2, background: "var(--brand)" }} /><span>{MS[mo] + ": " + fmt(paceCurNow)}</span></div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><div style={{ width: 14, height: 3, borderRadius: 2, background: "var(--ink)" }} /><span>{"média: " + fmt(paceAvgNow)}</span></div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            {pacePrev.map(function(pp) {
              var on = !!paceSelMap[pp.mi];
              return (
                <button key={pp.mi} onClick={function() { var nm2 = { ...paceSelMap }; if (nm2[pp.mi]) delete nm2[pp.mi]; else nm2[pp.mi] = true; sPaceSelMap(nm2); }}
                  style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: on ? "var(--ink)" : "var(--ink-3)", background: on ? "var(--surface-2)" : "transparent", border: on ? "1.5px solid " + pp.color : "1px solid var(--line)", borderRadius: 20, padding: "3px 10px", cursor: "pointer", fontFamily: "var(--f-ui)", fontWeight: on ? 700 : 500 }}>
                  <div style={{ width: 12, height: 0, borderTop: "2px dotted " + pp.color }} />
                  <span>{MA[pp.mi]}</span>
                  {on && <span style={{ fontFamily: "var(--f-mono)", fontSize: 9, color: "var(--ink-3)" }}>{fK(pp.cum[30])}</span>}
                </button>
              );
            })}
          </div>
          <svg viewBox="0 0 340 148" style={{ width: "100%", height: "auto", display: "block" }}>
            <line x1="12" y1="132" x2="328" y2="132" stroke="var(--line)" strokeWidth="1" />
            {pacePrev.map(function(pp) {
              if (!paceSelMap[pp.mi]) return null;
              return <polyline key={pp.mi} points={pacePts(pp.cum, 31)} fill="none" stroke={pp.color} strokeWidth="1.5" strokeDasharray="2 3" strokeLinecap="round" />;
            })}
            <polyline points={pacePts(avgCum, 31)} fill="none" stroke="var(--ink)" strokeWidth="2" strokeDasharray="5 3" opacity="0.8" />
            <polyline points={pacePts(curCum, paceDays)} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx={String(Math.round(12 + ((paceDays - 1) / 30) * 316))} cy={String(Math.round(132 - (paceCurNow / paceMax) * 116))} r="4" fill="var(--brand)" />
            <text x="12" y="145" fontSize="8" fill="var(--ink-3)" fontFamily="var(--f-mono)">{"dia 1"}</text>
            <text x="310" y="145" fontSize="8" fill="var(--ink-3)" fontFamily="var(--f-mono)">{"31"}</text>
          </svg>
          <div className="prumo-cap" style={{ marginTop: 6, fontSize: 10 }}>{"Gasto variável acumulado (sem investimentos). Azul = " + MS[mo] + " · tracejada escura = média · toque num mês pra sobrepor a curva dele (pontilhada)."}</div>
        </div>
      )}

      {/* ⑦ TICKET MÉDIO + Nº DE COMPRAS */}
      {tickData.some(function(s) { return s.n > 0; }) && (
        <div className="prumo-card l-pos">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Ticket médio"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Valor por compra · nº de compras"}</h2>
            </div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Separa ‘comprei mais vezes’ de ‘cada compra ficou mais cara’"}</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 140, padding: "20px 0 0" }}>
            {tickData.map(function(s, idx) {
              var bH3 = (s.avg / tickMax) * 90;
              return (
                <div key={idx} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", minWidth: 0, height: "100%" }}>
                  <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, color: "var(--ink-3)", marginBottom: 4 }}>{fK(s.avg)}</div>
                  <div style={{ width: "100%", height: bH3, minHeight: 3, background: "var(--brand)", borderRadius: "4px 4px 0 0", opacity: 0.85 }} />
                  <div style={{ fontSize: 10, color: "var(--ink-3)", marginTop: 5, fontWeight: 600 }}>{s.mes}</div>
                  <div style={{ fontFamily: "var(--f-mono)", fontSize: 8, color: "var(--ink-3)" }}>{String(s.n) + "×"}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ⑧ RANKING ANUAL DE CATEGORIAS */}
      {catYearList.length > 0 && (
        <div className="prumo-card l-brand">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Ranking do ano"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Categorias que mais levaram"}</h2>
            </div>
          </div>
          {catYearList.slice(0, 10).map(function(c) {
            var g2 = GR.find(function(g) { return g.id === c.group; });
            var w2 = (c.total / catYearList[0].total) * 100;
            return (
              <div key={c.id} style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 14 }}>{c.icon}</span>
                  <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</span>
                  <span className="prumo-num" style={{ fontSize: 12 }}>{fmt(c.total)}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--surface-2)", overflow: "hidden" }}>
                    <div style={{ width: String(w2) + "%", height: "100%", background: g2 ? g2.color : "var(--brand)", borderRadius: 4 }} />
                  </div>
                  <span className="prumo-cap" style={{ fontSize: 9, width: 100, textAlign: "right", flexShrink: 0 }}>{String(catYearTot > 0 ? ((c.total / catYearTot) * 100).toFixed(0) : 0) + "% · " + fK(pieMonths.length > 0 ? c.total / pieMonths.length : 0) + "/mês"}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ⑨ SOBE & DESCE DO MÊS */}
      {(moverUps.length > 0 || moverDowns.length > 0) && (
        <div className="prumo-card l-accent">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Sobe & desce"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{MS[mo] + " vs média dos últimos " + String(prevRealIdx.length) + " meses"}</h2>
            </div>
          </div>
          {moverUps.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div className="prumo-lbl" style={{ marginBottom: 6, color: "var(--ink-2)" }}>{"▲ Subiram"}</div>
              {moverUps.map(function(m2) {
                var good = moverIsGood(m2, true);
                var col = good ? "var(--pos)" : "var(--neg)";
                return (
                  <div key={m2.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                    <span style={{ fontSize: 14 }}>{m2.icon}</span>
                    <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{m2.name}</span>
                    <span className="prumo-cap" style={{ fontSize: 9 }}>{fK(m2.avg) + " → " + fK(m2.cur)}</span>
                    <span className="prumo-num" style={{ fontSize: 12, color: col }}>{"▲ +" + fmt(m2.delta)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {moverDowns.length > 0 && (
            <div>
              <div className="prumo-lbl" style={{ marginBottom: 6, color: "var(--ink-2)" }}>{"▼ Caíram"}</div>
              {moverDowns.map(function(m2) {
                var good2 = moverIsGood(m2, false);
                var col2 = good2 ? "var(--pos)" : "var(--neg)";
                return (
                  <div key={m2.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                    <span style={{ fontSize: 14 }}>{m2.icon}</span>
                    <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{m2.name}</span>
                    <span className="prumo-cap" style={{ fontSize: 9 }}>{fK(m2.avg) + " → " + fK(m2.cur)}</span>
                    <span className="prumo-num" style={{ fontSize: 12, color: col2 }}>{"▼ " + fmt(m2.delta)}</span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="prumo-cap" style={{ marginTop: 8, fontSize: 10 }}>{"Inclui o efeito das fixas pagas · verde = bom (gastou menos, ou investiu/guardou mais) · vermelho = atenção"}</div>
        </div>
      )}

      {/* ⑩ TOP 10 COMPRAS DO ANO */}
      {bigBuys.length > 0 && (
        <div className="prumo-card l-neg">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Top 10 compras"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"As maiores do ano"}</h2>
            </div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 8 }}>{"Poucas decisões grandes costumam pesar mais que centenas de pequenas"}</div>
          {bigBuys.map(function(b, idx) {
            return (
              <div key={b.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
                <span style={{ fontFamily: "var(--f-mono)", fontSize: 10, color: "var(--ink-3)", width: 18, flexShrink: 0, fontWeight: 700 }}>{String(idx + 1) + "º"}</span>
                <span style={{ fontSize: 14 }}>{b.icon}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.desc}</span>
                  {b.parc > 1 && <span className="prumo-cap" style={{ display: "block", fontSize: 9 }}>{String(b.parc) + "× de " + fmt(b.parcVal)}</span>}
                </span>
                <span className="prumo-cap" style={{ fontSize: 9, flexShrink: 0 }}>{b.mes}</span>
                <span className="prumo-num" style={{ fontSize: 12, flexShrink: 0 }}>{fmt(b.val)}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Gastos por dia da semana (ano todo) */}
      {yrD && dowStats.some(function(d) { return d.count > 0; }) && (
        <div className="prumo-card l-warn full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Gastos por dia da semana"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Padrão de consumo no ano"}</h2>
            </div>
            <div className="prumo-chip warn">{"Pico: " + dowStats[dowTopIdx].name}</div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 14 }}>{"Investimentos não contam · valores totais do ano"}</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 130, padding: "20px 0 0" }}>
            {dowStats.map(function(d, idx) {
              var bH = dowMax > 0 ? (d.total / dowMax) * 110 : 0;
              var isPeak = idx === dowTopIdx && d.total > 0;
              return (
                <div key={idx} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0 }}>
                  {d.total > 0 && (
                    <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, color: isPeak ? "var(--ink)" : "var(--ink-3)", fontWeight: isPeak ? 700 : 500, marginBottom: 4, fontFeatureSettings: "'tnum'", fontVariantNumeric: "tabular-nums" }}>{fK(d.total)}</div>
                  )}
                  <div style={{ width: "100%", height: bH, minHeight: 3, background: isPeak ? "var(--accent)" : "var(--brand)", borderRadius: "4px 4px 0 0", opacity: isPeak ? 1 : 0.75, transition: "height 0.4s" }} />
                  <div style={{ fontSize: 10, color: isPeak ? "var(--ink)" : "var(--ink-3)", marginTop: 5, fontWeight: isPeak ? 800 : 600, fontFamily: "var(--f-ui)" }}>{d.name}</div>
                </div>
              );
            })}
          </div>
          <div style={{ borderTop: "1px solid var(--line)", marginTop: 14, paddingTop: 12 }}>
            <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Detalhes por dia"}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
              {dowStats.map(function(d, idx) {
                if (d.count === 0) return null;
                return (
                  <div key={idx} className="prumo-mini-stat" style={{ textAlign: "left", padding: "9px 11px" }}>
                    <div className="lbl" style={{ textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>{d.name}</span>
                      {idx === dowTopIdx && <span style={{ color: "var(--accent-2)" }}>{"●"}</span>}
                    </div>
                    <div className="val" style={{ textAlign: "left", fontSize: 13 }}>{fmt(d.total)}</div>
                    <div className="prumo-cap" style={{ fontSize: 10, marginTop: 2, fontFamily: "var(--f-mono)" }}>{String(d.count) + " tx · média " + fmt(d.avg)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Destaques por Categoria */}
      {yrD && catStats.length > 0 && !anoFuturo && (
        <div className="prumo-card l-pos">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Destaques por categoria"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Maiores variações no ano"}</h2>
            </div>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Categorias com maior diferença entre o pior e o melhor mês"}</div>
          {catStats.slice(0, 5).map(function(cs) {
            var grp = GR.find(function(g) { return g.id === cs.cat.group; });
            return (
              <div key={cs.cat.id} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 18 }}>{cs.cat.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{cs.cat.name}</div>
                    {grp && <span className="prumo-chip" style={{ fontSize: 9, marginTop: 3 }}>{grp.label}</span>}
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="prumo-cap" style={{ fontSize: 10 }}>{"Média"}</div>
                    <div className="prumo-num" style={{ fontSize: 13 }}>{fmt(cs.avg)}</div>
                  </div>
                </div>
                <div className="prumo-mini-stat-row">
                  <div className="prumo-mini-stat">
                    <div className="lbl">{"Mín"}</div>
                    <div className="val pos">{fmt(cs.min)}</div>
                  </div>
                  <div className="prumo-mini-stat">
                    <div className="lbl">{"Máx (" + (cs.maxMo >= 0 ? MA[cs.maxMo] : "—") + ")"}</div>
                    <div className="val neg">{fmt(cs.max)}</div>
                  </div>
                  <div className="prumo-mini-stat">
                    <div className="lbl">{"Variação"}</div>
                    <div className="val warn">{fmt(cs.variance)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}

/* ══ PROJEÇÃO PRUMO ══ */
function calcRendaPassiva(pBase, fxd, spt, taxaMes) {
  var rpTaxa = taxaMes > 0 ? taxaMes : 0.007;
  var rpMensal = pBase * rpTaxa;
  var fxTotal = fxd.reduce(function(a, f) { return a + (f.hasSplit ? f.amount - spt(f) : f.amount); }, 0);
  var coverPct = fxTotal > 0 ? rpMensal / fxTotal : 0;
  var milestones = fxd.slice().sort(function(a, b) { return a.amount - b.amount; });
  var coveredFx = [];
  var remaining2 = rpMensal;
  milestones.forEach(function(f) {
    var myA = f.hasSplit ? f.amount - spt(f) : f.amount;
    if (remaining2 >= myA) { coveredFx.push(f); remaining2 -= myA; }
  });
  var uncovered = fxd.filter(function(f) { return coveredFx.indexOf(f) < 0; })
    .map(function(f2) {
      var myA2 = f2.hasSplit ? f2.amount - spt(f2) : f2.amount;
      var plNeeded2 = Math.ceil(myA2 / rpTaxa);
      return { f: f2, myA: myA2, plNeeded: plNeeded2, rpGerada: plNeeded2 * rpTaxa };
    })
    .filter(function(item) { return item.plNeeded > pBase; })
    .sort(function(a, b) { return a.myA - b.myA; });
  return { rpTaxa: rpTaxa, rpMensal: rpMensal, fxTotal: fxTotal, coverPct: coverPct, coveredFx: coveredFx, uncovered: uncovered };
}

function calcIF(pBase, totDb, totalInc, ifTarget, taxaMes) {
  var rpTaxa = taxaMes > 0 ? taxaMes : 0.007;
  var rpMensal = pBase * rpTaxa;
  var ifTargetVal = parseFloat(String(ifTarget).replace(",", ".")) || 0;
  var totalExp = ifTargetVal > 0 ? ifTargetVal : (totDb > 0 ? totDb : totalInc * 0.75);
  var fiPct = totalExp > 0 ? Math.min(rpMensal / totalExp, 1) : 0;
  var plFor100 = totalExp > 0 ? Math.ceil(totalExp / rpTaxa) : 0;
  var milestones2 = [
    { pct: 0.25, label: "25% IF", desc: "Renda passiva cobre 1/4 dos gastos" },
    { pct: 0.50, label: "50% IF", desc: "Meio caminho andado" },
    { pct: 0.75, label: "75% IF", desc: "Quase lá!" },
    { pct: 1.00, label: "IF Total", desc: "Liberdade financeira completa" },
  ];
  var nextMilestone = milestones2.find(function(m) { return fiPct < m.pct; }) || milestones2[3];
  var plToNext = Math.max(0, Math.ceil((nextMilestone.pct * totalExp) / rpTaxa) - pBase);
  return { rpMensal: rpMensal, totalExp: totalExp, fiPct: fiPct, plFor100: plFor100, milestones: milestones2, nextMilestone: nextMilestone, plToNext: plToNext };
}

function ProjecaoPrumo(props) {
  var cfg = props.cfg;
  var savR = props.savR;
  var totalInc = props.totalInc;
  var invSp = props.invSp;
  var nwBalance = props.nwBalance;
  var nwHistory = props.nwHistory;
  var fxd = props.fxd;
  var spt = props.spt;
  var cats = props.cats;
  var totDb = props.totDb;
  var dRcv = props.dRcv || 0;
  var ifTarget = props.ifTarget;
  var sIfTarget = props.sIfTarget;
  var showIfEdit = props.showIfEdit;
  var sShowIfEdit = props.sShowIfEdit;
  var prevSp = props.prevSp;
  var spent = props.spent;
  var mo = props.mo;
  var yr = props.yr;
  var chD = props.chD;
  var chMx = props.chMx;
  var chMs = props.chMs;
  var hovM = props.hovM;
  var sHM = props.sHM;
  var showNw = props.showNw;
  var sShowNw = props.sShowNw;
  var nwInput = props.nwInput;
  var sNwI = props.sNwI;
  var updateNW = props.updateNW;
  var simAporte = props.simAporte;
  var sSimA = props.sSimA;
  var simTaxa = props.simTaxa;
  var sSimT = props.sSimT;
  var simTempo = props.simTempo;
  var sSimTp = props.sSimTp;
  var saveCfg = props.saveCfg;

  var pat = (cfg && cfg.patrimonio) ? cfg.patrimonio : {};
  // ── Uma premissa so pra pagina inteira: o que vale no Ciclo de Vida vale aqui embaixo ──
  var cvP = { ...CV_DEFAULT, ...((cfg && cfg.cicloVida) || {}) };
  var cvTaxaMes = cvMonthlyRate(cvNum(cvP.yieldPct));           // rende ao mes (yield das premissas)
  var cvTaxaAcum = cvMonthlyRate(cvNum(cvP.retornoReal));       // rende ao mes na acumulacao
  var pBase = (cvP.plInicial === "" || cvP.plInicial === undefined) ? (props.plFinanceiro || 0) : cvNum(cvP.plInicial);
  var cvAporte = (cvP.aporteBase === undefined || cvP.aporteBase === "") ? (props.aporteSugerido || 0) : cvNum(cvP.aporteBase);
  var alvoIF = cvNum(cvP.rendaDesejada) - cvNum(cvP.rendaResidual);
  var rp = calcRendaPassiva(pBase, fxd, spt, cvTaxaMes);
  var fi = calcIF(pBase, totDb, totalInc, alvoIF > 0 ? alvoIF : ifTarget, cvTaxaMes);

  /* ── Quando chega la: mesma premissa do Ciclo de Vida (retorno real na acumulacao + aporte
     de hoje). O alvo de cada marco usa o yield das premissas, igual ao termometro. ── */
  var aporteMedio = cvAporte;
  var ifQuando = [];
  if (fi.totalExp > 0 && (pBase > 0 || aporteMedio > 0)) {
    fi.milestones.forEach(function(mst) {
      var alvo = Math.ceil((mst.pct * fi.totalExp) / cvTaxaMes);
      if (pBase >= alvo) { ifQuando.push({ label: mst.label, alvo: alvo, meses: 0 }); return; }
      var balSim = pBase;
      var nM = 0;
      while (balSim < alvo && nM < 1200) { balSim = balSim * (1 + cvTaxaAcum) + aporteMedio; nM++; }
      ifQuando.push({ label: mst.label, alvo: alvo, meses: nM < 1200 ? nM : -1 });
    });
  }

  var hist = nwHistory.slice(-12);
  var maxV = nwHistory.length > 0 ? Math.max.apply(null, hist.map(function(h) { return h.balance; }).concat([1])) : 1;
  var minV = nwHistory.length > 0 ? Math.min.apply(null, hist.map(function(h) { return h.balance; })) : 0;
  var range = maxV - minV || 1;

  return (
    <>

      {/* TERMÔMETRO IF */}
      <div className="prumo-card l-accent full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Termômetro de liberdade financeira"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{"Quanto da sua vida o PL já financia"}</h2>
          </div>
          <span className="prumo-chip" style={{ fontSize: 10 }}>{"meta: " + fmt(fi.totalExp) + "/mês"}</span>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 12 }}>{"A meta vem da renda mensal desejada nas premissas (capítulo 2) — mude lá e este termômetro acompanha."}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14, flexWrap: "wrap" }}>
          <div className="prumo-big" style={{ color: fi.fiPct >= 1 ? "var(--pos)" : fi.fiPct >= 0.5 ? "var(--accent-2)" : "var(--brand)", fontSize: 44 }}>{pct(fi.fiPct)}</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{"de Independência Financeira"}</div>
            <div className="prumo-cap">{"Renda passiva " + fmt(fi.rpMensal) + " / Gastos " + fmt(fi.totalExp)}</div>
          </div>
        </div>
        <div className="prumo-if-wrap">
          <div className="prumo-if-bar">
            <div className="prumo-if-track">
              <div className={"prumo-if-fill" + (fi.fiPct >= 1 ? " full" : "")} style={{ width: pct(fi.fiPct) }} />
            </div>
            {fi.fiPct > 0 && <div className="prumo-if-pointer" style={{ left: pct(Math.min(fi.fiPct, 1)) }} />}
          </div>
          <div className="prumo-if-marks">
            {fi.milestones.map(function(m) {
              var reached = fi.fiPct >= m.pct;
              return (
                <div key={m.label} className={"prumo-if-mark-pos" + (reached ? " reached" : "")} style={{ left: pct(m.pct) }}>
                  <div className="tick"></div>
                  <div className="lbl">{m.label + (reached ? " ✓" : "")}</div>
                </div>
              );
            })}
          </div>
        </div>
        {fi.fiPct < 1 && (
          <div style={{ background: "var(--surface-2)", borderRadius: 12, padding: 12, border: "1px solid var(--line)", marginTop: 10 }}>
            <div className="prumo-lbl" style={{ color: "var(--brand)", marginBottom: 6 }}>{"Próximo marco: " + fi.nextMilestone.label}</div>
            <div className="prumo-cap" style={{ marginBottom: 8 }}>{fi.nextMilestone.desc}</div>
            <div className="prumo-mini-stat-row">
              <div className="prumo-mini-stat"><div className="lbl">{"Patrimônio necessário"}</div><div className="val brand">{fmt(Math.ceil(fi.nextMilestone.pct * fi.totalExp / cvTaxaMes))}</div></div>
              <div className="prumo-mini-stat"><div className="lbl">{"Falta acumular"}</div><div className="val neg">{fmt(fi.plToNext)}</div></div>
              <div className="prumo-mini-stat"><div className="lbl">{"Renda passiva"}</div><div className="val pos">{fmt(fi.rpMensal) + "/m"}</div></div>
            </div>
          </div>
        )}
        {fi.fiPct >= 1 && (
          <div className="prumo-success" style={{ marginTop: 10, textAlign: "center" }}>
            <div className="prumo-success-strong" style={{ fontSize: 14 }}>{"🏆 Parabéns! Você atingiu a Independência Financeira!"}</div>
            <div className="prumo-cap" style={{ color: "var(--pos)", marginTop: 4 }}>{"Sua renda passiva cobre 100% dos seus gastos."}</div>
          </div>
        )}
        {fi.plFor100 > 0 && fi.fiPct < 1 && (
          <div className="prumo-cap" style={{ textAlign: "center", marginTop: 10, fontSize: 11 }}>{"IF total: patrimônio de " + fmt(fi.plFor100) + " rendendo " + fmt(fi.totalExp) + "/mês"}</div>
        )}
      </div>

      {/* QUANDO CHEGA LÁ · DATA ESTIMADA DE CADA MARCO DA IF */}
      {ifQuando.length > 0 && (
        <div className="prumo-card l-pos full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Quando você chega lá"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Data estimada de cada marco, no seu ritmo atual"}</h2>
            </div>
            <span style={{ fontSize: 22 }}>{"🗓️"}</span>
          </div>
          <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Usa as premissas do plano (capítulo 2): patrimônio de " + fmt(pBase) + " rendendo " + (cvNum(cvP.retornoReal)).toFixed(1) + "% a.a. na acumulação, aporte de " + fmt(aporteMedio) + "/mês e renda-alvo de " + fmt(fi.totalExp) + "/mês."}</div>
          {ifQuando.map(function(q) {
            var lblData;
            var atingido = q.meses === 0;
            if (atingido) lblData = "✓ já atingido";
            else if (q.meses < 0) lblData = "+100 anos — sobe o aporte 😅";
            else {
              var dtQ = new Date();
              dtQ.setMonth(dtQ.getMonth() + q.meses);
              lblData = MS[dtQ.getMonth()].slice(0, 3) + "/" + String(dtQ.getFullYear()) + " · " + (q.meses / 12).toFixed(1).replace(".", ",") + " anos";
            }
            return (
              <div key={q.label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <span style={{ width: 64, fontSize: 11, fontWeight: 700, color: "var(--brand)", fontFamily: "var(--f-mono)", flexShrink: 0 }}>{q.label}</span>
                <span className="prumo-cap" style={{ flex: 1 }}>{"patrimônio de " + fmt(q.alvo)}</span>
                <span className="prumo-num" style={{ fontSize: 12, color: atingido ? "var(--pos)" : "var(--ink)" }}>{lblData}</span>
              </div>
            );
          })}
          {aporteMedio <= 0 && (
            <div className="prumo-cap" style={{ marginTop: 8, color: "var(--accent-2)" }}>{"Sem aportes registrados no ano — a estimativa usa só o rendimento da base atual."}</div>
          )}
        </div>
      )}

      {/* RENDA PASSIVA + GAMIFICATION */}
      <div className="prumo-card l-pos full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Renda passiva do PL"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"O que seu patrimônio já paga sozinho"}</h2>
          </div>
          <span style={{ fontSize: 22 }}>{"🏦"}</span>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Base: seu patrimônio financeiro de " + fmt(pBase) + " rendendo " + (cvNum(cvP.yieldPct)).toFixed(1) + "% a.a. — o yield definido nas premissas do plano."}</div>
        <div className="prumo-mini-stat-row cols-2" style={{ marginBottom: 12 }}>
          <div className="prumo-mini-stat"><div className="lbl">{"Renda passiva/mês"}</div><div className="val brand" style={{ fontSize: 18 }}>{fmt(rp.rpMensal)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Total fixas/mês"}</div><div className="val" style={{ color: rp.coverPct >= 1 ? "var(--pos)" : "var(--ink)", fontSize: 18 }}>{fmt(rp.fxTotal)}</div></div>
        </div>
        <div className="prumo-meter" style={{ height: 10 }}>
          <i style={{ width: pct(Math.min(rp.coverPct, 1)), background: rp.coverPct >= 1 ? "var(--pos)" : "var(--brand)" }} />
        </div>
        <div className="prumo-cap" style={{ marginTop: 6, textAlign: "center" }}>{"Cobre " + pct(Math.min(rp.coverPct, 1)) + " das fixas"}</div>
        {fxd.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="prumo-lbl" style={{ marginBottom: 6 }}>{"Contas que já conseguiria pagar"}</div>
            {rp.coveredFx.length === 0 ? (
              <div className="prumo-cap" style={{ color: "var(--neg)" }}>{"Ainda não cobre nenhuma fixa. Continue aportando."}</div>
            ) : (
              <div>
                {rp.coveredFx.map(function(f) {
                  var cat2 = cats.find(function(c) { return c.id === f.cat; });
                  var myA = f.hasSplit ? f.amount - spt(f) : f.amount;
                  return (
                    <div key={f.id} className="prumo-tx" style={{ padding: "8px 0" }}>
                      <span style={{ fontSize: 18 }}>{"✅"}</span>
                      <div className="prumo-tx-meat"><div className="prumo-tx-desc">{(cat2 ? cat2.icon + " " : "") + f.name}</div></div>
                      <span className="prumo-tx-amt">{fmt(myA)}</span>
                    </div>
                  );
                })}
                <div className="prumo-success" style={{ marginTop: 10 }}>
                  <div className="prumo-success-strong">
                    {"💡 Com " + fmt(pBase) + " investidos você já paga " + String(rp.coveredFx.length) + " conta" + (rp.coveredFx.length > 1 ? "s" : "") + " fixa" + (rp.coveredFx.length > 1 ? "s" : "") + " todo mês — sem trabalhar."}
                  </div>
                </div>
              </div>
            )}
            {rp.uncovered.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"🎯 Próximas conquistas"}</div>
                <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Da menor para a maior — quanto falta acumular em RV"}</div>
                {rp.uncovered.slice(0, 5).map(function(item) {
                  var faltaPL = item.plNeeded - pBase;
                  var progressPct = Math.min(pBase / item.plNeeded, 1);
                  var cat3 = cats.find(function(c) { return c.id === item.f.cat; });
                  return (
                    <div key={item.f.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 18 }}>{cat3 ? cat3.icon : "💳"}</span>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{item.f.name}</div>
                            <div className="prumo-cap" style={{ fontSize: 11 }}>{fmt(item.myA) + "/mês"}</div>
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div className="prumo-num" style={{ color: "var(--brand)", fontSize: 12 }}>{"RV: " + fmt(item.plNeeded)}</div>
                          <div className="prumo-cap" style={{ color: "var(--neg)", fontSize: 10 }}>{"falta " + fmt(faltaPL)}</div>
                        </div>
                      </div>
                      <div className="prumo-meter">
                        <i style={{ width: pct(progressPct), background: "var(--pos)" }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontSize: 9, fontFamily: "var(--f-mono)", color: "var(--ink-3)" }}>
                        <span>{fmt(pBase) + " atual"}</span>
                        <span>{pct(progressPct) + " do caminho"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {fxd.length === 0 && (
          <div className="prumo-cap" style={{ textAlign: "center", padding: 14 }}>{"Cadastre contas fixas para ver quais o seu PL já consegue pagar."}</div>
        )}
      </div>

      {/* GRÁFICO ANUAL + TABELA */}
      {chD.length > 0 && (
        <div className="prumo-card full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Projeção anual"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{String(yr) + " · fixas + parceladas"}</h2>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {[
                { l: "Ess.", c: "var(--brand)" },
                { l: "Inv.", c: "var(--ink-2)" },
                { l: "Des.", c: "var(--accent)" },
                { l: "Créd.", c: "var(--pos)", round: true }
              ].map(function(it) {
                return (
                  <div key={it.l} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}>
                    <div style={{ width: 9, height: 9, borderRadius: it.round ? "50%" : 2, background: it.c }} />
                    <span>{it.l}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 200, padding: "20px 0 0", position: "relative" }}>
            {chD.map(function(d, idx) {
              var bH = chMx > 0 ? (d.td / chMx) * 170 : 0;
              var cH = chMx > 0 ? (d.cr / chMx) * 170 : 0;
              var cu = idx === mo;
              var isH = hovM === idx;
              var brandCol = d.real ? "var(--brand)" : "var(--brand-soft)";
              var inkCol = d.real ? "var(--ink-2)" : "var(--ink-soft)";
              var accCol = d.real ? "var(--accent)" : "var(--accent-soft)";
              return (
                <div key={idx} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative", cursor: "pointer" }}
                  onClick={function() { sHM(isH ? null : idx); }}
                  onMouseEnter={function() { sHM(idx); }}
                  onMouseLeave={function() { sHM(null); }}>
                  <div style={{ position: "absolute", bottom: cH, left: 0, right: 0, height: 2, background: "var(--pos)", borderRadius: 1, zIndex: 2 }} />
                  <div style={{ width: "100%", display: "flex", flexDirection: "column-reverse", borderRadius: "3px 3px 0 0", overflow: "hidden", height: bH, minHeight: 4, outline: isH ? "2px solid var(--ink)" : "none", outlineOffset: 1 }}>
                    <i style={{ flex: String(d.e) + " 0 0", background: brandCol, display: "block", minHeight: 1 }} />
                    <i style={{ flex: String(d.i) + " 0 0", background: inkCol, display: "block", minHeight: 1 }} />
                    <i style={{ flex: String(d.d) + " 0 0", background: accCol, display: "block", minHeight: 1 }} />
                  </div>
                  <div style={{ fontSize: 9, color: cu ? "var(--ink)" : "var(--ink-3)", marginTop: 4, fontWeight: cu ? 800 : 600 }}>{d.mes}</div>
                  {isH && d.td > 0 && <ChartTip d={d} i={idx} cats={cats} rcv={cu ? dRcv : 0} />}
                </div>
              );
            })}
          </div>
          <div className="prumo-lbl" style={{ marginTop: 22, marginBottom: 6 }}>{"Saldo mensal"}</div>
          <div className="prumo-sim-bars">
            {chD.map(function(d, idx) {
              var h = chMs > 0 ? (Math.abs(d.s) / chMs) * 30 : 0;
              var pos = d.s >= 0;
              var cu = idx === mo;
              return (
                <div key={idx} className="prumo-sim-col">
                  <div className="prumo-sim-half" style={{ height: 30, justifyContent: "flex-end" }}>
                    {pos && <div className="prumo-sim-bar-pos" style={{ height: h, opacity: cu ? 1 : 0.55 }} />}
                  </div>
                  <div className="prumo-sim-axis" />
                  <div className="prumo-sim-half" style={{ height: 30, justifyContent: "flex-start" }}>
                    {!pos && <div className="prumo-sim-bar-neg" style={{ height: h, opacity: cu ? 1 : 0.55 }} />}
                  </div>
                  <div style={{ fontSize: 9, color: cu ? "var(--ink)" : "var(--ink-3)", fontWeight: cu ? 800 : 500 }}>{d.mes}</div>
                </div>
              );
            })}
          </div>
          <div style={{ overflowX: "auto", marginTop: 14 }}>
            <table className="prumo-data-table" style={{ minWidth: 460 }}>
              <thead>
                <tr>
                  <th></th>
                  {chD.map(function(d, idx) { return <th key={idx} className={idx === mo ? "cur" : ""}>{d.mes}</th>; })}
                </tr>
              </thead>
              <tbody>
                {[{ l: "Déb.", k: "td", c: "neg" }, { l: "Créd.", k: "cr", c: "pos" }, { l: "Saldo", k: "s", c: "brand" }].map(function(row) {
                  return (
                    <tr key={row.k}>
                      <td className={"row-lbl " + row.c}>{row.l}</td>
                      {chD.map(function(d, idx) {
                        var val = d[row.k] || 0;
                        var cls = row.k === "s" ? (val >= 0 ? "pos" : "neg") : "";
                        return <td key={idx} className={(idx === mo ? "cur " : "") + cls}>{fK(val)}</td>;
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

/* ══ CICLO DE VIDA — premissas, trajetória e diagnóstico de longo prazo ══ */
/* Cabeçalho de capítulo — dá o fio narrativo da página (hoje → plano → jornada → chegada) */
function ChapterHead(props) {
  return (
    <div className="full" style={{ display: "flex", alignItems: "baseline", gap: 12, margin: "10px 0 -4px", paddingTop: 8, borderTop: "2px solid var(--line)" }}>
      <span style={{ fontFamily: "var(--f-mono)", fontSize: 22, fontWeight: 800, color: "var(--accent)", lineHeight: 1 }}>{props.n}</span>
      <div>
        <h2 style={{ fontFamily: "var(--f-display)", fontSize: 21, fontWeight: 700, margin: 0, color: "var(--ink)" }}>{props.title}</h2>
        <div className="prumo-cap" style={{ marginTop: 2 }}>{props.sub}</div>
      </div>
    </div>
  );
}

/* Taxa de poupança — extraída da Projeção pra abrir o capítulo "Hoje" */
function TaxaPoupancaCard(props) {
  var savR = props.savR; var invSp = props.invSp; var totalInc = props.totalInc;
  return (
    <div className="prumo-card l-brand">
      <div className="prumo-card-hd">
        <div>
          <div className="prumo-lbl">{"Taxa de poupança"}</div>
          <div className="prumo-cap">{"Quanto da renda deste mês virou patrimônio"}</div>
        </div>
        <div className="prumo-big" style={{ color: savR >= 0.25 ? "var(--pos)" : savR >= 0.1 ? "var(--accent-2)" : "var(--neg)" }}>{pct(savR)}</div>
      </div>
      <div className="prumo-meter" style={{ height: 8, marginTop: 8 }}>
        <i style={{ width: pct(Math.min(invSp / Math.max(totalInc, 1), 1)), background: "var(--brand)" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11 }}>
        <span className="prumo-num">{fmt(invSp)}</span>
        <span className="prumo-cap">{"Meta 25%: " + fmt(totalInc * 0.25)}</span>
      </div>
    </div>
  );
}

/* Seletor de mês/ano — o input nativo type=month confundia (virava o mês atual sem avisar) */
var CV_MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
function MesAnoPicker(props) {
  var value = props.value || "";
  var parts = value.split("-");
  var aSel = parts.length === 2 ? parts[0] : "";
  var mSel = parts.length === 2 ? parts[1] : "";
  var anoBase = props.anoBase;
  var anos = [];
  for (var a = anoBase; a <= anoBase + 45; a++) anos.push(a);
  var emit = function(mm, aa) { props.onChange(mm && aa ? String(aa) + "-" + mm : ""); };
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <select className="prumo-input" value={mSel} onChange={function(e) { emit(e.target.value, aSel || String(anoBase)); }} style={{ fontSize: 12, flex: 1 }}>
        <option value="">{"Mês"}</option>
        {CV_MESES.map(function(nome, i) {
          var vv = String(i + 1).padStart(2, "0");
          return <option key={vv} value={vv}>{nome}</option>;
        })}
      </select>
      <select className="prumo-input" value={aSel} onChange={function(e) { emit(mSel || "01", e.target.value); }} style={{ fontSize: 12, flex: 1 }}>
        <option value="">{"Ano"}</option>
        {anos.map(function(a2) { return <option key={a2} value={String(a2)}>{String(a2)}</option>; })}
      </select>
    </div>
  );
}

/* ══ CICLO DE VIDA — capítulos 2 (o plano) e 3 (a jornada) ══ */
function CicloVidaPrumo(props) {
  var cfg = props.cfg;
  var saveCfg = props.saveCfg;
  var plFinanceiro = props.plFinanceiro || 0;
  var aporteSugerido = props.aporteSugerido || 0;

  var stored = (cfg && cfg.cicloVida) || {};
  var cv = { ...CV_DEFAULT, ...stored };
  var [novoEv, sNovoEv] = useState({ nome: "", valor: "", ym: "", tipo: "saida" });
  var [novaFase, sNovaFase] = useState({ valor: "", ym: "" });
  var [draft, sDraft] = useState({});

  var save = function(patch) { saveCfg({ ...cfg, cicloVida: { ...cv, ...patch } }); };
  var aporteBase = cv.aporteBase === undefined || cv.aporteBase === "" ? aporteSugerido : cvNum(cv.aporteBase);
  var plIni = cv.plInicial === "" || cv.plInicial === undefined ? plFinanceiro : cvNum(cv.plInicial);
  var hojeY = new Date().getFullYear();
  var hojeM = new Date().getMonth();

  var r = calcCicloVida({ ...cv, aporteBase: aporteBase, plInicialResolvido: plIni }, hojeY, hojeM);
  var noAlvo = r.distancia >= 0;
  var ymLabel = function(ym) {
    var p = String(ym || "").split("-");
    if (p.length !== 2) return "—";
    return CV_MESES[parseInt(p[1], 10) - 1] + "/" + p[0];
  };
  // 61.67 → "61a 8m" (mesmo formato do "Idade p/ meta" da Suno)
  var idadeTxt = function(idade) {
    var totM = Math.round(idade * 12);
    var a = Math.floor(totM / 12); var m = totM % 12;
    return String(a) + "a" + (m > 0 ? " " + String(m) + "m" : "");
  };
  var jaAposentado = r.mApos <= 0;

  /* ── Gráfico: trajetória projetada (área) × trajetória no alvo (tracejada) ── */
  var W = 820; var H = 300; var padL = 62; var padR = 16; var padT = 14; var padB = 40;
  var idealAte = r.serieIdeal.filter(function(s) { return s.idade <= r.idadeApos + 0.01; });
  var allVals = r.serie.map(function(s) { return s.saldo; }).concat(idealAte.map(function(s) { return s.saldo; })).concat([0, r.capitalNec]);
  var vMax = Math.max.apply(null, allVals);
  var vMin = Math.min.apply(null, allVals);
  if (vMax === vMin) vMax = vMin + 1;
  var xOf = function(idade) { return padL + ((idade - r.idade0) / Math.max(r.idadeFim - r.idade0, 1)) * (W - padL - padR); };
  var yOf = function(v) { return padT + (1 - (v - vMin) / (vMax - vMin)) * (H - padT - padB); };
  var lineOf = function(serie) {
    return serie.map(function(s, i) { return (i === 0 ? "M" : "L") + String(xOf(s.idade).toFixed(1)) + " " + String(yOf(s.saldo).toFixed(1)); }).join(" ");
  };
  var areaPath = r.serie.length > 0
    ? "M" + String(xOf(r.idade0).toFixed(1)) + " " + String(yOf(r.plInicial).toFixed(1)) + " " + lineOf(r.serie).slice(1) +
      " L" + String(xOf(r.serie[r.serie.length - 1].idade).toFixed(1)) + " " + String(yOf(Math.max(vMin, 0)).toFixed(1)) +
      " L" + String(xOf(r.idade0).toFixed(1)) + " " + String(yOf(Math.max(vMin, 0)).toFixed(1)) + " Z"
    : "";
  var ticksY = [vMin, vMin + (vMax - vMin) / 2, vMax];
  var ticksX = [];
  for (var tx = Math.ceil(r.idade0 / 10) * 10; tx <= r.idadeFim; tx += 10) ticksX.push(tx);

  // Campo de premissa: a unidade vai no rótulo — sufixo dentro do input colidia com o número
  var campo = function(label, unidade, key, placeholder) {
    // número salvo (ex.: 6.5 vindo do perfil) aparece com vírgula — cvNum lê "." como milhar e 6.5 viraria 65
    var shown = draft[key] !== undefined ? draft[key] : (cv[key] === "" || cv[key] === undefined ? "" : (typeof cv[key] === "number" ? String(cv[key]).replace(".", ",") : String(cv[key])));
    return (
      <div>
        <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{label + (unidade ? " · " + unidade : "")}</div>
        <input className="prumo-input mono right" inputMode="decimal" placeholder={placeholder || ""}
          value={shown}
          onChange={function(e) { var d = { ...draft }; d[key] = e.target.value; sDraft(d); }}
          onBlur={function(e) { var patch = {}; patch[key] = e.target.value; var d = { ...draft }; delete d[key]; sDraft(d); save(patch); }}
          onKeyDown={function(e) { if (e.key === "Enter") e.target.blur(); }}
          style={{ fontSize: 13, padding: "9px 12px" }} />
      </div>
    );
  };

  return (
    <>
      <ChapterHead n="2" title="O plano" sub="As regras que valem daqui pra baixo — mude aqui e a página inteira se ajusta." />

      {/* ── PREMISSAS (sempre visíveis) ── */}
      <div className="prumo-card l-accent full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Premissas"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"As regras do seu plano"}</h2>
          </div>
          <span style={{ fontSize: 22 }}>{"⚙"}</span>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 12 }}>{"Tudo em valores reais (já sem inflação). Estes números alimentam o ciclo de vida, o termômetro de IF e a renda passiva — um lugar só."}</div>
        {/* Perfil de investidor: atalho que preenche retorno + yield com as premissas da Suno */}
        <div style={{ marginBottom: 12 }}>
          <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 4 }}>{"Perfil de investidor · define retorno e yield"}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {CV_PERFIS.map(function(p) {
              var ativo = cvNum(cv.retornoReal) === p.ret && cvNum(cv.yieldPct) === p.yld;
              return (
                <button key={p.id} type="button" onClick={function() { save({ retornoReal: p.ret, yieldPct: p.yld }); }}
                  style={{ padding: "7px 11px", borderRadius: 10, cursor: "pointer", fontFamily: "var(--f-ui)", textAlign: "left", border: ativo ? "2px solid var(--brand)" : "1px solid var(--line)", background: ativo ? "var(--brand-tint)" : "var(--surface)" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: ativo ? "var(--brand)" : "var(--ink)" }}>{p.nome}</div>
                  <div style={{ fontSize: 10, color: "var(--ink-3)", fontFamily: "var(--f-mono)" }}>{String(p.ret).replace(".", ",") + "% · yield " + String(p.yld).replace(".", ",") + "%"}</div>
                </button>
              );
            })}
            {!CV_PERFIS.some(function(p) { return cvNum(cv.retornoReal) === p.ret && cvNum(cv.yieldPct) === p.yld; }) && (
              <span className="prumo-chip" style={{ alignSelf: "center", fontSize: 10 }}>{"Personalizado"}</span>
            )}
          </div>
        </div>
        <div className="prumo-grid-2" style={{ gap: 12 }}>
          {campo("Idade atual", "anos", "idadeAtual")}
          {campo("Quero me aposentar aos", "anos", "idadeApos")}
          {campo("Expectativa de vida", "anos", "expectativa")}
          {campo("Retorno real esperado", "% ao ano", "retornoReal")}
          {campo("Yield na aposentadoria", "% ao ano", "yieldPct")}
          {campo("Renda mensal desejada", "R$ por mês", "rendaDesejada")}
          {campo("Renda residual (aluguel, INSS…)", "R$ por mês", "rendaResidual")}
          {campo("Aporte mensal de hoje", "R$ por mês", "aporteBase", String(Math.round(aporteSugerido)))}
          {campo("Patrimônio inicial (vazio = usa o PL financeiro)", "R$", "plInicial", String(Math.round(plFinanceiro)))}
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 4 }}>{"O que fazer com o patrimônio na aposentadoria"}</div>
          <select className="prumo-input" value={cv.estrategia} onChange={function(e) { save({ estrategia: e.target.value }); }} style={{ fontSize: 13 }}>
            <option value="preservacao">{"Preservar — viver só do rendimento e deixar o patrimônio de pé"}</option>
            <option value="consumir">{"Consumir — pode acabar exatamente no fim do horizonte"}</option>
            <option value="legado">{"Legado — consumir, mas garantir um valor no fim"}</option>
          </select>
          {cv.estrategia === "legado" && <div style={{ marginTop: 10, maxWidth: 280 }}>{campo("Legado a deixar", "R$ de hoje", "legadoValor")}</div>}
        </div>
      </div>

      <ChapterHead n="3" title="A jornada" sub="O caminho do patrimônio de hoje até a aposentadoria, com os solavancos do meio." />

      {/* ── TRAJETÓRIA ── */}
      <div className="prumo-card l-brand full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Ciclo de vida"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Onde esse ritmo te leva"}</h2>
          </div>
        </div>

        {/* BANNER DE SITUAÇÃO */}
        <div style={{ background: "var(--ink)", borderRadius: "var(--r-l)", padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: noAlvo ? "var(--pos)" : "var(--accent)" }}>{"Situação na aposentadoria"}</div>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 22, fontWeight: 700, color: "var(--surface)", marginTop: 2 }}>{noAlvo ? "Plano no alvo" : "Plano abaixo da meta"}</div>
            <div style={{ fontSize: 11, color: "var(--surface)", opacity: 0.7, marginTop: 2 }}>{"Aos " + String(r.idadeApos) + " anos, já contando aportes, eventos e a estratégia escolhida."}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 10, color: "var(--surface)", opacity: 0.6, textTransform: "uppercase", letterSpacing: ".06em" }}>{"Distância para o capital necessário"}</div>
            <div className="prumo-num" style={{ fontSize: 26, color: noAlvo ? "var(--pos)" : "var(--accent)" }}>{(r.distancia >= 0 ? "+" : "− ") + fmt(Math.abs(r.distancia))}</div>
          </div>
        </div>

        {/* INDICADORES */}
        <div className="prumo-mini-stat-row cols-2" style={{ marginBottom: 6 }}>
          <div className="prumo-mini-stat"><div className="lbl">{"Patrimônio hoje"}</div><div className="val">{fmt(r.plInicial)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Na aposentadoria"}</div><div className="val brand">{fmt(r.plApos)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Capital necessário"}</div><div className="val" style={{ color: "var(--accent-2)" }}>{fmt(r.capitalNec)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Renda que ele paga"}</div><div className="val pos">{fmt(r.rendaSustentavel) + "/m"}</div></div>
        </div>
        <div className="prumo-mini-stat-row cols-2" style={{ marginBottom: 14 }}>
          <div className="prumo-mini-stat"><div className="lbl">{"Total de aportes"}</div><div className="val">{fmt(r.totalAportes)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Meta atingida"}</div><div className="val" style={{ color: noAlvo ? "var(--pos)" : "var(--accent-2)" }}>{pct(Math.min(r.metaPct, 9.99))}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Aporte pra fechar"}</div><div className="val">{r.aporteExtra === null ? "—" : (r.aporteExtra > 0 ? "+" + fmt(r.aporteExtra) + "/m" : "já fecha")}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Sobra aos " + String(r.idadeFim)}</div><div className="val" style={{ color: r.capitalFinal > 0 ? "var(--ink)" : "var(--neg)" }}>{fmt(r.capitalFinal)}</div></div>
        </div>
        <div className="prumo-mini-stat-row cols-2" style={{ marginTop: -8, marginBottom: 14 }}>
          <div className="prumo-mini-stat"><div className="lbl">{"Atinge a meta aos"}</div><div className="val" style={{ color: r.idadeMeta !== null ? "var(--pos)" : "var(--accent-2)" }}>{r.idadeMeta !== null ? idadeTxt(r.idadeMeta) : "não atinge"}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Retorno necessário"}</div><div className="val">{r.retornoNec === null ? "—" : (r.retornoNec * 100).toFixed(1).replace(".", ",") + "% a.a."}</div></div>
        </div>

        {/* GRÁFICO */}
        <div style={{ width: "100%", overflowX: "auto" }}>
          <svg viewBox={"0 0 " + String(W) + " " + String(H)} style={{ width: "100%", minWidth: 520, height: "auto", display: "block" }}>
            {ticksY.map(function(tv, i) {
              return (
                <g key={i}>
                  <line x1={padL} y1={yOf(tv)} x2={W - padR} y2={yOf(tv)} stroke="var(--line)" strokeWidth="1" />
                  <text x={padL - 8} y={yOf(tv) + 3} textAnchor="end" fontSize="10" fill="var(--ink-3)" fontFamily="var(--f-mono)">{fKmi(tv)}</text>
                </g>
              );
            })}
            {vMin < 0 && <line x1={padL} y1={yOf(0)} x2={W - padR} y2={yOf(0)} stroke="var(--ink-3)" strokeWidth="1" />}
            {ticksX.map(function(tv, i) {
              return <text key={i} x={xOf(tv)} y={H - 16} textAnchor="middle" fontSize="10" fill="var(--ink-3)" fontFamily="var(--f-mono)">{String(tv)}</text>;
            })}
            <text x={(padL + W - padR) / 2} y={H - 3} textAnchor="middle" fontSize="9" fill="var(--ink-3)">{"Idade"}</text>
            {areaPath && <path d={areaPath} fill="var(--brand)" opacity="0.14" />}
            {idealAte.length > 0 && <path d={lineOf(idealAte)} fill="none" stroke="var(--ink-3)" strokeWidth="1.6" strokeDasharray="6 4" />}
            {r.serie.length > 0 && <path d={lineOf(r.serie)} fill="none" stroke="var(--brand)" strokeWidth="2.4" />}
            <line x1={xOf(r.idadeApos)} y1={padT} x2={xOf(r.idadeApos)} y2={H - padB} stroke="var(--accent-2)" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x={xOf(r.idadeApos)} y={padT + 10} textAnchor="middle" fontSize="9" fill="var(--accent-2)" fontWeight="700">{"Aposentadoria · " + String(r.idadeApos)}</text>
            {r.eventos.map(function(ev, i) {
              var s = r.serie.find(function(x) { return x.idade >= ev.idade; }) || r.serie[r.serie.length - 1];
              if (!s) return null;
              var cx = xOf(ev.idade); var cy = yOf(s.saldo);
              var cor = ev.tipo === "entrada" ? "var(--pos)" : "var(--neg)";
              return (
                <g key={ev.id || i}>
                  <line x1={cx} y1={padT} x2={cx} y2={H - padB} stroke={cor} strokeWidth="1" strokeDasharray="2 3" opacity="0.5" />
                  <polygon points={String(cx) + "," + String(cy - 7) + " " + String(cx + 7) + "," + String(cy) + " " + String(cx) + "," + String(cy + 7) + " " + String(cx - 7) + "," + String(cy)}
                    fill={cor} stroke="var(--surface)" strokeWidth="1.5" />
                  <text x={cx} y={H - padB + 13} textAnchor="middle" fontSize="8" fill={cor} fontWeight="700">{String(Math.floor(ev.idade)) + "a"}</text>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><span style={{ width: 14, height: 3, background: "var(--brand)", borderRadius: 2 }} />{"Seu patrimônio projetado"}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><span style={{ width: 14, height: 0, borderTop: "2px dashed var(--ink-3)" }} />{"Trajetória que fecha a meta"}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--ink-2)" }}><span style={{ width: 9, height: 9, background: "var(--neg)", transform: "rotate(45deg)" }} />{"Eventos planejados"}</span>
        </div>

        {/* DIAGNÓSTICO */}
        <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <div className="prumo-lbl" style={{ marginBottom: 6 }}>{"Diagnóstico"}</div>
          <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6 }}>
            {"Mantendo o plano atual, aos " + String(r.idadeApos) + " anos você chega a " + fmt(r.plApos) + " — " +
              (noAlvo ? fmt(r.distancia) + " acima" : fmt(Math.abs(r.distancia)) + " abaixo") + " do capital necessário de " + fmt(r.capitalNec) + "."}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6, marginTop: 4 }}>
            {jaAposentado
              ? "Já na fase de consumo: sem aportes pela frente, o que conta é o patrimônio de hoje" + (noAlvo ? " — e ele cobre a renda desejada." : " — " + fmt(Math.abs(r.distancia)) + " abaixo do necessário. Dá pra ajustar a renda desejada, a estratégia ou o retorno.")
              : r.aporteExtra !== null && r.aporteExtra > 0
              ? "Aportes: faltam " + fmt(r.aporteExtra) + "/mês a mais (total de " + fmt(aporteBase + r.aporteExtra) + "/mês) — ou um retorno real de " + (r.retornoNec * 100).toFixed(1) + "% a.a. em vez de " + String(cvNum(cv.retornoReal)) + "%."
              : "Aportes: o plano atual já cobre a meta" +
                (r.aporteExtra !== null && aporteBase + r.aporteExtra > 0 ? " — bastaria " + fmt(aporteBase + r.aporteExtra) + "/mês (você aporta " + fmt(-r.aporteExtra) + " a mais)" : "") +
                ". Com esse patrimônio, a renda sustentável é de " + fmt(r.rendaSustentavel) + "/mês."}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6, marginTop: 4 }}>
            {r.idadeZera !== null
              ? "⚠️ Duração: nesse ritmo o dinheiro acaba aos " + String(Math.floor(r.idadeZera)) + " anos, antes dos " + String(r.idadeFim) + " do horizonte."
              : "Duração: o patrimônio dura até os " + String(r.idadeFim) + " anos, com " + fmt(r.capitalFinal) + " no fim."}
          </div>
        </div>
      </div>

      {/* ── FASES DE APORTE ── */}
      <div className="prumo-card l-pos">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Aportes por fase"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Quanto você investe em cada etapa"}</h2>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Ex.: zerar o aporte quando o financiamento começar e voltar a investir dez anos depois. Cada fase vale até a próxima."}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
          <span className="prumo-chip brand" style={{ fontSize: 10, flexShrink: 0 }}>{"hoje"}</span>
          <span style={{ flex: 1, fontSize: 12, color: "var(--ink)", fontWeight: 600 }}>{"Aporte atual"}</span>
          <span className="prumo-num" style={{ fontSize: 13 }}>{fmt(aporteBase) + "/m"}</span>
        </div>
        {(cv.aporteFases || []).slice().sort(function(a, b) { return String(a.ym).localeCompare(String(b.ym)); }).map(function(f) {
          var off = cvOffsetOf(f.ym, hojeY, hojeM);
          var idadeF = off === null ? null : r.idade0 + off / 12;
          return (
            <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="prumo-chip" style={{ fontSize: 10, flexShrink: 0, fontFamily: "var(--f-mono)" }}>{ymLabel(f.ym)}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: "var(--ink-2)" }}>
                {(idadeF !== null ? "aos " + String(Math.floor(idadeF)) + " anos" : "—") + (cvNum(f.valor) === 0 ? " · pausa os aportes" : "")}
              </span>
              <span className="prumo-num" style={{ fontSize: 13, color: cvNum(f.valor) === 0 ? "var(--neg)" : "var(--ink)" }}>{fmt(cvNum(f.valor)) + "/m"}</span>
              <button className="prumo-icon-x" title="Remover fase" style={{ width: 26, height: 26, fontSize: 14 }}
                onClick={function() { save({ aporteFases: (cv.aporteFases || []).filter(function(x) { return x.id !== f.id; }) }); }}>{"×"}</button>
            </div>
          );
        })}
        <div style={{ marginTop: 12 }}>
          <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{"A partir de"}</div>
          <MesAnoPicker value={novaFase.ym} anoBase={hojeY} onChange={function(v) { sNovaFase({ ...novaFase, ym: v }); }} />
          <div className="prumo-cap" style={{ fontSize: 10, margin: "8px 0 3px" }}>{"Aporte por mês (0 = pausa)"}</div>
          <div className="prumo-input-affix">
            <span className="prefix">{"R$"}</span>
            <input className="prumo-input mono right with-prefix" placeholder="0,00" inputMode="decimal" value={novaFase.valor}
              onChange={function(e) { sNovaFase({ ...novaFase, valor: e.target.value }); }} style={{ fontSize: 12 }} />
          </div>
          <button className="prumo-btn brand" style={{ width: "100%", marginTop: 10, padding: "10px 16px", fontSize: 12 }}
            onClick={function() {
              if (!novaFase.ym) return;
              save({ aporteFases: (cv.aporteFases || []).concat([{ id: uid(), ym: novaFase.ym, valor: cvNum(novaFase.valor) }]) });
              sNovaFase({ valor: "", ym: "" });
            }}>{"+ Adicionar fase"}</button>
        </div>
      </div>

      {/* ── EVENTOS ── */}
      <div className="prumo-card l-warn">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Eventos planejados"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Entradas e saídas grandes"}</h2>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Ex.: a entrada do apartamento. O patrimônio cai naquele mês e volta a subir com os aportes seguintes."}</div>
        {r.eventos.length === 0 && <div className="prumo-cap" style={{ padding: "8px 0" }}>{"Nenhum evento cadastrado ainda."}</div>}
        {r.eventos.map(function(ev) {
          return (
            <div key={ev.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ fontSize: 14, flexShrink: 0 }}>{ev.tipo === "entrada" ? "🟢" : "🔻"}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{ev.nome || "Evento"}</span>
                <span className="prumo-cap" style={{ fontSize: 10 }}>{ymLabel(ev.ym) + " · aos " + String(Math.floor(ev.idade)) + " anos"}</span>
              </span>
              <span className="prumo-num" style={{ fontSize: 13, color: ev.tipo === "entrada" ? "var(--pos)" : "var(--neg)" }}>{(ev.tipo === "entrada" ? "+" : "− ") + fmt(ev.valor)}</span>
              <button className="prumo-icon-x" title="Remover evento" style={{ width: 26, height: 26, fontSize: 14 }}
                onClick={function() { save({ eventos: (cv.eventos || []).filter(function(x) { return x.id !== ev.id; }) }); }}>{"×"}</button>
            </div>
          );
        })}
        <div style={{ marginTop: 12 }}>
          <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{"O que é"}</div>
          <input className="prumo-input" placeholder="Ex: entrada do apê" value={novoEv.nome} onChange={function(e) { sNovoEv({ ...novoEv, nome: e.target.value }); }} style={{ fontSize: 12 }} />
          <div className="prumo-cap" style={{ fontSize: 10, margin: "8px 0 3px" }}>{"Quando"}</div>
          <MesAnoPicker value={novoEv.ym} anoBase={hojeY} onChange={function(v) { sNovoEv({ ...novoEv, ym: v }); }} />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <div style={{ flex: 1 }}>
              <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{"Tipo"}</div>
              <select className="prumo-input" value={novoEv.tipo} onChange={function(e) { sNovoEv({ ...novoEv, tipo: e.target.value }); }} style={{ fontSize: 12 }}>
                <option value="saida">{"Saída (−)"}</option>
                <option value="entrada">{"Entrada (+)"}</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{"Valor"}</div>
              <div className="prumo-input-affix">
                <span className="prefix">{"R$"}</span>
                <input className="prumo-input mono right with-prefix" placeholder="0,00" inputMode="decimal" value={novoEv.valor}
                  onChange={function(e) { sNovoEv({ ...novoEv, valor: e.target.value }); }} style={{ fontSize: 12 }} />
              </div>
            </div>
          </div>
          <button className="prumo-btn brand" style={{ width: "100%", marginTop: 10, padding: "10px 16px", fontSize: 12 }}
            onClick={function() {
              if (!novoEv.ym || cvNum(novoEv.valor) <= 0) return;
              save({ eventos: (cv.eventos || []).concat([{ id: uid(), nome: cln(novoEv.nome, 80) || "Evento", ym: novoEv.ym, tipo: novoEv.tipo, valor: cvNum(novoEv.valor) }]) });
              sNovoEv({ nome: "", valor: "", ym: "", tipo: "saida" });
            }}>{"+ Adicionar evento"}</button>
        </div>
      </div>
    </>
  );
}

/* ══ VIDA PRUMO (Patrimônio Líquido) ══ */
function VidaPrumo(props) {
  var [evolMode, sEvolMode] = useState("monthly");
  var cfg = props.cfg;
  var saveCfg = props.saveCfg;
  var nwHistory = props.nwHistory;

  var pat = cfg.patrimonio || {
    reserva: 0,
    invFixed: 0,
    invVariable: 0,
    invOther: 0,
    imoveis: 0,
    veiculos: 0,
    outrosAtivos: 0,
    financiamentos: 0,
    emprestimos: 0,
    cartao: 0,
    outrosPassivos: 0,
  };

  var totAtivosFin = (pat.reserva || 0) + (pat.invFixed || 0) + (pat.invVariable || 0) + (pat.invOther || 0);
  var totAtivosImob = (pat.imoveis || 0) + (pat.veiculos || 0) + (pat.outrosAtivos || 0);
  var totAtivos = totAtivosFin + totAtivosImob;
  var totPassivos = (pat.financiamentos || 0) + (pat.emprestimos || 0) + (pat.cartao || 0) + (pat.outrosPassivos || 0);
  var pl = totAtivos - totPassivos;
  var alavancagem = totAtivos > 0 ? totPassivos / totAtivos : 0;

  var update = function(field, raw) {
    var clean = String(raw).replace(/\./g, "").replace(",", ".");
    var v = parseFloat(clean);
    var newPat = { ...pat };
    newPat[field] = isNaN(v) ? 0 : v;
    var newTotAtivos = (newPat.reserva || 0) + (newPat.invFixed || 0) + (newPat.invVariable || 0) + (newPat.invOther || 0) + (newPat.imoveis || 0) + (newPat.veiculos || 0) + (newPat.outrosAtivos || 0);
    var newTotPassivos = (newPat.financiamentos || 0) + (newPat.emprestimos || 0) + (newPat.cartao || 0) + (newPat.outrosPassivos || 0);
    var newPL = newTotAtivos - newTotPassivos;
    var nw = cfg.netWorth || { balance: 0, history: [] };
    // Atualiza histórico: 1 ponto por dia (substitui o do dia se já existe)
    var today = new Date().toISOString().slice(0, 10);
    var hist = (nw.history || []).filter(function(h) { return String(h.date).slice(0, 10) !== today; });
    hist.push({ date: new Date().toISOString(), balance: newPL });
    hist = hist.slice(-365);
    saveCfg({ ...cfg, patrimonio: newPat, netWorth: { ...nw, balance: newPL, history: hist } });
  };

  // Composição: % de cada bucket no total de ativos
  var pctReserva = totAtivos > 0 ? (pat.reserva || 0) / totAtivos * 100 : 0;
  var pctInvFix = totAtivos > 0 ? (pat.invFixed || 0) / totAtivos * 100 : 0;
  var pctInvVar = totAtivos > 0 ? (pat.invVariable || 0) / totAtivos * 100 : 0;
  var pctInvOth = totAtivos > 0 ? (pat.invOther || 0) / totAtivos * 100 : 0;
  var pctImoveis = totAtivos > 0 ? (pat.imoveis || 0) / totAtivos * 100 : 0;
  var pctVeic = totAtivos > 0 ? (pat.veiculos || 0) / totAtivos * 100 : 0;
  var pctOutrosA = totAtivos > 0 ? (pat.outrosAtivos || 0) / totAtivos * 100 : 0;

  // Histórico agregado (último ponto de cada mês ou ano)
  var aggregated = (function() {
    if (!nwHistory || nwHistory.length === 0) return [];
    var byKey = {};
    nwHistory.forEach(function(h) {
      var d = new Date(h.date);
      if (isNaN(d.getTime())) return;
      var key = evolMode === "annual"
        ? String(d.getFullYear())
        : String(d.getFullYear()) + "-" + String(d.getMonth() + 1).padStart(2, "0");
      byKey[key] = { key: key, date: h.date, balance: h.balance };
    });
    return Object.values(byKey).sort(function(a, b) { return a.key.localeCompare(b.key); });
  })();
  var aggMax = aggregated.length > 0 ? Math.max.apply(null, aggregated.map(function(h) { return h.balance; }).concat([1])) : 1;
  var aggMin = aggregated.length > 0 ? Math.min.apply(null, aggregated.map(function(h) { return h.balance; })) : 0;
  var aggRange = aggMax - aggMin || 1;

  var inputRow = function(field, label, color) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 6, height: 6, borderRadius: 2, background: color || "var(--ink-3)" }} />
          <span style={{ fontSize: 13, color: "var(--ink-2)", fontWeight: 500 }}>{label}</span>
        </div>
        <div className="prumo-input-affix" style={{ width: 150 }}>
          <span className="prefix">{"R$"}</span>
          <input
            className="prumo-input mono right with-prefix"
            placeholder="0"
            inputMode="decimal"
            defaultValue={(pat[field] || 0) > 0 ? String(pat[field] || 0).replace(".", ",") : ""}
            onBlur={function(e) { update(field, e.target.value); }}
            onKeyDown={function(e) { if (e.key === "Enter") e.target.blur(); }}
            style={{ fontSize: 12, padding: "8px 11px 8px 30px" }}
          />
        </div>
      </div>
    );
  };

  return (
    <>

      {/* HERO PL */}
      <div className="prumo-card l-brand full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Patrimônio líquido"}</div>
            <div className="prumo-big brand" style={{ marginTop: 6, fontSize: 42 }}>{fmt(pl)}</div>
            <div className="prumo-cap" style={{ marginTop: 6 }}>{"Ativos − Passivos · atualizado automaticamente"}</div>
          </div>
        </div>
        <div className="prumo-mini-stat-row" style={{ marginTop: 14 }}>
          <div className="prumo-mini-stat"><div className="lbl">{"Total Ativos"}</div><div className="val pos">{fmt(totAtivos)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Total Passivos"}</div><div className="val neg">{fmt(totPassivos)}</div></div>
          <div className="prumo-mini-stat"><div className="lbl">{"Alavancagem"}</div><div className={"val " + (alavancagem >= 0.5 ? "neg" : alavancagem >= 0.3 ? "warn" : "pos")}>{pct(alavancagem)}</div></div>
        </div>

        {/* Composição em barra empilhada */}
        {totAtivos > 0 && (
          <div style={{ marginTop: 18 }}>
            <div className="prumo-lbl" style={{ marginBottom: 6 }}>{"Composição dos ativos"}</div>
            <div style={{ height: 14, borderRadius: 7, overflow: "hidden", display: "flex", background: "var(--surface-2)" }}>
              {pctReserva > 0 && <div style={{ width: pctReserva + "%", background: "var(--pos)" }} title={"Reserva " + pct(pctReserva / 100)} />}
              {pctInvFix > 0 && <div style={{ width: pctInvFix + "%", background: "var(--brand)" }} title={"Renda Fixa " + pct(pctInvFix / 100)} />}
              {pctInvVar > 0 && <div style={{ width: pctInvVar + "%", background: "var(--brand-2)" }} title={"Renda Variável " + pct(pctInvVar / 100)} />}
              {pctInvOth > 0 && <div style={{ width: pctInvOth + "%", background: "var(--ink-2)" }} title={"Outros invest. " + pct(pctInvOth / 100)} />}
              {pctImoveis > 0 && <div style={{ width: pctImoveis + "%", background: "var(--accent)" }} title={"Imóveis " + pct(pctImoveis / 100)} />}
              {pctVeic > 0 && <div style={{ width: pctVeic + "%", background: "var(--accent-2)" }} title={"Veículos " + pct(pctVeic / 100)} />}
              {pctOutrosA > 0 && <div style={{ width: pctOutrosA + "%", background: "var(--ink-3)" }} title={"Outros ativos " + pct(pctOutrosA / 100)} />}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
              {[
                { l: "Reserva", c: "var(--pos)", v: pctReserva },
                { l: "Renda Fixa", c: "var(--brand)", v: pctInvFix },
                { l: "Renda Var.", c: "var(--brand-2)", v: pctInvVar },
                { l: "Outros inv.", c: "var(--ink-2)", v: pctInvOth },
                { l: "Imóveis", c: "var(--accent)", v: pctImoveis },
                { l: "Veículos", c: "var(--accent-2)", v: pctVeic },
                { l: "Outros at.", c: "var(--ink-3)", v: pctOutrosA },
              ].filter(function(x) { return x.v > 0; }).map(function(x) {
                return (
                  <div key={x.l} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <div style={{ width: 9, height: 9, borderRadius: 2, background: x.c }} />
                    <span style={{ fontSize: 10, color: "var(--ink-2)", fontFamily: "var(--f-mono)" }}>{x.l + " " + x.v.toFixed(1) + "%"}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ATIVOS FINANCEIROS */}
      <div className="prumo-card l-pos">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Ativos financeiros"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Reserva + investimentos"}</h2>
          </div>
          <div className="prumo-num" style={{ color: "var(--pos)", fontSize: 15 }}>{fmt(totAtivosFin)}</div>
        </div>
        {inputRow("reserva", "Reserva de emergência", "var(--pos)")}
        {inputRow("invFixed", "Renda fixa", "var(--brand)")}
        {inputRow("invVariable", "Renda variável", "var(--brand-2)")}
        {inputRow("invOther", "Outros investimentos", "var(--ink-2)")}
      </div>

      {/* ATIVOS IMOBILIZADOS */}
      <div className="prumo-card l-warn">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Ativos imobilizados"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Bens não-líquidos"}</h2>
          </div>
          <div className="prumo-num" style={{ color: "var(--accent-2)", fontSize: 15 }}>{fmt(totAtivosImob)}</div>
        </div>
        {inputRow("imoveis", "Imóveis", "var(--accent)")}
        {inputRow("veiculos", "Veículos", "var(--accent-2)")}
        {inputRow("outrosAtivos", "Outros bens", "var(--ink-3)")}
      </div>

      {/* PASSIVOS */}
      <div className="prumo-card l-neg full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Passivos"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Dívidas e compromissos"}</h2>
          </div>
          <div className="prumo-num" style={{ color: "var(--neg)", fontSize: 15 }}>{fmt(totPassivos)}</div>
        </div>
        {inputRow("financiamentos", "Financiamentos", "var(--neg)")}
        {inputRow("emprestimos", "Empréstimos", "var(--neg)")}
        {inputRow("cartao", "Saldo de cartão", "var(--neg)")}
        {inputRow("outrosPassivos", "Outras dívidas", "var(--ink-3)")}
      </div>

      {/* EVOLUÇÃO DO PL */}
      {aggregated.length > 1 && (
        <div className="prumo-card full">
          <div className="prumo-card-hd">
            <div>
              <div className="prumo-lbl">{"Evolução do PL"}</div>
              <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{evolMode === "annual" ? "Por ano" : "Por mês"}</h2>
            </div>
            <div style={{ display: "flex", gap: 4, background: "var(--surface-2)", padding: 3, borderRadius: 999, border: "1px solid var(--line)" }}>
              <button
                onClick={function() { sEvolMode("monthly"); }}
                style={{ padding: "5px 12px", border: "none", borderRadius: 999, fontSize: 11, fontWeight: 600, cursor: "pointer", background: evolMode === "monthly" ? "var(--ink)" : "transparent", color: evolMode === "monthly" ? "var(--surface)" : "var(--ink-2)", fontFamily: "var(--f-ui)" }}>{"Mensal"}</button>
              <button
                onClick={function() { sEvolMode("annual"); }}
                style={{ padding: "5px 12px", border: "none", borderRadius: 999, fontSize: 11, fontWeight: 600, cursor: "pointer", background: evolMode === "annual" ? "var(--ink)" : "transparent", color: evolMode === "annual" ? "var(--surface)" : "var(--ink-2)", fontFamily: "var(--f-ui)" }}>{"Anual"}</button>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 140, marginTop: 14 }}>
            {aggregated.map(function(h, idx) {
              var barH = ((h.balance - aggMin) / aggRange) * 110 + 14;
              var isLast = idx === aggregated.length - 1;
              var isUp = idx > 0 && h.balance >= aggregated[idx - 1].balance;
              var lbl;
              if (evolMode === "annual") {
                lbl = h.key;
              } else {
                var parts = h.key.split("-");
                lbl = MS[parseInt(parts[1], 10) - 1].slice(0, 3) + "/" + parts[0].slice(2);
              }
              return (
                <div key={h.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0 }}>
                  <div style={{ width: "100%", height: barH, background: isLast ? "var(--brand)" : (isUp ? "color-mix(in oklch, var(--pos) 55%, transparent)" : "color-mix(in oklch, var(--neg) 45%, transparent)"), borderRadius: "3px 3px 0 0", transition: "height 0.4s" }} />
                  <div style={{ fontSize: 9, color: isLast ? "var(--ink)" : "var(--ink-3)", marginTop: 4, fontWeight: isLast ? 700 : 500, fontFamily: "var(--f-mono)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{lbl}</div>
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12, fontSize: 11, flexWrap: "wrap", gap: 8 }}>
            <span className="prumo-cap">{"Mín: " + fmt(aggMin)}</span>
            {aggregated.length >= 2 && (
              <span className={"prumo-chip " + (pl > aggregated[0].balance ? "pos" : "neg")}>
                {(pl > aggregated[0].balance ? "▲ +" : "▼ ") + fmt(Math.abs(pl - aggregated[0].balance)) + " no período"}
              </span>
            )}
            <span className="prumo-cap">{"Máx: " + fmt(aggMax)}</span>
          </div>
        </div>
      )}
    </>
  );
}

/* ══ FIXAS PRUMO ══ */
function FixasPrumo(props) {
  var [editFx, sEditFx] = useState(null); // {id, amount, endDate, scope, cat, ...}
  var cfg = props.cfg;
  var cats = props.cats;
  var fxd = props.fxd;
  var fs = props.fs;
  var md = props.md;
  var saveMd = props.saveMd;
  var saveCfg = props.saveCfg;
  var ff = props.ff;
  var sFf = props.sFf;
  var showFx = props.showFx;
  var sSFx = props.sSFx;
  var err = props.err;
  var sErr = props.sErr;
  var tab = props.tab;
  var addFx = props.addFx;
  var rmFx = props.rmFx;
  var togFP = props.togFP;
  var spt = props.spt;
  var gsp = props.gsp;
  var addPart = props.addPart;
  var pO = props.pO;
  var sPO = props.sPO;
  var pV = props.pV;
  var sPV = props.sPV;
  var fxPd = props.fxPd;
  var fxMy = props.fxMy;
  var mo = props.mo;
  var yr = props.yr;

  var currentYM = tk(yr, mo);

  // Fixas de cartão: lançamentos no crédito da mesma categoria (ou sub dela) preenchem a barra automaticamente
  var fxCreditNames = ((cfg && cfg.payments) || DEFAULT_PAYMENTS).filter(function(p) { return p && p.type === "credito"; }).map(function(p) { return String(p.name).toLowerCase().trim(); });
  var fxIsCredit = function(name) { return fxCreditNames.indexOf(String(name || "").toLowerCase().trim()) >= 0; };
  var autoUsedFor = function(f) {
    // Teto: qualquer lançamento do mês na categoria consome (PIX, débito ou cartão)
    if (f.teto) return fxTetoUsado(f, md && md.tx, cats);
    if ((f.mode || "budget") === "budget" || !f.cat) return 0;
    return ((md && md.tx) || []).reduce(function(a, t) {
      if (t.reimbursed || !fxIsCredit(t.payment)) return a;
      if (t.cat !== f.cat) {
        var cSub = cats.find(function(c6) { return c6.id === t.cat; });
        if (!cSub || cSub.parent !== f.cat) return a;
      }
      return a + myP(t);
    }, 0);
  };

  var applyFxEdit = function() {
    if (!editFx) return;
    var fxdRaw = cfg.fixed || [];
    var fxIdx = fxdRaw.findIndex(function(f) { return f.id === editFx.id; });
    if (fxIdx < 0) { sEditFx(null); return; }
    var orig = fxdRaw[fxIdx];
    var clean = function(s) { return parseFloat(String(s).replace(/\./g, "").replace(",", ".")); };
    var rawAmount = editFx.amount;
    var hasAmountInput = rawAmount !== undefined && rawAmount !== "";
    var newAmount = hasAmountInput ? clean(rawAmount) : NaN;
    var amountChanged = !isNaN(newAmount) && newAmount >= 0 && newAmount !== orig.amount;
    var newEndDate = editFx.endDate;
    var newStartDate = editFx.startDate;
    var updatedFx = { ...orig };

    if (amountChanged) {
      if (editFx.scope === "month") {
        var ov = { ...(orig.overrides || {}) };
        ov[currentYM] = newAmount;
        updatedFx.overrides = ov;
      } else if (editFx.scope === "future") {
        var hist = (orig.amountHistory || []).slice();
        hist = hist.filter(function(h) { return h.from !== currentYM; });
        hist.push({ from: currentYM, amount: newAmount });
        updatedFx.amountHistory = hist;
      } else {
        updatedFx.amount = newAmount;
      }
    }
    if (newStartDate === "") delete updatedFx.startDate;
    else if (newStartDate) updatedFx.startDate = newStartDate;
    if (newEndDate === "") delete updatedFx.endDate;
    else if (newEndDate) updatedFx.endDate = newEndDate;
    // Categoria: vale pra todos os meses (os registros de pago/parcial são pelo id da fixa, não pela categoria)
    if (editFx.cat) updatedFx.cat = editFx.cat; else delete updatedFx.cat;
    if (editFx.teto && editFx.cat) updatedFx.teto = true; else delete updatedFx.teto;
    if (editFx.hs) {
      var spEd = (editFx.sp || []).filter(function(s) { return s.person && String(s.person).trim() && s.pct > 0; }).map(function(s) { return { person: String(s.person).trim().slice(0, 100), pct: Math.min(99, Math.max(1, parseInt(s.pct, 10) || 0)) }; });
      updatedFx.splits = spEd;
      updatedFx.hasSplit = spEd.length > 0;
    } else {
      updatedFx.splits = [];
      updatedFx.hasSplit = false;
    }
    var newFxd = fxdRaw.slice();
    newFxd[fxIdx] = updatedFx;
    saveCfg({ ...cfg, fixed: newFxd });
    sEditFx(null);
  };

  return (
    <div className="prumo-form-grid">
      {/* HEADER + STATS + FORM */}
      <div className="prumo-card l-brand full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Contas fixas · " + MS[mo]}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{fxd.length > 0 ? String(fxPd) + " de " + String(fxd.length) + " pagas" : "Nenhuma conta cadastrada"}</h2>
          </div>
          <button className={"prumo-btn " + (showFx ? "ghost" : "brand")} onClick={function() { sSFx(!showFx); sErr(""); }}>{showFx ? "Cancelar" : "+ Nova fixa"}</button>
        </div>
        {fxd.length > 0 && (
          <div className="prumo-mini-stat-row cols-2" style={{ marginTop: 10 }}>
            <div className="prumo-mini-stat"><div className="lbl">{"Progresso do mês"}</div><div className="val brand">{pct(fxd.length > 0 ? fxPd / fxd.length : 0)}</div></div>
            <div className="prumo-mini-stat"><div className="lbl">{"Total/mês (sua parte)"}</div><div className="val">{fmt(fxMy)}</div></div>
          </div>
        )}
        {fxd.length > 0 && (
          <div className="prumo-meter" style={{ marginTop: 12, height: 8 }}>
            <i style={{ width: pct(fxd.length > 0 ? fxPd / fxd.length : 0), background: "var(--brand)" }} />
          </div>
        )}
        {showFx && (
          <div style={{ background: "var(--surface-2)", borderRadius: 14, padding: 16, marginTop: 14, border: "1px solid var(--line)" }}>
            <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Nova conta fixa"}</div>
            <div className="prumo-form">
              <div className="prumo-grid-2">
                <input className="prumo-input" placeholder="Nome (ex: Aluguel)" value={ff.name} onChange={function(e) { sFf({ ...ff, name: e.target.value }); }} />
                <input className="prumo-input mono right" placeholder="0,00" value={ff.amount} inputMode="decimal" onChange={function(e) { sFf({ ...ff, amount: e.target.value }); }} />
              </div>
              <div className="prumo-grid-2">
                <CatS prumo value={ff.cat} onChange={function(e) { sFf({ ...ff, cat: e.target.value }); }} cats={cats} pcts={cfg.pcts} />
                <select className="prumo-input" value={ff.pay} onChange={function(e) { sFf({ ...ff, pay: e.target.value }); }}>
                  {(cfg.payments || DEFAULT_PAYMENTS).map(function(p) { return <option key={p.id} value={p.name}>{p.name}</option>; })}
                </select>
              </div>
              <div className="prumo-lbl" style={{ marginTop: 4 }}>{"Modo de acompanhamento"}</div>
              <div style={{ display: "flex", gap: 8 }}>
                {[{ m: "budget", l: "Orçamento", d: "Paga em PIX/Boleto, acompanha valor pago" }, { m: "checklist", l: "Checklist", d: "Cartão de crédito, só marca como pago" }].map(function(o) {
                  var active = (ff.mode || "budget") === o.m;
                  return (
                    <div key={o.m} onClick={function() { sFf({ ...ff, mode: o.m }); }}
                      style={{ flex: 1, padding: 12, borderRadius: 10, cursor: "pointer", border: active ? "2px solid var(--brand)" : "1px solid var(--line)", background: active ? "var(--brand-tint)" : "var(--surface)" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: active ? "var(--brand)" : "var(--ink)" }}>{o.l}</div>
                      <div className="prumo-cap" style={{ fontSize: 11, marginTop: 2 }}>{o.d}</div>
                    </div>
                  );
                })}
              </div>
              <label className="prumo-check" style={{ marginTop: 4 }}>
                <input type="checkbox" checked={ff.hs} onChange={function(e) { sFf({ ...ff, hs: e.target.checked }); }} />{"Dividir com outra pessoa"}
              </label>
              {ff.hs && <SE prumo splits={ff.sp} onChange={function(s) { sFf({ ...ff, sp: s }); }} />}
              <label className="prumo-check">
                <input type="checkbox" checked={!!ff.teto} onChange={function(e) { sFf({ ...ff, teto: e.target.checked }); }} />{"É um teto de gastos (iFood, mercado…)"}
              </label>
              {ff.teto && <div className="prumo-cap" style={{ fontSize: 11, marginTop: -4 }}>{"Os lançamentos do mês nessa categoria abatem o valor — nas projeções só entra o que ainda falta gastar."}</div>}
              <div className="prumo-lbl" style={{ marginTop: 4 }}>{"Período (opcional)"}</div>
              <div className="prumo-grid-2">
                <div>
                  <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Existe desde"}</div>
                  <input className="prumo-input" type="month" value={ff.startDate} placeholder={currentYM}
                    onChange={function(e) { sFf({ ...ff, startDate: e.target.value }); }} />
                  <div className="prumo-cap" style={{ fontSize: 10, marginTop: 3 }}>{"Vazio = começa em " + MS[mo].slice(0, 3) + "/" + String(yr)}</div>
                </div>
                <div>
                  <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Prazo final"}</div>
                  <input className="prumo-input" type="month" value={ff.endDate}
                    onChange={function(e) { sFf({ ...ff, endDate: e.target.value }); }} />
                  <div className="prumo-cap" style={{ fontSize: 10, marginTop: 3 }}>{"Útil pra financiamentos"}</div>
                </div>
              </div>
              {err && tab === "fixas" && <div className="prumo-form-err">{"⚠️ " + err}</div>}
              <button className="prumo-btn brand" style={{ padding: "12px 18px", fontSize: 13, marginTop: 2 }} onClick={addFx}>{"Salvar fixa"}</button>
            </div>
          </div>
        )}
      </div>

      {/* LISTA DE FIXAS */}
      {fxd.length === 0 ? (
        <div className="prumo-card full" style={{ textAlign: "center", padding: 32 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>{"📋"}</div>
          <div className="prumo-cap">{"Nenhuma conta fixa cadastrada. Use o botão acima para adicionar a primeira."}</div>
        </div>
      ) : (
        <div className="prumo-card full" style={{ padding: 0 }}>
          <div style={{ padding: "16px 18px 8px" }}>
            <div className="prumo-lbl">{"Suas fixas deste mês"}</div>
          </div>
          {fxd.map(function(f) {
            var cat2 = cats.find(function(c) { return c.id === f.cat; });
            var ip = fs[f.id] === "paid";
            var myA = f.hasSplit ? f.amount - spt(f) : f.amount;
            var sp2 = gsp(f);
            var mode = f.mode || "budget";
            var parts = fs[f.id + "_p"] || [];
            var autoUsed = autoUsedFor(f);
            var pSum = parts.reduce(function(a, p) { return a + p.amount; }, 0) + autoUsed;
            var isO = pO === f.id;
            var partPct = f.amount > 0 ? Math.min(pSum / f.amount, 1) : 0;
            var remainAmt = Math.max(0, f.amount - pSum);
            // Resolve original do cfg para mostrar overrides/endDate
            var fxdRaw = cfg.fixed || [];
            var origFx = fxdRaw.find(function(x) { return x.id === f.id; }) || f;
            var hasOverrideThisMonth = origFx.overrides && origFx.overrides[currentYM] !== undefined;
            var hasFutureHistory = (origFx.amountHistory || []).some(function(h) { return String(h.from) <= String(currentYM); });
            var endDateLabel = null;
            if (origFx.endDate) {
              var parts2 = origFx.endDate.split("-");
              if (parts2.length === 2) endDateLabel = MS[parseInt(parts2[1], 10) - 1].slice(0, 3) + "/" + parts2[0];
            }
            return (
              <div key={f.id} style={{ padding: "12px 18px", borderTop: "1px solid var(--line)", opacity: ip ? 0.55 : 1, background: ip ? "var(--surface-2)" : "transparent" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <label className="prumo-check" style={{ paddingTop: 2 }}>
                    <input type="checkbox" checked={ip} onChange={function() { togFP(f.id); }} />
                  </label>
                  <div style={{ fontSize: 20, lineHeight: 1, paddingTop: 2 }}>{cat2 ? cat2.icon : "📄"}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 14, fontWeight: 600, textDecoration: ip ? "line-through" : "none", color: "var(--ink)" }}>{f.name}</span>
                      <span className={"prumo-chip " + (mode === "budget" ? "pos" : "brand")} style={{ fontSize: 10 }}>{mode === "budget" ? "Orçamento" : "Cartão"}</span>
                      {f.teto && <span className="prumo-chip warn" style={{ fontSize: 10 }} title="Os lançamentos da categoria consomem este valor">{"teto"}</span>}
                      {hasOverrideThisMonth && <span className="prumo-chip warn" style={{ fontSize: 10 }}>{"ajuste do mês"}</span>}
                      {endDateLabel && <span className="prumo-chip" style={{ fontSize: 10 }}>{"até " + endDateLabel}</span>}
                      {sp2.map(function(s, j) {
                        return <span key={j} className="prumo-chip warn" style={{ fontSize: 10 }}>{"÷ " + s.person + " " + String(s.pct) + "%"}</span>;
                      })}
                    </div>
                    {!ip && (
                      <div style={{ marginTop: 8 }}>
                        <div className="prumo-meter" style={{ height: 6 }}>
                          <i style={{ width: pct(partPct), background: partPct >= 1 ? "var(--pos)" : "var(--brand)" }} />
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, flexWrap: "wrap", gap: 4 }}>
                          <span className="prumo-num" style={{ fontSize: 11, color: "var(--ink-3)", whiteSpace: "nowrap" }}>{fmt(pSum) + (f.teto ? " gasto" : mode === "budget" ? " pago" : " usado")}</span>
                          {remainAmt > 0 ? (
                            <span className="prumo-num" style={{ fontSize: 11, color: "var(--accent-2)", whiteSpace: "nowrap" }}>{(f.teto ? "ainda pode " : "falta ") + fmt(remainAmt)}</span>
                          ) : (
                            <span className="prumo-num" style={{ fontSize: 11, color: f.teto && pSum > f.amount ? "var(--neg)" : "var(--pos)", whiteSpace: "nowrap" }}>{f.teto ? (pSum > f.amount ? "estourou " + fmt(pSum - f.amount) : "✓ Teto usado") : mode === "budget" ? "✓ Quitada" : "✓ Orçamento usado"}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div className="prumo-num" style={{ fontSize: 14, color: "var(--ink)" }}>{fmt(f.amount)}</div>
                    {f.hasSplit && <div className="prumo-cap" style={{ fontSize: 10, color: "var(--brand)" }}>{"Você: " + fmt(myA)}</div>}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0, alignItems: "center" }}>
                    {!ip && (
                      <button onClick={function() { sPO(isO ? null : f.id); sPV(""); }}
                        style={{ background: isO ? "var(--brand)" : "var(--surface-2)", border: "1px solid var(--line-2)", borderRadius: 8, color: isO ? "var(--surface)" : "var(--brand)", width: 32, height: 32, cursor: "pointer", fontSize: 16, fontWeight: 600, fontFamily: "var(--f-ui)" }}
                        title={mode === "budget" ? "Registrar pagamento parcial" : "Registrar gasto parcial no cartão"}>{isO ? "×" : "+"}</button>
                    )}
                    <button onClick={function() {
                      var fxdRaw = cfg.fixed || [];
                      var orig = fxdRaw.find(function(x) { return x.id === f.id; }) || f;
                      sEditFx({ id: f.id, amount: String(f.amount).replace(".", ","), startDate: orig.startDate || "", endDate: orig.endDate || "", scope: "month", origName: f.name, cat: orig.cat || "", teto: !!orig.teto, hasCat: !!orig.cat, hs: !!orig.hasSplit, sp: (orig.splits && orig.splits.length > 0) ? orig.splits.map(function(s) { return { person: s.person, pct: s.pct }; }) : [{ person: "", pct: 0 }] });
                    }}
                      style={{ background: "var(--surface-2)", border: "1px solid var(--line-2)", borderRadius: 8, color: "var(--ink-3)", width: 32, height: 32, cursor: "pointer", fontSize: 14, fontFamily: "var(--f-ui)" }}
                      title="Editar valor, categoria e prazo">{"✎"}</button>
                    <button onClick={function() { rmFx(f.id); }} className="prumo-icon-x" title="Remover" style={{ width: 32, height: 32, fontSize: 16 }}>{"×"}</button>
                  </div>
                </div>
                {isO && (
                  <div style={{ display: "flex", gap: 6, marginTop: 10, marginLeft: 56 }}>
                    <div className="prumo-input-affix" style={{ flex: 1 }}>
                      <span className="prefix">{"R$"}</span>
                      <input className="prumo-input mono right with-prefix" placeholder="0,00" value={pV} inputMode="decimal"
                        autoFocus
                        onChange={function(e) { sPV(e.target.value); }}
                        onKeyDown={function(e) { if (e.key === "Enter") addPart(f.id); }} />
                    </div>
                    <button className="prumo-btn brand" onClick={function() { addPart(f.id); }}>{"Registrar"}</button>
                  </div>
                )}
                {(parts.length > 0 || autoUsed > 0) && (
                  <div style={{ marginLeft: 56, marginTop: 8, paddingLeft: 12, borderLeft: "2px solid var(--line-2)" }}>
                    {autoUsed > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 0", fontSize: 11 }}>
                        <span className="prumo-cap" style={{ fontFamily: "var(--f-mono)" }}>{"🔗 Lançamentos no cartão (" + ((cat2 && cat2.name) || "categoria") + ") — " + fmt(autoUsed)}</span>
                      </div>
                    )}
                    {parts.map(function(p, pi3) {
                      return (
                        <div key={pi3} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 0", fontSize: 11 }}>
                          <span className="prumo-cap" style={{ fontFamily: "var(--f-mono)" }}>{sd(p.date) + " — " + fmt(p.amount)}</span>
                          <button onClick={function() { saveMd({ ...md, fs: { ...fs, [f.id + "_p"]: parts.filter(function(_, idx2) { return idx2 !== pi3; }) } }); }}
                            className="prumo-icon-x" style={{ width: 18, height: 18, fontSize: 11 }}>{"×"}</button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {/* MODAL EDIT */}
      {editFx && (
        <>
          <div className="prumo-sheet-overlay" onClick={function() { sEditFx(null); }}></div>
          <div className="prumo-sheet" style={{ maxWidth: 480, margin: "0 auto", left: 16, right: 16 }}>
            <div className="prumo-sheet-handle"></div>
            <div className="prumo-sheet-h">{"Editar fixa"}</div>
            <div className="prumo-sheet-sub">{editFx.origName}</div>
            <div className="prumo-form" style={{ marginTop: 4 }}>
              <div>
                <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Valor"}</div>
                <div className="prumo-input-affix">
                  <span className="prefix">{"R$"}</span>
                  <input className="prumo-input mono right with-prefix"
                    placeholder="0,00"
                    inputMode="decimal"
                    value={editFx.amount}
                    onChange={function(e) { sEditFx({ ...editFx, amount: e.target.value }); }} />
                </div>
              </div>
              <div>
                <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Categoria"}</div>
                <CatS prumo value={editFx.cat || ""} cats={cats} pcts={cfg.pcts}
                  onChange={function(e) { var nc = e.target.value; sEditFx({ ...editFx, cat: nc, hasCat: !!nc, teto: nc ? editFx.teto : false }); }} />
                <div className="prumo-cap" style={{ fontSize: 11, marginTop: 4 }}>{"Vale para todos os meses desta fixa, passados e futuros. Os pagamentos já marcados continuam."}</div>
              </div>
              <div>
                <div className="prumo-lbl" style={{ marginBottom: 6 }}>{"Escopo da mudança de valor"}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {[
                    { v: "month", l: "Só este mês", d: "Aplica só em " + MS[mo] + "/" + String(yr) },
                    { v: "future", l: "A partir deste mês", d: "Vale daqui pra frente, meses anteriores ficam como estão" },
                    { v: "permanent", l: "Para sempre (retroativo)", d: "Substitui o valor base. Útil pra correção de erro de cadastro." },
                  ].map(function(opt) {
                    var active = editFx.scope === opt.v;
                    return (
                      <div key={opt.v} onClick={function() { sEditFx({ ...editFx, scope: opt.v }); }}
                        style={{ padding: 10, borderRadius: 10, cursor: "pointer", border: active ? "2px solid var(--brand)" : "1px solid var(--line)", background: active ? "var(--brand-tint)" : "var(--surface)" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 14, height: 14, borderRadius: "50%", border: "2px solid " + (active ? "var(--brand)" : "var(--line-2)"), background: active ? "var(--brand)" : "transparent", flexShrink: 0 }} />
                          <div style={{ fontSize: 13, fontWeight: 700, color: active ? "var(--brand)" : "var(--ink)" }}>{opt.l}</div>
                        </div>
                        <div className="prumo-cap" style={{ fontSize: 11, marginTop: 4, marginLeft: 22 }}>{opt.d}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Período"}</div>
                <div className="prumo-cap" style={{ marginBottom: 6 }}>{"A fixa só aparece na projeção dentro do período definido"}</div>
                <div className="prumo-grid-2">
                  <div>
                    <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{"Existe desde"}</div>
                    <input className="prumo-input" type="month" value={editFx.startDate}
                      onChange={function(e) { sEditFx({ ...editFx, startDate: e.target.value }); }} />
                    {editFx.startDate && (
                      <button className="prumo-btn ghost" style={{ marginTop: 4, fontSize: 10, padding: "4px 8px" }} onClick={function() { sEditFx({ ...editFx, startDate: "" }); }}>{"Limpar"}</button>
                    )}
                  </div>
                  <div>
                    <div className="prumo-cap" style={{ fontSize: 10, marginBottom: 3 }}>{"Prazo final"}</div>
                    <input className="prumo-input" type="month" value={editFx.endDate}
                      onChange={function(e) { sEditFx({ ...editFx, endDate: e.target.value }); }} />
                    {editFx.endDate && (
                      <button className="prumo-btn ghost" style={{ marginTop: 4, fontSize: 10, padding: "4px 8px" }} onClick={function() { sEditFx({ ...editFx, endDate: "" }); }}>{"Limpar"}</button>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <label className="prumo-check">
                  <input type="checkbox" checked={!!editFx.teto} disabled={!editFx.hasCat} onChange={function(e) { sEditFx({ ...editFx, teto: e.target.checked }); }} />{"É um teto de gastos (iFood, mercado…)"}
                </label>
                <div className="prumo-cap" style={{ fontSize: 11, marginTop: 4 }}>
                  {editFx.hasCat
                    ? "Os lançamentos do mês na categoria desta fixa abatem o valor — nas projeções só entra o que ainda falta gastar, sem contar o iFood duas vezes."
                    : "Precisa de uma categoria na fixa pra saber quais lançamentos abatem."}
                </div>
              </div>
              <div>
                <label className="prumo-check">
                  <input type="checkbox" checked={!!editFx.hs} onChange={function(e) { sEditFx({ ...editFx, hs: e.target.checked, sp: (editFx.sp && editFx.sp.length > 0) ? editFx.sp : [{ person: "", pct: 0 }] }); }} />{"Dividir com outra pessoa"}
                </label>
                {editFx.hs && <SE prumo splits={editFx.sp || [{ person: "", pct: 0 }]} onChange={function(s) { sEditFx({ ...editFx, sp: s }); }} />}
                <div className="prumo-cap" style={{ fontSize: 11, marginTop: 4 }}>{"A divisão vale para todos os meses dessa fixa. Sua parte é o que sobra depois dos %."}</div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                <button className="prumo-btn brand" style={{ flex: 1, padding: "12px 18px" }} onClick={applyFxEdit}>{"Salvar"}</button>
                <button className="prumo-btn ghost" onClick={function() { sEditFx(null); }}>{"Cancelar"}</button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ══ DEVEDORES PRUMO ══ */
function DevedoresPrumo(props) {
  var debtors = props.debtors;
  var df = props.df;
  var sDf = props.sDf;
  var showDebt = props.showDebt;
  var sSDbt = props.sSDbt;
  var addDebt = props.addDebt;
  var togFR = props.togFR;
  var togDR = props.togDR;
  var togRcv = props.togRcv;
  var rmD = props.rmD;
  var mo = props.mo;
  var setSettle = props.setSettle;
  var yr = props.yr;
  var mK = props.mK;

  var devEntries = Object.entries(debtors);
  var totalPending = devEntries.reduce(function(a, e) { return a + e[1].pending; }, 0);
  var totalAll = devEntries.reduce(function(a, e) { return a + e[1].total; }, 0);
  var totalReceived = totalAll - totalPending;

  return (
    <div className="prumo-form-grid">
      {/* HERO + FORM */}
      <div className="prumo-card l-warn full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"A receber · " + MS[mo]}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{devEntries.length > 0 ? fmt(totalPending) + " a receber" : "Nenhuma dívida"}</h2>
          </div>
          <button className={"prumo-btn " + (showDebt ? "ghost" : "accent")} onClick={function() { sSDbt(!showDebt); }}>{showDebt ? "Cancelar" : "+ Devedor manual"}</button>
        </div>
        {devEntries.length > 0 && (
          <div className="prumo-mini-stat-row" style={{ marginTop: 10 }}>
            <div className="prumo-mini-stat"><div className="lbl">{"Pessoas"}</div><div className="val">{String(devEntries.length)}</div></div>
            <div className="prumo-mini-stat"><div className="lbl">{"Pendente"}</div><div className="val warn">{fmt(totalPending)}</div></div>
            <div className="prumo-mini-stat"><div className="lbl">{"Já recebido"}</div><div className="val pos">{fmt(totalReceived)}</div></div>
          </div>
        )}
        {showDebt && (
          <div style={{ background: "var(--surface-2)", borderRadius: 14, padding: 16, marginTop: 14, border: "1px solid var(--line)" }}>
            <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Novo devedor manual"}</div>
            <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Use isso para dívidas que não vêm de splits automáticos de lançamentos"}</div>
            <div className="prumo-form">
              <input className="prumo-input" placeholder="Descrição (ex: Empréstimo para João)" value={df.desc} onChange={function(e) { sDf({ ...df, desc: e.target.value }); }} />
              <div className="prumo-grid-2">
                <input className="prumo-input mono right" placeholder="0,00" value={df.amount} inputMode="decimal" onChange={function(e) { sDf({ ...df, amount: e.target.value }); }} />
                <input className="prumo-input" placeholder="Quem deve?" value={df.person} onChange={function(e) { sDf({ ...df, person: e.target.value }); }} />
              </div>
              <button className="prumo-btn brand" style={{ padding: "12px 18px", fontSize: 13, marginTop: 2 }} onClick={addDebt}>{"Adicionar"}</button>
            </div>
          </div>
        )}
      </div>

      {/* LISTA */}
      {devEntries.length === 0 ? (
        <div className="prumo-card full" style={{ textAlign: "center", padding: 32 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>{"🤝"}</div>
          <div className="prumo-cap">{"Sem dívidas a receber neste mês. Splits de despesas e devedores manuais aparecem aqui."}</div>
        </div>
      ) : devEntries.map(function(e2) {
        var person = e2[0];
        var data = e2[1];
        var initial = String(person || "?").charAt(0).toUpperCase();
        var paidPct = data.total > 0 ? (data.total - data.pending) / data.total : 0;
        var allDone = data.pending === 0 && data.total > 0;
        return (
          <div key={person} className={"prumo-card " + (allDone ? "l-pos" : "l-warn") + " full"}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <div className="prumo-dev-av" style={{ width: 42, height: 42, fontSize: 16 }}>{initial}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: 0, color: "var(--ink)" }}>{person}</h3>
                <div className="prumo-cap" style={{ marginTop: 2 }}>{String(data.items.length) + " lançamento" + (data.items.length === 1 ? "" : "s")}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="prumo-lbl" style={{ fontSize: 9 }}>{allDone ? "Quitado" : "Pendente"}</div>
                <div className="prumo-big" style={{ color: allDone ? "var(--pos)" : "var(--accent-2)", fontSize: 26, marginTop: 2 }}>{fmt(data.pending)}</div>
              </div>
            </div>
            <div className="prumo-meter" style={{ height: 8 }}>
              <i style={{ width: pct(paidPct), background: allDone ? "var(--pos)" : "var(--brand)" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontSize: 11 }}>
              <span className="prumo-cap">{fmt(data.total - data.pending) + " recebido"}</span>
              <span className="prumo-cap">{pct(paidPct) + " do total"}</span>
            </div>
            <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              {data.items.map(function(it, idx) {
                return (
                  <div key={idx} className="prumo-tx" style={{ opacity: it.rcv ? 0.55 : 1, padding: "10px 0", flexWrap: "wrap" }}>
                    <label className="prumo-check">
                      <input type="checkbox" checked={it.rcv || false}
                        onChange={function() {
                          if (it.src === "fx") togFR(it.id);
                          else if (it.src === "manual") togDR(it.id);
                          else togRcv(it.id, it.bucketKey);
                        }} />
                    </label>
                    <div className="prumo-tx-meat">
                      <div className="prumo-tx-desc" style={{ textDecoration: it.rcv ? "line-through" : "none" }}>{it.desc}</div>
                      <div style={{ display: "flex", gap: 4, marginTop: 2, flexWrap: "wrap" }}>
                        {it.src === "fx" && <span className="prumo-chip" style={{ fontSize: 9 }}>{"Conta fixa"}</span>}
                        {it.src === "manual" && <span className="prumo-chip brand" style={{ fontSize: 9 }}>{"Manual"}</span>}
                        {!it.src && <span className="prumo-chip warn" style={{ fontSize: 9 }}>{"Split"}</span>}
                      </div>
                    </div>
                    <div className={"prumo-tx-amt"} style={{ color: it.rcv ? "var(--pos)" : "var(--accent-2)" }}>{fmt(it.debt)}</div>
                    {it.src === "manual" && (
                      <button onClick={function() { rmD(it.id); }} className="prumo-icon-x">{"×"}</button>
                    )}
                    {it.src === "tx" && setSettle && (
                      <div style={{ flexBasis: "100%", display: "flex", alignItems: "center", gap: 6, marginTop: 6, paddingLeft: 30 }}>
                        <span className="prumo-cap" style={{ fontSize: 10 }}>{"Recebo em"}</span>
                        <input type="month" className="prumo-input mono"
                          value={it.settleMonth || mK}
                          style={{ fontSize: 11, padding: "5px 8px", width: "auto", flex: "0 0 auto" }}
                          onChange={function(e) { if (e.target.value) setSettle(it.id, it.bucketKey, e.target.value); }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ══ METAS PRUMO ══ */
function MetasPrumo(props) {
  var goals = props.goals;
  var gf = props.gf;
  var sGf = props.sGf;
  var showGoal = props.showGoal;
  var sSGl = props.sSGl;
  var addGoal = props.addGoal;
  var updGS = props.updGS;
  var updGD = props.updGD;
  var rmG = props.rmG;
  var cats = props.cats;
  var spC = props.spC;
  var catLimits = props.catLimits;
  var editLimId = props.editLimId;
  var sELimId = props.sELimId;
  var editLimV = props.editLimV;
  var sELimV = props.sELimV;
  var setCatLimit = props.setCatLimit;

  var goalsActive = goals.filter(function(g) { return (g.saved || 0) < g.target; });
  var goalsDone = goals.filter(function(g) { return (g.saved || 0) >= g.target; });

  return (
    <div className="prumo-form-grid">
      {/* HERO METAS */}
      <div className="prumo-card l-accent full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Metas"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{goals.length === 0 ? "Sem metas" : String(goalsActive.length) + " em andamento · " + String(goalsDone.length) + " atingidas"}</h2>
          </div>
          <button className={"prumo-btn " + (showGoal ? "ghost" : "accent")} onClick={function() { sSGl(!showGoal); }}>{showGoal ? "Cancelar" : "+ Nova meta"}</button>
        </div>
        {showGoal && (
          <div style={{ background: "var(--surface-2)", borderRadius: 14, padding: 16, marginTop: 14, border: "1px solid var(--line)" }}>
            <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Nova meta"}</div>
            <div className="prumo-form">
              <input className="prumo-input" placeholder="Nome da meta (ex: Viagem Europa 2027)" value={gf.name} onChange={function(e) { sGf({ ...gf, name: e.target.value }); }} />
              <div className="prumo-grid-2">
                <div>
                  <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Valor alvo"}</div>
                  <div className="prumo-input-affix">
                    <span className="prefix">{"R$"}</span>
                    <input className="prumo-input mono right with-prefix" placeholder="0,00" value={gf.target} inputMode="decimal" onChange={function(e) { sGf({ ...gf, target: e.target.value }); }} />
                  </div>
                </div>
                <div>
                  <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Já guardou"}</div>
                  <div className="prumo-input-affix">
                    <span className="prefix">{"R$"}</span>
                    <input className="prumo-input mono right with-prefix" placeholder="0,00" value={gf.saved} inputMode="decimal" onChange={function(e) { sGf({ ...gf, saved: e.target.value }); }} />
                  </div>
                </div>
              </div>
              <div>
                <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Prazo final"}</div>
                <input className="prumo-input" type="date" value={gf.deadline} onChange={function(e) { sGf({ ...gf, deadline: e.target.value }); }} />
              </div>
              <button className="prumo-btn brand" style={{ padding: "12px 18px", fontSize: 13, marginTop: 2 }} onClick={addGoal}>{"Salvar meta"}</button>
            </div>
          </div>
        )}
      </div>

      {/* LISTA DE METAS */}
      {goals.length === 0 ? (
        <div className="prumo-card full" style={{ textAlign: "center", padding: 32 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>{"🎯"}</div>
          <div className="prumo-cap">{"Sem metas ainda. Defina objetivos com prazo para acompanhar o progresso."}</div>
        </div>
      ) : goals.map(function(g) {
        var r = g.target > 0 ? (g.saved || 0) / g.target : 0;
        var remain = g.target - (g.saved || 0);
        var done = remain <= 0;
        var mL = 0;
        if (g.deadline) {
          var dl = new Date(g.deadline); var td2 = new Date();
          mL = Math.max(0, (dl.getFullYear() - td2.getFullYear()) * 12 + (dl.getMonth() - td2.getMonth()));
        }
        var mN = mL > 0 && remain > 0 ? remain / mL : 0;
        return (
          <div key={g.id} className={"prumo-card " + (done ? "l-pos" : "l-accent")}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ fontFamily: "var(--f-display)", fontSize: 16, fontWeight: 600, margin: 0, color: "var(--ink)" }}>{g.name}</h3>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                  <span className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)", textTransform: "uppercase", letterSpacing: ".08em" }}>{"Prazo"}</span>
                  <input type="date" value={g.deadline || ""} onChange={function(e) { updGD(g.id, e.target.value); }}
                    style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 6, padding: "3px 7px", color: "var(--ink-2)", fontSize: 11, outline: "none", fontFamily: "var(--f-mono)" }} />
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="prumo-num" style={{ fontSize: 13, color: "var(--ink-3)" }}>{fmt(g.saved || 0)}</div>
                <div className="prumo-num" style={{ fontSize: 11, color: "var(--ink-4)" }}>{"de " + fmt(g.target)}</div>
                <div style={{ fontFamily: "var(--f-display)", fontSize: 22, fontWeight: 700, color: done ? "var(--pos)" : "var(--accent-2)", marginTop: 4, fontFeatureSettings: "'tnum'", fontVariantNumeric: "tabular-nums" }}>{pct(r)}</div>
              </div>
            </div>
            <div className="prumo-meter" style={{ height: 8 }}>
              <i style={{ width: pct(Math.min(r, 1)), background: done ? "var(--pos)" : "var(--accent)" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11 }}>
              <span className="prumo-cap">{done ? "✓ Meta atingida" : "Falta " + fmt(remain)}</span>
              {!done && mL > 0 && remain > 0 && <span className="prumo-num" style={{ color: "var(--brand)" }}>{fmt(mN) + "/mês · " + String(mL) + "m"}</span>}
              {!done && mL === 0 && remain > 0 && <span className="prumo-chip neg" style={{ fontSize: 10 }}>{"Prazo vencido"}</span>}
            </div>
            {!done && (
              <div style={{ display: "flex", gap: 6, marginTop: 12, alignItems: "center" }}>
                <div className="prumo-input-affix" style={{ flex: 1 }}>
                  <span className="prefix">{"R$"}</span>
                  <input className="prumo-input mono right with-prefix" placeholder="atualizar valor guardado" id={"g-" + g.id} inputMode="decimal" style={{ fontSize: 12 }} />
                </div>
                <button onClick={function() { var el = document.getElementById("g-" + g.id); var v2 = parseFloat(String(el.value || "").replace(/\./g, "").replace(",", ".")); if (!isNaN(v2)) { updGS(g.id, v2); el.value = ""; } }} className="prumo-btn brand">{"Salvar"}</button>
                <button onClick={function() { rmG(g.id); }} className="prumo-icon-x">{"×"}</button>
              </div>
            )}
            {done && (
              <button onClick={function() { rmG(g.id); }} className="prumo-btn ghost" style={{ marginTop: 10, fontSize: 11 }}>{"🗑 Arquivar meta atingida"}</button>
            )}
          </div>
        );
      })}

      {/* LIMITES POR CATEGORIA */}
      <div className="prumo-card l-brand full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Limites por categoria"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Cap mensal por categoria"}</h2>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 12 }}>{"Defina o teto mensal de cada categoria e acompanhe estouros"}</div>
        {GR.map(function(g) {
          var visibleCats = cats.filter(function(c) { return c.group === g.id && ((spC[c.id] || 0) > 0 || catLimits[c.id]); });
          if (visibleCats.length === 0) return null;
          return (
            <div key={g.id} style={{ marginTop: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ width: 6, height: 6, borderRadius: 2, background: g.color }} />
                <span className="prumo-lbl" style={{ marginBottom: 0 }}>{g.label}</span>
              </div>
              {visibleCats.map(function(cat2) {
                var lim = catLimits[cat2.id];
                var spent2 = spC[cat2.id] || 0;
                var isEditLim2 = editLimId === cat2.id;
                var usedPct = lim > 0 ? Math.min(spent2 / lim, 1) : 0;
                var overLimit = lim && spent2 > lim;
                return (
                  <div key={cat2.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 16 }}>{cat2.icon}</span>
                      <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{cat2.name}</span>
                      <span className="prumo-num" style={{ fontSize: 13, color: overLimit ? "var(--neg)" : "var(--ink)" }}>{fmt(spent2)}</span>
                      <button onClick={function() { sELimId(isEditLim2 ? null : cat2.id); sELimV(lim ? String(lim) : ""); }}
                        className={"prumo-chip " + (lim ? "brand" : "")} style={{ cursor: "pointer", fontSize: 10, border: lim ? "1px solid var(--brand-line)" : "1px solid var(--line)" }}>
                        {lim ? "🎯 " + fmt(lim) : "+ definir"}
                      </button>
                    </div>
                    {lim && (
                      <div style={{ marginTop: 8 }}>
                        <div className="prumo-meter">
                          <i style={{ width: pct(usedPct), background: overLimit ? "var(--neg)" : (g.id === "investimentos" ? "var(--pos)" : g.color) }} />
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                          <span className="prumo-cap" style={{ fontSize: 10 }}>{pct(usedPct) + " utilizado"}</span>
                          {overLimit ? (
                            <span className="prumo-chip neg" style={{ fontSize: 10 }}>{"+" + fmt(spent2 - lim) + " estourado"}</span>
                          ) : (
                            <span className="prumo-chip pos" style={{ fontSize: 10 }}>{"sobram " + fmt(lim - spent2)}</span>
                          )}
                        </div>
                      </div>
                    )}
                    {isEditLim2 && (
                      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                        <div className="prumo-input-affix" style={{ flex: 1 }}>
                          <span className="prefix">{"R$"}</span>
                          <input className="prumo-input mono right with-prefix" placeholder="limite mensal" value={editLimV} inputMode="decimal"
                            autoFocus
                            onChange={function(e) { sELimV(e.target.value); }}
                            onKeyDown={function(e) { if (e.key === "Enter") setCatLimit(cat2.id, editLimV); }}
                            style={{ fontSize: 12 }} />
                        </div>
                        <button className="prumo-btn brand" onClick={function() { setCatLimit(cat2.id, editLimV); }}>{"OK"}</button>
                        {lim && <button className="prumo-btn ghost" onClick={function() { setCatLimit(cat2.id, "0"); }}>{"Remover"}</button>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ══ CONFIGURAÇÕES PRUMO ══ */
var EMOJI_PALETTE = ["🏠","🍽️","👶","🚗","🏥","📚","💳","📋","🐾","💼","🍔","🎉","🛍️","✈️","📺","💅","🎁","❤️","📈","🎯","💰","💵","🏢","🛒","🚖","💊","🔧","💡","⚡","📱","🎬","🎵","☕","🍺","🐶","🐱","🏋️","🧘","💄","✂️","💻","🎮","📷","🎨"];

function ConfigPrumo(props) {
  var cfg = props.cfg;
  var saveCfg = props.saveCfg;
  var onResetData = props.onResetData;
  var themePref = props.themePref;
  var sThemePref = props.sThemePref;

  var [openCatId, sOpenCatId] = useState(null);
  var [newCatGroup, sNewCatGroup] = useState(null); // mostra o form de categoria principal pra um grupo
  var [newSubFor, sNewSubFor] = useState(null);     // mostra o form de subcategoria pra uma categoria principal
  var [editCatId, sEditCatId] = useState(null);
  var [editForm, sEditForm] = useState({ name: "", icon: "" });
  var [draftCat, sDraftCat] = useState({ name: "", icon: "🏷️" });
  var [draftSub, sDraftSub] = useState({ name: "", icon: "" });

  var [editPayId, sEditPayId] = useState(null);
  var [editPayForm, sEditPayForm] = useState({ name: "", type: "credito", closing: "" });
  var [showNewPay, sShowNewPay] = useState(false);
  var [draftPay, sDraftPay] = useState({ name: "", type: "credito", closing: "" });

  var allCats = cfg.categories || [];
  var payments = cfg.payments || DEFAULT_PAYMENTS;

  var slugify = function(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || ("c_" + Math.random().toString(36).slice(2, 7));
  };

  var uniqueId = function(base) {
    var id = base;
    var n = 1;
    while (allCats.some(function(c) { return c.id === id; })) {
      n++;
      id = base + "_" + String(n);
    }
    return id;
  };

  /* ═══ CATEGORIAS ═══ */
  var addPrincipal = function(groupId) {
    if (!draftCat.name.trim()) return;
    var id = uniqueId(slugify(draftCat.name));
    var newCat = { id: id, name: draftCat.name.trim(), icon: draftCat.icon || "🏷️", group: groupId };
    saveCfg({ ...cfg, categories: allCats.concat([newCat]) });
    sDraftCat({ name: "", icon: "🏷️" });
    sNewCatGroup(null);
  };

  var addSubcategory = function(parentCat) {
    if (!draftSub.name.trim()) return;
    var id = uniqueId(slugify(parentCat.id + "_" + draftSub.name));
    var newCat = { id: id, name: cln(draftSub.name, 100), icon: cln(draftSub.icon || "", 10), group: parentCat.group, parent: parentCat.id };
    saveCfg({ ...cfg, categories: allCats.concat([newCat]) });
    sDraftSub({ name: "", icon: "" });
    sNewSubFor(null);
  };

  var startEditCat = function(cat) {
    sEditCatId(cat.id);
    sEditForm({ name: cat.name, icon: cat.icon || "" });
  };

  var saveCatEdit = function() {
    if (!editCatId || !editForm.name.trim()) { sEditCatId(null); return; }
    var updated = allCats.map(function(c) {
      if (c.id !== editCatId) return c;
      return { ...c, name: cln(editForm.name, 100), icon: cln(editForm.icon || "", 10) };
    });
    saveCfg({ ...cfg, categories: updated });
    sEditCatId(null);
  };

  var deleteCat = function(catId) {
    var children = allCats.filter(function(c) { return c.parent === catId; });
    var msg = children.length > 0
      ? "Esta categoria tem " + String(children.length) + " subcategoria(s). Remover apaga subcategorias junto. Continuar?"
      : "Remover esta categoria? Lançamentos antigos ficam órfãos.";
    if (!window.confirm(msg)) return;
    var updated = allCats.filter(function(c) { return c.id !== catId && c.parent !== catId; });
    saveCfg({ ...cfg, categories: updated });
  };

  /* ═══ PAGAMENTOS ═══ */
  var addPayment = function() {
    if (!draftPay.name.trim()) return;
    var id = slugify(draftPay.name);
    var newP = { id: id, name: cln(draftPay.name, 100), type: draftPay.type };
    if (draftPay.type === "credito" && draftPay.closing) {
      var c = parseInt(draftPay.closing, 10);
      if (!isNaN(c) && c >= 1 && c <= 31) newP.closing = c;
    }
    saveCfg({ ...cfg, payments: payments.concat([newP]) });
    sDraftPay({ name: "", type: "credito", closing: "" });
    sShowNewPay(false);
  };

  var startEditPay = function(p) {
    sEditPayId(p.id);
    sEditPayForm({ name: p.name, type: p.type || "credito", closing: p.closing ? String(p.closing) : "" });
  };

  var savePayEdit = function() {
    if (!editPayId || !editPayForm.name.trim()) { sEditPayId(null); return; }
    var updated = payments.map(function(p) {
      if (p.id !== editPayId) return p;
      var updatedP = { ...p, name: cln(editPayForm.name, 100), type: editPayForm.type };
      if (editPayForm.type === "credito" && editPayForm.closing) {
        var c = parseInt(editPayForm.closing, 10);
        if (!isNaN(c) && c >= 1 && c <= 31) updatedP.closing = c;
        else delete updatedP.closing;
      } else {
        delete updatedP.closing;
      }
      return updatedP;
    });
    saveCfg({ ...cfg, payments: updated });
    sEditPayId(null);
  };

  var deletePay = function(payId) {
    if (!window.confirm("Remover esta forma de pagamento? Lançamentos antigos mantêm o texto, mas o dropdown não vai mais oferecer essa opção.")) return;
    var updated = payments.filter(function(p) { return p.id !== payId; });
    saveCfg({ ...cfg, payments: updated });
  };

  /* ═══ RENDER ═══ */
  return (
    <div className="prumo-form-grid">

      {/* HEADER */}
      <div className="prumo-card l-brand full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Configurações"}</div>
            <h2 style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 500, margin: "4px 0 0", color: "var(--ink)" }}>{"Categorias, subcategorias e formas de pagamento"}</h2>
          </div>
        </div>
        <div className="prumo-cap">{"Personalize o app de acordo com sua realidade. Mudanças aqui afetam todos os meses."}</div>
      </div>

      {/* APARÊNCIA */}
      <div className="prumo-card full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Aparência"}</div>
            <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Tema do app"}</h3>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 12 }}>{"No automático, o Prumo acompanha o modo claro/escuro do seu aparelho."}</div>
        <div style={{ display: "inline-flex", background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: "var(--r-pill)", padding: 3, gap: 2 }}>
          {[{ v: "auto", l: "◐ Automático" }, { v: "light", l: "☀ Claro" }, { v: "dark", l: "☾ Escuro" }].map(function(op) {
            var on = themePref === op.v;
            return (
              <button key={op.v} onClick={function() { sThemePref(op.v); }}
                style={{ border: "none", borderRadius: "var(--r-pill)", padding: "8px 16px", fontSize: 12, fontWeight: 600, fontFamily: "var(--f-ui)", cursor: "pointer", background: on ? "var(--ink)" : "transparent", color: on ? "var(--surface)" : "var(--ink-2)", transition: "background .15s" }}>
                {op.l}
              </button>
            );
          })}
        </div>
      </div>

      {/* CATEGORIAS */}
      <div className="prumo-card full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Categorias"}</div>
            <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Organizadas por grupo 50/25/25"}</h3>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Cada categoria pertence a um grupo. Subcategorias herdam o grupo da categoria pai."}</div>

        {GR.map(function(g) {
          var principais = allCats.filter(function(c) { return c.group === g.id && !c.parent; });
          var isAddingHere = newCatGroup === g.id;
          return (
            <div key={g.id} style={{ marginTop: 20 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, paddingBottom: 6, borderBottom: "2px solid var(--line-2)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: g.color }} />
                  <span style={{ fontFamily: "var(--f-display)", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{g.label}</span>
                  <span className="prumo-chip" style={{ fontSize: 10 }}>{String(cfg.pcts[g.id] || 0) + "%"}</span>
                </div>
                <button onClick={function() { sNewCatGroup(isAddingHere ? null : g.id); sDraftCat({ name: "", icon: "🏷️" }); }}
                  className={"prumo-btn " + (isAddingHere ? "ghost" : "brand")} style={{ fontSize: 11, padding: "5px 10px" }}>
                  {isAddingHere ? "Cancelar" : "+ Categoria"}
                </button>
              </div>

              {isAddingHere && (
                <div style={{ background: "var(--surface-2)", borderRadius: 12, padding: 14, marginBottom: 12, border: "1px solid var(--line)" }}>
                  <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Nova categoria em " + g.label}</div>
                  <div className="prumo-form">
                    <input className="prumo-input" placeholder="Nome (ex: Trabalho remoto)" value={draftCat.name}
                      onChange={function(e) { sDraftCat({ ...draftCat, name: e.target.value }); }}
                      onKeyDown={function(e) { if (e.key === "Enter") addPrincipal(g.id); }} />
                    <div>
                      <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Ícone"}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {EMOJI_PALETTE.slice(0, 24).map(function(emo) {
                          var sel = draftCat.icon === emo;
                          return (
                            <button key={emo} onClick={function() { sDraftCat({ ...draftCat, icon: emo }); }}
                              style={{ background: sel ? "var(--brand-tint)" : "var(--surface)", border: "1px solid " + (sel ? "var(--brand)" : "var(--line)"), borderRadius: 8, cursor: "pointer", padding: 6, fontSize: 18, width: 36, height: 36, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                              {emo}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <button className="prumo-btn brand" style={{ padding: "10px 16px" }} onClick={function() { addPrincipal(g.id); }}>{"Adicionar"}</button>
                  </div>
                </div>
              )}

              {principais.length === 0 && !isAddingHere && (
                <div className="prumo-cap" style={{ textAlign: "center", padding: 10 }}>{"Nenhuma categoria neste grupo ainda."}</div>
              )}

              {principais.map(function(cat) {
                var isOpen = openCatId === cat.id;
                var isEditing = editCatId === cat.id;
                var subs = allCats.filter(function(c) { return c.parent === cat.id; });
                var isAddingSub = newSubFor === cat.id;
                return (
                  <div key={cat.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                    {isEditing ? (
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <input className="prumo-input" style={{ width: 70, textAlign: "center", fontSize: 18, padding: 8 }}
                          value={editForm.icon}
                          onChange={function(e) { sEditForm({ ...editForm, icon: e.target.value }); }} />
                        <input className="prumo-input" style={{ flex: 1, minWidth: 140 }}
                          value={editForm.name}
                          autoFocus
                          onChange={function(e) { sEditForm({ ...editForm, name: e.target.value }); }}
                          onKeyDown={function(e) { if (e.key === "Enter") saveCatEdit(); }} />
                        <button className="prumo-btn brand" onClick={saveCatEdit}>{"OK"}</button>
                        <button className="prumo-btn ghost" onClick={function() { sEditCatId(null); }}>{"Cancelar"}</button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <button onClick={function() { sOpenCatId(isOpen ? null : cat.id); }}
                          style={{ background: "transparent", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, padding: 4, textAlign: "left", fontFamily: "var(--f-ui)" }}>
                          <span style={{ fontSize: 11, color: "var(--ink-3)", width: 12 }}>{isOpen ? "▾" : "▸"}</span>
                          <span style={{ fontSize: 18 }}>{cat.icon || "🏷️"}</span>
                          <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{cat.name}</span>
                          {subs.length > 0 && <span className="prumo-chip" style={{ fontSize: 10 }}>{String(subs.length) + " sub"}</span>}
                        </button>
                        <button onClick={function() { startEditCat(cat); }} className="prumo-icon-x" style={{ color: "var(--ink-3)", border: "1px solid var(--line)" }} title="Editar">{"✎"}</button>
                        <button onClick={function() { deleteCat(cat.id); }} className="prumo-icon-x" title="Remover">{"×"}</button>
                      </div>
                    )}
                    {isOpen && !isEditing && (
                      <div style={{ marginTop: 8, marginLeft: 22, paddingLeft: 12, borderLeft: "2px solid var(--line-2)" }}>
                        {subs.length === 0 && !isAddingSub && (
                          <div className="prumo-cap" style={{ padding: 4, fontSize: 11 }}>{"Sem subcategorias"}</div>
                        )}
                        {subs.map(function(sub) {
                          var subEditing = editCatId === sub.id;
                          return (
                            <div key={sub.id} style={{ padding: "5px 0", borderBottom: "1px dashed var(--line)" }}>
                              {subEditing ? (
                                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                  <input className="prumo-input" style={{ width: 60, textAlign: "center", fontSize: 14, padding: 6 }}
                                    value={editForm.icon}
                                    onChange={function(e) { sEditForm({ ...editForm, icon: e.target.value }); }} />
                                  <input className="prumo-input" style={{ flex: 1, fontSize: 13, padding: 6 }}
                                    value={editForm.name}
                                    autoFocus
                                    onChange={function(e) { sEditForm({ ...editForm, name: e.target.value }); }}
                                    onKeyDown={function(e) { if (e.key === "Enter") saveCatEdit(); }} />
                                  <button className="prumo-btn brand" style={{ padding: "5px 10px", fontSize: 11 }} onClick={saveCatEdit}>{"OK"}</button>
                                </div>
                              ) : (
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  <span style={{ color: "var(--ink-4)" }}>{"└"}</span>
                                  <span style={{ fontSize: 13 }}>{sub.icon || ""}</span>
                                  <span style={{ flex: 1, fontSize: 12, fontWeight: 500, color: "var(--ink-2)" }}>{sub.name}</span>
                                  <button onClick={function() { startEditCat(sub); }} className="prumo-icon-x" style={{ width: 20, height: 20, fontSize: 11, color: "var(--ink-3)", border: "1px solid var(--line)" }}>{"✎"}</button>
                                  <button onClick={function() { deleteCat(sub.id); }} className="prumo-icon-x" style={{ width: 20, height: 20, fontSize: 11 }}>{"×"}</button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {isAddingSub ? (
                          <div style={{ marginTop: 6, display: "flex", gap: 6, alignItems: "center" }}>
                            <input className="prumo-input" style={{ width: 50, textAlign: "center", fontSize: 13, padding: 6 }}
                              placeholder="🏷️"
                              value={draftSub.icon}
                              onChange={function(e) { sDraftSub({ ...draftSub, icon: e.target.value }); }} />
                            <input className="prumo-input" style={{ flex: 1, fontSize: 12, padding: 6 }}
                              placeholder={"Nova subcategoria de " + cat.name}
                              value={draftSub.name}
                              autoFocus
                              onChange={function(e) { sDraftSub({ ...draftSub, name: e.target.value }); }}
                              onKeyDown={function(e) { if (e.key === "Enter") addSubcategory(cat); }} />
                            <button className="prumo-btn brand" style={{ padding: "5px 10px", fontSize: 11 }} onClick={function() { addSubcategory(cat); }}>{"OK"}</button>
                            <button onClick={function() { sNewSubFor(null); }} className="prumo-icon-x" style={{ width: 22, height: 22 }}>{"×"}</button>
                          </div>
                        ) : (
                          <button onClick={function() { sNewSubFor(cat.id); sDraftSub({ name: "", icon: "" }); }}
                            className="prumo-btn ghost" style={{ marginTop: 6, fontSize: 11, padding: "4px 10px" }}>
                            {"+ Subcategoria"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* FORMAS DE PAGAMENTO */}
      <div className="prumo-card l-accent full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Formas de pagamento"}</div>
            <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"PIX, Boleto, Dinheiro, Cartões"}</h3>
          </div>
          <button onClick={function() { sShowNewPay(!showNewPay); sDraftPay({ name: "", type: "credito", closing: "" }); }}
            className={"prumo-btn " + (showNewPay ? "ghost" : "accent")} style={{ fontSize: 12, padding: "7px 12px" }}>
            {showNewPay ? "Cancelar" : "+ Adicionar"}
          </button>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Cartões de crédito têm fechamento — usado pra projetar parcelas no mês certo."}</div>

        {showNewPay && (
          <div style={{ background: "var(--surface-2)", borderRadius: 12, padding: 14, marginTop: 12, border: "1px solid var(--line)" }}>
            <div className="prumo-lbl" style={{ marginBottom: 8 }}>{"Nova forma de pagamento"}</div>
            <div className="prumo-form">
              <input className="prumo-input" placeholder="Nome (ex: Cartão Itaú Black)"
                value={draftPay.name}
                onChange={function(e) { sDraftPay({ ...draftPay, name: e.target.value }); }} />
              <div>
                <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Tipo"}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {PAYMENT_TYPES.map(function(t) {
                    var sel = draftPay.type === t.id;
                    return (
                      <button key={t.id} onClick={function() { sDraftPay({ ...draftPay, type: t.id }); }}
                        className={"prumo-chip " + (sel ? "brand" : "")} style={{ padding: "6px 12px", fontSize: 12, cursor: "pointer", border: sel ? "1px solid var(--brand)" : "1px solid var(--line)" }}>
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {draftPay.type === "credito" && (
                <div>
                  <div className="prumo-cap" style={{ marginBottom: 4 }}>{"Dia do fechamento (1-31)"}</div>
                  <input className="prumo-input mono right" placeholder="Ex: 2" inputMode="numeric"
                    value={draftPay.closing}
                    onChange={function(e) { sDraftPay({ ...draftPay, closing: e.target.value }); }}
                    style={{ maxWidth: 100 }} />
                </div>
              )}
              <button className="prumo-btn brand" style={{ padding: "10px 16px" }} onClick={addPayment}>{"Adicionar"}</button>
            </div>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          {payments.length === 0 ? (
            <div className="prumo-cap" style={{ textAlign: "center", padding: 16 }}>{"Nenhuma forma de pagamento cadastrada."}</div>
          ) : payments.map(function(p) {
            var typeInfo = PAYMENT_TYPES.find(function(t) { return t.id === p.type; });
            var isEditing = editPayId === p.id;
            return (
              <div key={p.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                {isEditing ? (
                  <div className="prumo-form" style={{ marginTop: 0 }}>
                    <input className="prumo-input" value={editPayForm.name}
                      onChange={function(e) { sEditPayForm({ ...editPayForm, name: e.target.value }); }} />
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {PAYMENT_TYPES.map(function(t) {
                        var sel = editPayForm.type === t.id;
                        return (
                          <button key={t.id} onClick={function() { sEditPayForm({ ...editPayForm, type: t.id }); }}
                            className={"prumo-chip " + (sel ? "brand" : "")} style={{ padding: "5px 10px", fontSize: 11, cursor: "pointer", border: sel ? "1px solid var(--brand)" : "1px solid var(--line)" }}>
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                    {editPayForm.type === "credito" && (
                      <div className="prumo-input-affix" style={{ maxWidth: 200 }}>
                        <input className="prumo-input mono" placeholder="Fechamento (dia)" inputMode="numeric"
                          value={editPayForm.closing}
                          onChange={function(e) { sEditPayForm({ ...editPayForm, closing: e.target.value }); }} />
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="prumo-btn brand" onClick={savePayEdit}>{"Salvar"}</button>
                      <button className="prumo-btn ghost" onClick={function() { sEditPayId(null); }}>{"Cancelar"}</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: "var(--surface-2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {p.type === "pix" ? "⚡" : p.type === "boleto" ? "📄" : p.type === "dinheiro" ? "💵" : p.type === "debito" ? "💳" : "💳"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{p.name}</div>
                      <div style={{ display: "flex", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
                        <span className="prumo-chip" style={{ fontSize: 10 }}>{typeInfo ? typeInfo.label : p.type}</span>
                        {p.type === "credito" && p.closing && (
                          <span className="prumo-chip brand" style={{ fontSize: 10 }}>{"Fecha dia " + String(p.closing)}</span>
                        )}
                      </div>
                    </div>
                    <button onClick={function() { startEditPay(p); }} className="prumo-icon-x" style={{ color: "var(--ink-3)", border: "1px solid var(--line)" }} title="Editar">{"✎"}</button>
                    <button onClick={function() { deletePay(p.id); }} className="prumo-icon-x" title="Remover">{"×"}</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* % POR GRUPO 50/25/25 */}
      <div className="prumo-card full">
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl">{"Metas % do grupo"}</div>
            <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Distribuição alvo da renda"}</h3>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 10 }}>{"Soma deve dar 100%. Você também pode editar direto no Dashboard."}</div>
        {GR.map(function(g) {
          return (
            <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: g.color }} />
              <span style={{ flex: 1, fontSize: 13, color: "var(--ink-2)", fontWeight: 600 }}>{g.label}</span>
              <div className="prumo-input-affix" style={{ width: 100 }}>
                <input
                  className="prumo-input mono right"
                  type="number"
                  min="0"
                  max="100"
                  defaultValue={cfg.pcts[g.id] || 0}
                  onBlur={function(e) {
                    var v = parseInt(e.target.value, 10);
                    if (!isNaN(v) && v >= 0 && v <= 100) {
                      saveCfg({ ...cfg, pcts: { ...cfg.pcts, [g.id]: v } });
                    }
                  }}
                  style={{ fontSize: 13, padding: "8px 28px 8px 10px" }} />
                <span className="suffix">{"%"}</span>
              </div>
            </div>
          );
        })}
        <div style={{ marginTop: 8, textAlign: "right" }}>
          <span className="prumo-cap">{"Total: " + String((cfg.pcts.essenciais || 0) + (cfg.pcts.investimentos || 0) + (cfg.pcts.desejos || 0)) + "%"}</span>
        </div>
      </div>

      <CfgBackups saveCfg={saveCfg} />
      <BackupsMes />
      <ExportarTudo />

      {/* ═══ ZONA DE PERIGO ═══ */}
      <div className="prumo-card full" style={{ border: "1.5px solid var(--neg)", background: "color-mix(in oklch, var(--neg) 6%, var(--surface))" }}>
        <div className="prumo-card-hd">
          <div>
            <div className="prumo-lbl" style={{ color: "var(--neg)" }}>{"⚠ ZONA DE PERIGO"}</div>
            <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Zerar dados operacionais"}</h3>
          </div>
        </div>
        <div className="prumo-cap" style={{ marginBottom: 16 }}>
          {"Remove todos os lançamentos, créditos, projeções e registros de fixas pagas de todos os meses (2023–2027). "}
          <strong>{"Configurações, categorias, fixas recorrentes, formas de pagamento, metas e patrimônio são preservados."}</strong>
        </div>
        <button
          className="prumo-btn"
          style={{ background: "var(--neg)", color: "var(--surface)", border: "none", width: "100%", padding: "12px 0", borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "var(--f-ui)", letterSpacing: "0.01em" }}
          onClick={function() {
            if (!onResetData) return;
            var ok1 = window.confirm("⚠️ Isso vai apagar TODOS os seus lançamentos, projeções e registros de fixas pagas de 2023 a 2027.\n\nConfigurações, categorias e fixas recorrentes são preservadas.\n\nTem certeza que quer continuar?");
            if (!ok1) return;
            var conf = window.prompt('Para confirmar, digite exatamente:  RESETAR');
            if (conf === null) return;
            if (String(conf).trim() !== "RESETAR") {
              alert("Confirmação incorreta. Nenhum dado foi apagado.");
              return;
            }
            onResetData();
          }}
        >
          {"🗑 Zerar todos os dados operacionais"}
        </button>
      </div>

    </div>
  );
}

/* ══ BACKUPS DAS CONFIGURAÇÕES ══ */
// Lista os 7 backups rotativos do Firestore (um por dia da semana) + a cópia local do aparelho,
// e restaura o escolhido por cima do cfg atual (fixas, categorias, pagamentos, patrimônio, ciclo de vida...).
function CfgBackups({ saveCfg }) {
  var [list, sList] = useState(null);
  var [busy, sBusy] = useState(false);
  var carregar = function() {
    sBusy(true);
    var proms = [];
    for (var d = 0; d < 7; d++) proms.push(ld(cfgBkpKey(d), null).catch(function() { return null; }));
    Promise.all(proms).then(function(r) {
      var out = r.filter(function(b) { return b && b.cfg; }).map(function(b) { return { ...b, origem: "Nuvem" }; });
      try {
        var loc = JSON.parse(localStorage.getItem(CFG_BKP_LOCAL + _uid) || "null");
        if (loc && loc.cfg) out.push({ ...loc, origem: "Este aparelho" });
      } catch (e) {}
      out.sort(function(a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
      sList(out); sBusy(false);
    });
  };
  var restaurar = function(b) {
    var nF = (b.cfg.fixed || []).length;
    var quando = new Date(b.savedAt).toLocaleString("pt-BR");
    if (!window.confirm("Restaurar as configurações de " + quando + " (" + String(nF) + " contas fixas)?\n\nIsso substitui fixas, categorias, formas de pagamento, patrimônio e projeções atuais por essa versão. Lançamentos dos meses não mudam.")) return;
    saveCfg(b.cfg);
    alert("✅ Configurações restauradas.");
  };
  return (
    <div className="prumo-card full">
      <div className="prumo-card-hd">
        <div>
          <div className="prumo-lbl">{"SEGURANÇA"}</div>
          <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Backups das configurações"}</h3>
        </div>
      </div>
      <div className="prumo-cap" style={{ marginBottom: 12 }}>
        {"Uma vez por dia, quando você abre o Prumo, uma cópia das suas fixas, categorias, cartões, patrimônio e projeções é guardada (últimos 7 dias). Se algo sumir, restaure daqui."}
      </div>
      {list === null ? (
        <button className="prumo-btn" style={{ width: "100%", padding: "10px 0", borderRadius: 10, fontWeight: 600, cursor: "pointer" }} disabled={busy} onClick={carregar}>
          {busy ? "Buscando..." : "Ver backups"}
        </button>
      ) : list.length === 0 ? (
        <div className="prumo-cap">{"Nenhum backup ainda — o primeiro é criado na próxima vez que o app carregar com fixas cadastradas."}</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {list.map(function(b, i) {
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 10px", border: "1px solid var(--line)", borderRadius: 10 }}>
                <div style={{ fontSize: 13, color: "var(--ink)" }}>
                  <div style={{ fontWeight: 600 }}>{new Date(b.savedAt).toLocaleString("pt-BR")}</div>
                  <div className="prumo-cap">{b.origem + " · " + String((b.cfg.fixed || []).length) + " fixas"}</div>
                </div>
                <button className="prumo-btn" style={{ padding: "6px 14px", borderRadius: 8, fontWeight: 600, cursor: "pointer" }} onClick={function() { restaurar(b); }}>{"Restaurar"}</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ══ BACKUPS DOS LANÇAMENTOS (por mês) ══ */
// Lista os 7 backups diários de um mês e restaura o escolhido por cima do doc do mês. Recarrega o app depois,
// pra nenhuma tela segurar a versão antiga em memória e gravar por cima.
function BackupsMes() {
  var hojeD = new Date();
  var [mes, sMes] = useState(tk(hojeD.getFullYear(), hojeD.getMonth()));
  var [list, sList] = useState(null);
  var [busy, sBusy] = useState(false);
  var mesLabel = function(k) { var p = String(k).split("-"); return MS[parseInt(p[1], 10) - 1] + "/" + p[0]; };
  var carregar = function() {
    if (!mes) return;
    sBusy(true);
    var proms = [];
    for (var d = 0; d < 7; d++) proms.push(ld(bkpKey("fc2-m-" + mes, d), null).catch(function() { return null; }));
    Promise.all(proms).then(function(r) {
      var out = r.filter(function(b) { return b && b.data; });
      out.sort(function(a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
      sList(out); sBusy(false);
    });
  };
  var restaurar = function(b) {
    var nT = (b.data.tx || []).length;
    var quando = new Date(b.savedAt).toLocaleString("pt-BR");
    if (!window.confirm("Restaurar os lançamentos de " + mesLabel(mes) + " como estavam em " + quando + " (" + String(nT) + " lançamentos)?\n\nIsso substitui lançamentos, créditos e fixas pagas desse mês. Os outros meses não mudam.")) return;
    sBusy(true);
    sv("fc2-m-" + mes, b.data).then(function(ok) {
      sBusy(false);
      if (!ok) { alert("❌ Não consegui gravar agora. Confira a internet e tente de novo."); return; }
      alert("✅ " + mesLabel(mes) + " restaurado. O app vai recarregar.");
      window.location.reload();
    });
  };
  return (
    <div className="prumo-card full">
      <div className="prumo-card-hd">
        <div>
          <div className="prumo-lbl">{"SEGURANÇA"}</div>
          <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Backups dos lançamentos"}</h3>
        </div>
      </div>
      <div className="prumo-cap" style={{ marginBottom: 12 }}>
        {"Uma vez por dia, cada mês do ano com lançamentos ganha uma cópia (últimos 7 dias). Escolha o mês para ver as cópias."}
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <input className="prumo-input" type="month" value={mes} style={{ flex: 1 }}
          onChange={function(e) { sMes(e.target.value); sList(null); }} />
        <button className="prumo-btn" style={{ padding: "8px 16px", borderRadius: 10, fontWeight: 600, cursor: "pointer" }} disabled={busy || !mes} onClick={carregar}>
          {busy ? "Buscando..." : "Ver backups"}
        </button>
      </div>
      {list !== null && (list.length === 0 ? (
        <div className="prumo-cap">{"Nenhum backup de " + mesLabel(mes) + " ainda."}</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {list.map(function(b, i) {
            var tot = (b.data.tx || []).reduce(function(a, t) { return a + (t.amount || 0); }, 0);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 10px", border: "1px solid var(--line)", borderRadius: 10 }}>
                <div style={{ fontSize: 13, color: "var(--ink)" }}>
                  <div style={{ fontWeight: 600 }}>{new Date(b.savedAt).toLocaleString("pt-BR")}</div>
                  <div className="prumo-cap">{String((b.data.tx || []).length) + " lançamentos · " + fmt(tot)}</div>
                </div>
                <button className="prumo-btn" style={{ padding: "6px 14px", borderRadius: 8, fontWeight: 600, cursor: "pointer" }} disabled={busy} onClick={function() { restaurar(b); }}>{"Restaurar"}</button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ══ EXPORTAR TUDO ══ */
// Baixa um .json com todos os documentos do usuário (cfg, mapas, rollover e os meses que existem, de 2023 até
// 4 anos à frente — parcelas projetadas vão até 48×; a lista fixa "2023–2027" deixaria 2028 fora do backup).
// Se qualquer leitura falhar, não baixa nada — um arquivo pela metade passaria a falsa ideia de backup completo.
var EXPORT_KEYS_FIXAS = ["fc2-cfg", "fc2-rollover", "fc2-maps", "fc2-splitmaps"];
function anosExportar() {
  var anos = [];
  for (var y = 2023; y <= new Date().getFullYear() + 4; y++) anos.push(y);
  return anos;
}
function ExportarTudo() {
  var [busy, sBusy] = useState(false);
  var exportar = function() {
    sBusy(true);
    var keys = EXPORT_KEYS_FIXAS.slice();
    anosExportar().forEach(function(y) { for (var m = 0; m < 12; m++) keys.push("fc2-m-" + tk(y, m)); });
    Promise.all(keys.map(function(k) { return ld(k, null); })).then(function(vals) {
      var data = {};
      var nMeses = 0; var nTx = 0;
      keys.forEach(function(k, i) {
        if (vals[i] === null) return;
        data[k] = vals[i];
        if (k.indexOf("fc2-m-") === 0) { nMeses++; nTx += (vals[i].tx || []).length; }
      });
      var hoje = ymdLocal(new Date());
      var blob = new Blob([JSON.stringify({ app: "Prumo", exportedAt: new Date().toISOString(), data: data }, null, 1)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = "prumo-backup-" + hoje + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
      sBusy(false);
      alert("✅ Backup baixado: " + String(nMeses) + (nMeses === 1 ? " mês, " : " meses, ") + String(nTx) + (nTx === 1 ? " lançamento" : " lançamentos") + ". Guarde o arquivo no Google Drive.");
    }).catch(function() {
      sBusy(false);
      alert("❌ Não consegui ler todos os seus dados agora, então não baixei nada. Confira a internet e tente de novo.");
    });
  };
  return (
    <div className="prumo-card full">
      <div className="prumo-card-hd">
        <div>
          <div className="prumo-lbl">{"SEGURANÇA"}</div>
          <h3 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Exportar tudo"}</h3>
        </div>
      </div>
      <div className="prumo-cap" style={{ marginBottom: 12 }}>
        {"Baixa um arquivo com todos os seus dados — configurações, fixas, cartões e todos os lançamentos. Uma cópia sua, fora do app. Vale fazer uma vez por mês."}
      </div>
      <button className="prumo-btn brand" style={{ width: "100%", padding: "10px 0", borderRadius: 10, fontWeight: 600, cursor: "pointer" }} disabled={busy} onClick={exportar}>
        {busy ? "Preparando..." : "⬇ Exportar tudo"}
      </button>
    </div>
  );
}

/* ══ MAIN APP ══ */

/* ══ LOGIN SCREEN ══ */
function LoginScreen({ onLogin }) {
  return (
    <div className="prumo-root" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", fontFamily: "var(--f-ui)" }}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
      <div style={{ background: "var(--surface)", borderRadius: 20, padding: 36, border: "1px solid var(--line)", textAlign: "center", maxWidth: 340, width: "90%", boxShadow: "var(--shadow-2)" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, justifyContent: "center", marginBottom: 8 }}>
          <span style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--ink)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ width: 6, height: 6, background: "var(--accent)", borderRadius: "50%", display: "block" }} />
          </span>
          <span style={{ fontFamily: "var(--f-display)", fontSize: 26, fontWeight: 500, letterSpacing: "-0.015em", color: "var(--ink)" }}><span style={{ color: "var(--accent-2)" }}>{"P"}</span>{"rumo"}</span>
        </div>
        <p style={{ color: "var(--ink-3)", fontSize: 13, marginBottom: 28, lineHeight: 1.55, marginTop: 6 }}>{"Seu controle financeiro pessoal"}</p>
        <button onClick={onLogin}
          style={{ background: "var(--ink)", border: "none", borderRadius: 999, padding: "12px 24px", color: "var(--surface)", fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 10, margin: "0 auto", width: "100%", justifyContent: "center", fontFamily: "var(--f-ui)" }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>{"G"}</span>
          {"Entrar com Google"}
        </button>
        <p style={{ color: "var(--ink-4)", fontSize: 11, marginTop: 20, fontFamily: "var(--f-mono)", letterSpacing: "0.08em" }}>{"DADOS NA NUVEM · FIREBASE"}</p>
      </div>
      <style>{PRUMO_TOKENS}</style>
    </div>
  );
}

export default function App() {
  var now = new Date();
  var [user, sUser] = useState(undefined);
  var [yr, sYr] = useState(now.getFullYear());
  var [mo, sMo] = useState(now.getMonth());
  var [tab, sTab] = useState("dash");
  var [cfg, sCfg] = useState(null);
  var [md, sMd] = useState({ tx: [], cr: [], fs: {}, debts: [] });
  var [maps, sMp] = useState({});
  var [splitMaps, sSpMp] = useState({});
  var [yrD, sYrD] = useState(null);
  // Vizinhos do ano aberto, só leitura: { yr, prev: [dez, nov, out do ano anterior], next: [12 meses do ano seguinte] }
  var [extD, sExtD] = useState(null);
  var [pvMd, sPv] = useState(null);
  var [loading, sLd] = useState(true);
  var [eSal, sES] = useState(false);
  var [salI, sSI] = useState("");
  var [csvR, sCR] = useState(null);
  var [csvC, sCC] = useState({});
  var [csvSp, sCSp] = useState({});
  var [ofxBank, sOfxBank] = useState(null); // { name, fid, detected: bool, paymentId, fileName, creditsSkipped, paymentsSkipped }
  var [skipRows, sSkipRows] = useState({}); // { [_idx]: true } — rows marcadas como já lançadas manualmente
  var [dupMap, sDupMap] = useState({}); // { [_idx]: { manualDesc, manualDate, manualAmount } }
  var [showFx, sSFx] = useState(false);
  var [err, sErr] = useState("");
  var [pO, sPO] = useState(null);
  var [pV, sPV] = useState("");
  var [eId, sEId] = useState(null);
  var [eD, sED] = useState([{ person: "", pct: 0 }]);
  var [txSearch, sTxS] = useState("");
  var [cfCl, sCfC] = useState(false);
  var [catF, sCatF] = useState(null);
  var [showDebt, sSDbt] = useState(false);
  var [showGoal, sSGl] = useState(false);
  var [hovM, sHM] = useState(null);
  var [editTxId, sETxId] = useState(null);
  var [editTxF, sETxF] = useState({ desc: "", valor: "", cat: "", note: "" });
  var [nwInput, sNwI] = useState("");
  var [showNw, sShowNw] = useState(false);
  var [editLimId, sELimId] = useState(null);
  var [editLimV, sELimV] = useState("");
  var fr = useRef(null);
  var emFm = { desc: "", valor: "", cat: "", pay: "Cartão Nubank", hs: false, sp: [{ person: "", pct: 0 }], date: "", reimb: false, ic: "", it: "", note: "", settle: "" };
  var [fm, sFm] = useState(emFm);
  var [cf, sCf] = useState({ desc: "", valor: "", type: "Bônus" });
  var [ff, sFf] = useState({ name: "", amount: "", cat: "", pay: "PIX", hs: false, sp: [{ person: "", pct: 0 }], mode: "budget", startDate: "", endDate: "", teto: false });
  var [df, sDf] = useState({ desc: "", amount: "", person: "" });
  var [gf, sGf] = useState({ name: "", target: "", deadline: "", saved: "0" });
  var [simAporte, sSimA] = useState("1000");
  var [simTaxa, sSimT] = useState("1");
  var [simTempo, sSimTp] = useState("60");
  var [showIfEdit, sShowIfEdit] = useState(false);
  var [rollover, setRollover] = useState({});
  var [chatOpen, sChatOpen] = useState(false);
  var [showMore, sShowMore] = useState(false);
  var [chatMsgs, sChatMsgs] = useState([]);
  var [chatInput, sChatIn] = useState("");
  var [chatLd, sChatLd] = useState(false);
  // Assistente (Claude): modo "perguntar" do painel ✦. O histórico da API é só-acréscimo (exigência do
  // pensamento preservado do modelo) — mora num ref; askMsgs é só o que a tela mostra.
  var [chatMode, sChatMode] = useState("lancar");
  var [askMsgs, sAskMsgs] = useState([]);
  var [askLd, sAskLd] = useState(false);
  var [askStatus, sAskStatus] = useState("");
  var askHistRef = useRef([]);
  var [themePref, sThemePref] = useState(getThemePref());

  useEffect(function() {
    try { localStorage.setItem(THEME_KEY, themePref); } catch (e) {}
    applyTheme(themePref);
    if (themePref !== "auto") return;
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChg = function() { applyTheme("auto"); };
    if (mq.addEventListener) mq.addEventListener("change", onChg); else mq.addListener(onChg);
    return function() { if (mq.removeEventListener) mq.removeEventListener("change", onChg); else mq.removeListener(onChg); };
  }, [themePref]);

  function toggleTheme() {
    sThemePref(resolveTheme(themePref) === "dark" ? "light" : "dark");
  }

  var mK = tk(yr, mo);
  var cats = (cfg && cfg.categories) ? cfg.categories : DC;

  // Opções do "Receber em" do split (mês aberto + 6 seguintes) — usado no form de novo gasto
  var settleOpts = [];
  var settleKeyIt = mK;
  for (var soI = 0; soI <= 6; soI++) {
    var soParts = settleKeyIt.split("-");
    settleOpts.push({ key: settleKeyIt, label: MS[parseInt(soParts[1], 10) - 1] + "/" + soParts[0] + (soI === 0 ? " (este mês)" : "") });
    settleKeyIt = nextMonthOfKey(settleKeyIt);
  }

  // true quando estamos voltando de um login por redirect (mobile) — evita o flash da tela de login
  var [authPending, sAuthPending] = useState(function() { try { return sessionStorage.getItem("prumo-redirect") === "1"; } catch (e) { return false; } });
  useEffect(function() {
    // Consome o resultado do login por redirect. O sucesso chega via onAuthStateChanged;
    // aqui limpamos o flag e damos visibilidade a erros (ex.: domínio não autorizado no OAuth).
    getRedirectResult(auth).then(function() {
      try { sessionStorage.removeItem("prumo-redirect"); } catch (e) {}
      sAuthPending(false);
    }).catch(function(e) {
      console.error("[login redirect]", e);
      try { sessionStorage.removeItem("prumo-redirect"); } catch (e2) {}
      sAuthPending(false);
      alert("Falha no login: " + ((e && e.message) || e));
    });
    var unsub = onAuthStateChanged(auth, function(u) {
      _uid = u ? u.uid : null;
      sUser(u || null);
    });
    return unsub;
  }, []);

  // CFG é GLOBAL — carrega 1x quando user.uid muda, NUNCA recarrega por mudança de mês
  var [cfgLoaded, sCfgLoaded] = useState(false);
  // Falha de leitura do servidor: mostra tela de erro com "Tentar de novo" em vez de abrir o app com dados vazios
  var [loadErr, sLoadErr] = useState(false);
  var [loadTry, sLoadTry] = useState(0);
  useEffect(function() {
    if (!user || !user.uid) { sCfgLoaded(false); return; }
    var active = true;
    (async function() {
      sLoadErr(false);
      var fbCfg = { salary: DS, pcts: DP, categories: DC, fixed: [], goals: [], catLimits: {}, netWorth: { balance: 0, history: [] } };
      // Cargas em paralelo (eram 4 idas sequenciais ao Firestore — lento em rede móvel)
      var loaded;
      try {
        loaded = await Promise.all([
          ld("fc2-cfg", fbCfg),
          ld("fc2-rollover", {}),
          ld("fc2-maps", {}),
          ld("fc2-splitmaps", {}),
        ]);
      } catch (e) {
        if (active) sLoadErr(true);
        return;
      }
      var c = loaded[0]; var rv = loaded[1]; var mp = loaded[2]; var smp = loaded[3];
      if (!active) return;
      // Backup do cfg que veio de verdade do servidor (nunca dos defaults, nunca de um cfg sem fixas)
      if (c !== fbCfg && (c.fixed || []).length > 0) {
        var bkp = { savedAt: new Date().toISOString(), cfg: c };
        bkpDiario("fc2-cfg", bkp);
        try { localStorage.setItem(CFG_BKP_LOCAL + user.uid, JSON.stringify(bkp)); } catch (e) {}
      }
      // MIGRAÇÃO: se o cfg existente não tem alguma categoria default nova, adiciona
      var existingCats = c.categories || [];
      var existingIds = existingCats.map(function(x) { return x.id; });
      var needsMigration = false;
      DC.forEach(function(defCat) {
        if (existingIds.indexOf(defCat.id) < 0) {
          existingCats.push(defCat);
          needsMigration = true;
        }
      });
      // Renomeia "Bernardo" → "Filho" automaticamente (preservando o id)
      existingCats = existingCats.map(function(cat) {
        if (cat.id === "bernardo" && cat.name === "Bernardo") {
          needsMigration = true;
          return { ...cat, name: "Filho" };
        }
        return cat;
      });
      // MIGRAÇÃO: payments do PAYS antigo (array de strings) pra cfg.payments (array de objetos)
      if (!c.payments || !Array.isArray(c.payments) || c.payments.length === 0) {
        // Lê PAYS antigos do cfg ou usa defaults
        var oldPays = (c.PAYS && Array.isArray(c.PAYS)) ? c.PAYS : PAYS;
        var migratedPays = oldPays.map(function(name) {
          var slug = String(name).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
          var p = { id: slug || ("pay_" + Math.random().toString(36).slice(2, 7)), name: name, type: inferPaymentType(name) };
          if (p.type === "credito" && p.name.toLowerCase().indexOf("nubank") >= 0) p.closing = 2;
          return p;
        });
        // Garante que defaults essenciais (PIX, Boleto, Dinheiro, Débito) estão presentes
        DEFAULT_PAYMENTS.forEach(function(defP) {
          if (!migratedPays.some(function(p) { return p.id === defP.id || p.name.toLowerCase() === defP.name.toLowerCase(); })) {
            migratedPays.push(defP);
          }
        });
        c = { ...c, payments: migratedPays };
        needsMigration = true;
      }
      if (needsMigration) {
        c = { ...c, categories: existingCats };
        sv("fc2-cfg", c); // persiste a migração no Firebase
      }
      sCfg(c); sMp(mp); sSpMp(smp || {}); sSI(String(c.salary)); setRollover(rv); sCfgLoaded(true);
    })();
    return function() { active = false; };
  }, [user && user.uid, loadTry]);

  // Mês cujo doc foi lido com sucesso — saveMd só grava nele (nunca um mês vazio por falha de leitura)
  var mdKeyRef = useRef(null);

  // Dados MENSAIS — recarrega quando muda mês/ano (mas só depois do cfg ter carregado)
  useEffect(function() {
    if (!user || !user.uid || !cfgLoaded) return;
    var active = true;
    (async function() {
      sLd(true);
      mdKeyRef.current = null;
      var pMo = mo === 0 ? 11 : mo - 1;
      var pYr = mo === 0 ? yr - 1 : yr;
      var loadedM;
      try {
        loadedM = await Promise.all([
          ld("fc2-m-" + tk(yr, mo), { tx: [], cr: [], fs: {}, debts: [] }),
          ld("fc2-m-" + tk(pYr, pMo), { tx: [], cr: [], fs: {} }),
        ]);
      } catch (e) {
        if (active) sLoadErr(true);
        return;
      }
      if (!active) return;
      mdKeyRef.current = tk(yr, mo);
      sMd(loadedM[0]); sPv(loadedM[1]); sLd(false);
    })();
    return function() { active = false; };
  }, [yr, mo, user && user.uid, cfgLoaded, loadTry]);

  useEffect(function() {
    if (!user || !user.uid || !cfgLoaded) return;
    var active = true;
    (async function() {
      // 12 meses em paralelo (era 1 await por mês em fila — principal causa do "Carregando..." longo)
      var proms = [];
      var fbs = [];
      for (var i = 0; i < 12; i++) {
        fbs.push({ tx: [], cr: [], fs: {} });
        proms.push(ld("fc2-m-" + tk(yr, i), fbs[i]));
      }
      var r;
      try { r = await Promise.all(proms); } catch (e) {
        if (active) sLoadErr(true);
        return;
      }
      if (!active) return;
      sYrD(r);
      // Backup diário de cada mês que existe no servidor e tem lançamentos ou créditos
      r.forEach(function(m, i) {
        if (m === fbs[i] || !((m.tx || []).length || (m.cr || []).length)) return;
        bkpDiario("fc2-m-" + tk(yr, i), { savedAt: new Date().toISOString(), data: m });
      });
    })();
    return function() { active = false; };
  }, [yr, mo, user && user.uid, cfgLoaded, loadTry]);

  // Vizinhos do ano aberto: os 3 últimos meses do ano anterior + os 12 do seguinte. Junto com o yrD formam a
  // "janela de meses" que deixa fatura, fluxo de caixa e assistente cruzarem a virada do ano.
  // SÓ LEITURA — nada daqui é gravado de volta. Se a leitura falhar, o app segue só com o ano aberto (como antes).
  useEffect(function() {
    if (!user || !user.uid || !cfgLoaded) return;
    var active = true;
    (async function() {
      var proms = [];
      for (var pv = 1; pv <= 3; pv++) proms.push(ld("fc2-m-" + tk(yr, -pv), null));
      for (var nx = 12; nx < 24; nx++) proms.push(ld("fc2-m-" + tk(yr, nx), null));
      var r;
      try { r = await Promise.all(proms); } catch (e) {
        if (active) sExtD(null);
        return;
      }
      if (!active) return;
      var cheio = function(b) { return b || { tx: [], cr: [], fs: {} }; };
      sExtD({ yr: yr, prev: r.slice(0, 3).map(cheio), next: r.slice(3).map(cheio) });
    })();
    return function() { active = false; };
  }, [yr, mo, user && user.uid, cfgLoaded, loadTry]);

  // Seletor de ano da Análise: o ano anterior só vira opção se tiver lançamento. Olha out–dez dele, que já vêm
  // na janela quando o app abre no ano de hoje (heurística: quem começou a usar em jan–set do ano passado não aparece).
  var [temAnoAnt, sTemAnoAnt] = useState(false);
  useEffect(function() {
    if (!extD || extD.yr !== new Date().getFullYear()) return;
    sTemAnoAnt(extD.prev.some(function(b) { return ((b && b.tx) || []).length > 0; }));
  }, [extD]);

  // Reflete na janela uma gravação feita num mês vizinho do ano aberto (mesma ideia do sYrD dos meses do ano).
  // Só mexe na memória; quem grava no banco é quem chamou.
  var espelhaExt = function(key, fnTx) {
    var kp = String(key).split("-");
    var ki = (parseInt(kp[0], 10) - yr) * 12 + parseInt(kp[1], 10) - 1;
    if (isNaN(ki) || (ki >= 0 && ki <= 11)) return;
    sExtD(function(prev) {
      if (!prev || prev.yr !== yr) return prev;
      var lado = ki >= 12 ? "next" : "prev";
      var pos = ki >= 12 ? ki - 12 : -ki - 1;
      if (pos >= prev[lado].length) return prev;
      var arr = prev[lado].slice();
      arr[pos] = { ...arr[pos], tx: fnTx(arr[pos].tx || []) };
      var nv = { ...prev };
      nv[lado] = arr;
      return nv;
    });
  };

  var saveMd = useCallback(function(d) {
    if (mdKeyRef.current !== mK) {
      console.warn("[saveMd bloqueado] mês " + mK + " não foi lido do servidor; ignorando para evitar perda de dados");
      return;
    }
    sMd(d); sv("fc2-m-" + mK, d);
  }, [mK]);
  // GUARDRAIL: saveCfg só salva se cfg já foi carregado do Firebase — impede sobrescrita com defaults durante load
  var saveCfg = useCallback(function(c) {
    if (!cfgLoaded) {
      console.warn("[saveCfg bloqueado] cfg ainda não carregou; ignorando para evitar perda de dados");
      return;
    }
    sCfg(c); sv("fc2-cfg", c);
  }, [cfgLoaded]);
  var saveMaps = useCallback(function(m) { sMp(m); sv("fc2-maps", m); }, []);
  var saveSplitMaps = useCallback(function(m) { sSpMp(m); sv("fc2-splitmaps", m); }, []);


  // RESET DE DADOS OPERACIONAIS — apaga meses 2023-2027 + rollover, preserva cfg/maps/splitmaps
  var onResetData = useCallback(function() {
    if (!user || !user.uid) return;
    var EMPTY_MONTH = { tx: [], cr: [], fs: {}, debts: [] };
    var years = [2023, 2024, 2025, 2026, 2027];
    var promises = [];
    years.forEach(function(y) {
      for (var m = 0; m < 12; m++) {
        promises.push(sv("fc2-m-" + tk(y, m), EMPTY_MONTH));
      }
    });
    promises.push(sv("fc2-rollover", {}));
    Promise.all(promises).then(function() {
      // Atualiza estados reativos para refletir imediatamente na UI
      sMd(EMPTY_MONTH);
      sPv({ tx: [], cr: [], fs: {} });
      sYrD(null);
      sExtD(null);
      setRollover({});
      alert("✅ Dados operacionais zerados. Configurações, categorias, fixas e patrimônio foram preservados.");
    }).catch(function(e) {
      console.error("[onResetData]", e);
      alert("❌ Erro ao zerar dados. Tente novamente.");
    });
  }, [user && user.uid]);

  var ifTarget = (cfg && cfg.ifTarget) ? cfg.ifTarget : "";
  var sIfTarget = function(v) { saveCfg({ ...cfg, ifTarget: v }); };

  // iOS Safari perde o retorno do signInWithPopup (ITP) — no celular usamos redirect,
  // que é o fluxo que o proxy same-domain do vercel.json (/__/auth/*) existe pra suportar.
  var handleLogin = function() {
    var isMobile = /iPhone|iPad|iPod|Android/i.test((typeof navigator !== "undefined" && navigator.userAgent) || "");
    if (isMobile) {
      try { sessionStorage.setItem("prumo-redirect", "1"); } catch (e) {}
      sAuthPending(true);
      signInWithRedirect(auth, googleProvider);
    } else {
      signInWithPopup(auth, googleProvider);
    }
  };

  if (user === undefined || (user === null && authPending)) {
    return <div style={{ background: BGMAIN, color: TM, height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter',sans-serif" }}>{user === undefined ? "Carregando..." : "Entrando..."}</div>;
  }
  if (user === null) {
    return <LoginScreen onLogin={handleLogin} />;
  }
  if (loadErr) {
    return (
      <div style={{ background: BGMAIN, color: TM, height: "100vh", display: "flex", flexDirection: "column", gap: 14, alignItems: "center", justifyContent: "center", padding: "0 24px", textAlign: "center", fontFamily: "'Inter',sans-serif" }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{"Não consegui carregar seus dados"}</div>
        <div style={{ fontSize: 13, maxWidth: 340 }}>{"A conexão com o servidor falhou. Seus dados estão guardados — nada foi alterado. Confira a internet e tente de novo."}</div>
        <button className="prumo-btn" style={{ padding: "10px 22px", borderRadius: 10, fontWeight: 700, cursor: "pointer" }} onClick={function() { sLoadErr(false); sLoadTry(loadTry + 1); }}>{"Tentar de novo"}</button>
      </div>
    );
  }
  if (loading || !cfg) {
    return <div style={{ background: BGMAIN, color: TM, height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter',sans-serif" }}>{"Carregando..."}</div>;
  }

  var sal = cfg.salary || DS;
  var txs = md.tx || [];
  var crs = md.cr || [];
  var fs = md.fs || {};
  var fxdRaw = cfg.fixed || [];
  var fxd = resolveFixedListForMonth(fxdRaw, tk(yr, mo));
  var goals = cfg.goals || [];
  var catLimits = cfg.catLimits || {};
  var nw = cfg.netWorth || { balance: 0, history: [] };
  var extraCr = crs.reduce(function(a, c) { return a + c.amount; }, 0);
  var totalInc = sal + extraCr;
  var bud = {};
  GR.forEach(function(g) { bud[g.id] = totalInc * ((cfg.pcts[g.id] || 0) / 100); });
  var cur = calcSpent(md, cats, fxd);
  var spent = cur.spent;
  var spC = cur.spentByCat;
  var totDbTx = txs.filter(function(t) { return !t.reimbursed; }).reduce(function(a, t) { return a + myP(t); }, 0);
  var totDbFx = fxd.filter(function(f) { return (f.mode || "budget") === "budget" && fs[f.id] === "paid" && !f.teto; }).reduce(function(a, f) { return a + (f.hasSplit ? f.amount - spt(f) : f.amount); }, 0);
  var totDbP = fxd.filter(function(f) { return (f.mode || "budget") === "budget" && (fs[f.id] !== "paid" || f.teto); })
    .reduce(function(a, f) { return a + (fs[f.id + "_p"] || []).reduce(function(a2, p) { return a2 + p.amount; }, 0); }, 0);
  var totDb = totDbTx + totDbFx + totDbP;

  /* ── Rollover calculation ── */
  // OPÇÃO 2: rollover só vem de fechamento explícito (rollover[prevKey] gravado).
  // Sem cálculo on-the-fly. Sobra do mês anterior some por default — recomeça do zero todo mês.
  var saveRollover = function(rv) { setRollover(rv); sv("fc2-rollover", rv); };
  var prevKey = tk(mo === 0 ? yr - 1 : yr, mo === 0 ? 11 : mo - 1);
  var rvCredit = {};
  GR.forEach(function(g) {
    rvCredit[g.id] = (rollover[prevKey] || {})[g.id] || 0;
  });
  var budWithRollover = {};
  GR.forEach(function(g) { budWithRollover[g.id] = bud[g.id] + (rvCredit[g.id] || 0); });

  var debtors = {};
  function addD(p, it) {
    if (!debtors[p]) debtors[p] = { items: [], total: 0, pending: 0 };
    debtors[p].items.push(it);
    debtors[p].total += it.debt;
    if (!it.rcv) debtors[p].pending += it.debt;
  }
  // A RECEBER (regime de caixa): splits aparecem no mês em que o dinheiro entra (settleMonth), não na competência.
  // Default de settleMonth = mês seguinte ao lançamento. Ausência do campo = comportamento antigo (aparece na competência).
  // Varre o ano inteiro (yrD) filtrando por settleMonth === mês exibido; usa txs live para o mês atual.
  // Fronteira de ano: em janeiro, dez/ano-anterior tem settleMonth=janeiro mas está fora do yrD → puxa via pvMd.
  var settleBuckets = [];
  if (yrD) {
    yrD.forEach(function(mDt, idx) {
      settleBuckets.push({ key: tk(yr, idx), list: (idx === mo ? txs : ((mDt && mDt.tx) || [])) });
    });
    if (mo === 0 && pvMd) settleBuckets.push({ key: tk(yr - 1, 11), list: (pvMd.tx || []) });
  } else {
    settleBuckets.push({ key: mK, list: txs });
  }
  settleBuckets.forEach(function(bk) {
    bk.list.forEach(function(tx) {
      var sps = gsp(tx);
      if (sps.length === 0) return;
      var sm = tx.settleMonth || bk.key; // sem settleMonth → competência (bucket físico)
      if (sm !== mK) return;
      sps.forEach(function(s) {
        addD(s.person || "?", { id: tx.id, desc: tx.desc, amount: tx.amount, debt: tx.amount * (s.pct / 100), rcv: tx.received, src: "tx", bucketKey: bk.key, settleMonth: tx.settleMonth || bk.key });
      });
    });
  });
  fxd.filter(function(f) { return gsp(f).length > 0; }).forEach(function(f) {
    gsp(f).forEach(function(s) { addD(s.person || "?", { id: f.id, desc: f.name, amount: f.amount, debt: f.amount * (s.pct / 100), rcv: !!fs[f.id + "_r"], src: "fx" }); });
  });
  (md.debts || []).forEach(function(d) {
    addD(d.person || "?", { id: d.id, desc: d.desc, amount: d.amount, debt: d.amount, rcv: d.received || false, src: "manual" });
  });
  var dRcv = Object.values(debtors).reduce(function(a, d) { return a + (d.total - d.pending); }, 0);
  var fxPd = fxd.filter(function(f) { return fs[f.id] === "paid"; }).length;
  var fxMy = fxd.reduce(function(a, f) { return a + (f.hasSplit ? f.amount - spt(f) : f.amount); }, 0);
  var invSp = spent.investimentos;
  var savR = totalInc > 0 ? invSp / totalInc : 0;
  var prevSp = pvMd ? calcSpent(pvMd, cats, fxd).spent : null;
  // yrD vem do banco e não acompanha os lançamentos do mês aberto — o "pode gastar" e o fluxo precisam reagir na hora
  var yrDLive = (yrD && !loading) ? yrD.map(function(mDt, i) { return i === mo ? md : mDt; }) : yrD;
  // Janela de meses: o ano aberto + o seguinte (índices 12..23) + fim do anterior (.prev). É o que fatura, fluxo de
  // caixa e assistente usam pra cruzar a virada. As análises "do ano" continuam no yrD/yrDLive de 12 meses.
  var yrX = yrDLive;
  if (yrDLive && extD && extD.yr === yr) {
    yrX = yrDLive.concat(extD.next);
    yrX.prev = extD.prev;
  }

  /* Active installments — projeções a partir do mês visualizado. "Restantes" vem da NUMERAÇÃO
     da parcela (total − menor nº visível + 1), não da contagem de meses no yrD — que só cobre
     o ano atual e truncava compras que cruzam a virada (ex.: 1/10 de julho ia até abril). */
  var activeInst = [];
  if (yrD) {
    var seen = {};
    yrD.forEach(function(mDt, idx) {
      if (idx < mo) return; // ignora meses passados
      (mDt.tx || []).forEach(function(tx) {
        if (tx.src !== "proj") return;
        var inst = pi(tx.desc);
        if (!inst) return;
        var key = nd(tx.desc) + "|" + String(Math.round(tx.amount));
        if (!seen[key]) {
          // mine = só a sua parte (mesma régua do "− Parcelas" do Dashboard: tira divisões e reembolsos)
          var quem = tx.reimbursed ? ["reembolsado"] : gsp(tx).map(function(s) { return s.person; }).filter(Boolean);
          seen[key] = { desc: nd(tx.desc), amount: tx.amount, mine: myP(tx), quem: quem, cat: tx.cat, minC: inst.c, t: inst.t };
        } else {
          if (inst.c < seen[key].minC) seen[key].minC = inst.c;
          if (inst.t > seen[key].t) seen[key].t = inst.t;
        }
      });
    });
    Object.values(seen).forEach(function(it) {
      it.remaining = it.t - it.minC + 1;
      if (it.remaining > 0) activeInst.push(it);
    });
    activeInst.sort(function(a, b) { return b.mine - a.mine || b.amount - a.amount; });
  }
  var totalInstMonthly = activeInst.reduce(function(a, it) { return a + it.mine; }, 0);

  // Remove uma parcela ativa de TODOS os meses do ano (varre yrD por desc normalizada + amount)
  var rmInst = function(it) {
    if (!yrD) return;
    if (!window.confirm("Remover '" + it.desc + "' de todas as projeções deste ano?\n\nIsso apaga " + String(it.remaining) + " parcela(s) restante(s).")) return;
    var targetNd = nd(it.desc);
    var targetAmt = it.amount;
    var newYrD = yrD.map(function(mDt, idx) {
      var origTx = mDt.tx || [];
      var filtered = origTx.filter(function(t) {
        if (t.src !== "proj") return true;
        return !(nd(t.desc) === targetNd && Math.abs(t.amount - targetAmt) < 1);
      });
      if (filtered.length === origTx.length) return mDt;
      var nm = { ...mDt, tx: filtered };
      sv("fc2-m-" + tk(yr, idx), nm);
      return nm;
    });
    sYrD(newYrD);
    if (newYrD[mo]) sMd(newYrD[mo]);
  };

  /* Net worth projection */
  var nwBalance = nw.balance || 0;
  var nwHistory = nw.history || [];
  // Base do Ciclo de Vida: só o que rende (reserva + investimentos), sem imóveis/veículos
  var patCV = (cfg && cfg.patrimonio) || {};
  var plFinanceiro = (patCV.reserva || 0) + (patCV.invFixed || 0) + (patCV.invVariable || 0) + (patCV.invOther || 0);

  /* Annual chart — conta em calcAnoMeses (a mesma do "Ano a ano") */
  var chD = (yrD && cfg) ? calcAnoMeses(yrDLive || yrD, cfg, yr, mo) : [];
  var chMx = 1;
  var chMs = 1;
  if (chD.length) {
    chMx = Math.max.apply(null, chD.map(function(d) { return Math.max(d.td, d.cr); }).concat([1]));
    chMs = Math.max.apply(null, chD.map(function(d) { return Math.abs(d.s); }).concat([1]));
  }
  // Aporte médio dos meses reais com investimento — sugestão de aporte pro Ciclo de Vida
  var apMeses = chD.filter(function(d) { return d.real && d.i > 0; });
  var aporteMedioAno = apMeses.length > 0 ? apMeses.reduce(function(a, d) { return a + d.i; }, 0) / apMeses.length : 0;

  /* ── Navigation ── */
  var goPrev = function() {
    if (mo === 0) { sMo(11); sYr(function(y) { return y - 1; }); }
    else { sMo(function(m) { return m - 1; }); }
  };
  var goNext = function() {
    if (mo === 11) { sMo(0); sYr(function(y) { return y + 1; }); }
    else { sMo(function(m) { return m + 1; }); }
  };
  // Seletor de ano da Análise — muda o mês aberto no app: ano de hoje → mês de hoje; futuro → janeiro; passado → dezembro
  var irParaAno = function(y) {
    var h = new Date(); var ah = h.getFullYear();
    sYr(y); sMo(y === ah ? h.getMonth() : (y > ah ? 0 : 11));
  };

  /* ── Actions ── */
  // Núcleo compartilhado (formulário manual + chat): monta a tx, grava no mês aberto e projeta parcelas futuras.
  var commitTx = function(p) {
    var sp = (p.splits || []).filter(function(s) { return s.person && s.pct > 0; }).map(function(s) { return { person: cln(s.person, 100), pct: cnum(s.pct, 100) }; });
    var newTx = { id: uid(), desc: cln(p.desc, 500), amount: cnum(p.valor), cat: p.cat, payment: cln(p.pay, 100), splits: sp, hasSplit: sp.length > 0, date: p.dateYMD ? p.dateYMD + "T12:00:00.000Z" : new Date().toISOString(), received: false, reimbursed: !!p.reimb, note: cln(p.note || "", 2000), src: "manual" };
    // settleMonth = mês em que a dívida a receber deve aparecer. Manual (form) ou default: mês seguinte. Só relevante para splits.
    if (sp.length > 0) newTx.settleMonth = p.settleMonth || nextMonthOfKey(mK);
    // Parcelado: marca "1/10" na descrição da 1ª parcela (imports já vêm assim) — a fatura detecta parcelas por esse padrão
    var icN = parseInt(p.ic); var itN = parseInt(p.it);
    if (icN >= 1 && itN > 1 && !pi(newTx.desc)) newTx.desc = cln(String(p.desc) + " " + String(icN) + "/" + String(itN), 500);
    saveMd({ ...md, tx: txs.concat([newTx]) });
    var ic = parseInt(p.ic);
    var it = parseInt(p.it);
    if (ic && it && ic < it) {
      // schedule congela fKey/projTx por chamada — var no loop + .then assíncrono faria todas as parcelas caírem no último mês
      var schedule = function(fKey, projTx) {
        ld("fc2-m-" + fKey, { tx: [], cr: [], fs: {} }).then(function(fd) {
          sv("fc2-m-" + fKey, { ...fd, tx: fd.tx.concat([projTx]) });
          // Reflete a projeção no yrD em memória — o card "Compromissos parcelados" atualiza sem trocar de mês.
          // Update funcional: vários schedule resolvem em paralelo, snapshot direto de yrD perderia parcelas.
          var bParts = String(fKey).split("-");
          var bY = parseInt(bParts[0], 10);
          var bIdx = parseInt(bParts[1], 10) - 1;
          if (bY === yr && bIdx >= 0 && bIdx < 12) {
            sYrD(function(prev) {
              if (!prev) return prev;
              var ny = prev.slice();
              var mPrev = ny[bIdx] || { tx: [], cr: [], fs: {} };
              ny[bIdx] = { ...mPrev, tx: (mPrev.tx || []).concat([projTx]) };
              return ny;
            });
          } else {
            espelhaExt(fKey, function(tx) { return tx.concat([projTx]); }); // parcela que cai no ano seguinte
          }
        }).catch(avisaFalhaLeitura);
      };
      for (var ii = ic + 1; ii <= it; ii++) {
        var fmo = (mo + (ii - ic)) % 12;
        var fy = yr + Math.floor((mo + (ii - ic)) / 12);
        var fKey = tk(fy, fmo);
        var projDesc = cln(p.desc, 480) + " " + String(ii) + "/" + String(it);
        var projTx = { ...newTx, id: uid(), desc: projDesc, date: "", src: "proj" };
        if (projTx.hasSplit) projTx.settleMonth = nextMonthOfKey(fKey);
        schedule(fKey, projTx);
      }
    }
    return newTx;
  };

  var addTx = function() {
    var v = cnum(fm.valor);
    if (!fm.desc) { sErr("Descrição"); return; }
    if (v <= 0) { sErr("Valor"); return; }
    if (!fm.cat) { sErr("Categoria"); return; }
    if (fm.hs) {
      var spInvalid = fm.sp.filter(function(s) { return !s.person || !String(s.person).trim() || !s.pct || s.pct <= 0; });
      if (spInvalid.length > 0 || fm.sp.length === 0) { sErr("Preencha nome e % de todas as pessoas no split"); return; }
    }
    sErr("");
    commitTx({ desc: fm.desc, valor: v, cat: fm.cat, pay: fm.pay, splits: fm.hs ? fm.sp : [], dateYMD: fm.date, reimb: fm.reimb, note: fm.note, ic: fm.ic, it: fm.it, settleMonth: fm.settle });
    sFm(emFm);
  };

  var saveTxEdit = function(id) {
    var v = cnum(editTxF.valor);
    if (!editTxF.desc || v <= 0 || !editTxF.cat) return;
    var updated = txs.map(function(t) {
      if (t.id !== id) return t;
      return { ...t, desc: cln(editTxF.desc, 500), amount: v, cat: editTxF.cat, note: cln(editTxF.note || "", 2000) };
    });
    saveMd({ ...md, tx: updated });
    sETxId(null);
  };

  var openTxEdit = function(tx) {
    if (editTxId === tx.id) { sETxId(null); return; }
    sETxId(tx.id);
    sETxF({ desc: tx.desc, valor: String(tx.amount), cat: tx.cat, note: tx.note || "" });
  };

  var addCr = function() {
    var v = parseFloat(cf.valor.replace(",", "."));
    if (!cf.desc || isNaN(v)) return;
    saveMd({ ...md, cr: crs.concat([{ id: uid(), desc: cf.desc, amount: v, type: cf.type }]) });
    sCf({ desc: "", valor: "", type: "Bônus" });
  };

  var addFx = function() {
    var a = cnum(ff.amount);
    if (!ff.name) { sErr("Nome"); return; }
    if (a <= 0) { sErr("Valor"); return; }
    if (!ff.cat) { sErr("Categoria"); return; }
    if (ff.hs) {
      var spInvalidFx = ff.sp.filter(function(s) { return !s.person || !String(s.person).trim() || !s.pct || s.pct <= 0; });
      if (spInvalidFx.length > 0 || ff.sp.length === 0) { sErr("Preencha nome e % de todas as pessoas no split"); return; }
    }
    sErr("");
    var sp = ff.hs ? ff.sp.filter(function(s) { return s.person && s.pct > 0; }).map(function(s) { return { person: cln(s.person, 100), pct: cnum(s.pct, 100) }; }) : [];
    var newFx = { id: uid(), name: cln(ff.name, 100), amount: a, cat: ff.cat, payment: cln(ff.pay, 100), splits: sp, hasSplit: sp.length > 0, mode: ff.mode, startDate: ff.startDate || tk(yr, mo) };
    if (ff.endDate) newFx.endDate = ff.endDate;
    if (ff.teto) newFx.teto = true;
    saveCfg({ ...cfg, fixed: fxdRaw.concat([newFx]) });
    sFf({ name: "", amount: "", cat: "", pay: "PIX", hs: false, sp: [{ person: "", pct: 0 }], mode: "budget", startDate: "", endDate: "", teto: false });
    sSFx(false);
  };

  var addPart = function(fid) {
    var v = cnum(pV);
    if (v <= 0) return;
    var parts = (fs[fid + "_p"] || []).concat([{ amount: v, date: new Date().toISOString() }]);
    saveMd({ ...md, fs: { ...fs, [fid + "_p"]: parts } });
    sPV(""); sPO(null);
  };

  var addDebt = function() {
    var v = cnum(df.amount);
    if (!df.desc || v <= 0 || !df.person) return;
    var debts = (md.debts || []).concat([{ id: uid(), desc: cln(df.desc, 500), amount: v, person: cln(df.person, 100), received: false }]);
    saveMd({ ...md, debts: debts });
    sDf({ desc: "", amount: "", person: "" }); sSDbt(false);
  };

  var addGoal = function() {
    var t = cnum(gf.target);
    var s = cnum(gf.saved);
    if (!gf.name || t <= 0) return;
    var newGoal = { id: uid(), name: cln(gf.name, 100), target: t, saved: s, deadline: gf.deadline };
    saveCfg({ ...cfg, goals: goals.concat([newGoal]) });
    sGf({ name: "", target: "", deadline: "", saved: "0" }); sSGl(false);
  };

  var sendChat = function() {
    var msg = chatInput.trim();
    if (!msg || chatLd) return;
    sChatIn("");
    var parsed = parseChatEntry(msg, cats, cfg.payments || DEFAULT_PAYMENTS, maps, { yr: yr, mo: mo, defaultPay: emFm.pay });
    sChatMsgs(function(prev) {
      var next = prev.concat([{ role: "user", text: msg }]);
      if (!parsed) {
        next = next.concat([{ role: "ai", text: "Não achei o valor 🤔 Tenta assim: 'café 18 pix', 'mercado 230 ontem' ou 'recebi 500 de bônus'." }]);
      } else {
        next = next.concat([{ role: "ai", kind: "confirm", entry: parsed, done: "" }]);
      }
      return next;
    });
  };
  // Edita a entrada pendente de um cartão de confirmação (ex.: trocar categoria)
  var updateChatEntry = function(idx, patch) {
    sChatMsgs(function(prev) { return prev.map(function(x, i) { return i === idx ? { ...x, entry: { ...x.entry, ...patch } } : x; }); });
  };
  var cancelChatEntry = function(idx) {
    sChatMsgs(function(prev) { return prev.map(function(x, i) { return i === idx ? { ...x, done: "cancel" } : x; }); });
  };
  var confirmChatEntry = function(idx) {
    var m = chatMsgs[idx];
    if (!m || m.kind !== "confirm" || m.done) return;
    var e2 = m.entry;
    var okText;
    if (e2.kind === "credito") {
      saveMd({ ...md, cr: crs.concat([{ id: uid(), desc: cln(e2.desc, 500), amount: cnum(e2.valor), type: e2.crType || "Outro" }]) });
      okText = "✅ Recebido: " + fmt(cnum(e2.valor)) + " (" + (e2.crType || "Outro") + ")";
    } else {
      if (!e2.cat) return;
      commitTx({ desc: e2.desc, valor: e2.valor, cat: e2.cat, pay: e2.pay, splits: e2.splits, dateYMD: e2.dateYMD, reimb: false, note: "", ic: e2.ic, it: e2.it });
      // Aprende: mesma chave normalizada que o import usa — próxima vez a categoria vem do histórico
      var k3 = nd(String(e2.desc).toLowerCase());
      if (k3) { var nm2 = Object.assign({}, maps); nm2[k3] = e2.cat; saveMaps(nm2); }
      var catObj2 = cats.find(function(c) { return c.id === e2.cat; });
      okText = "✅ Lançado: " + fmt(cnum(e2.valor)) + " em " + (catObj2 ? catObj2.name : "?") + (e2.it && parseInt(e2.ic, 10) < parseInt(e2.it, 10) ? " · parcelas futuras projetadas 📅" : "");
    }
    sChatMsgs(function(prev) {
      return prev.map(function(x, i) { return i === idx ? { ...x, done: "ok" } : x; }).concat([{ role: "ai", text: okText }]);
    });
  };

  /* ── ASSISTENTE (Claude) ── */
  // Premissas do ciclo de vida já resolvidas, igual à tela Vida & Projeção (vazio = aporte médio / PL financeiro)
  var assistCvBase = function() {
    var cv = { ...CV_DEFAULT, ...((cfg && cfg.cicloVida) || {}) };
    var ap = cv.aporteBase === undefined || cv.aporteBase === "" ? aporteMedioAno : cvNum(cv.aporteBase);
    var pl = cv.plInicial === "" || cv.plInicial === undefined ? plFinanceiro : cvNum(cv.plInicial);
    return { ...cv, aporteBase: ap, plInicialResolvido: pl };
  };
  // Retrato dos dados que vai na 1ª pergunta — o resto o modelo busca com as ferramentas
  var buildAssistSnapshot = function() {
    var hojeD = new Date();
    var recvMap = calcRecvByMonth(yrX, cfg, yr);
    var pat = (cfg && cfg.patrimonio) || {};
    var nwH = ((cfg && cfg.netWorth && cfg.netWorth.history) || []).slice(-12);
    var historico = [];
    for (var hi = 0; hi < mo; hi++) {
      var hm = yrDLive[hi] || {};
      if (!(hm.tx || []).length) continue;
      var hc = calcMes(yrDLive, cfg, yr, hi);
      historico.push({ mes: tk(yr, hi), renda: r2(hc.renda), fixas: r2(hc.fixasTot), parcelas: r2(hc.parcelas), variavel: r2(hc.variavel), sobrou: r2(hc.podeGastar) });
    }
    var proximos = [];
    // pi2 é índice da janela de meses: passa de 11 quando os próximos meses caem no ano seguinte
    for (var pi2 = mo + 1; pi2 <= Math.min(yrX.length - 1, mo + 3); pi2++) {
      var pc = calcMes(yrX, cfg, yr, pi2); var px = calcCaixaMes(yrX, cfg, yr, pi2, recvMap);
      var pf = assistFaturaMes(yrX, cfg, yr, pi2);
      proximos.push({ mes: tk(yr, pi2), pode_gastar_antes_do_variavel: r2(pc.podeGastar), saldo_na_conta: r2(px.saldo), fatura_cartao_valor_cheio: pf ? pf.valor_cheio : null });
    }
    return {
      hoje: ymdLocal(hojeD), mes_aberto_no_app: tk(yr, mo), salario_mensal: r2((cfg && cfg.salary) || 0),
      meses_com_dados: { de: tk(yr, -((yrX.prev || []).length)), ate: tk(yr, yrX.length - 1) },
      mes_aberto: assistContaMes(yrX, cfg, yr, mo, recvMap),
      proximos_meses: proximos,
      meses_anteriores_do_ano: historico,
      fixas_cadastradas: resolveFixedListForMonth((cfg && cfg.fixed) || [], tk(yr, mo)).map(function(f) {
        return { nome: f.name, valor_sua_parte: r2(fxMine(f)), categoria: assistCatInfo(cats, f.cat).nome, pagamento: f.payment || "", teto: !!f.teto, ate: f.endDate || null };
      }),
      patrimonio: {
        reserva_emergencia: r2(pat.reserva), renda_fixa: r2(pat.invFixed), renda_variavel: r2(pat.invVariable), outros_investimentos: r2(pat.invOther),
        patrimonio_financeiro: r2(plFinanceiro), imoveis: r2(pat.imoveis), veiculos: r2(pat.veiculos), outros_ativos: r2(pat.outrosAtivos),
        dividas: { financiamentos: r2(pat.financiamentos), emprestimos: r2(pat.emprestimos), cartao: r2(pat.cartao), outras: r2(pat.outrosPassivos) },
        historico_patrimonio: nwH.map(function(h) { return { data: String(h.date).slice(0, 10), valor: r2(h.balance) }; }),
      },
      aporte_medio_no_ano: r2(aporteMedioAno),
      metas: (goals || []).map(function(g) { return { nome: g.name, alvo: r2(g.target), guardado: r2(g.saved), prazo: g.deadline || null }; }),
      alvo_independencia_financeira: ifTarget || null,
      ciclo_de_vida: assistCicloVida(assistCvBase(), null, hojeD.getFullYear(), hojeD.getMonth()),
    };
  };
  var runAssistTool = function(name, inp) {
    if (!yrDLive || !cfg) throw new Error("Os dados do app ainda estão carregando.");
    inp = inp || {};
    var mesDe = function(s) {
      var mm = /^(\d{4})-(\d{2})$/.exec(String(s || ""));
      if (!mm) throw new Error("ano_mes precisa estar no formato AAAA-MM");
      var y = parseInt(mm[1], 10); var mi = parseInt(mm[2], 10) - 1;
      // Devolve o índice na janela de meses: 0..11 = ano aberto, 12+ = ano seguinte, negativo = fim do ano anterior
      var wi = (y - yr) * 12 + mi;
      var wMin = -((yrX.prev || []).length); var wMax = yrX.length - 1;
      if (mi < 0 || mi > 11 || wi < wMin || wi > wMax) throw new Error("Sem dados de " + s + ": o app carrega de " + tk(yr, wMin) + " a " + tk(yr, wMax) + ".");
      return wi;
    };
    var hojeD = new Date();
    if (name === "consultar_mes") return assistContaMes(yrX, cfg, yr, mesDe(inp.ano_mes), calcRecvByMonth(yrX, cfg, yr));
    if (name === "listar_lancamentos") return assistLancamentos(bkt(yrX, mesDe(inp.ano_mes)), cfg, inp.categoria, inp.busca);
    if (name === "simular_ciclo_vida") {
      var ov = {};
      ["idade_aposentadoria", "renda_desejada", "aporte_mensal", "retorno_real", "yield", "patrimonio_inicial"].forEach(function(k) {
        if (inp[k] === null || inp[k] === undefined) return;
        var v = Number(inp[k]);
        if (!isFinite(v) || v < 0) throw new Error(k + " precisa ser um número não negativo");
        ov[k] = v;
      });
      if (inp.estrategia && ["preservacao", "consumir", "legado"].indexOf(inp.estrategia) >= 0) ov.estrategia = inp.estrategia;
      return assistCicloVida(assistCvBase(), ov, hojeD.getFullYear(), hojeD.getMonth());
    }
    if (name === "simular_compra") return assistSimularCompra(yrX, cfg, yr, mo, inp);
    throw new Error("Ferramenta desconhecida: " + name);
  };
  var callAssist = async function(messages) {
    var u = auth && auth.currentUser;
    var tok = u && u.getIdToken ? await u.getIdToken() : "";
    var r = await fetch("/api/assistente", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
      body: JSON.stringify({ messages: messages }),
    });
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) throw new Error((j && j.erro) || ("o assistente respondeu " + String(r.status)));
    return j;
  };
  var ASSIST_STATUS = { consultar_mes: "Consultando o mês…", listar_lancamentos: "Lendo os lançamentos…", simular_ciclo_vida: "Rodando a projeção do ciclo de vida…", simular_compra: "Simulando a compra no fluxo…" };
  var askSend = async function(texto) {
    var q = String(texto !== undefined ? texto : chatInput).trim();
    if (!q || askLd) return;
    sChatIn("");
    var base = askHistRef.current;
    var userContent = base.length === 0
      ? [{ type: "text", text: "<dados_do_prumo>\n" + JSON.stringify(buildAssistSnapshot()) + "\n</dados_do_prumo>" }, { type: "text", text: q }]
      : q;
    var hist = base.concat([{ role: "user", content: userContent }]);
    sAskMsgs(function(prev) { return prev.concat([{ role: "user", text: q }]); });
    sAskLd(true); sAskStatus("Pensando…");
    var salvar = false;
    try {
      for (var passo = 0; passo < 8; passo++) {
        var resp = await callAssist(hist);
        if (resp.stop_reason === "refusal") {
          // Turno recusado não entra no histórico — a próxima pergunta parte do ponto anterior
          sAskMsgs(function(prev) { return prev.concat([{ role: "ai", text: "Não consigo ajudar com essa pergunta. Tenta reformular?" }]); });
          break;
        }
        var content = assistLimparFallback(resp.content);
        hist = hist.concat([{ role: "assistant", content: content }]);
        salvar = true;
        var txt = content.filter(function(b) { return b.type === "text"; }).map(function(b) { return b.text; }).join("\n\n").trim();
        if (txt) sAskMsgs(function(prev) { return prev.concat([{ role: "ai", text: txt }]); });
        if (resp.stop_reason === "tool_use") {
          var usos = content.filter(function(b) { return b.type === "tool_use"; });
          if (usos.length === 0) break;
          sAskStatus(ASSIST_STATUS[usos[0].name] || "Consultando…");
          // Todas as respostas das ferramentas voltam numa única mensagem
          var resultados = usos.map(function(u2) {
            try { return { type: "tool_result", tool_use_id: u2.id, content: JSON.stringify(runAssistTool(u2.name, u2.input)) }; }
            catch (e) { return { type: "tool_result", tool_use_id: u2.id, content: String((e && e.message) || e), is_error: true }; }
          });
          hist = hist.concat([{ role: "user", content: resultados }]);
          sAskStatus("Pensando…");
          if (passo === 7) sAskMsgs(function(prev) { return prev.concat([{ role: "ai", text: "Precisei de passos demais pra essa. Tenta uma pergunta mais específica?" }]); });
          continue;
        }
        if (resp.stop_reason === "max_tokens") sAskMsgs(function(prev) { return prev.concat([{ role: "ai", text: "(A resposta ficou longa demais e foi cortada — pergunta de novo de forma mais específica.)" }]); });
        else if (!txt) sAskMsgs(function(prev) { return prev.concat([{ role: "ai", text: "Fiquei sem resposta pra essa. Tenta reformular?" }]); });
        break;
      }
    } catch (e) {
      sAskMsgs(function(prev) { return prev.concat([{ role: "ai", text: "⚠️ " + ((e && e.message) || "falha ao falar com o assistente") }]); });
    }
    if (salvar) askHistRef.current = hist;
    sAskLd(false); sAskStatus("");
  };
  var askReset = function() { askHistRef.current = []; sAskMsgs([]); sAskStatus(""); };

  var updGS = function(id, v) {
    var updated = goals.map(function(g) { return g.id === id ? { ...g, saved: v } : g; });
    saveCfg({ ...cfg, goals: updated });
  };
  var updGD = function(id, d2) {
    var updated = goals.map(function(g) { return g.id === id ? { ...g, deadline: d2 } : g; });
    saveCfg({ ...cfg, goals: updated });
  };
  var rmG = function(id) { saveCfg({ ...cfg, goals: goals.filter(function(g) { return g.id !== id; }) }); };
  var setCatLimit = function(catId, val) {
    var v = parseFloat(val.replace(",", "."));
    var lims = Object.assign({}, catLimits);
    if (isNaN(v) || v <= 0) { delete lims[catId]; } else { lims[catId] = v; }
    saveCfg({ ...cfg, catLimits: lims }); sELimId(null);
  };
  var updateNW = function() {
    var v = parseFloat(nwInput.replace(",", "."));
    if (isNaN(v)) return;
    var h = (nw.history || []).concat([{ date: new Date().toISOString(), balance: v }]);
    saveCfg({ ...cfg, netWorth: { balance: v, history: h } });
    sNwI(""); sShowNw(false);
  };

  var rmTx = function(id) {
    var t = txs.find(function(x) { return x.id === id; });
    if (!window.confirm("Apagar '" + (t ? t.desc : "este lançamento") + "'" + (t ? " (" + fmt(t.amount) + ")" : "") + "?")) return;
    saveMd({ ...md, tx: txs.filter(function(t2) { return t2.id !== id; }) });
  };
  var rmCr = function(id) {
    var c = crs.find(function(x) { return x.id === id; });
    if (!window.confirm("Apagar o crédito '" + (c ? c.desc : "") + "'" + (c ? " (" + fmt(c.amount) + ")" : "") + "?")) return;
    saveMd({ ...md, cr: crs.filter(function(c2) { return c2.id !== id; }) });
  };
  var rmFx = function(id) {
    var fx = fxdRaw.find(function(f) { return f.id === id; });
    var nome = fx ? fx.name : "esta conta fixa";
    if (!window.confirm("Remover '" + nome + "'?\n\nEla some de TODOS os meses (passados e futuros). Pra encerrar só daqui pra frente, use ✎ e defina um prazo final.")) return;
    saveCfg({ ...cfg, fixed: fxdRaw.filter(function(f) { return f.id !== id; }) });
  };
  var togRcv = function(id, bucketKey) {
    var bk = bucketKey || mK;
    if (bk === mK) {
      var updated = txs.map(function(t) { return t.id === id ? { ...t, received: !t.received } : t; });
      saveMd({ ...md, tx: updated });
      return;
    }
    // O item mora fisicamente em outro mês (settleMonth deslocado). Grava direto no doc e reflete no yrD em memória.
    ld("fc2-m-" + bk, { tx: [], cr: [], fs: {} }).then(function(fd) {
      var upd = (fd.tx || []).map(function(t) { return t.id === id ? { ...t, received: !t.received } : t; });
      sv("fc2-m-" + bk, { ...fd, tx: upd });
      espelhaExt(bk, function() { return upd; });
      var bParts = String(bk).split("-");
      var bY = parseInt(bParts[0], 10);
      var bIdx = parseInt(bParts[1], 10) - 1;
      if (yrD && bY === yr && bIdx >= 0 && bIdx < 12) {
        var ny = yrD.slice();
        ny[bIdx] = { ...(ny[bIdx] || { tx: [], cr: [], fs: {} }), tx: upd };
        sYrD(ny);
      }
    }).catch(avisaFalhaLeitura);
  };
  // Move a dívida para outro mês de recebimento (edita settleMonth no bucket físico do lançamento).
  var setSettle = function(id, bucketKey, newSM) {
    var bk = bucketKey || mK;
    var apply = function(list) { return list.map(function(t) { return t.id === id ? { ...t, settleMonth: newSM } : t; }); };
    if (bk === mK) { saveMd({ ...md, tx: apply(txs) }); return; }
    ld("fc2-m-" + bk, { tx: [], cr: [], fs: {} }).then(function(fd) {
      var upd = apply(fd.tx || []);
      sv("fc2-m-" + bk, { ...fd, tx: upd });
      espelhaExt(bk, function() { return upd; });
      var bParts = String(bk).split("-");
      var bY = parseInt(bParts[0], 10);
      var bIdx = parseInt(bParts[1], 10) - 1;
      if (yrD && bY === yr && bIdx >= 0 && bIdx < 12) {
        var ny = yrD.slice();
        ny[bIdx] = { ...(ny[bIdx] || { tx: [], cr: [], fs: {} }), tx: upd };
        sYrD(ny);
      }
    }).catch(avisaFalhaLeitura);
  };
  var togRe = function(id) {
    var updated = txs.map(function(t) { return t.id === id ? { ...t, reimbursed: !t.reimbursed } : t; });
    saveMd({ ...md, tx: updated });
  };
  var togFP = function(id) { saveMd({ ...md, fs: { ...fs, [id]: fs[id] === "paid" ? "" : "paid" } }); };
  var togFR = function(id) { saveMd({ ...md, fs: { ...fs, [id + "_r"]: fs[id + "_r"] ? "" : "done" } }); };
  var rmD = function(id) {
    var d = (md.debts || []).find(function(x) { return x.id === id; });
    if (!window.confirm("Apagar a dívida '" + (d ? d.desc : "") + "'" + (d ? " (" + fmt(d.amount) + ")" : "") + "?")) return;
    saveMd({ ...md, debts: (md.debts || []).filter(function(d2) { return d2.id !== id; }) });
  };
  var togDR = function(id) {
    var updated = (md.debts || []).map(function(d2) { return d2.id === id ? { ...d2, received: !d2.received } : d2; });
    saveMd({ ...md, debts: updated });
  };
  var clrMo = function() { saveMd({ tx: [], cr: [], fs: {}, debts: [] }); sCfC(false); };
  var openSE = function(tx) {
    if (eId === tx.id) { sEId(null); return; }
    var e = gsp(tx);
    sED(e.length > 0 ? e.slice() : [{ person: "", pct: 0 }]);
    sEId(tx.id);
  };
  var savSE = function(id) {
    var cl = eD.filter(function(s) { return s.person && s.pct > 0; });
    var updated = txs.map(function(t) {
      if (t.id !== id) return t;
      var nt2 = { ...t, splits: cl, hasSplit: cl.length > 0 };
      // Ganhou split e não tinha settleMonth → aplica default (mês seguinte à competência atual)
      if (cl.length > 0 && !nt2.settleMonth) nt2.settleMonth = nextMonthOfKey(mK);
      return nt2;
    });
    saveMd({ ...md, tx: updated }); sEId(null);
  };
  var rmSE = function(id) {
    var updated = txs.map(function(t) { return t.id === id ? { ...t, splits: [], hasSplit: false } : t; });
    saveMd({ ...md, tx: updated }); sEId(null);
  };

  var handleOFX = function(e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function(ev) {
      var buf = ev.target.result;
      var text;
      try { text = decodeOfxBuffer(buf); }
      catch (decErr) { alert("Não foi possível decodificar o arquivo OFX. Verifique se o arquivo está íntegro."); return; }
      var parsed;
      try { parsed = parseOFX(text); }
      catch (parseErr) { alert("Erro ao processar o arquivo OFX: " + String(parseErr && parseErr.message || parseErr)); return; }
      if (!parsed || !parsed.transactions || !parsed.transactions.length) {
        alert("Nenhuma transação encontrada no arquivo OFX." + (parsed && parsed.creditsSkipped ? " (" + String(parsed.creditsSkipped) + " créditos foram ignorados nesta versão.)" : ""));
        return;
      }
      var rows = parsed.transactions;
      var suggestedPay = matchPaymentForBank(parsed.bank, cfg.payments || DEFAULT_PAYMENTS);
      sOfxBank({
        name: parsed.bank ? parsed.bank.name : "Desconhecido",
        fid: parsed.fid || "",
        hints: parsed.bank ? parsed.bank.hints : [],
        detected: !!parsed.bank,
        paymentId: suggestedPay,
        fileName: f.name || "",
        creditsSkipped: parsed.creditsSkipped || 0,
        paymentsSkipped: parsed.paymentsSkipped || 0,
      });
      sCR(rows);
      // Detecta possíveis duplicatas contra lançamentos manuais (mesmo valor + mesma data)
      var dupCandidates = {};
      var initialSkip = {};
      rows.forEach(function(r) {
        var rowDateD = (r.date || "").slice(0, 10);
        if (!rowDateD) return;
        var match = txs.find(function(ex) {
          return ex.src === "manual" && Math.abs(ex.amount - r.amount) < 0.01 && (ex.date || "").slice(0, 10) === rowDateD;
        });
        if (match) {
          dupCandidates[r._idx] = { manualDesc: match.desc, manualDate: rowDateD, manualAmount: match.amount };
          initialSkip[r._idx] = true; // default: pular se há candidato
        }
      });
      sDupMap(dupCandidates);
      sSkipRows(initialSkip);
      var ic = {}; var is2 = {};
      rows.forEach(function(r) {
        var d2 = String(r.desc || "").toLowerCase().trim();
        var k2 = nd(r.desc || ""); // chave normalizada: remove "Parcela N/M" para generalizar entre meses
        ic[r._idx] = (k2 && maps[k2]) || maps[d2] || ""; // normalizada primeiro; full-desc como fallback legado
        var savedSp = (k2 && splitMaps[k2]) || splitMaps[d2];
        if (savedSp && savedSp.length > 0) {
          is2[r._idx] = { on: true, sp: savedSp.map(function(s) { return { person: s.person, pct: s.pct }; }) };
        } else {
          is2[r._idx] = { on: false, sp: [{ person: "", pct: 0 }] };
        }
      });
      sCC(ic); sCSp(is2);
    };
    rd.onerror = function() { alert("Erro ao ler o arquivo."); };
    rd.readAsArrayBuffer(f);
    e.target.value = "";
  };

  var impAll = function() {
    if (!csvR) return;
    var payId = ofxBank && ofxBank.paymentId ? ofxBank.paymentId : "";
    var payment = null;
    if (payId) payment = (cfg.payments || DEFAULT_PAYMENTS).find(function(p) { return p.id === payId; });
    if (!payment) { alert("Selecione a forma de pagamento (cartão) antes de importar."); return; }
    // Validação de mês: compara o mês predominante das datas do extrato com o mês aberto na tela.
    // Evita lançar a fatura de junho dentro de julho (mês/parcelas/settleMonth tudo errado).
    var mesCount = {};
    csvR.forEach(function(row) {
      if (skipRows[row._idx] || !row.date) return;
      var dv = new Date(row.date);
      if (isNaN(dv.getTime())) return;
      var kv = tk(dv.getFullYear(), dv.getMonth());
      mesCount[kv] = (mesCount[kv] || 0) + 1;
    });
    var mesExtrato = ""; var mesExtratoN = 0;
    Object.keys(mesCount).forEach(function(kc) {
      if (mesCount[kc] > mesExtratoN) { mesExtrato = kc; mesExtratoN = mesCount[kc]; }
    });
    if (mesExtrato && mesExtrato !== mK) {
      var exY = parseInt(mesExtrato.slice(0, 4), 10);
      var exM = parseInt(mesExtrato.slice(5, 7), 10) - 1;
      var okMes = window.confirm(
        "⚠️ MÊS DIFERENTE\n\nAs compras deste extrato são de " + MS[exM] + "/" + String(exY) +
        ", mas você está lançando em " + MS[mo] + "/" + String(yr) + ".\n\n" +
        "Se continuar, TUDO cai em " + MS[mo] + " — inclusive parcelas futuras e o mês de recebimento dos splits.\n\n" +
        "Recomendado: Cancelar, trocar o mês no topo para " + MS[exM] + "/" + String(exY) +
        " e clicar em Importar de novo (a lista categorizada é mantida).\n\n" +
        "Importar em " + MS[mo] + "/" + String(yr) + " mesmo assim?"
      );
      if (!okMes) return;
    }
    var paymentName = payment.name;
    var bankName = ofxBank ? ofxBank.name : "";
    var nt = []; var nm = Object.assign({}, maps); var nsm = Object.assign({}, splitMaps); var fut = {};
    var sk = 0; var rp = 0; var ad = 0; var skipManual = 0;
    csvR.forEach(function(row) {
      // Skip explícito por marcação de duplicata-manual do usuário
      if (skipRows[row._idx]) { skipManual++; return; }
      var cid = csvC[row._idx]; if (!cid) return;
      var desc = row.desc || "Importado";
      var amt = row.amount;
      if (isNaN(amt) || !amt) return;
      var dt = row.date || "";
      var rowFitid = row.fitid || "";
      var rowType = row.trnType || "DEBIT";
      var c2 = csvSp[row._idx] || { on: false, sp: [] };
      var sp = c2.on ? c2.sp.filter(function(s) { return s.person && s.pct > 0; }) : [];
      var inst = pi(desc); var dL = desc.toLowerCase().trim();
      var exC = txs.find(function(ex) {
        if (ex.src !== "csv" && ex.src !== "ofx") return false;
        // Dedup robusto via FITID quando ambos têm (Nubank reusa FITID em IOF/compra, então valor+tipo entram na chave)
        if (rowFitid && ex.fitid) {
          return ex.fitid === rowFitid && Math.abs(ex.amount - amt) < 0.01 && String(ex.trnType || "DEBIT") === rowType;
        }
        // Fallback: descrição+valor+data (compatível com imports CSV antigos)
        return ex.desc.toLowerCase().trim() === dL && Math.abs(ex.amount - amt) < 0.01 && (ex.date || "").slice(0, 10) === (dt || "").slice(0, 10);
      });
      if (exC) { sk++; return; }
      if (inst) {
        var nrm = nd(desc);
        var pIdx = txs.findIndex(function(ex) {
          if (ex.src !== "proj") return false;
          var ei = pi(ex.desc); if (!ei) return false;
          return nd(ex.desc) === nrm && ei.c === inst.c && Math.abs(ex.amount - amt) < 1;
        });
        if (pIdx >= 0) { txs.splice(pIdx, 1); rp++; }
      }
      var newTx2 = { id: uid(), desc: cln(desc, 500), amount: cnum(amt), cat: cid, payment: cln(paymentName, 100), splits: sp, hasSplit: sp.length > 0, date: dt || new Date().toISOString(), received: false, reimbursed: false, note: "", src: "ofx", fitid: cln(rowFitid, 200), trnType: rowType, bank: cln(bankName, 100) };
      if (sp.length > 0) newTx2.settleMonth = nextMonthOfKey(mK);
      nt.push(newTx2); ad++;
      var kSave = nd(desc); // chave normalizada (sem parcela) — regra vale para todas as parcelas e meses
      if (kSave) {
        nm[kSave] = cid;
        // Persiste split como regra se o usuário marcou Dividir com splits válidos.
        // Se desmarcou, mantém a regra antiga intacta (decisão arquitetural confirmada).
        if (sp.length > 0) nsm[kSave] = sp.map(function(s) { return { person: s.person, pct: s.pct }; });
      }
      if (inst && inst.c < inst.t) {
        for (var ii2 = inst.c + 1; ii2 <= inst.t; ii2++) {
          var fmo2 = (mo + (ii2 - inst.c)) % 12;
          var fy2 = yr + Math.floor((mo + (ii2 - inst.c)) / 12);
          var fKey2 = tk(fy2, fmo2);
          if (!fut[fKey2]) fut[fKey2] = [];
          var futDesc = desc.replace(/\d+\s*\/\s*\d+/, String(ii2) + "/" + String(inst.t));
          var futTx = { ...newTx2, id: uid(), desc: futDesc, date: "", src: "proj", fitid: "" };
          if (futTx.hasSplit) futTx.settleMonth = nextMonthOfKey(fKey2);
          fut[fKey2].push(futTx);
        }
      }
    });
    saveMd({ ...md, tx: txs.concat(nt) }); saveMaps(nm); saveSplitMaps(nsm);
    Object.entries(fut).forEach(function(e2) {
      var fKey3 = e2[0]; var ft = e2[1];
      ld("fc2-m-" + fKey3, { tx: [], cr: [], fs: {} }).then(function(fd) {
        var ex = (fd.tx || []).slice();
        ft.forEach(function(ntx) {
          var ni = pi(ntx.desc); var nn = nd(ntx.desc);
          ex = ex.filter(function(e3) { if (e3.src !== "proj") return true; var ei = pi(e3.desc); return !(ei && nd(e3.desc) === nn && ei.c === ni.c); });
          ex.push(ntx);
        });
        sv("fc2-m-" + fKey3, { ...fd, tx: ex });
        espelhaExt(fKey3, function() { return ex; });
      }).catch(avisaFalhaLeitura);
    });
    sCR(null);
    var creditsMsg = ofxBank && ofxBank.creditsSkipped ? ", " + String(ofxBank.creditsSkipped) + " créditos/estornos ignorados" : "";
    var paymentsMsg = ofxBank && ofxBank.paymentsSkipped ? ", " + String(ofxBank.paymentsSkipped) + " pagamento(s) de fatura ignorado(s)" : "";
    var manualMsg = skipManual ? ", " + String(skipManual) + " já lançadas manualmente (puladas)" : "";
    sOfxBank(null);
    sDupMap({});
    sSkipRows({});
    alert("✅ " + String(ad) + " adicionadas" + (rp ? ", " + String(rp) + " projeções substituídas" : "") + (sk ? ", " + String(sk) + " duplicadas ignoradas" : "") + manualMsg + creditsMsg + paymentsMsg);
  };

  // Apaga só os lançamentos importados de extrato (OFX/CSV) do mês aberto, + as parcelas
  // futuras projetadas por eles (mesma chave nd(desc)+nº de parcela usada na criação em impAll).
  // Lançamentos manuais, fixas e projeções vindas de imports de OUTROS meses ficam intactos.
  var rmImportedMonth = function() {
    var imported = txs.filter(function(t) { return t.src === "ofx" || t.src === "csv"; });
    if (!imported.length) { alert("Nenhum lançamento importado de extrato em " + MS[mo] + "/" + String(yr) + "."); return; }
    var ok = window.confirm(
      "⚠️ Apagar " + String(imported.length) + " lançamento(s) importados de extrato em " + MS[mo] + "/" + String(yr) + "?\n\n" +
      "As parcelas futuras projetadas por esses lançamentos também serão removidas.\n\n" +
      "Lançamentos manuais, fixas e imports de outros meses NÃO são afetados."
    );
    if (!ok) return;
    // Mapeia as projeções futuras a remover: fKey → [{ nrm, pc }]
    var projRm = {};
    imported.forEach(function(t) {
      var inst = pi(t.desc);
      if (!inst || inst.c >= inst.t) return;
      var nrm = nd(t.desc);
      for (var ii = inst.c + 1; ii <= inst.t; ii++) {
        var fmo = (mo + (ii - inst.c)) % 12;
        var fy = yr + Math.floor((mo + (ii - inst.c)) / 12);
        var fKey = tk(fy, fmo);
        if (!projRm[fKey]) projRm[fKey] = [];
        projRm[fKey].push({ nrm: nrm, pc: ii });
      }
    });
    Object.keys(projRm).forEach(function(fKey) {
      var marks = projRm[fKey];
      ld("fc2-m-" + fKey, { tx: [], cr: [], fs: {} }).then(function(fd) {
        var kept = (fd.tx || []).filter(function(t3) {
          if (t3.src !== "proj") return true;
          var ei = pi(t3.desc);
          if (!ei) return true;
          var n3 = nd(t3.desc);
          return !marks.some(function(mk2) { return mk2.nrm === n3 && mk2.pc === ei.c; });
        });
        sv("fc2-m-" + fKey, { ...fd, tx: kept });
        espelhaExt(fKey, function() { return kept; });
        var bParts = String(fKey).split("-");
        var bY = parseInt(bParts[0], 10);
        var bIdx = parseInt(bParts[1], 10) - 1;
        if (yrD && bY === yr && bIdx >= 0 && bIdx < 12) {
          var ny = yrD.slice();
          ny[bIdx] = { ...(ny[bIdx] || { tx: [], cr: [], fs: {} }), tx: kept };
          sYrD(ny);
        }
      }).catch(avisaFalhaLeitura);
    });
    saveMd({ ...md, tx: txs.filter(function(t) { return t.src !== "ofx" && t.src !== "csv"; }) });
    var nFut = Object.keys(projRm).length;
    alert("✅ " + String(imported.length) + " lançamento(s) importados removidos de " + MS[mo] + "/" + String(yr) + (nFut ? ", com parcelas projetadas limpas em " + String(nFut) + " mês(es) futuro(s)" : "") + ".");
  };

  var tabs = [
    { id: "dash", l: "Dashboard", ico: "◐", grp: "Visão" },
    { id: "analise", l: "Análise", ico: "◇", grp: "Visão" },
    { id: "input", l: "Lançamentos", ico: "≡", grp: "Operação" },
    { id: "fixas", l: "Fixas", ico: "⌶", grp: "Operação" },
    { id: "deve", l: "A receber", ico: "⊕", grp: "Operação" },
    { id: "vida", l: "Vida & Projeção", ico: "○", grp: "Patrimônio" },
    { id: "metas", l: "Metas", ico: "◯", grp: "Patrimônio" },
    { id: "monthly", l: "Mensal", ico: "▦", grp: "Patrimônio" },
    { id: "cfg", l: "Configurações", ico: "⚙", grp: "Sistema" },
  ];
  var tabGroups = ["Visão", "Operação", "Patrimônio", "Sistema"];
  var curTab = tabs.find(function(t) { return t.id === tab; }) || tabs[0];
  var goTab = function(id) { sTab(id); sErr(""); sTxS(""); sCfC(false); sCatF(null); sShowMore(false); };

  var filteredTxs = txs.filter(function(tx) {
    if (catF) {
      var cat2 = cats.find(function(c) { return c.id === tx.cat; });
      if (!cat2) return false;
      var isGrp = GR.some(function(g) { return g.id === catF; });
      if (isGrp) {
        if (cat2.group !== catF) return false;
      } else {
        // Inclui txs da própria categoria OU de subcategorias filhas dela
        var matchesSelf = tx.cat === catF;
        var matchesAsChild = cat2.parent === catF;
        if (!matchesSelf && !matchesAsChild) return false;
      }
    }
    if (txSearch) {
      var q = txSearch.toLowerCase();
      var catName = ((cats.find(function(c) { return c.id === tx.cat; }) || {}).name || "").toLowerCase();
      if (tx.desc.toLowerCase().indexOf(q) < 0 && catName.indexOf(q) < 0) return false;
    }
    return true;
  });

  return (
    <div className="prumo-root" style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--ink)" }}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
      <style>{PRUMO_TOKENS}</style>

      {/* MOBILE HEADER */}
      <header className="prumo-mobile-header">
        <div>
          <div className="greet">{"Olá, " + ((user && user.displayName) ? String(user.displayName).split(" ")[0] : "Gui")}</div>
          <div className="title">{curTab.l}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button className="prumo-theme-btn" onClick={toggleTheme} title={resolveTheme(themePref) === "dark" ? "Modo claro" : "Modo escuro"} aria-label="Alternar tema">
            {resolveTheme(themePref) === "dark" ? "☀" : "☾"}
          </button>
          <div className="prumo-avatar" onClick={function() { signOut(auth); }} title="Sair">
            {((user && user.displayName) ? String(user.displayName).charAt(0) : "G").toUpperCase()}
          </div>
        </div>
      </header>

      {/* MOBILE MONTH SWITCHER */}
      <div className="prumo-month-mobile">
        <button onClick={goPrev}>{"‹"}</button>
        <span>{MS[mo] + " " + String(yr)}</span>
        <button onClick={goNext}>{"›"}</button>
      </div>

      <div className="prumo-shell">
        {/* DESKTOP SIDEBAR */}
        <aside className="prumo-sidebar">
          <div className="prumo-sb-logo">
            <span className="glyph"></span>
            <span className="word"><span style={{ color: "var(--accent-2)" }}>{"P"}</span>{"rumo"}</span>
          </div>
          {tabGroups.map(function(grp) {
            return (
              <div key={grp}>
                <div className="prumo-sb-section">{grp}</div>
                {tabs.filter(function(t) { return t.grp === grp; }).map(function(t) {
                  var ac = tab === t.id;
                  var badge = null;
                  if (t.id === "fixas") {
                    var pend = fxd.filter(function(f) { return fs[f.id] !== "paid" && (f.mode || "budget") === "budget"; }).length;
                    if (pend > 0) badge = pend;
                  }
                  if (t.id === "deve") {
                    var devCount = Object.values(debtors).filter(function(d) { return d.pending > 0; }).length;
                    if (devCount > 0) badge = devCount;
                  }
                  return (
                    <button key={t.id} className={"prumo-sb-item" + (ac ? " active" : "")} onClick={function() { goTab(t.id); }}>
                      <span className="ico">{t.ico}</span>
                      <span>{t.l}</span>
                      {badge !== null && <span className="badge">{String(badge)}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
          <div className="prumo-sb-foot">
            <div className="av">{((user && user.displayName) ? String(user.displayName).charAt(0) : "G").toUpperCase()}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="nm" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{(user && user.displayName) ? String(user.displayName) : "Guilherme"}</div>
              <div className="em" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{(user && user.email) ? String(user.email) : ""}</div>
            </div>
            <button onClick={function() { signOut(auth); }} style={{ background: "transparent", border: "none", cursor: "pointer", fontSize: 11, color: "var(--ink-3)", padding: "4px 6px", fontFamily: "var(--f-ui)" }} title="Sair">{"Sair"}</button>
          </div>
        </aside>

        {/* MAIN */}
        <main className="prumo-main">
          {/* DESKTOP TOPBAR */}
          <div className="prumo-topbar">
            <div>
              <div className="greet">{"Olá, " + ((user && user.displayName) ? String(user.displayName).split(" ")[0] : "Gui") + " · " + new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}</div>
              <h1>{curTab.l}</h1>
            </div>
            <div className="prumo-topbar-r">
              <button className="prumo-theme-btn" onClick={toggleTheme} title={resolveTheme(themePref) === "dark" ? "Modo claro" : "Modo escuro"} aria-label="Alternar tema">
                {resolveTheme(themePref) === "dark" ? "☀" : "☾"}
              </button>
              <div className="prumo-month-pill">
                <button onClick={goPrev}>{"‹"}</button>
                <span>{MS[mo].toUpperCase() + " " + String(yr)}</span>
                <button onClick={goNext}>{"›"}</button>
              </div>
            </div>
          </div>

          {/* DESKTOP QUICK ADD */}
          <div className="prumo-quick-add" onClick={function() { sChatOpen(true); }}>
            <span className="ico-q">{"✦"}</span>
            <span className="qa-text">{"Lance: 'Mercado 234' · 'Café 18 PIX' · 'Uber 26 dividir Duda'..."}</span>
            <span className="kbd">{"N"}</span>
          </div>

          <div key={tab} className="fc-tab-content">

        {/* ═══ DASHBOARD ═══ */}
        {tab === "dash" && (
          <DashboardPrumo
            cfg={cfg} sal={sal} totalInc={totalInc} extraCr={extraCr} bud={bud} budWithRollover={budWithRollover}
            spent={spent} prevSp={prevSp} GR={GR} cats={cats} spC={spC} totDb={totDb}
            savR={savR} dRcv={dRcv} debtors={debtors} txs={txs} crs={crs} fxd={fxd}
            catLimits={catLimits} goals={goals} chD={chD} chMx={chMx} hovM={hovM} sHM={sHM} mo={mo} yr={yr}
            sTab={goTab} eSal={eSal} sES={sES} salI={salI} sSI={sSI} saveCfg={saveCfg}
            yrD={yrDLive} yrX={yrX} myP={myP} pvMd={pvMd}
          />
        )}

        {/* ═══ VIDA & PROJEÇÃO — PL, ciclo de vida e liberdade financeira numa aba só ═══ */}
        {tab === "vida" && (
          <div className="prumo-form-grid">
            <ChapterHead n="1" title="Hoje" sub="De onde você parte: o que você tem, o que deve e quanto está guardando." />
            <VidaPrumo cfg={cfg} saveCfg={saveCfg} nwHistory={nwHistory} embedded />
            <TaxaPoupancaCard savR={savR} invSp={invSp} totalInc={totalInc} />
            <CicloVidaPrumo cfg={cfg} saveCfg={saveCfg} yr={yr} mo={mo}
              plFinanceiro={plFinanceiro} aporteSugerido={aporteMedioAno} />
            <ChapterHead n="4" title="A chegada" sub="Quando o patrimônio passa a te sustentar — e quais contas ele já paga hoje." />
            <ProjecaoPrumo
              plFinanceiro={plFinanceiro} aporteSugerido={aporteMedioAno}
              cfg={cfg} savR={savR} totalInc={totalInc} invSp={invSp}
              nwBalance={nwBalance} nwHistory={nwHistory} fxd={fxd} spt={spt} cats={cats}
              totDb={totDb} dRcv={dRcv} ifTarget={ifTarget} sIfTarget={sIfTarget}
              showIfEdit={showIfEdit} sShowIfEdit={sShowIfEdit}
              prevSp={prevSp} spent={spent} mo={mo} yr={yr}
              chD={chD} chMx={chMx} chMs={chMs} hovM={hovM} sHM={sHM}
              showNw={showNw} sShowNw={sShowNw} nwInput={nwInput} sNwI={sNwI} updateNW={updateNW}
              simAporte={simAporte} sSimA={sSimA} simTaxa={simTaxa} sSimT={sSimT} simTempo={simTempo} sSimTp={sSimTp}
              saveCfg={saveCfg} embedded
            />
          </div>
        )}

        {/* ═══ ANÁLISE ═══ */}
        {tab === "analise" && (
          <AnalisePrumo chD={chD} mo={mo} yr={yr} yrD={yrDLive} yrX={yrX} cats={cats} myP={myP} cfg={cfg} activeInst={activeInst} totalInstMonthly={totalInstMonthly} rmInst={rmInst}
            anoHoje={now.getFullYear()} temAnoAnt={temAnoAnt} irAno={irParaAno} />
        )}

        {/* ═══ LANÇAMENTOS (INPUT) ═══ */}
        {tab === "input" && (
          <div className="prumo-form-grid">
            {/* NOVO GASTO */}
            <div className="prumo-card l-neg">
              <div className="prumo-card-hd" style={{ marginBottom: 4 }}>
                <div>
                  <div className="prumo-lbl">{"Novo gasto"}</div>
                  <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Adicionar despesa"}</h2>
                </div>
              </div>
              <div className="prumo-form">
                <input className="prumo-input" placeholder="Descrição (ex: Mercado Pão de Açúcar)" value={fm.desc} onChange={function(e) { sFm({ ...fm, desc: e.target.value }); }} />
                <div className="prumo-grid-2">
                  <input className="prumo-input mono right" placeholder="0,00" value={fm.valor} inputMode="decimal" onChange={function(e) { sFm({ ...fm, valor: e.target.value }); }} />
                  <input className="prumo-input" type="date" value={fm.date} onChange={function(e) { sFm({ ...fm, date: e.target.value }); }} />
                </div>
                <div className="prumo-grid-2">
                  <CatS prumo value={fm.cat} onChange={function(e) { sFm({ ...fm, cat: e.target.value }); }} cats={cats} pcts={cfg.pcts} />
                  <select className="prumo-input" value={fm.pay} onChange={function(e) { sFm({ ...fm, pay: e.target.value }); }}>
                    {(cfg.payments || DEFAULT_PAYMENTS).map(function(p) { return <option key={p.id} value={p.name}>{p.name}</option>; })}
                  </select>
                </div>
                <input className="prumo-input" style={{ fontSize: 13 }} placeholder="Nota (opcional)" value={fm.note} onChange={function(e) { sFm({ ...fm, note: e.target.value }); }} />
                <div className="prumo-grid-2">
                  <input className="prumo-input mono" placeholder="Parcela atual" value={fm.ic} onChange={function(e) { sFm({ ...fm, ic: e.target.value }); }} />
                  <input className="prumo-input mono" placeholder="Total parcelas" value={fm.it} onChange={function(e) { sFm({ ...fm, it: e.target.value }); }} />
                </div>
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap", paddingTop: 4 }}>
                  <label className="prumo-check">
                    <input type="checkbox" checked={fm.hs} onChange={function(e) { sFm({ ...fm, hs: e.target.checked }); }} />{"Dividir"}
                  </label>
                  <label className="prumo-check">
                    <input type="checkbox" checked={fm.reimb} onChange={function(e) { sFm({ ...fm, reimb: e.target.checked }); }} />{"Reembolsado"}
                  </label>
                </div>
                {fm.hs && <SE prumo splits={fm.sp} onChange={function(s) { sFm({ ...fm, sp: s }); }} />}
                {fm.hs && (
                  <div>
                    <div className="prumo-lbl" style={{ marginBottom: 4 }}>{"Receber em"}</div>
                    <select className="prumo-input" value={fm.settle} onChange={function(e) { sFm({ ...fm, settle: e.target.value }); }}>
                      <option value="">{"Mês seguinte (padrão)"}</option>
                      {settleOpts.map(function(o) { return <option key={o.key} value={o.key}>{o.label}</option>; })}
                    </select>
                    <div className="prumo-cap" style={{ fontSize: 10, marginTop: 3 }}>{"Mês em que a dívida aparece em Devedores. Dá pra ajustar depois por lá também."}</div>
                  </div>
                )}
                {err && tab === "input" && <div className="prumo-form-err">{"⚠️ " + err}</div>}
                <button className="prumo-btn brand" style={{ padding: "13px 18px", fontSize: 13, marginTop: 2 }} onClick={addTx}>{"Adicionar lançamento"}</button>
              </div>
            </div>

            {/* CRÉDITO EXTRA */}
            <div className="prumo-card l-pos">
              <div className="prumo-card-hd" style={{ marginBottom: 4 }}>
                <div>
                  <div className="prumo-lbl">{"Crédito extra"}</div>
                  <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>{"Receitas adicionais"}</h2>
                </div>
              </div>
              <div className="prumo-form">
                <div className="prumo-grid-3">
                  <input className="prumo-input" placeholder="Descrição" value={cf.desc} onChange={function(e) { sCf({ ...cf, desc: e.target.value }); }} />
                  <input className="prumo-input mono right" placeholder="Valor" value={cf.valor} inputMode="decimal" onChange={function(e) { sCf({ ...cf, valor: e.target.value }); }} />
                  <select className="prumo-input" value={cf.type} onChange={function(e) { sCf({ ...cf, type: e.target.value }); }}>
                    {["Bônus", "Variável", "Reembolso", "Outro"].map(function(t) { return <option key={t}>{t}</option>; })}
                  </select>
                  <button className="prumo-btn-add" onClick={addCr} title="Adicionar crédito">{"+"}</button>
                </div>
                {crs.length === 0 ? (
                  <div className="prumo-cap" style={{ padding: "12px 0 4px" }}>{"Nenhum crédito extra registrado neste mês."}</div>
                ) : (
                  <div style={{ marginTop: 4 }}>
                    {crs.map(function(c) {
                      return (
                        <div key={c.id} className="prumo-cred-row">
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, color: "var(--ink)" }}>{c.desc}</div>
                            <div style={{ marginTop: 3 }}><span className="prumo-cred-tag">{c.type}</span></div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span className="prumo-num" style={{ color: "var(--pos)", fontSize: 14 }}>{"+" + fmt(c.amount)}</span>
                            <button className="prumo-icon-x" onClick={function() { rmCr(c.id); }} title="Remover">{"×"}</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* IMPORTAR EXTRATO OFX */}
            <div className="prumo-card l-accent full">
              <div className="prumo-card-hd" style={{ marginBottom: 4 }}>
                <div>
                  <div className="prumo-lbl">{"Importar extrato (OFX)"}</div>
                  <h2 style={{ fontFamily: "var(--f-display)", fontSize: 18, fontWeight: 600, margin: "4px 0 0", color: "var(--ink)" }}>
                    {!csvR ? "Upload de arquivo OFX" : String(csvR.length) + " transações detectadas"}
                  </h2>
                </div>
                <span className="prumo-chip warn">{"Importando para: " + MS[mo] + "/" + String(yr)}</span>
              </div>
              {!csvR ? (
                <div className="prumo-form">
                  <div className="prumo-cap">{"Compatível com Nubank, Itaú, Bradesco, Santander, Inter, C6, BTG e XP. Dedup automático via FITID. Pagamento de fatura e estornos de crédito são ignorados nesta versão."}</div>
                  <input ref={fr} type="file" accept=".ofx,.OFX" onChange={handleOFX} style={{ display: "none" }} />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <button className="prumo-btn accent" style={{ padding: "11px 18px" }} onClick={function() { if (fr.current) fr.current.click(); }}>{"Selecionar arquivo OFX"}</button>
                    <button className="prumo-btn ghost" style={{ padding: "11px 14px", color: "var(--neg)" }} onClick={rmImportedMonth}>{"🗑 Apagar importados deste mês"}</button>
                  </div>
                  <div className="prumo-cap" style={{ fontSize: 10 }}>{"O botão de apagar remove só o que veio de extrato (OFX/CSV) do mês aberto + as parcelas projetadas por ele. Manuais e fixas ficam."}</div>
                </div>
              ) : (
                <div className="prumo-form">
                  {/* BANNER DE DETECÇÃO DO BANCO */}
                  {ofxBank && (
                    <div style={{ background: ofxBank.detected ? "var(--surface-2)" : "var(--surface-warn, #FFF8E7)", border: "1px solid var(--line)", borderRadius: 8, padding: 12, marginBottom: 4 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                        <span className="prumo-lbl" style={{ margin: 0 }}>{ofxBank.detected ? "Detectei" : "Banco não identificado"}</span>
                        <span style={{ fontFamily: "var(--f-display)", fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{ofxBank.name}</span>
                        {ofxBank.fid && <span className="prumo-tag-mono">{"FID " + String(ofxBank.fid)}</span>}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span className="prumo-lbl" style={{ margin: 0 }}>{"Forma de pagamento:"}</span>
                        <select
                          value={ofxBank.paymentId || ""}
                          onChange={function(ev) { sOfxBank({ ...ofxBank, paymentId: ev.target.value }); }}
                          style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", fontSize: 13, fontFamily: "var(--f-ui)" }}
                        >
                          <option value="">{"— selecione —"}</option>
                          {(cfg.payments || DEFAULT_PAYMENTS).map(function(p) {
                            return <option key={p.id} value={p.id}>{p.name}</option>;
                          })}
                        </select>
                      </div>
                      {!ofxBank.paymentId && (
                        <div className="prumo-cap" style={{ marginTop: 8, color: "var(--neg)" }}>{"Cadastre o cartão em Configurações → Formas de pagamento se ainda não existe."}</div>
                      )}
                      {(ofxBank.creditsSkipped > 0 || ofxBank.paymentsSkipped > 0) && (
                        <div className="prumo-cap" style={{ marginTop: 8 }}>
                          {ofxBank.creditsSkipped > 0 ? String(ofxBank.creditsSkipped) + " crédito(s)/estorno(s) ignorados. " : ""}
                          {ofxBank.paymentsSkipped > 0 ? String(ofxBank.paymentsSkipped) + " pagamento(s) de fatura ignorados." : ""}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="prumo-cap">{"Categorize cada transação antes de importar. Marque ‘Dividir’ se for despesa compartilhada."}</div>
                  <div style={{ maxHeight: 480, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
                    {csvR.map(function(row, idx) {
                      var desc = row.desc || "?";
                      var amt = fmt(row.amount || 0);
                      var dt = row.date ? sd(row.date) : "";
                      var inst = pi(desc);
                      var c2 = csvSp[row._idx] || { on: false, sp: [{ person: "", pct: 0 }] };
                      var dup = dupMap[row._idx];
                      var isSkipped = !!skipRows[row._idx];
                      return (
                        <div key={idx} className="prumo-csv-row" style={isSkipped ? { opacity: 0.55, background: "var(--surface-2, rgba(0,0,0,0.03))" } : {}}>
                          {dup && (
                            <div style={{ background: "var(--surface-warn, #FFF8E7)", border: "1px solid var(--warn, #C9A84C)", borderRadius: 6, padding: "8px 10px", marginBottom: 8, fontSize: 12 }}>
                              <div style={{ fontWeight: 600, color: "var(--ink)", marginBottom: 4 }}>{"⚠ Possível duplicata com lançamento manual"}</div>
                              <div className="prumo-cap" style={{ margin: 0 }}>
                                {"Existe um manual de " + fmt(dup.manualAmount) + " em " + sd(dup.manualDate) + ": "}
                                <span style={{ fontStyle: "italic" }}>{dup.manualDesc}</span>
                              </div>
                              <label className="prumo-check" style={{ marginTop: 6, fontWeight: 600 }}>
                                <input
                                  type="checkbox"
                                  checked={isSkipped}
                                  onChange={function(e) { sSkipRows({ ...skipRows, [row._idx]: e.target.checked }); }}
                                />{"Já lançado, pular esta linha"}
                              </label>
                            </div>
                          )}
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 600, color: "var(--ink)", fontSize: 13 }}>{desc}</div>
                              <div style={{ marginTop: 4, display: "flex", flexWrap: "wrap" }}>
                                {dt && <span className="prumo-tag-mono">{dt}</span>}
                                {inst && <span className="prumo-tag-mono acc">{"P " + String(inst.c) + "/" + String(inst.t)}</span>}
                              </div>
                            </div>
                            <span className="prumo-num" style={{ color: "var(--accent-2)", fontSize: 15 }}>{amt}</span>
                          </div>
                          <CatS prumo value={csvC[row._idx] || ""} onChange={function(e) { sCC({ ...csvC, [row._idx]: e.target.value }); }} cats={cats} pcts={cfg.pcts} />
                          <label className="prumo-check" style={{ marginTop: 8 }}>
                            <input type="checkbox" checked={c2.on} onChange={function(e) { sCSp({ ...csvSp, [row._idx]: { ...c2, on: e.target.checked } }); }} />{"Dividir"}
                          </label>
                          {c2.on && <SE prumo compact splits={c2.sp} onChange={function(s) { sCSp({ ...csvSp, [row._idx]: { ...c2, sp: s } }); }} />}
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                    <button className="prumo-btn brand" style={{ flex: 1, padding: "12px 18px" }} onClick={impAll}>{"✓ Importar tudo"}</button>
                    <button className="prumo-btn ghost" onClick={function() { sCR(null); sOfxBank(null); sDupMap({}); sSkipRows({}); }}>{"Cancelar"}</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══ FIXAS ═══ */}
        {tab === "fixas" && (
          <FixasPrumo
            cfg={cfg} cats={cats} fxd={fxd} fs={fs} md={md} saveMd={saveMd} saveCfg={saveCfg}
            ff={ff} sFf={sFf} showFx={showFx} sSFx={sSFx} err={err} sErr={sErr} tab={tab}
            addFx={addFx} rmFx={rmFx} togFP={togFP} spt={spt} gsp={gsp} addPart={addPart}
            pO={pO} sPO={sPO} pV={pV} sPV={sPV}
            fxPd={fxPd} fxMy={fxMy} mo={mo} yr={yr}
          />
        )}

        {/* ═══ DEVEDORES ═══ */}
        {tab === "deve" && (
          <DevedoresPrumo
            debtors={debtors} df={df} sDf={sDf} showDebt={showDebt} sSDbt={sSDbt}
            addDebt={addDebt} togFR={togFR} togDR={togDR} togRcv={togRcv} rmD={rmD} mo={mo}
            setSettle={setSettle} yr={yr} mK={mK}
          />
        )}

        {/* ═══ METAS ═══ */}
        {tab === "metas" && (
          <MetasPrumo
            goals={goals} gf={gf} sGf={sGf} showGoal={showGoal} sSGl={sSGl} addGoal={addGoal}
            updGS={updGS} updGD={updGD} rmG={rmG}
            cats={cats} spC={spC} catLimits={catLimits}
            editLimId={editLimId} sELimId={sELimId} editLimV={editLimV} sELimV={sELimV} setCatLimit={setCatLimit}
          />
        )}

        {/* ═══ CONFIGURAÇÕES ═══ */}
        {tab === "cfg" && (
          <ConfigPrumo cfg={cfg} saveCfg={saveCfg} onResetData={onResetData} themePref={themePref} sThemePref={sThemePref} />
        )}

        {/* ═══ MENSAL ═══ */}
        {tab === "monthly" && (
          <div>
            <div className="prumo-card l-brand">
              <div className="prumo-lbl">
                {"Por categoria"}
                {catF && <span onClick={function() { sCatF(null); }} style={{ marginLeft: 8, fontSize: 10, color: "var(--brand)", cursor: "pointer", fontWeight: 700, textTransform: "none" }}>{"✕ Limpar filtro"}</span>}
              </div>
              {GR.map(function(g) {
                // Categorias principais do grupo
                var principais = cats.filter(function(c) { return c.group === g.id && !c.parent; });
                // Calcula valor agregado = valor próprio + valor de todas as subs
                var aggregated = principais.map(function(p) {
                  var ownValue = spC[p.id] || 0;
                  var subs = cats.filter(function(c) { return c.parent === p.id; });
                  var subValues = subs.map(function(s) { return { sub: s, value: spC[s.id] || 0 }; }).filter(function(x) { return x.value > 0; });
                  var subsTotal = subValues.reduce(function(a, x) { return a + x.value; }, 0);
                  return { cat: p, ownValue: ownValue, subs: subValues, total: ownValue + subsTotal };
                }).filter(function(x) { return x.total > 0; })
                  .sort(function(a, b) { return b.total - a.total; });
                if (aggregated.length === 0) return null;
                return (
                  <div key={g.id} style={{ marginTop: 10 }}>
                    <div onClick={function() { sCatF(catF === g.id ? null : g.id); }}
                      style={{ fontSize: 11, fontWeight: 700, color: g.color, marginBottom: 4, textTransform: "uppercase", cursor: "pointer", background: catF === g.id ? "var(--surface-2)" : "transparent", padding: "4px 6px", borderRadius: 6, marginLeft: -6, fontFamily: "var(--f-mono)", letterSpacing: ".06em" }}>
                      {g.label + " — " + fmt(spent[g.id]) + " / " + fmt(bud[g.id]) + (catF === g.id ? " ✓" : "")}
                    </div>
                    {aggregated.map(function(item) {
                      var cat2 = item.cat;
                      var isAc = catF === cat2.id;
                      var lim = catLimits[cat2.id];
                      var isEditLim = editLimId === cat2.id;
                      var hasSubs = item.subs.length > 0;
                      return (
                        <div key={cat2.id}>
                          <div onClick={function() { if (!isEditLim) sCatF(isAc ? null : cat2.id); }}
                            style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 6px", marginLeft: -6, borderBottom: hasSubs ? "none" : "1px solid var(--line)", cursor: "pointer", borderRadius: 6, background: isAc ? "var(--surface-2)" : "transparent" }}>
                            <span>{cat2.icon}</span>
                            <div style={{ flex: 1 }}>
                              <span style={{ fontSize: 12, color: isAc ? "var(--ink)" : "var(--ink-2)", fontWeight: isAc ? 700 : 600 }}>{cat2.name}</span>
                              {hasSubs && <span className="prumo-cap" style={{ fontSize: 10, marginLeft: 6 }}>{"(" + String(item.subs.length) + " sub)"}</span>}
                              {lim && (
                                <div style={{ marginTop: 3 }}>
                                  <PB value={item.total} max={lim} color={g.color} noWarn={g.id === "investimentos"} />
                                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                                    <span className="prumo-cap" style={{ fontSize: 10 }}>{fmt(item.total) + " / " + fmt(lim)}</span>
                                    {item.total > lim ? (
                                      <span style={{ fontSize: 10, fontWeight: 700, color: g.id === "investimentos" ? "var(--pos)" : "var(--neg)" }}>
                                        {"⚠️ +" + fmt(item.total - lim) + " (" + pct(item.total / lim) + ")"}
                                      </span>
                                    ) : (
                                      <span className="prumo-cap" style={{ fontSize: 10, fontWeight: 600 }}>
                                        {"sobram " + fmt(lim - item.total) + " (" + pct(item.total / lim) + " usado)"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                            <span className="prumo-num" style={{ fontSize: 12, color: "var(--ink)" }}>{fmt(item.total)}</span>
                            <span onClick={function(e) { e.stopPropagation(); sELimId(isEditLim ? null : cat2.id); sELimV(lim ? String(lim) : ""); }}
                              style={{ cursor: "pointer", fontSize: 11, color: "var(--ink-3)", padding: "0 4px" }} title="Definir limite">{"🎯"}</span>
                          </div>
                          {isEditLim && (
                            <div style={{ display: "flex", gap: 5, padding: "6px 0 6px 28px" }}>
                              <input className="prumo-input mono" style={{ flex: 1, fontSize: 12 }} placeholder="Limite mensal (R$)" value={editLimV} inputMode="decimal" onChange={function(e) { sELimV(e.target.value); }} />
                              <button className="prumo-btn brand" onClick={function() { setCatLimit(cat2.id, editLimV); }}>{"OK"}</button>
                              {lim && <button className="prumo-btn ghost" style={{ padding: "8px 10px", fontSize: 12 }} onClick={function() { setCatLimit(cat2.id, "0"); }}>{"Remover"}</button>}
                            </div>
                          )}
                          {hasSubs && (
                            <div style={{ paddingLeft: 22, borderBottom: "1px solid var(--line)" }}>
                              {item.subs.map(function(sv) {
                                var subAc = catF === sv.sub.id;
                                return (
                                  <div key={sv.sub.id} onClick={function() { sCatF(subAc ? null : sv.sub.id); }}
                                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 6px", marginLeft: -6, cursor: "pointer", borderRadius: 6, background: subAc ? "var(--surface-2)" : "transparent" }}>
                                    <span style={{ color: "var(--ink-4)", fontSize: 10 }}>{"└"}</span>
                                    {sv.sub.icon && <span style={{ fontSize: 13 }}>{sv.sub.icon}</span>}
                                    <span style={{ flex: 1, fontSize: 11, color: subAc ? "var(--ink)" : "var(--ink-3)", fontWeight: 400 }}>{sv.sub.name}</span>
                                    <span className="prumo-num" style={{ fontWeight: 500, fontSize: 11, color: "var(--ink-3)" }}>{fmt(sv.value)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="prumo-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <div className="prumo-lbl" style={{ marginBottom: 0 }}>
                  {"Transações (" + String(txs.length) + ")"}
                  {catF && <span style={{ marginLeft: 6, fontSize: 10, color: "var(--brand)", textTransform: "none" }}>{"— filtrado"}</span>}
                </div>
                {txs.length > 0 && !cfCl && (
                  <button onClick={function() { sCfC(true); }} className="prumo-btn ghost" style={{ padding: "5px 10px", fontSize: 10, color: "var(--neg)", borderColor: "var(--neg-line)" }}>{"🗑️ Limpar"}</button>
                )}
                {cfCl && (
                  <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: "var(--neg)", fontWeight: 700 }}>{"Certeza?"}</span>
                    <button onClick={clrMo} className="prumo-btn" style={{ background: "var(--neg)", color: "var(--surface)", padding: "6px 12px", fontSize: 11 }}>{"Sim"}</button>
                    <button onClick={function() { sCfC(false); }} className="prumo-btn ghost" style={{ padding: "6px 12px", fontSize: 11 }}>{"Não"}</button>
                  </div>
                )}
              </div>
              <input className="prumo-input" style={{ marginBottom: 6, fontSize: 12 }} placeholder="🔍 Pesquisar..." value={txSearch} onChange={function(e) { sTxS(e.target.value); }} />
              <div style={{ maxHeight: 400, overflowY: "auto" }}>
                {txs.length === 0 && <p className="prumo-cap">{"Nenhuma transação."}</p>}
                {filteredTxs.map(function(tx) {
                  var cat2 = cats.find(function(c) { return c.id === tx.cat; });
                  var grp = GR.find(function(g) { return g.id === (cat2 ? cat2.group : ""); });
                  var sp2 = gsp(tx);
                  var isE = eId === tx.id;
                  var isEd = editTxId === tx.id;
                  return (
                    <div key={tx.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)", opacity: tx.reimbursed ? 0.5 : 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span>{cat2 ? cat2.icon : "?"}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{tx.desc}</span>
                            {tx.date && <span className="prumo-cap" style={{ fontSize: 10, fontFamily: "var(--f-mono)" }}>{sd(tx.date)}</span>}
                          </div>
                          {tx.note && <div className="prumo-cap" style={{ fontSize: 11, fontStyle: "italic", marginTop: 1 }}>{"📝 " + tx.note}</div>}
                          <div style={{ display: "flex", gap: 3, marginTop: 2, flexWrap: "wrap" }}>
                            <span style={S.tag(grp ? grp.color : "#6A90B8")}>{cat2 ? cat2.name : "?"}</span>
                            {sp2.map(function(s, idx) { return <span key={idx} style={S.tag("var(--g-des)")}>{"÷" + s.person}</span>; })}
                            {tx.reimbursed && <span style={S.tag("#7C3AED")}>{"Reemb."}</span>}
                            {tx.src === "proj" && <span style={S.tag("var(--g-ess)")}>{"Proj."}</span>}
                          </div>
                        </div>
                        <div style={{ textAlign: "right", minWidth: 55 }}>
                          <div className="prumo-num" style={{ fontSize: 13, color: "var(--ink)" }}>{fmt(tx.amount)}</div>
                          {sp2.length > 0 && <div className="prumo-cap" style={{ fontSize: 10, color: "var(--pos)" }}>{"Vc: " + fmt(myP(tx))}</div>}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <span onClick={function() { openTxEdit(tx); }} style={{ cursor: "pointer", fontSize: 13, padding: 4, lineHeight: 1, color: isEd ? "var(--brand)" : "var(--ink-4)" }} title="Editar">{"✏️"}</span>
                          <span onClick={function() { openSE(tx); }} style={{ cursor: "pointer", fontSize: 13, padding: 4, lineHeight: 1, color: sp2.length > 0 ? "var(--accent-2)" : "var(--ink-4)" }} title="Dividir">{"÷"}</span>
                          <span onClick={function() { togRe(tx.id); }} style={{ cursor: "pointer", fontSize: 13, padding: 4, lineHeight: 1 }} title="Reembolsado">{tx.reimbursed ? "💜" : "🔄"}</span>
                          <span onClick={function() { rmTx(tx.id); }} style={{ cursor: "pointer", color: "var(--neg)", fontSize: 16, padding: 4, lineHeight: 1 }} title="Apagar">{"×"}</span>
                        </div>
                      </div>
                      {isEd && (
                        <div style={{ marginTop: 6, marginLeft: 24, padding: 12, background: "var(--surface-2)", borderRadius: 12, border: "1px solid var(--line)" }}>
                          <div className="prumo-lbl" style={{ marginBottom: 6 }}>{"Editar transação"}</div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            <input className="prumo-input" placeholder="Descrição" value={editTxF.desc} onChange={function(e) { sETxF({ ...editTxF, desc: e.target.value }); }} />
                            <div className="prumo-grid-2">
                              <input className="prumo-input mono right" placeholder="Valor (R$)" value={editTxF.valor} inputMode="decimal" onChange={function(e) { sETxF({ ...editTxF, valor: e.target.value }); }} />
                              <CatS prumo value={editTxF.cat} onChange={function(e) { sETxF({ ...editTxF, cat: e.target.value }); }} cats={cats} pcts={cfg.pcts} />
                            </div>
                            <input className="prumo-input" placeholder="Nota" value={editTxF.note} onChange={function(e) { sETxF({ ...editTxF, note: e.target.value }); }} />
                            <div style={{ display: "flex", gap: 5 }}>
                              <button className="prumo-btn brand" onClick={function() { saveTxEdit(tx.id); }}>{"Salvar"}</button>
                              <button className="prumo-btn ghost" onClick={function() { sETxId(null); }}>{"×"}</button>
                            </div>
                          </div>
                        </div>
                      )}
                      {isE && (
                        <div style={{ marginTop: 6, marginLeft: 24, padding: 12, background: "var(--surface-2)", borderRadius: 12, border: "1px solid var(--line)" }}>
                          <div className="prumo-lbl" style={{ color: "var(--accent-2)", marginBottom: 5 }}>{"Dividir"}</div>
                          <SE prumo compact splits={eD} onChange={function(s) { sED(s); }} />
                          <div style={{ display: "flex", gap: 5, marginTop: 6 }}>
                            <button className="prumo-btn accent" onClick={function() { savSE(tx.id); }}>{"Salvar"}</button>
                            {sp2.length > 0 && <button onClick={function() { rmSE(tx.id); }} className="prumo-btn ghost" style={{ color: "var(--neg)", borderColor: "var(--neg-line)", fontSize: 11 }}>{"Remover"}</button>}
                            <button onClick={function() { sEId(null); }} className="prumo-btn ghost">{"×"}</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

      </div>
        </main>
      </div>

      {/* MOBILE TABBAR */}
      <nav className="prumo-tabbar">
        <button className={"prumo-tab" + (tab === "dash" ? " active" : "")} onClick={function() { goTab("dash"); }}>
          <span className="ico">{"◐"}</span>
          <span className="lbl-t">{"Início"}</span>
        </button>
        <button className="prumo-tab" onClick={function() { sChatOpen(true); }}>
          <span className="ico">{"✦"}</span>
          <span className="lbl-t">{"Lançar"}</span>
        </button>
        <button className="prumo-tab" disabled style={{ opacity: 0 }}>{" "}</button>
        <button className={"prumo-tab" + (tab === "analise" ? " active" : "")} onClick={function() { goTab("analise"); }}>
          <span className="ico">{"◇"}</span>
          <span className="lbl-t">{"Análise"}</span>
        </button>
        <button className={"prumo-tab" + (["vida","metas","monthly","fixas","deve","cfg"].indexOf(tab) >= 0 ? " active" : "")} onClick={function() { sShowMore(true); }}>
          <span className="ico">{"○"}</span>
          <span className="lbl-t">{"Mais"}</span>
        </button>
      </nav>


      {/* MOBILE SHEET "MAIS" */}
      {showMore && (
        <>
          <div className="prumo-sheet-overlay" onClick={function() { sShowMore(false); }}></div>
          <div className="prumo-sheet">
            <div className="prumo-sheet-handle"></div>
            <div className="prumo-sheet-h">{"Navegar"}</div>
            <div className="prumo-sheet-sub">{"Selecione uma seção"}</div>
            {tabGroups.map(function(grp) {
              return (
                <div key={grp} style={{ marginBottom: 14 }}>
                  <div className="prumo-lbl" style={{ marginBottom: 6 }}>{grp}</div>
                  <div className="prumo-sheet-grid">
                    {tabs.filter(function(t) { return t.grp === grp; }).map(function(t) {
                      var ac = tab === t.id;
                      return (
                        <button key={t.id} className={"prumo-sheet-item" + (ac ? " active" : "")} onClick={function() { goTab(t.id); }}>
                          <span style={{ fontSize: 16 }}>{t.ico}</span>
                          <span>{t.l}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <button className="prumo-btn ghost" style={{ width: "100%", marginTop: 6 }} onClick={function() { signOut(auth); }}>{"Sair da conta"}</button>
          </div>
        </>
      )}

      {/* ══ FLOATING AI CHAT ══ */}
      <style>{`
        @keyframes fadeInTab { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%,100% { box-shadow: 0 0 0 0 #1B72B840; } 50% { box-shadow: 0 0 0 8px #1B72B820; } }
        .fc-tab-content { animation: fadeInTab 0.22s ease; }
        .fc-chat-msg { animation: slideUp 0.18s ease; }
      `}</style>

      {chatOpen && (
        <div className="prumo-root" style={{ position: "fixed", bottom: 88, right: 16, width: chatMode === "perguntar" ? 400 : 320, maxWidth: "calc(100vw - 32px)", maxHeight: chatMode === "perguntar" ? "min(640px, calc(100vh - 120px))" : 420, background: "var(--surface)", borderRadius: "var(--r-l)", boxShadow: "var(--shadow-3)", border: "1px solid var(--line)", display: "flex", flexDirection: "column", zIndex: 1000, animation: "slideUp 0.2s ease", overflow: "hidden" }}>
          <div style={{ padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--ink)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 18 }}>{"✦"}</span>
              <div>
                <div style={{ color: "var(--surface)", fontWeight: 600, fontSize: 13, fontFamily: "var(--f-display)" }}>{"Assistente Prumo"}</div>
                <div style={{ display: "inline-flex", marginTop: 4, border: "1px solid color-mix(in oklch, var(--surface) 30%, transparent)", borderRadius: 8, overflow: "hidden" }}>
                  {[{ m: "lancar", l: "Lançar" }, { m: "perguntar", l: "Perguntar" }].map(function(o) {
                    var on = chatMode === o.m;
                    return (
                      <span key={o.m} onClick={function() { sChatMode(o.m); }}
                        style={{ padding: "2px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer", background: on ? "var(--surface)" : "transparent", color: on ? "var(--ink)" : "var(--surface)", opacity: on ? 1 : 0.75 }}>{o.l}</span>
                    );
                  })}
                </div>
              </div>
            </div>
            {chatMode === "perguntar" && askMsgs.length > 0 && !askLd && (
              <span onClick={askReset} title="Começar uma conversa nova" style={{ color: "var(--surface)", opacity: 0.7, cursor: "pointer", fontSize: 10, fontWeight: 600, marginLeft: "auto", marginRight: 10 }}>{"Nova conversa"}</span>
            )}
            <span onClick={function() { sChatOpen(false); }} style={{ color: "var(--surface)", opacity: 0.6, cursor: "pointer", fontSize: 20, lineHeight: 1, padding: "0 4px" }}>{"×"}</span>
          </div>
          {chatMode === "perguntar" ? (
          <div ref={function(el) { if (el) el.scrollTop = el.scrollHeight; }} style={{ flex: 1, overflowY: "auto", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8, minHeight: 160, background: "var(--bg)" }}>
            {askMsgs.length === 0 && (
              <div style={{ padding: "12px 4px" }}>
                <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6, fontWeight: 500, textAlign: "center" }}>{"Pergunte sobre seu orçamento, fluxo de caixa, patrimônio ou aposentadoria."}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
                  {["Quanto posso gastar por dia até o fim do mês?", "Se eu aportar R$ 4.000 por mês, com que idade atinjo a meta?", "Posso comprar algo de R$ 6.000 em 10x no cartão?", "Onde mais gastei nos últimos meses?"].map(function(ex) {
                    return (
                      <button key={ex} onClick={function() { askSend(ex); }} className="prumo-btn ghost" style={{ fontSize: 11, padding: "7px 10px", textAlign: "left", justifyContent: "flex-start" }}>{ex}</button>
                    );
                  })}
                </div>
                <div className="prumo-cap" style={{ fontSize: 10, marginTop: 12, textAlign: "center" }}>{"Respostas do Claude com base nos seus dados do app. Pode errar — confira na tela antes de decidir."}</div>
              </div>
            )}
            {askMsgs.map(function(m, ai) {
              var isUser = m.role === "user";
              return (
                <div key={ai} className="fc-chat-msg" style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start" }}>
                  <div style={{ maxWidth: isUser ? "85%" : "92%", padding: "8px 12px", borderRadius: isUser ? "12px 12px 2px 12px" : "12px 12px 12px 2px", background: isUser ? "var(--brand)" : "var(--surface)", border: isUser ? "none" : "1px solid var(--line)", color: isUser ? "var(--surface)" : "var(--ink)", fontSize: 12.5, lineHeight: 1.55 }}>
                    {isUser ? m.text : <MdLite text={m.text} />}
                  </div>
                </div>
              );
            })}
            {askLd && (
              <div style={{ display: "flex", justifyContent: "flex-start" }}>
                <div style={{ padding: "8px 12px", borderRadius: "12px 12px 12px 2px", background: "var(--surface)", border: "1px solid var(--line)", fontSize: 11, color: "var(--ink-3)", fontStyle: "italic" }}>
                  {"✦ " + (askStatus || "Pensando…")}
                </div>
              </div>
            )}
          </div>
          ) : (
          <div style={{ flex: 1, overflowY: "auto", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8, minHeight: 120, maxHeight: 260, background: "var(--bg)" }}>
            {chatMsgs.length === 0 && (
              <div style={{ textAlign: "center", padding: "20px 8px" }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>{"💬"}</div>
                <div style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6, fontWeight: 500 }}>{"Diga o que gastou ou recebeu em linguagem natural."}</div>
                <div className="prumo-cap" style={{ fontSize: 11, marginTop: 10, fontStyle: "italic" }}>{"Ex: gastei 150 no mercado pix hoje"}</div>
              </div>
            )}
            {chatMsgs.map(function(m, ci) {
              var isUser = m.role === "user";
              if (m.kind === "confirm") {
                var e2 = m.entry;
                var isCred = e2.kind === "credito";
                var catOk = isCred || !!e2.cat;
                var dtLbl = e2.dateYMD ? e2.dateYMD.slice(8, 10) + "/" + e2.dateYMD.slice(5, 7) : "hoje";
                var foraDoMes = e2.dateYMD && e2.dateYMD.slice(0, 7) !== mK;
                var nParc = parseInt(e2.it, 10) || 0;
                return (
                  <div key={ci} className="fc-chat-msg" style={{ display: "flex", justifyContent: "flex-start" }}>
                    <div style={{ maxWidth: "92%", width: "100%", padding: "10px 12px", borderRadius: "12px 12px 12px 2px", background: "var(--surface)", border: "1px solid var(--line)", fontSize: 12, opacity: m.done === "cancel" ? 0.55 : 1 }}>
                      <div className="prumo-num" style={{ color: isCred ? "var(--pos)" : "var(--ink)", marginBottom: 4, fontSize: 14 }}>
                        {(isCred ? "➕ " : "🧾 ") + fmt(e2.valor) + (nParc > 1 ? " × " + String(nParc) + " parcelas" : "")}
                      </div>
                      <div style={{ color: "var(--ink)", marginBottom: 6, fontWeight: 600 }}>{e2.desc}</div>
                      <div className="prumo-cap" style={{ marginBottom: 6 }}>
                        {(isCred ? (e2.crType || "Outro") : e2.pay) + " · " + dtLbl + (e2.splits && e2.splits.length > 0 ? " · ÷ " + e2.splits[0].person + " " + String(e2.splits[0].pct) + "%" : "")}
                      </div>
                      {nParc > 1 && e2.total > 0 && (
                        <div className="prumo-cap" style={{ marginBottom: 6 }}>{"Total " + fmt(e2.total) + " → " + String(nParc) + "× de " + fmt(e2.valor)}</div>
                      )}
                      {foraDoMes && !m.done && (
                        <div style={{ fontSize: 11, color: "var(--accent-2)", marginBottom: 6 }}>{"⚠️ Data fora do mês aberto — será lançado em " + MS[mo] + "/" + String(yr) + "."}</div>
                      )}
                      {!isCred && !m.done && (
                        <div style={{ marginBottom: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                            <span style={{ fontSize: 13 }}>{"📅"}</span>
                            <input type="date" className="prumo-input" value={e2.dateYMD || ymdLocal(new Date())}
                              onChange={function(ev) { if (ev.target.value) updateChatEntry(ci, { dateYMD: ev.target.value }); }}
                              style={{ flex: 1, fontSize: 12, padding: "6px 10px" }} />
                          </div>
                          <CatS prumo value={e2.cat} onChange={function(ev) { updateChatEntry(ci, { cat: ev.target.value }); }} cats={cats} pcts={cfg.pcts} sx={{ fontSize: 12, padding: "7px 10px" }} />
                          {!e2.cat && <div style={{ fontSize: 10, color: "var(--accent-2)", marginTop: 3 }}>{"Escolhe a categoria pra confirmar 👆"}</div>}
                        </div>
                      )}
                      {!m.done ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="prumo-btn" onClick={function() { confirmChatEntry(ci); }} disabled={!catOk}
                            style={{ flex: 1, padding: "8px 12px", fontSize: 12, background: catOk ? "var(--pos)" : "var(--line-2)", color: catOk ? "var(--surface)" : "var(--ink-3)", cursor: catOk ? "pointer" : "default" }}>{"✓ Confirmar"}</button>
                          <button className="prumo-btn ghost" onClick={function() { cancelChatEntry(ci); }} style={{ padding: "8px 12px", fontSize: 12 }}>{"Cancelar"}</button>
                        </div>
                      ) : (
                        <div style={{ fontSize: 11, fontWeight: 700, color: m.done === "ok" ? "var(--pos)" : "var(--ink-3)" }}>{m.done === "ok" ? "✓ Confirmado" : "✕ Cancelado"}</div>
                      )}
                    </div>
                  </div>
                );
              }
              return (
                <div key={ci} className="fc-chat-msg" style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start" }}>
                  <div style={{ maxWidth: "85%", padding: "8px 12px", borderRadius: isUser ? "12px 12px 2px 12px" : "12px 12px 12px 2px", background: isUser ? "var(--brand)" : "var(--surface)", border: isUser ? "none" : "1px solid var(--line)", color: isUser ? "var(--surface)" : "var(--ink)", fontSize: 12, lineHeight: 1.5 }}>
                    {m.text}
                  </div>
                </div>
              );
            })}
            {chatLd && (
              <div style={{ display: "flex", justifyContent: "flex-start" }}>
                <div style={{ padding: "8px 14px", borderRadius: "12px 12px 12px 2px", background: "var(--surface)", border: "1px solid var(--line)", fontSize: 14, color: "var(--brand)" }}>
                  <span style={{ letterSpacing: 3 }}>{"···"}</span>
                </div>
              </div>
            )}
          </div>
          )}
          <div style={{ padding: "10px 12px", borderTop: "1px solid var(--line)", display: "flex", gap: 6, background: "var(--surface)" }}>
            <input className="prumo-input" style={{ flex: 1, fontSize: 12, borderRadius: 999, padding: "9px 14px" }}
              placeholder={chatMode === "perguntar" ? "Pergunte sobre seu dinheiro…" : "Ex: gastei 80 no ifood pix..."}
              value={chatInput}
              onChange={function(e) { sChatIn(e.target.value); }}
              onKeyDown={function(e) { if (e.key === "Enter") { if (chatMode === "perguntar") askSend(); else sendChat(); } }}
              disabled={chatMode === "perguntar" ? askLd : chatLd} />
            <button onClick={function() { if (chatMode === "perguntar") askSend(); else sendChat(); }} disabled={chatMode === "perguntar" ? askLd : chatLd}
              style={{ background: (chatMode === "perguntar" ? askLd : chatLd) ? "var(--line-2)" : "var(--brand)", border: "none", borderRadius: "50%", width: 38, height: 38, cursor: (chatMode === "perguntar" ? askLd : chatLd) ? "default" : "pointer", color: "var(--surface)", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              {"↑"}
            </button>
          </div>
        </div>
      )}

      <button className="prumo-legacy-chat-fab" onClick={function() { sChatOpen(!chatOpen); }}
        style={{ position: "fixed", bottom: 24, right: 16, width: 56, height: 56, borderRadius: "50%", background: chatOpen ? "var(--brand-2)" : "var(--ink)", color: "var(--surface)", border: "none", cursor: "pointer", boxShadow: "var(--shadow-3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, zIndex: 1001, transition: "background 0.2s" }}>
        {chatOpen ? "×" : "✦"}
      </button>

    </div>
  );
}
