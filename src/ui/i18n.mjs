/**
 * Interface translation for the terminal layer. The HUD is written in English (the DSC's working language);
 * this translates it in place as it renders: exact phrases from a dictionary, plus patterns for composed lines.
 * Names of people, places and worlds are never translated.
 */

const PT = {
  "DSC field kit · Solar System": "Kit de campo DSC · Sistema Solar", "Find a world or site": "Buscar mundo ou local",
  Party: "Grupo", PARTY: "GRUPO", "Show to all": "Mostrar a todos", "GM view": "Visão do mestre", Narrative: "Narrativa", "True scale": "Escala real",
  "Light ruler": "Régua de luz", "Plot course": "Traçar rota", "New site": "Novo local", "Add marker": "Marcador",
  Orbits: "Órbitas", Labels: "Rótulos", Grid: "Grade", Belts: "Cinturões", Sites: "Locais", "Light lag": "Atraso de luz",
  Routes: "Rotas", Factions: "Facções", Contacts: "Contatos", Threats: "Ameaças",
  "Campaign date": "Data da campanha", "1 day/s": "1 dia/s", "1 week/s": "1 semana/s", "30 days/s": "30 dias/s",
  Focus: "Foco", View: "Vista", System: "Sistema", Planetary: "Planetária", Approach: "Aproximação",
  Low: "Baixa", Medium: "Média", High: "Alta",
  "Log scale · rings at 1–50 AU · bodies enlarged": "Escala log · anéis de 1 a 50 UA · corpos ampliados",
  "True scale · 100 units per AU · bodies to size": "Escala real · 100 unidades por UA · corpos em tamanho real",
  Surface: "Superfície", Orbit: "Órbita", "Lagrange point": "Ponto de Lagrange", "Solar orbit": "Órbita solar", "Terminator rail": "Trilho do terminador",
  "Deep space": "Espaço profundo", Network: "Rede", "Session marker": "Marcador de sessão", "Unidentified signal": "Sinal não identificado",
  Hidden: "Oculto", Signal: "Sinal", hidden: "oculto", signal: "sinal", "· proposed": "· proposta", Redacted: "Tarjado",
  Population: "População", Position: "Posição", Brief: "Resumo", "GM note": "Nota do mestre", Centre: "Centralizar", "Measure light": "Medir luz",
  "Move party here": "Mover o grupo para cá", "Edit site": "Editar local", "Remove marker": "Remover marcador", "Party here": "Grupo aqui",
  "Proposed anchor": "Âncora proposta", "Solar Federation": "Federação Solar", Military: "Militar", Science: "Ciência", Faith: "Fé", Industry: "Indústria",
  Media: "Mídia", Culture: "Cultura", Activism: "Ativismo", Unaligned: "Sem facção", Free: "Livre", Networks: "Redes", Local: "Local",
  "Security assessment": "Avaliação de segurança", Planet: "Planeta", Moon: "Lua", "Dwarf planet": "Planeta anão", Star: "Estrela",
  "Route planner · flip-and-burn": "Planejador de rota · queima e virada", From: "De", To: "Para", "Choose…": "Escolher…", "Pick on the map…": "Escolha no mapa…",
  "One way": "Ida", "Round trip": "Ida e volta", "a question and its answer": "uma pergunta e sua resposta", Distance: "Distância", At: "Em",
  "The pulse on the map is sped up; the panel shows the true time.": "O pulso no mapa é acelerado; o painel mostra o tempo real.",
  "Send pulse": "Enviar pulso", Liner: "Liner", Courier: "Courier", Custom: "Livre", Acceleration: "Aceleração", "Your own burn": "Queima definida por você",
  "Commercial liner: about 0.02 g on average; Earth–Mars in 2–4 weeks": "Liner comercial: cerca de 0,02 g em média; Terra–Marte em 2 a 4 semanas",
  "Fast courier; crew comfortable at a tenth of a g": "Courier rápido; tripulação confortável a um décimo de g",
  "Military burn: a full g, all the way": "Queima militar: 1 g do começo ao fim",
  Travel: "Viagem", Depart: "Partida", Flip: "Virada", Arrive: "Chegada", "Peak speed": "Velocidade máxima", "Lag on arrival": "Atraso na chegada",
  "turn over at mid-distance and brake": "vira no meio do caminho e freia", "Preview trip": "Prévia da viagem", "Stop preview": "Parar prévia",
  "Go to arrival": "Ir para a chegada", "Depart now": "Partir agora", "Apply trip": "Aplicar viagem",
  Name: "Nome", Faction: "Facção", "Players see": "Os jogadores veem", "Brief (players)": "Resumo (jogadores)", Anchor: "Âncora", World: "Mundo",
  "Latitude (°N)": "Latitude (°N)", "Longitude (°E)": "Longitude (°L)", "Altitude (km)": "Altitude (km)", "Inclination (°)": "Inclinação (°)",
  "Node (°)": "Nó (°)", "Phase (°)": "Fase (°)", "Over longitude (°E)": "Sobre a longitude (°L)", "Synchronous (stays over one longitude)": "Síncrona (fica sobre uma longitude)",
  Point: "Ponto", Of: "De", "Sun and this world": "Sol e este mundo", "Distance from the Sun (AU)": "Distância do Sol (UA)", Eccentricity: "Excentricidade",
  "Longitude at J2000 (°)": "Longitude em J2000 (°)", "Fixed point": "Ponto fixo", "No marker (network)": "Sem marcador (rede)",
  Revealed: "Revelado", "Signal (redacted marker)": "Sinal (marcador tarjado)", "Hidden (GM only)": "Oculto (só o mestre)",
  "Proposed anchor (not yet canon)": "Âncora proposta (ainda não canônica)", "Site editor · GM": "Editor de locais · mestre",
  Save: "Salvar", Cancel: "Cancelar", Delete: "Apagar",
  "Changes show on the map as you make them; players see nothing until you save.": "As mudanças aparecem no mapa enquanto você edita; os jogadores só veem depois de salvar.",
  "Back 30 days": "Voltar 30 dias", "Back 1 day": "Voltar 1 dia", "Forward 1 day": "Avançar 1 dia", "Forward 30 days": "Avançar 30 dias",
  "Run time": "Rodar o tempo", "Pause time": "Pausar o tempo", Speed: "Velocidade", "Back to the campaign date": "Voltar à data da campanha",
  "Type a date": "Digitar uma data", "Rendering quality": "Qualidade de desenho", "Close dossier": "Fechar dossiê", Close: "Fechar",
  "Send this view to every player": "Enviar esta vista para todos os jogadores", "Switch between your view and what players see": "Alternar entre a sua vista e a dos jogadores",
  "Move the party to the destination and advance the world clock": "Mover o grupo para o destino e avançar o relógio do mundo",
  "Depart at the map's current date": "Partir na data atual do mapa", "Arrives with the Solar Line (stage 5)": "Chega com a Solar Line (etapa 5)",
  "Swap origin and destination": "Trocar origem e destino", "Find a world or site ": "Buscar mundo ou local"
};

