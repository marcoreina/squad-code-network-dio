// Internationalization (phase 1): en (default) and pt-BR dictionaries, t(), and shell hydration.
export const SUPPORTED_LANGS = ['en', 'pt-BR'];

let currentLang = 'en';

export const STRINGS = {
  'pt-BR': {
    // Shell topbar & navigation
    'brand.subtitle': 'REDE DE DESENVOLVIMENTO',
    'brand.homeAria': 'Voltar ao mapa do squad',
    'nav.aria': 'Modos do workspace',
    'nav.prevAria': 'Aba anterior (Q)',
    'nav.nextAria': 'Proxima aba (E)',
    'nav.home': 'PAINEL',
    'nav.projects': 'PROJETOS',
    'nav.network': 'SQUAD',
    'nav.handoffs': 'HANDOFFS',
    'topbar.modeAria': 'Status do Claude Code',
    'topbar.modeInit': 'CLAUDE CODE / VERIFICANDO',
    'topbar.settings': 'Configurações',
    // Demo banner
    'demo.pill': 'DEMO',
    'demo.offline': 'MODO DEMONSTRAÇÃO — DADOS SIMULADOS (SEM BRIDGE ATIVO)',
    'demo.paused': 'MODO DEMONSTRAÇÃO — EXECUÇÃO REAL DESLIGADA (DADOS SIMULADOS)',
    'demo.cta': 'Conectar Claude Code',
    // Map controls & bottom legend
    'map.controlsAria': 'Controles do mapa',
    'map.viewAria': 'Alternar vista do mapa',
    'map.viewTip': 'Alternar vista',
    'map.shapeAria': 'Cidade plana. Dobrar em planeta',
    'map.shapeTip': 'Dobrar em planeta',
    'map.zoomAria': 'Zoom do mapa',
    'map.zoomInAria': 'Ampliar mapa',
    'map.zoomInTip': 'Ampliar',
    'map.zoomOutAria': 'Reduzir mapa',
    'map.zoomOutTip': 'Reduzir',
    'map.resetAria': 'Centralizar mapa',
    'map.resetTip': 'Centralizar',
    'map.rotLeftAria': 'Girar mapa para a esquerda',
    'map.rotLeftTip': 'Girar à esquerda',
    'map.rotRightAria': 'Girar mapa para a direita',
    'map.rotRightTip': 'Girar à direita',
    'map.focusAria': 'Ocultar paineis',
    'map.focusTip': 'Ocultar painéis',
    'legend.drag': 'ARRASTAR MAPA',
    'legend.zoom': 'ZOOM',
    'legend.center': 'CENTRALIZAR',
    'legend.newAgent': 'NOVO AGENTE',
    'legend.briefing': 'BRIEFING',
    'legend.features': 'FEATURES',
    'hud.logsAria': 'Abrir transmissões',
    'hud.restorePanels': 'MOSTRAR PAINÉIS',
    // City / 3D office
    'city.room.CMD': 'Sala de Comando',
    'city.room.REC': 'Reconhecimento',
    'city.room.R': 'Sala de Reunião',
    'city.room.A': 'Open Space A',
    'city.room.B': 'Open Space B',
    'city.room.C': 'Open Space C',
    'city.room.LAB': 'Lab',
    'city.room.WAR': 'War Room',
    'city.life.meeting': 'REUNIÃO',
    'city.life.visit': 'CONVERSA',
    'city.life.call': 'EM CALL',
    'city.life.pause': 'PAUSA',
    'city.move.title': 'DESLOCANDO {name}',
    'city.move.pickDesk': 'Clique em uma mesa livre',
    'city.move.pickHex': 'Clique em um hexágono livre',
    'city.move.cancel': 'Cancelar',
    'city.tip.desk': 'Mesa {target} · {room} · {status}',
    'city.tip.current': 'posição atual',
    'city.tip.currentCap': 'Posição atual',
    'city.tip.free': 'livre',
    'city.tip.freeSlot': 'Slot livre',
    'city.tip.occupied': 'ocupada',
    'city.tip.occupiedCap': 'Ocupado',
    'city.tip.by': ' por {who}',
    // Bridge indicator
    'bridge.checking': 'VERIFICANDO',
    'bridge.off': 'EXECUÇÃO DESLIGADA',
    'bridge.missing': 'NÃO ENCONTRADO',
    'bridge.disconnected': 'NÃO CONECTADO',
    'bridge.titleLive': 'Claude Code {version} em {path}. Clique para configurar.',
    'bridge.titleDefault': 'Clique para configurar o Claude Code',
    // Settings modal
    'settings.title': 'CONFIGURAÇÕES DO <span class="word-tag">WORKSPACE</span>',
    'settings.subLive': 'CLAUDE CODE CONECTADO / {version}',
    'settings.subOff': 'LOCAL-FIRST / RUNTIME DESCONECTADO',
    'settings.tab.workspace': 'WORKSPACE',
    'settings.tab.claude': 'CLAUDE CODE',
    'settings.tab.settingsjson': 'SETTINGS.JSON',
    'settings.lang.title': 'Idioma da interface',
    'settings.lang.desc': 'Idioma exibido nos menus, controles do mapa, configurações e revisão.',
    'settings.lang.aria': 'Idioma da interface',
    'settings.lang.pt-BR': 'Português (Brasil)',
    'settings.lang.en': 'English',
    'settings.motion.title': 'Movimento e transmissões',
    'settings.motion.desc': 'Animações de interface, marcadores ativos e pacotes nas rotas. Respeita a preferência de movimento reduzido do sistema.',
    'settings.quality.title': 'Gráficos da cidade em alta qualidade',
    'settings.quality.desc': 'Sombras suaves, oclusão de ambiente e brilho na cidade hexagonal. Desligue em computadores mais lentos; em quadros lentos a qualidade também cai sozinha.',
    'settings.planet.title': 'Cidade em modo planeta',
    'settings.planet.desc': 'A cidade hexagonal vira um planeta 3D, no estilo Mario Galaxy: arraste para girar o planeta e ver os agentes do outro lado. Precisa de WebGL.',
    'settings.speed.title': 'Intervalo entre etapas',
    'settings.speed.desc': 'Pausa entre as etapas dos agentes. No modo demo, é a duração de cada etapa simulada.',
    'settings.export.title': 'Exportar workspace',
    'settings.export.desc': 'Backup JSON com agentes, retratos, prompts, projetos, features, histórico e configurações do runtime.',
    'settings.export.btn': 'Exportar',
    'settings.import.title': 'Importar backup',
    'settings.import.desc': 'Restaura um backup JSON (exportado ou de <code>data/legacy-json</code>) após confirmação. Substitui os dados atuais{saved}.',
    'settings.import.saved': ', que ficam nas versões salvas',
    'settings.import.btn': 'Importar',
    'settings.reset.title': 'Reiniciar workspace',
    'settings.reset.desc': 'Remove alterações deste workspace e restaura o projeto Atlas Commerce.',
    'settings.reset.btn': 'Reiniciar',
    'settings.testConn': 'Testar conexão',
    'settings.saveRuntime': 'Salvar configurações',
    // Review & rework
    'review.approve': 'Aprovar entrega',
    'review.approveDemo': 'Aprovar entrega / demo',
    'review.rework': 'Solicitar ajustes',
    'review.toastApproved': 'Entrega aprovada. Dependências liberadas.',
    'review.toastApprovedDemo': 'Entrega aprovada na demonstracao. Dependências liberadas.',
    'review.toastRework': 'Feature devolvida para ajustes.',
    'rework.title': 'SOLICITAR <span class="word-tag">AJUSTES</span>',
    'rework.notesLabel': 'NOTAS / O QUE AJUSTAR',
    'rework.notesPlaceholder': 'Descreva os ajustes esperados nesta entrega...',
    'rework.stepLabel': 'RETOMAR A PARTIR DA ETAPA',
    'rework.keepContext': 'Manter contexto e entregas anteriores da rota',
    'rework.useResume': 'Retomar sessão do Claude Code (--resume) quando disponível na etapa',
    'rework.submit': 'Devolver para ajustes',
  },
  en: {
    // Shell topbar & navigation
    'brand.subtitle': 'DEVELOPMENT NETWORK',
    'brand.homeAria': 'Back to squad map',
    'nav.aria': 'Workspace views',
    'nav.prevAria': 'Previous tab (Q)',
    'nav.nextAria': 'Next tab (E)',
    'nav.home': 'DASHBOARD',
    'nav.projects': 'PROJECTS',
    'nav.network': 'SQUAD',
    'nav.handoffs': 'HANDOFFS',
    'topbar.modeAria': 'Claude Code status',
    'topbar.modeInit': 'CLAUDE CODE / CHECKING',
    'topbar.settings': 'Settings',
    // Demo banner
    'demo.pill': 'DEMO',
    'demo.offline': 'DEMO MODE — SIMULATED DATA (NO ACTIVE BRIDGE)',
    'demo.paused': 'DEMO MODE — LIVE EXECUTION DISABLED (SIMULATED DATA)',
    'demo.cta': 'Connect Claude Code',
    // Map controls & bottom legend
    'map.controlsAria': 'Map controls',
    'map.viewAria': 'Switch map view',
    'map.viewTip': 'Switch view',
    'map.shapeAria': 'Flat city. Fold into planet',
    'map.shapeTip': 'Fold into planet',
    'map.zoomAria': 'Map zoom',
    'map.zoomInAria': 'Zoom in',
    'map.zoomInTip': 'Zoom in',
    'map.zoomOutAria': 'Zoom out',
    'map.zoomOutTip': 'Zoom out',
    'map.resetAria': 'Center map',
    'map.resetTip': 'Center',
    'map.rotLeftAria': 'Rotate map left',
    'map.rotLeftTip': 'Rotate left',
    'map.rotRightAria': 'Rotate map right',
    'map.rotRightTip': 'Rotate right',
    'map.focusAria': 'Hide panels',
    'map.focusTip': 'Hide panels',
    'legend.drag': 'DRAG MAP',
    'legend.zoom': 'ZOOM',
    'legend.center': 'CENTER',
    'legend.newAgent': 'NEW AGENT',
    'legend.briefing': 'BRIEFING',
    'legend.features': 'FEATURES',
    'hud.logsAria': 'Open logs',
    'hud.restorePanels': 'SHOW PANELS',
    // City / 3D office
    'city.room.CMD': 'Command Room',
    'city.room.REC': 'Recon Room',
    'city.room.R': 'Meeting Room',
    'city.room.A': 'Open Space A',
    'city.room.B': 'Open Space B',
    'city.room.C': 'Open Space C',
    'city.room.LAB': 'Lab',
    'city.room.WAR': 'War Room',
    'city.life.meeting': 'MEETING',
    'city.life.visit': 'CHAT',
    'city.life.call': 'ON CALL',
    'city.life.pause': 'BREAK',
    'city.move.title': 'MOVING {name}',
    'city.move.pickDesk': 'Click an open desk',
    'city.move.pickHex': 'Click an open hex',
    'city.move.cancel': 'Cancel',
    'city.tip.desk': 'Desk {target} · {room} · {status}',
    'city.tip.current': 'current spot',
    'city.tip.currentCap': 'Current spot',
    'city.tip.free': 'open',
    'city.tip.freeSlot': 'Open slot',
    'city.tip.occupied': 'occupied',
    'city.tip.occupiedCap': 'Occupied',
    'city.tip.by': ' by {who}',
    // Bridge indicator
    'bridge.checking': 'CHECKING',
    'bridge.off': 'EXECUTION OFF',
    'bridge.missing': 'NOT FOUND',
    'bridge.disconnected': 'DISCONNECTED',
    'bridge.titleLive': 'Claude Code {version} at {path}. Click to configure.',
    'bridge.titleDefault': 'Click to configure Claude Code',
    // Settings modal
    'settings.title': 'WORKSPACE <span class="word-tag">SETTINGS</span>',
    'settings.subLive': 'CLAUDE CODE CONNECTED / {version}',
    'settings.subOff': 'LOCAL-FIRST / RUNTIME DISCONNECTED',
    'settings.tab.workspace': 'WORKSPACE',
    'settings.tab.claude': 'CLAUDE CODE',
    'settings.tab.settingsjson': 'SETTINGS.JSON',
    'settings.lang.title': 'Interface language',
    'settings.lang.desc': 'Language shown in menus, map controls, settings, and review panels.',
    'settings.lang.aria': 'Interface language',
    'settings.lang.pt-BR': 'Português (Brasil)',
    'settings.lang.en': 'English',
    'settings.motion.title': 'Motion and transmissions',
    'settings.motion.desc': 'Interface animations, active markers, and route packets. Respects the system reduced-motion preference.',
    'settings.quality.title': 'High-quality city graphics',
    'settings.quality.desc': 'Soft shadows, ambient occlusion, and bloom in the hex city. Turn off on slower machines; it also scales down automatically on slow frames.',
    'settings.planet.title': 'Planet mode city',
    'settings.planet.desc': 'Turns the hex city into a 3D planet: drag to spin the globe and inspect agents on the far side. Requires WebGL.',
    'settings.speed.title': 'Step interval',
    'settings.speed.desc': 'Delay between agent steps. In demo mode, controls the duration of each simulated step.',
    'settings.export.title': 'Export workspace',
    'settings.export.desc': 'JSON backup containing agents, portraits, prompts, projects, features, history, and runtime settings.',
    'settings.export.btn': 'Export',
    'settings.import.title': 'Import backup',
    'settings.import.desc': 'Restores a JSON backup (exported or from <code>data/legacy-json</code>) after confirmation. Replaces current data{saved}.',
    'settings.import.saved': ', which remains in saved snapshots',
    'settings.import.btn': 'Import',
    'settings.reset.title': 'Reset workspace',
    'settings.reset.desc': 'Clears changes in this workspace and restores the Atlas Commerce sample project.',
    'settings.reset.btn': 'Reset',
    'settings.testConn': 'Test connection',
    'settings.saveRuntime': 'Save settings',
    // Review & rework
    'review.approve': 'Approve delivery',
    'review.approveDemo': 'Approve delivery / demo',
    'review.rework': 'Request changes',
    'review.toastApproved': 'Delivery approved. Dependencies unlocked.',
    'review.toastApprovedDemo': 'Demo delivery approved. Dependencies unlocked.',
    'review.toastRework': 'Feature returned for adjustments.',
    'rework.title': 'REQUEST <span class="word-tag">CHANGES</span>',
    'rework.notesLabel': 'NOTES / WHAT TO ADJUST',
    'rework.notesPlaceholder': 'Describe the expected adjustments for this delivery...',
    'rework.stepLabel': 'RESUME FROM STEP',
    'rework.keepContext': 'Keep context and previous route deliverables',
    'rework.useResume': 'Resume Claude Code session (--resume) when available for the step',
    'rework.submit': 'Send back for changes',
  },
};

export function normalizeLang(v) {
  return v === 'pt-BR' ? 'pt-BR' : 'en';
}

export function lang() {
  return currentLang;
}

export function setLang(next) {
  currentLang = normalizeLang(next);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  return currentLang;
}

export function t(key, vars = null) {
  const dict = STRINGS[currentLang] || STRINGS.en;
  let out = dict[key] ?? STRINGS.en[key] ?? STRINGS['pt-BR'][key] ?? key;
  if (vars && typeof vars === 'object') {
    out = out.replace(/\{([A-Za-z0-9_]+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  }
  return out;
}

export function applyShellI18n() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  if (document.documentElement) document.documentElement.lang = currentLang;
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll('[data-i18n-html]')) {
    el.innerHTML = t(el.dataset.i18nHtml);
  }
  for (const el of document.querySelectorAll('[data-i18n-aria]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  }
}
