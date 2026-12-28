// ==UserScript==
// @name         OKOK: automação de cadastro, popups e Pix
// @namespace    okok-automacao
// @version      6.18
// @description  Três botões: cadastrar, fechar pop-ups e cadastrar o Pix. Funciona em qualquer site com "okok" no domínio.
// @include      *://*okok*/*
// @include      http://*okok*/*
// @include      https://*okok*/*
// @grant        none
// @noframes
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Borges-py/okok-automacao/main/okok-automacao.user.js
// @downloadURL  https://raw.githubusercontent.com/Borges-py/okok-automacao/main/okok-automacao.user.js
// ==/UserScript==

(function () {
  "use strict";

  /* ---------- Config salva no navegador ---------- */
  const PADRAO = {
    email: "teste@exemplo.com",
    senhaSaque: "123456",
    senha: "Teste1234",
    nomeReal: "Joao Silva"
  };
  const CHAVE_SALVA = "okok-automacao";
  const INTERVALO = 500;
  const LIMITE = 12000;
  let dados = { ...PADRAO };
  try { Object.assign(dados, JSON.parse(localStorage.getItem(CHAVE_SALVA) || "{}")); } catch {}

  /* ---------- Utilitários ---------- */
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const visivel = (e) => {
    if (!e || !e.getBoundingClientRect) return false;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.display === "none" || s.opacity === "0") return false;
    return true;
  };
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  // Normaliza: tira acentos, minúsculas, colapsa espaços (NBSP incluído). Resolve NFC vs NFD.
  const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const porTexto = (texto, sel = "*", root = document) => {
    const n = norm(texto);
    return $$(sel, root).find((e) => visivel(e) && norm(e.textContent) === n);
  };
  const porTextoContem = (texto, sel = "*", root = document) => {
    const n = norm(texto);
    return $$(sel, root).find((e) => visivel(e) && norm(e.textContent).includes(n));
  };
  const clicar = (e) => {
    if (!e) return false;
    e.scrollIntoView?.({ block: "center" });
    e.click();
    return true;
  };
  // Click robusto: touch + pointer + mouse + click. Pra componentes Vue teimosos.
  const clicarRobusto = (el) => {
    if (!el) return false;
    el.scrollIntoView?.({ block: "center" });
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    try {
      const t = { identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y, radiusX: 1, radiusY: 1, force: 1 };
      el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
      el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
    } catch {}
    try {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: "mouse", button: 0 }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: "mouse", button: 0 }));
    } catch {}
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
    el.click();
    return true;
  };
  // Setter nativo pra bypass do Vue/React
  const nativoSet = (input, valor) => {
    const proto = input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(input, valor);
  };
  // Modo rápido (sem simular digitação) — usado onde não interessa
  const setInput = (input, valor) => {
    nativoSet(input, valor);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  // Modo humano: digita char a char com delay e eventos de teclado completos
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const digitar = async (input, texto, delayMin = 40, delayMax = 120) => {
    input.focus();
    input.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
    // Zera o campo (caso tenha algo) do jeito humano: seleciona e apaga
    if (input.value) {
      nativoSet(input, "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await pausa(randInt(30, 80));
    }
    let atual = "";
    for (const ch of texto) {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: ch, bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keypress", { key: ch, bubbles: true }));
      atual += ch;
      nativoSet(input, atual);
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: ch, inputType: "insertText" }));
      input.dispatchEvent(new KeyboardEvent("keyup", { key: ch, bubbles: true }));
      await pausa(randInt(delayMin, delayMax));
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
  };
  const digitos = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
  const esperar = async (cond, limite = LIMITE) => {
    const inicio = Date.now();
    while (!cond()) {
      if (Date.now() - inicio > limite) return false;
      await pausa(100);
    }
    return true;
  };
  const passo = async (nome, acao, concluiu) => {
    aviso.textContent = nome + "...";
    await acao();
    if (!concluiu) { await pausa(INTERVALO); return; }
    const ok = await esperar(concluiu);
    if (!ok) throw new Error("Parei em: " + nome);
    await pausa(INTERVALO);
  };

  /* ---------- 1. CADASTRO ---------- */
  async function cadastrar() {
    const abaReg = $("#registerTabButton");
    if (!abaReg) return "Abra a tela de login/cadastro primeiro";
    // Garante que está na aba Registro
    if (!abaReg.closest(".ui-tab")?.classList.contains("ui-tab--active")) {
      clicar(abaReg);
      await pausa(400);
    }
    // Modo "Nome de Usuário" (primeiro tab interno)
    const tabUsuario = porTexto("Nome de Usuário");
    if (tabUsuario) { clicar(tabUsuario); await pausa(300); }

    const conta = "teste" + digitos(5);
    const senha = dados.senha;
    const celular = "9" + digitos(10); // 11 dígitos DDD+numero, começando com 9

    aviso.textContent = "Preenchendo cadastro...";
    const cConta = $('input[data-input-name="account"]');
    const cSenha = $('input[data-input-name="userpass"]');
    const cConf  = $('input[data-input-name="confirmPassword"]');
    const cCel   = $('input[data-input-name="phone"]');
    const cNome  = $('input[data-input-name="realName"]');
    if (!cConta || !cSenha || !cConf || !cCel) throw new Error("Campos do cadastro não encontrados");
    await digitar(cConta, conta);
    await pausa(randInt(150, 350));
    await digitar(cSenha, senha);
    await pausa(randInt(150, 350));
    await digitar(cConf, senha);
    await pausa(randInt(150, 350));
    await digitar(cCel, celular);
    if (cNome) { await pausa(randInt(150, 350)); await digitar(cNome, dados.nomeReal); }
    await pausa(randInt(200, 500));
    // Marca "sou maior de 18" se não estiver marcado
    const aceite = $$('label.ui-checkbox input[type="checkbox"]')
      .find((cb) => cb.closest("label")?.textContent.includes("18 anos"));
    if (aceite && !aceite.checked) aceite.closest("label").click();
    await pausa(randInt(200, 500));

    await passo("Enviando cadastro", () => clicar($("#insideRegisterSubmitClick")), async () => {
      // Erro visível? Para
      const erro = $$('.lobby-form-item__explain-text__warn,[class*="error"],[class*="erro"]')
        .find((e) => visivel(e) && e.textContent.trim().length > 3);
      if (erro && erro.textContent.length < 120) {
        const t = erro.textContent.trim();
        if (/inválid|incorret|exist|regist/i.test(t)) throw new Error(t);
      }
      // Sumiu o botão de registro? Deu certo
      return !visivel($("#insideRegisterSubmitClick"));
    });

    return "Cadastrado: " + conta;
  }

  /* ---------- 2. POP-UPS ---------- */
  function popupsAbertos() {
    return $$('.ui-popup,.ui-dialog,[class*="popup"]').filter((p) => {
      if (!visivel(p)) return false;
      const z = parseInt(getComputedStyle(p).zIndex) || 0;
      return z > 1000;
    });
  }
  async function fecharUm(popup) {
    // Marca todos os checkboxes de "não mostrar / ocultar"
    $$('label.ui-checkbox', popup).forEach((lab) => {
      const txt = lab.textContent;
      if (/não mostrar|ocultar|hide|don't show/i.test(txt)) {
        const cb = lab.querySelector('input[type="checkbox"]');
        if (cb && !cb.checked) lab.click();
      }
    });
    await pausa(150);
    // Prioridade 1: .ui-dialog-close-box é posicionado FORA do .ui-popup (flutua no overlay).
    // Pega o último visível (o do popup mais em cima).
    const globalCloses = $$('.ui-dialog-close-box__icon, .ui-dialog-close-box').filter(visivel);
    if (globalCloses.length) { clicar(globalCloses[globalCloses.length - 1]); return true; }
    // Prioridade 2: closes DENTRO do popup
    const wrapperCloses = $$('.ui-popup__close, .ui-dialog__close, [class*="closeBtn"], [class*="closeIcon"]')
      .filter((e) => visivel(e) && popup.contains(e));
    if (wrapperCloses.length) { clicar(wrapperCloses[0]); return true; }
    // Prioridade 3: qualquer coisa com "close" na classe, pequena, sem texto de ação
    const candidatos = $$('*', popup).filter((e) => {
      if (!visivel(e)) return false;
      const cls = (e.className?.baseVal || e.className || "").toString();
      if (!/close|Close|gb|fechar/i.test(cls)) return false;
      const r = e.getBoundingClientRect();
      if (r.width > 70 || r.height > 70) return false;
      const t = e.textContent.trim();
      if (/depositar|entrar|confirmar|próximo|participar|salvar/i.test(t)) return false;
      return true;
    });
    if (candidatos.length) { clicar(candidatos[0]); return true; }
    // Fallback: tecla Escape
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return false;
  }
  async function fecharPopups() {
    let fechados = 0, voltas = 0;
    while (voltas++ < 15) {
      const abertos = popupsAbertos();
      if (!abertos.length) break;
      const alvo = abertos[abertos.length - 1]; // o mais em cima
      await fecharUm(alvo);
      await pausa(500);
      if (!alvo.isConnected || !visivel(alvo)) fechados++;
      else {
        // Se não sumiu, tenta Esc global
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await pausa(400);
        if (!visivel(alvo)) fechados++;
      }
    }
    return fechados ? `${fechados} pop-up(s) fechado(s)` : "Nenhum pop-up aberto";
  }

  /* ---------- AUTO-LIMPEZA (sempre ligada, portado do Cash Hunters) ---------- */
  const LIMPEZA_SEMPRE = [
    '[class^="_Style02_"]','[class^="_carouselBox_"]','#downloadDom','[class*="_pot_container_"]',
    'div[data-v][class*="menu-button-left"][class*="menu-button"]','.top-noty-bar-frame',
    '[class*="grid-container item"]','[class*="tournamentBg"]','#credential_picker_iframe',
    '[class*="cursor-pointer fixed absolute-bottom"]','[class*="appDownload "]',
    '[class*="w-full m-auto"]','img[src*="website/wheel_show"]','#draggableArea',
    '#js_banner','.app-download','[class^="_voiceIconBox_"]','[class^="global-live"]','[class*="_live-stream-drag"]',
    '#js_notice','.menu-float-frame','#credentials-picker-container','[style*="/static/img/jackpot/"]',
    '[class^="_floatInHome_"]','[class*="_jackpot_"]','[class^="_marquee_"]',
    '[class^="swiperWarp-"]','.top-libanner-frame','[class^="_banner-container"]',
    '[class^="_top-download"]','[class^="_footerBox_"]','[class^="warpaa-"]','#jackportNoticeTop',
    '.vague_mask_dialog','.el-overlay','.bottom-btn-box','.jackpot-box',
    '#MobileTopDownloadDom','.bg.top-banner-frame','.van-swipe.swipe-box','.filter.maskColor1','.pwaDownload',
    '.popup','[data-type="MobileBackHomePopup"]',
    '.anno-dialog','.pop-red-envelopes','.notice-HNE7Y','[class^="_fastList_"]','.marquee',
    '[data-type="MobileBottomDownloadPopupStyle"]','.nav-top-down-apk','.password-save-dialog',
    '[data-type="NotiftPopup"]','#orientationMask','[class^="drag-wNihq"]','uni-view.notice','uni-view.jackpot',
    '[data-type^="MobileCenterDownload"]','uni-view.copyright','uni-view.advertising','uni-view.swiper',
    '.swiper_box','.top-fixed-box','[class^="_broadcast_"]','[class^="_hk-activities"]','#rotateTip',
    '.marryImg','.jackpot','.notice.flex','.xiazaippp','.indextongzhu','.headerDownloadBox',
    '#jackportBannerTop','#rewardRecord_bannerTop','#forumBoard_bannerTop','#forumTopic_bannerTop',
    '#rewardRecord_bannerBottom','#forumBoard_bannerBottom','#forumTopic_bannerBottom','#jackportBannerBottom',
    '#jackportNoticeBottom','#floatBannerBottom','[class^="fp-"]','[class^="ts-content-"]',
    '[data-type="MangoMobileRegisterSuccessDialog"]','[class^="_download-i"]','[class^="_live-player-"]'
  ];
  const limpezaProcessada = new WeakSet();
  function limparSempre() {
    let n = 0;
    for (const sel of LIMPEZA_SEMPRE) {
      let nodes;
      try { nodes = document.querySelectorAll(sel); } catch { continue; }
      for (const el of nodes) {
        if (limpezaProcessada.has(el) || !el.parentNode) continue;
        try { el.remove(); limpezaProcessada.add(el); n++; } catch {}
      }
    }
    return n;
  }
  function autoFecharPopups() {
    // Popup idioma/moeda: X no overlay pai
    const langPopup = document.querySelector('[class*="_switchCurrencyLangContainer_"]');
    if (langPopup) {
      const overlay = langPopup.closest('.ui-overlay') || langPopup.closest('.ui-popup');
      const ic = overlay && overlay.querySelector('.ui-dialog-close-box__icon');
      if (ic) { ic.click(); return; }
    }
    // Cancelar "tela cheia" / "experiência de jogo"
    for (const dlg of document.querySelectorAll('.ui-dialog__main')) {
      const t = (dlg.textContent || '').toLowerCase();
      if (!t.includes('tela cheia') && !t.includes('tela inteira') && !t.includes('experiência de jogo')) continue;
      const btn = [...dlg.querySelectorAll('button')].find(b =>
        [...b.classList].some(c => c.includes('ui-button')) &&
        (b.textContent || '').trim().toLowerCase().includes('cancelar')
      );
      if (btn) { btn.click(); return; }
    }
    // Age box: Sim
    const ageBox = document.querySelector('div[class^="_age_box_"]');
    if (ageBox) {
      const sim = [...ageBox.querySelectorAll('div')].find(b => (b.textContent || '').trim() === 'Sim');
      if (sim) { sim.click(); return; }
    }
    // BRA close
    const bra = document.querySelector('img[src*="/images/poster/"]');
    if (bra) {
      const close = document.querySelector('img[src*="_Close_bai"]');
      if (close) { close.click(); return; }
    }
  }
  function removeModalsIndesejados() {
    for (const modal of document.querySelectorAll('.ui-overlay.wg-fixed-no-desktop')) {
      const popup = modal.querySelector('.ui-popup') || modal;
      const cls = [...popup.classList];
      const txt = popup.textContent || '';
      const ruim = (
        cls.some(c => c.includes('_modal_') && !c.includes('_main-recharge_')) ||
        cls.some(c => c.includes('_hasBtn_')) ||
        cls.some(c => c.includes('_find-us_')) ||
        cls.some(c => c.includes('_download_')) ||
        cls.some(c => c.includes('_bottom_')) ||
        cls.some(c => c.includes('_distributed')) ||
        (cls.includes('ui-dialog') && txt.includes('Nome de usuário existente')) ||
        popup.querySelector('[class^="_btns_"]')
      );
      if (ruim && !limpezaProcessada.has(modal)) {
        try { modal.remove(); limpezaProcessada.add(modal); } catch {}
      }
    }
  }
  function bloquearFullscreen() {
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }, { passive: true });
  }
  let autoLimpezaLigada = true;
  function tickLimpeza() {
    if (!autoLimpezaLigada) return;
    try { limparSempre(); autoFecharPopups(); removeModalsIndesejados(); } catch {}
  }
  function iniciarAutoLimpeza() {
    bloquearFullscreen();
    tickLimpeza();
    let lastRun = 0;
    const obs = new MutationObserver((muts) => {
      const now = performance.now();
      if (now - lastRun < 10) return;
      lastRun = now;
      if (!muts.some(m => m.addedNodes.length > 0)) return;
      tickLimpeza();
    });
    try { obs.observe(document.body, { childList: true, subtree: true }); } catch {}
    setInterval(tickLimpeza, 1500);
  }

  /* ---------- 3. PIX ---------- */
  function abaInferior(nome) {
    return $$('.ui-tabbar-item,[role="tab"]').find((t) => {
      const sp = t.querySelector("span");
      return sp && sp.textContent.trim() === nome;
    });
  }
  async function irPraPerfil() {
    const tab = abaInferior("Perfil");
    if (!tab) throw new Error("Aba Perfil não encontrada");
    if (!tab.classList.contains("ui-tabbar-item--active")) {
      clicar(tab);
      await esperar(() => tab.classList.contains("ui-tabbar-item--active"));
      await pausa(400);
    }
  }
  async function abrirGestaoSaques() {
    // Primeiro procura o item da lista "Gestão de saques"
    let alvo = porTexto("Gestão de saques", "span");
    if (!alvo) alvo = porTextoContem("Gestão de saques");
    if (!alvo) {
      // Alternativa: ícone "Saques" do topo
      alvo = porTexto("Saques", "p");
    }
    if (!alvo) throw new Error("Não achei 'Gestão de saques'");
    clicar(alvo.closest("li,button,a,div") || alvo);
    await pausa(800);
    // Vai pra aba "Conta para recebimento" se existir
    const aba = porTexto("Conta para recebimento") || porTextoContem("Conta para recebimento");
    if (aba) { clicar(aba.closest("[class*='ui-tab']") || aba); await pausa(500); }
  }
  async function digitarPinNoCampoAtivo() {
    // Espera as teclas 0-9 aparecerem (mais robusto que esperar o body)
    const okTeclado = await esperar(teclasDisponiveis, 3000);
    if (!okTeclado) throw new Error("Teclas do teclado não encontradas");
    // Digita (sem apagar antes — campo começa vazio)
    const teclas = $$(".ui-number-keyboard-key").filter((k) =>
      !k.classList.contains("ui-number-keyboard-key--delete") &&
      !k.classList.contains("ui-number-keyboard-key--extra"));
    for (const n of dados.senhaSaque) {
      const t = teclas.find((k) => k.textContent.trim() === n);
      if (!t) throw new Error("Tecla " + n + " não achada");
      clicarRobusto(t);
      await pausa(randInt(80, 180));
    }
    return true;
  }
  // Teclado está disponível se as teclas 0-9 estão visíveis e clicáveis
  function teclasDisponiveis() {
    const teclas = $$(".ui-number-keyboard-key").filter((k) => {
      if (!visivel(k)) return false;
      const t = k.textContent.trim();
      return /^\d$/.test(t);
    });
    return teclas.length >= 10;
  }
  async function tecladoEstavel(ms = 300) {
    if (!teclasDisponiveis()) return false;
    await pausa(ms);
    return teclasDisponiveis();
  }
  async function fecharTecladoNumerico() {
    // Estratégia 1: blur do elemento ativo (quem recebe o teclado agora)
    try { document.activeElement?.blur?.(); } catch {}
    await pausa(150);
    if (!teclasDisponiveis()) return;
    // Estratégia 2: clicar no botão ⌨ esconder (se existir)
    const esconder = $$(".ui-number-keyboard-key--extra").filter(visivel)[0];
    if (esconder) { clicarRobusto(esconder); await pausa(400); }
    if (!teclasDisponiveis()) return;
    // Estratégia 3: clicar num ponto neutro bem acima (fora de qualquer campo)
    const neutro = document.elementFromPoint(10, 10) || document.documentElement;
    try {
      neutro.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      neutro.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      neutro.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      neutro.click();
    } catch {}
    await pausa(400);
    // Estratégia 4: toque fora (pros listeners touch)
    try {
      const t = { identifier: 1, target: document.documentElement, clientX: 10, clientY: 10, pageX: 10, pageY: 10 };
      document.documentElement.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
      document.documentElement.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
    } catch {}
    await pausa(300);
  }
  async function focarCampoSenha(indice) {
    const campos = $$(".ui-password-input").filter(visivel);
    if (!campos[indice]) throw new Error("Campo de senha #" + (indice + 1) + " não achado");
    const campo = campos[indice];
    campo.scrollIntoView?.({ block: "center" });
    await pausa(200);
    // Se o teclado estiver aberto (do campo anterior), fecha primeiro pra desvincular
    if (teclasDisponiveis()) {
      await fecharTecladoNumerico();
      // Espera o teclado fechar de verdade
      await esperar(() => !teclasDisponiveis(), 1500);
      await pausa(300);
    }
    const li = campo.querySelector("li");
    const ul = campo.querySelector("ul");
    const getXY = (el) => {
      const r = (el || campo).getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    };
    // Estratégias isoladas — tenta cada uma até achar uma que abra E mantenha aberto
    const estrategias = [
      // 1) Só native .click() no li
      async () => { li?.click(); },
      // 2) Só touchstart/touchend no li (mobile Vue)
      async () => {
        const { x, y } = getXY(li);
        const t = { identifier: 1, target: li, clientX: x, clientY: y, pageX: x, pageY: y };
        try {
          li.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
          li.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
        } catch {}
      },
      // 3) Só mousedown + mouseup (sem click, pra não togglear)
      async () => {
        const { x, y } = getXY(li);
        li.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
        li.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
      },
      // 4) elementFromPoint + click
      async () => {
        const { x, y } = getXY(li);
        document.elementFromPoint(x, y)?.click();
      },
      // 5) Click no ul container
      async () => { ul?.click(); },
      // 6) Click no container principal
      async () => { campo.click(); },
      // 7) Cadeia completa (último recurso — pode togglear)
      async () => { clicarRobusto(li); },
    ];
    for (const tentar of estrategias) {
      await tentar();
      await pausa(400);
      if (await tecladoEstavel(350)) return; // precisa ficar aberto por 350ms+
      // Reset entre tentativas
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await pausa(200);
    }
  }
  async function criarSenhaSeNecessario() {
    // Se tem título "Senha de Saque" e dois campos .ui-password-input, estamos na tela de criar senha
    const temTitulo = porTextoContem("Senha de Saque");
    const campos = $$(".ui-password-input").filter(visivel);
    if (!temTitulo || campos.length < 2) return false;
    await passo("Criando senha de saque (nova)", async () => {
      await focarCampoSenha(0);
      await digitarPinNoCampoAtivo();
    });
    // SEMI-AUTO: o site bloqueia cliques sintéticos pra focar o campo 2 (isTrusted check).
    // Script pausa aqui e espera o usuário completar o 2º campo + Confirmar manualmente.
    aviso.style.background = "#d97706";
    aviso.textContent = `➜ Digite ${dados.senhaSaque} no 2º campo e clique Confirmar. Script segue sozinho depois.`;
    const saiuSenha = await esperar(() => !visivel(porTextoContem("Senha de Saque")), 90000);
    aviso.style.background = "#2b2438";
    if (!saiuSenha) throw new Error("Tempo esgotado esperando senha de saque");
    await pausa(600);
    return true;
  }
  async function pedirSenhaSeNecessario() {
    // Se abriu diálogo pedindo a senha de saque existente (um só campo)
    const campos = $$(".ui-password-input").filter(visivel);
    const tituloInserir = porTextoContem("Inserir senha");
    if (campos.length !== 1 && !tituloInserir) return false;
    await passo("Digitando senha de saque", async () => {
      await focarCampoSenha(0);
      await digitarPinNoCampoAtivo();
    });
    // Botão: pode ser "Próximo" (no diálogo Inserir senha) ou "Confirmar"/"Salvar"
    const btn = porTexto("Próximo", "button") || porTexto("Confirmar", "button") || porTexto("Salvar", "button");
    if (btn) { clicar(btn); await pausa(800); }
    return true;
  }
  async function adicionarPix() {
    // Botão "Adicionar" na linha PIX da tela "Conta para recebimento"
    const add = $("#addAccountClick") ||
                porTexto("Adicionar", "span") ||
                porTexto("Adicionar", "button");
    if (!add) throw new Error("Botão Adicionar PIX não encontrado");
    await passo("Abrindo adicionar PIX", () => clicar(add.closest('[id="addAccountClick"]') || add),
      () => porTextoContem("Inserir senha") || porTextoContem("Adicionar PIX"));

    // Diálogo "Inserir senha" (senha de saque)
    await pedirSenhaSeNecessario();

    // Espera o diálogo "Adicionar PIX" aparecer
    await esperar(() => porTextoContem("Adicionar PIX"));
    await pausa(400);

    // Abre o dropdown de tipo (mostra "CPF" por padrão)
    await passo("Escolhendo tipo EMAIL", async () => {
      // O dropdown é o wrapper que contém o texto atual do tipo (CPF/PHONE/EMAIL)
      const dropdown = $$('[class*="select"],[class*="dropdown"],.ui-input').find((e) => {
        if (!visivel(e)) return false;
        const t = e.textContent.trim();
        return /^(CPF|PHONE|EMAIL)$/i.test(t) || /(CPF|PHONE|EMAIL)/.test(t) && t.length < 30;
      });
      if (!dropdown) throw new Error("Dropdown de tipo não encontrado");
      clicar(dropdown);
      await pausa(500);
      // Clica na opção EMAIL que aparece
      const email = porTexto("EMAIL");
      if (!email) throw new Error("Opção EMAIL não apareceu");
      clicar(email);
    }, () => {
      // Confirma mudou pra EMAIL
      const inp = $$('input[placeholder]').find((i) => visivel(i) && /e-?mail|email/i.test(i.placeholder));
      return !!inp;
    });

    // Preenche a chave (o input cujo placeholder mudou pra "e-mail") — digitação humana
    aviso.textContent = "Digitando chave Pix...";
    const chave = $$('input[placeholder]').find((i) => visivel(i) && /e-?mail|email/i.test(i.placeholder));
    if (!chave) throw new Error("Input da chave (email) não encontrado");
    await digitar(chave, dados.email);
    await pausa(randInt(300, 600));

    // Confirmar
    await passo("Salvando Pix", () => {
      const btn = porTexto("Confirmar", "button") || porTexto("Salvar", "button");
      if (!btn) throw new Error("Botão Confirmar não encontrado");
      clicar(btn);
    }, () => !porTextoContem("Adicionar PIX"));

    return "Pix EMAIL cadastrado";
  }
  async function cadastrarPix() {
    await irPraPerfil();
    await abrirGestaoSaques();
    // Pode cair na tela de criar senha, pedir senha, ou direto na lista de contas
    await pausa(600);
    if (await criarSenhaSeNecessario()) await pausa(500);
    return await adicionarPix();
  }

  /* ---------- Painel ---------- */
  const painel = document.createElement("div");
  painel.id = "okok-automacao";
  painel.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;width:220px;font:14px Arial,sans-serif";
  const aviso = document.createElement("div");
  aviso.style.cssText = "background:#2b2438;color:#fff;border-radius:8px;padding:9px 12px;line-height:1.3";
  aviso.textContent = "Pronto";
  painel.append(aviso);

  const botoes = [
    ["1. Cadastrar", "#5b2a9d", cadastrar],
    ["2. Fechar pop-ups", "#4b5563", fecharPopups],
    ["3. Cadastrar Pix", "#08734e", cadastrarPix],
  ].map(([nome, cor, acao]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.style.cssText = `background:${cor};color:#fff;border:0;border-radius:8px;padding:11px;font-weight:700;cursor:pointer`;
    b.onclick = async () => {
      travar(true);
      try { aviso.textContent = await acao(); }
      catch (e) { console.error("[OKOK]", e); aviso.textContent = "⚠ " + e.message; }
      finally { travar(false); }
    };
    painel.append(b);
    return b;
  });
  function travar(sim) {
    botoes.forEach((b) => { b.disabled = sim; b.style.opacity = sim ? ".5" : "1"; });
  }

  /* ---------- Painel de Dados (sem innerHTML, pro TrustedHTML) ---------- */
  const CAMPOS = [
    ["email",      "E-mail (chave Pix)", "teste@exemplo.com", /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "E-mail inválido"],
    ["senhaSaque", "Senha de saque (6 dígitos)", "123456", /^\d{6}$/, "Senha de saque: 6 dígitos"],
    ["senha",      "Senha da conta", "Teste1234", /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,16}$/, "Senha: 8-16, com maiúscula, minúscula e número"],
    ["nomeReal",   "Nome real", "Joao Silva", /^\S+ \S+/, "Nome real: nome e sobrenome"],
  ];
  const form = document.createElement("form");
  form.style.cssText = "display:none;flex-direction:column;gap:8px;background:#fff;color:#2b2438;border-radius:8px;padding:12px;box-shadow:0 2px 12px #0005";
  for (const [id, nome, dica] of CAMPOS) {
    const lab = document.createElement("label");
    lab.style.cssText = "font-size:12px;display:block";
    lab.append(document.createTextNode(nome));
    const inp = document.createElement("input");
    inp.name = id; inp.placeholder = dica; inp.autocomplete = "off";
    inp.style.cssText = "display:block;width:100%;margin-top:3px;padding:7px;border:1px solid #cfcad8;border-radius:6px;font:14px Arial;box-sizing:border-box";
    lab.append(inp);
    form.append(lab);
  }
  const small = document.createElement("small");
  small.textContent = "Dados ficam salvos só neste navegador.";
  form.append(small);
  const btnSalvar = document.createElement("button");
  btnSalvar.type = "submit"; btnSalvar.textContent = "Salvar";
  btnSalvar.style.cssText = "background:#5b2a9d;color:#fff;border:0;border-radius:6px;padding:9px;cursor:pointer";
  form.append(btnSalvar);
  form.onsubmit = (e) => {
    e.preventDefault();
    const novos = {};
    for (const [id, , , regra, erro] of CAMPOS) {
      novos[id] = form.elements[id].value.trim();
      if (!regra.test(novos[id])) { aviso.textContent = "⚠ " + erro; form.elements[id].focus(); return; }
    }
    dados = novos;
    localStorage.setItem(CHAVE_SALVA, JSON.stringify(dados));
    form.style.display = "none";
    aviso.textContent = "Dados salvos";
  };
  const abrirDados = document.createElement("button");
  abrirDados.type = "button";
  abrirDados.textContent = "⚙ Dados";
  abrirDados.style.cssText = "background:#fff;color:#2b2438;border:0;border-radius:8px;padding:9px;cursor:pointer";
  abrirDados.onclick = () => {
    const abrir = form.style.display === "none";
    form.style.display = abrir ? "flex" : "none";
    if (abrir) for (const [id] of CAMPOS) form.elements[id].value = dados[id] || "";
  };
  painel.prepend(form);
  painel.append(abrirDados);
  botoes.push(abrirDados);

  const montar = () => {
    if (!document.body) return;
    document.body.append(painel);
    iniciarAutoLimpeza();
  };
  if (document.body) montar();
  else document.addEventListener("DOMContentLoaded", montar);
})();