const MONTHS = { FEB: "FEV", APR: "ABR", MAY: "MAI", AUG: "AGO", SEP: "SET", OCT: "OUT", DEC: "DEZ" };

/** Composed lines: [pattern, replacement]. */
const PT_PATTERNS = [
  [/^Site dossier · (.+)$/, "Dossiê do local · $1"],
  [/^World dossier · Planet$/, "Dossiê do mundo · Planeta"], [/^World dossier · Moon$/, "Dossiê do mundo · Lua"],
  [/^World dossier · Dwarf planet$/, "Dossiê do mundo · Planeta anão"], [/^World dossier · (.*)$/, "Dossiê do mundo · $1"],
  [/^Contacts on (.+)$/, "Contatos em $1"], [/^Burn (.+) g$/, "Queima $1 g"],
  [/^one way from (.+) · (.+) round trip$/, "ida a partir de $1 · $2 ida e volta"],
  [/^same world as (.+), a fraction of a second$/, "mesmo mundo que $1, uma fração de segundo"],
  [/^flip at (.+) · arrive (.+)$/, "virada em $1 · chegada $2"],
  [/^(\d+) moons?$/, (m, n) => `${n} lua${n === "1" ? "" : "s"}`],
  [/^(\d+) unidentified signals?$/, (m, n) => `${n} sina${n === "1" ? "l não identificado" : "is não identificados"}`],
  [/^(.+) million km$/, "$1 milhões de km"], [/^(.+) · changes as the worlds move$/, "$1 · muda conforme os mundos se movem"],
  [/^marks every day$/, "marcas a cada dia"], [/^marks every week$/, "marcas a cada semana"], [/^marks every 30 days$/, "marcas a cada 30 dias"],
  [/^(.+)% of light$/, "$1% da luz"], [/^from (.+)$/, "a partir de $1"],
  [/^The straight burn passes (.+) AU from the Sun\. Plan a dogleg\.$/, "A queima em linha reta passa a $1 UA do Sol. Planeje um desvio."],
  [/^Pick the origin: click a world or site, or search\. Esc cancels\.$/, "Escolha a origem: clique num mundo ou local, ou busque. Esc cancela."],
  [/^Pick the destination: click a world or site, or search\. Esc cancels\.$/, "Escolha o destino: clique num mundo ou local, ou busque. Esc cancela."],
  [/^Flip · day (.+)$/, "Virada · dia $1"], [/^Arrival · (.+)$/, "Chegada · $1"], [/^Ship · day (.+)$/, "Nave · dia $1"],
  [/^This world and (.+)$/, "Este mundo e $1"], [/^(.+) synchronous orbit, (.+)$/, "$1, órbita síncrona, $2"],
  [/^Own solar orbit, (.+) AU$/, "Órbita solar própria, $1 UA"], [/^(.+), on the dusk terminator$/, "$1, no terminador do anoitecer"],
  [/^(.+), on the dawn terminator$/, "$1, no terminador do amanhecer"], [/^(.+), distributed$/, "$1, distribuída"],
  [/^Planet textures: (.+)$/, "Texturas: $1"],
  [/^([\d.]+) days$/, "$1 dias"], [/^([\d.]+) months$/, "$1 meses"], [/^· View$/, "· Vista"]
];

const DICTS = { "pt-BR": { words: PT, patterns: PT_PATTERNS, months: MONTHS }, pt: { words: PT, patterns: PT_PATTERNS, months: MONTHS } };

/** Translate one string, or return it unchanged. */
export function translate(text, lang) {
  const d = DICTS[lang];
  if (!d || !text) return text;
  const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], core = text.trim();
  if (!core) return text;
  let out = d.words[core];
  if (out == null) for (const [re, rep] of d.patterns) if (re.test(core)) { out = core.replace(re, rep); break; }
  out ??= core;
  out = out.replace(/\b(\d{2}) (FEB|APR|MAY|AUG|SEP|OCT|DEC) (\d{4})\b/g, (m, a, mon, y) => `${a} ${d.months[mon]} ${y}`);
  return out === core ? text : lead + out + tail;
}

const ATTRS = ["title", "placeholder", "aria-label"];

function translateTree(node, lang) {
  if (node.nodeType === 3) { const t = translate(node.nodeValue, lang); if (t !== node.nodeValue) node.nodeValue = t; return; }
  if (node.nodeType !== 1) return;
  for (const a of ATTRS) { const v = node.getAttribute?.(a); if (v) { const t = translate(v, lang); if (t !== v) node.setAttribute(a, t); } }
  if (node.tagName === "INPUT" || node.tagName === "TEXTAREA") return;
  for (const c of node.childNodes) translateTree(c, lang);
}

/** Keep a subtree translated as it changes. Returns a stop function. Does nothing for English. */
export function translateLive(root, lang) {
  if (!DICTS[lang]) return () => {};
  translateTree(root, lang);
  const obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") translateTree(m.target, lang);
      else if (m.type === "attributes") translateTree(m.target, lang);
      else for (const n of m.addedNodes) translateTree(n, lang);
    }
  });
  obs.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  return () => obs.disconnect();
}
