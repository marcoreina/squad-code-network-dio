import { CATALOG } from 'catalog:agents';
import { defaultConventions } from './conventions-ui.js';
import { $, E, id, toast } from './dom.js';
import { firstFreeDesk, nearestFreeHex, takenDesks, takenHexes, validHex } from './grid.js';
import { lang, roleGroupLabel, roleName, t } from './i18n.js';
import { icon } from './icons.js';
import { log, state, ui } from './state.js';
import { editorTab, openAgentEditor } from './views.js';

// Roles live in catalog/roles/*.md (compiled by scripts/catalog.mjs): every specialty has a default codename and portrait.
export const ROLES=CATALOG.roles;
export const SCOPES={setup:'Project setup',fullstack:'Full-stack',backend:'Backend',frontend:'Frontend',architect:'Architecture',po:'Product',qa:'Quality'};
// Specialties removed when the squad was narrowed to software development; old data is migrated.
export const ROLE_GROUPS=[['leadership',['commander','pm']],['product',['po','designer']],['engineering',['architect','backend','frontend','mobile','qa','dba','dotnet','java','node','react','angular']],['platform',['devops','security','data']],['docs',['docs']],['other',['custom']]];
export const roleOf=a=>ROLES[a?.role]||ROLES.custom;
export const roleLabel=a=>a?.specialty||roleName(a?.role||'custom');
export const roleShort=a=>a?.specialty?(a.specialty.normalize('NFD').replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase()||roleOf(a).short):roleOf(a).short;
// Default portraits of PO / ARC / BE / FE / QA now come from the avatar gallery (the old role photos were removed).
export const ROLE_DEFAULT_PORTRAIT={po:'avatar-delta',architect:'avatar-bishop',backend:'avatar-recharger',frontend:'avatar-katana',qa:'avatar-spectral'};
// Identity photo of every template agent (compiled from `avatar:` front matter in catalog/agents/**/*.md and catalog/roles/*.md).
export const TEMPLATE_AVATARS=CATALOG.avatars;
export const templateAvatarKey=a=>TEMPLATE_AVATARS[a?.template]?a.template:TEMPLATE_AVATARS[a?.name]?a.name:'';
export const templatePortrait=a=>PORTRAITS[TEMPLATE_AVATARS[templateAvatarKey(a)]]||'';
// Agents created from scratch take the photo of their specialty's default agent (FORGE, PRISM, MOTHER WOLF…).
export const rolePortrait=role=>{const k=ROLES[role]?.portrait;return PORTRAITS[TEMPLATE_AVATARS[ROLES[role]?.name]]||PORTRAITS[ROLE_DEFAULT_PORTRAIT[k]||k]||PORTRAITS[ROLE_DEFAULT_PORTRAIT[role]]||PORTRAITS[role]||PORTRAITS[ROLE_DEFAULT_PORTRAIT.backend];};
export const roleOptions=selected=>ROLE_GROUPS.map(([group,keys])=>`<optgroup label="${E(roleGroupLabel(group))}">${keys.map(key=>`<option value="${key}" ${selected===key?'selected':''}>${E(roleName(key))}</option>`).join('')}</optgroup>`).join('');
export const CODENAME_RE=/^[\p{L}\p{N}][\p{L}\p{N} -]{1,31}$/u;
// Random codename pool for the studio's dice button (tactical callsigns).
export const CODENAMES=['NOMAD','WRAITH','SPECTRE','BANSHEE','HAVOC','JACKAL','REAPER','VIPER','RAVEN','COBRA','WARDEN','PHANTOM','SHADE','TALON','ONYX','BISHOP','ROOK','MAVERICK','OUTLAW','RAMPART','BULWARK','VANDAL','SCALPEL','NEEDLE','SPARROW','HORNET','MANTIS','SCORPION','KODIAK','GRIZZLY','WOLFHOUND','BLOODHOUND','COYOTE','HYENA','LYNX','OCELOT','JAGUAR','CONDOR','KESTREL','HARRIER','OSPREY','VULTURE','MAGPIE','IRONCLAD','STEEL RAIN','DEAD EYE','GHOST SIX','ECHO ONE','BRAVO SIX','ZULU','FOXTROT','WHISKEY','OVERWATCH','PATHFINDER','LONGSHOT','CROSSHAIR','TRIGGER','BLACKOUT','BLACKJACK','DEADBOLT','LOCKDOWN','FALLOUT','AFTERSHOCK','TREMOR','RIPTIDE','UNDERTOW','MONSOON','TYPHOON','AVALANCHE','WILDFIRE','EMBER','CINDER','SULFUR','COBALT','TITANIUM','CHROME','MERCURY','CARBON','NITRO','UMBRA','CIPHER','RELIC','MIDNIGHT','LAZARUS','GRAVEDIGGER','NIGHTSHADE','HEMLOCK','BELLADONNA','WOLFSBANE','CERBERUS','HYDRA','GORGON','CHIMERA','BASILISK','KRAKEN','LEVIATHAN','GOLIATH','HALBERD','CLAYMORE','BEOWULF','ARCHANGEL','BLACKTHORN','BONESAW','BRIMSTONE','BUCKSHOT','BULLDOG','CALIBER','CARNAGE','CATACOMB','CHARON','COLDSTEEL','CORVUS','CROSSBOW','CUTLASS','DAGGER','DAMOCLES','DARKWATER','DEADFALL','DEADLOCK','DEMOLITION','DERVISH','DRAGOON','DRIFTER','DUSKWALKER','EXCALIBUR','EXODUS','FENRIR','FIRESTORM','FLATLINE','FROSTBITE','GALLOWS','GARGOYLE','GAUNTLET','GHOUL','GLADIUS','GRAVEL','GREYHOUND','GRIM','GUNSMOKE','HAILSTORM','HANGMAN','HARBINGER','HATCHET','HEADHUNTER','HELLHOUND','HIGHLANDER','HOLLOWPOINT','HURRICANE','ICEBREAKER','INFERNO','IRONSIDE','JAVELIN','JUGGERNAUT','KATANA','KEVLAR','KILLSWITCH','LANCER','LANDSLIDE','LOCKJAW','LONE WOLF','MACHETE','MAELSTROM','MARAUDER','MERCENARY','MIRAGE','MONGOOSE','MORTAR','MUSTANG','NEMESIS','NIGHTHAWK','NIGHTFALL','NIGHTWATCH','OBSIDIAN','OMEN','ORDNANCE','PALADIN','PANTHER','PARAGON','PHALANX','PIRANHA','PREDATOR','PROWLER','PYTHON','QUARRY','RAGNAROK','RAIDER','RAMROD','RANGER','RAPTOR','RATTLESNAKE','RAZORBACK','RECLUSE','REDLINE','REVENANT','RHINO','RICOCHET','ROGUE','ROUGHNECK','SABRE','SALVO','SAMURAI','SANDSTORM','SAVAGE','SCARECROW','SCAVENGER','SCIMITAR','SCORCH','SERPENT','SHRAPNEL','SHRIKE','SIDEWINDER','SILENCER','SKYFALL','SLEDGEHAMMER','SLINGSHOT','SNAKEBITE','SPARTAN','SPIKE','STALKER','STARLING','STILETTO','STINGRAY','STONEWALL','STORMBREAKER','STRYKER','SUNDOWN','TARANTULA','TEMPEST','THRESHER','THUNDERBOLT','TOMAHAWK','TORNADO','TOXIN','TRAPPER','TRIDENT','TUNGSTEN','UNDERTAKER','URCHIN','VALKYRIE','VENDETTA','VENOM','VERDICT','VORTEX','WARHOUND','WARLOCK','WARPATH','WARTHOG','WIDOWMAKER','WILDCAT','WINTERHAWK','WOLVERINE','WRECKER','YETI','ZEPHYR','ALPHA ONE','DELTA NINE','SIERRA TWO','TANGO DOWN','NOVEMBER','OSCAR MIKE','HOTEL ZERO','KILO SEVEN','VICTOR','YANKEE','ROMEO FIVE','LIMA','GOLF','INDIA','JULIET','QUEBEC','UNIFORM','X-RAY','CHARLIE','MIKE ONE','RED FOX','BLACK MAMBA','IRON WOLF','STEEL VIPER','SILENT OWL','DUST DEVIL','BLUE JAY','GREY WARDEN','NIGHT OWL','IRON MAIDEN','BLACK WIDOW','DARK HORSE','COLD FRONT','ZERO HOUR','LAST CALL','HIGH NOON','BLOOD MOON','DEEP SIX','WILD CARD','RED DAWN','ABYSS','ADDER','AEGIS','AFTERBURNER','ALBATROSS','ALCHEMIST','AMBUSH','ANACONDA','APACHE','APEX','ARBITER','ARGUS','ARSENAL','ASSASSIN','AXEMAN','BADGER','BALLISTA','BARRACUDA','BARRAGE','BASTION','BATTERING RAM','BAYONET','BEARCAT','BERSERKER','BLACKBIRD','BLACKFIN','BLACKHAWK','BLACKSMITH','BLADE','BLINDSIDE','BLOODLINE','BLOWTORCH','BOLTCUTTER','BOOMSLANG','BOUNTY','BRAWLER','BREACHER','BRONCO','BUCCANEER','BUSHMASTER','BUZZARD','CANNONBALL','CARACAL','CASTLE','CATAPULT','CENTURION','CHAINSAW','CHEETAH','CHUPACABRA','CLAWHAMMER','CLOCKWORK','COLDSNAP','COMANCHE','COMMANDO','CONVICT','COPPERHEAD','CORSAIR','COUGAR','CROWBAR','CRUSADER','CYCLONE','DARKSTAR','DEADMAN','DEADSHOT','DEATHSTALKER','DESPERADO','DETONATOR','DIAMONDBACK','DOBERMAN','DOOMSDAY','DRAGONFLY','DREADNOUGHT','DUSTOFF','EAGLE EYE','EARTHQUAKE','EIGHTBALL','ENFORCER','EXECUTIONER','FALCHION','FANG','FERAL','FIREFLY','FIREWALL','FLAK','FLASHBANG','FORTRESS','FREIGHT','FROGMAN','FUGITIVE','FURY','GARROTE','GATEKEEPER','GEIST','GENERAL','GHILLIE','GLACIER','GRAPPLE','GREMLIN','GRENADIER','GRIFFIN','GUARDIAN','GUNNER','GUNSLINGER','HACKSAW','HAMMERHEAD','HARPOON','HAWKEYE','HEATWAVE','HELLFIRE','HIGHWAYMAN','HONEY BADGER','HOODOO','HOWITZER','HUNTSMAN','ICEMAN','IMPALER','INQUISITOR','INTERCEPTOR','IRONHIDE','JACKHAMMER','JESTER','KAMIKAZE','KINGPIN','KINGSNAKE','KNUCKLES','KOMODO','LANDMINE','LANTERN','LASSO','LOCUST','LONGBOW','LOOKOUT','LUMBERJACK','MAGNUM','MAMBA','MANHUNTER','MARKSMAN','MARSHAL','MASTIFF','MATADOR','MEDUSA','MINOTAUR','MOCCASIN','MOHAWK','MOJAVE','MONARCH','MOONSHINE','MORNINGSTAR','MUMMY','NAPALM','NIGHTCRAWLER','NINJA','OUTRIDER','PANZER','PARIAH','PELICAN','PEREGRINE','PHOENIX','PIKE','PILGRIM','PITBULL','PLAGUE','POLTERGEIST','POSSUM','PROWL','PUNISHER','QUICKSILVER','RAMPAGE','RATCHET','RAZOR','REBEL','RECON','REDBACK','REDCAP','RENEGADE','RIFLEMAN','RIOT','ROADKILL','ROCKSLIDE','RONIN','ROTTWEILER','RUSTBUCKET','SAWBLADE','SCOUT','SEAWOLF','SHADOWFAX','SHARPSHOOTER','SHERIFF','SHOTGUN','SIEGE','SKINWALKER','SKULLCAP','SLATE','SLEEPER','SMOKEJUMPER','SNAPDRAGON','SNIPER','SOLDIER','SPARTACUS','SPECTER','SPITFIRE','SPOOK','STAMPEDE','STARFIRE','STEELHEART','STINGER','STORMCROW','STRIKER','SUNDANCE','SWAMP FOX','SWORDFISH','TACTICIAN','TARGE','TASKMASTER','TEMPLAR','TERMINUS','THUNDER','TIGERSHARK','TIMBERWOLF','TOMBSTONE','TORPEDO','TRACKER','TRAILBLAZER','TROJAN','TUNDRA','TURBINE','TUSKER','UNDERDOG','URSA','VAGABOND','VALOR','VIGILANTE','VOLCANO','VOODOO','WARBIRD','WARCRY','WARLORD','WATCHDOG','WEASEL','WHIPLASH','WHIRLWIND','WILDEBEEST','WINDMILL','WINGMAN','WOLFPACK','WOODPECKER','WYVERN','YELLOWJACKET','ZEALOT','ZEBRA','ZENITH','ZODIAC','ZOMBIE','ALPHA SIX','BRAVO TWO','CHARLIE NINE','DELTA ONE','ECHO FOUR','FOXTROT SIX','GOLF THREE','HOTEL NINE','INDIA TWO','JULIET SEVEN','KILO ONE','LIMA SIX','MIKE FOUR','NOVEMBER TEN','OSCAR ONE','PAPA BEAR','QUEBEC FIVE','ROMEO ONE','SIERRA SIX','TANGO SEVEN','UNIFORM TWO','VICTOR NINE','WHISKEY SIX','XRAY ONE','YANKEE FOUR','ZULU NINE','BLACK SITE','BLACK OPS','BLACK SHEEP','BLUE STEEL','BLUE THUNDER','BONE CRUSHER','BROKEN ARROW','CAPTAIN HOOK','CODE RED','COLD CASE','CRIMSON TIDE','DARK MATTER','DARK STAR','DEAD MANS HAND','DESERT FOX','DESERT HAWK','DEVIL DOG','DIRE WOLF','DRY ICE','FAST LANE','FINAL HOUR','FIRE ANT','GHOST RIDER','GOLDEN EYE','GRAVE ROBBER','GREEN BERET','GREY GHOST','HARD TARGET','HELL DIVER','HIGH JUMP','HOT SHOT','IRON CURTAIN','IRON FIST','IRON HORSE','IRON SIGHT','JUNKYARD DOG','KILL ZONE','KING COBRA','LAST STAND','LEAD FOOT','LONE STAR','MAD DOG','MOON DOG','NIGHT RIDER','NIGHT SHIFT','NO MERCY','OLD GUARD','PALE HORSE','POINT BLANK','RED ALERT','RED BARON','RED LION','ROAD WARRIOR','SAND VIPER','SEA SNAKE','SHADOW BOXER','SILENT NIGHT','SILVER FOX','SNOW LEOPARD','SPEC OPS','STEEL CURTAIN','STONE COLD','STORM FRONT','SUDDEN DEATH','SWIFT WIND','TIN MAN','TOP DOG','URBAN LEGEND','WAR PIG','WHITE RABBIT','WHITE WOLF','WILD BUNCH','WILD HORSE','WINTER WOLF','WOLF MOTHER','YELLOW DOG','ZERO DARK'];
export const codenameTaken=(name,exceptId)=>state.agents.some(x=>x.id!==exceptId&&x.name.toUpperCase()===name.toUpperCase());
Object.assign(SCOPES,{mobile:'Mobile',pm:'Project management',designer:'Design / UX',devops:'Infrastructure / DevOps',security:'Security',data:'Data / Pipelines',docs:'Documentation'});

export const STATUS={backlog:'To do',blocked:'Blocked',ready:'Ready',running:'Running',review:'In review',done:'Done'};
export const TOOLS=['Read','Glob','Grep','Edit','Write','Bash','WebFetch','WebSearch','NotebookEdit'];
export const TOOL_INFO={Read:'Read files',Glob:'Find files',Grep:'Search contents',Edit:'Edit files',Write:'Create files',Bash:'Shell commands',WebFetch:'Fetch web pages',WebSearch:'Web search',NotebookEdit:'Edit notebooks'};
export const PERMISSION_MODES={acceptEdits:'acceptEdits / edits files, denies the rest',plan:'plan / read-only and planning',auto:'auto / classifier decides',dontAsk:'dontAsk / denies anything needing approval',manual:'manual / default (headless denies prompts)',bypassPermissions:'bypassPermissions / NO CHECKS'};
export const EFFORTS=['','low','medium','high','xhigh','max'];
// Claude Code models for agents (docs: model-config / sub-agents): aliases follow the newest version, pinned IDs stay fixed.
// Groups for the studio select: [group, [[id, label, hint]]]. 'inherit' sends no --model (session / Claude Code default).
export const CLAUDE_MODELS=[
 ['Inherit',[['inherit','INHERIT','Inherits the session model (Claude Code default).']]],
 ['Always latest version',[['opus','OPUS','Opus: complex reasoning and architecture decisions.'],['sonnet','SONNET','Sonnet: everyday coding, fast and balanced.'],['haiku','HAIKU','Haiku: fast and cost-effective for simple tasks.'],['fable','FABLE','Fable: for the hardest, longest challenges.'],['best','BEST','Uses the most capable model available on the account.'],['opusplan','OPUSPLAN','Opus in plan mode and Sonnet in execution.'],['opus[1m]','OPUS 1M','Opus with a 1-million-token context window.'],['sonnet[1m]','SONNET 1M','Sonnet with a 1-million-token context window.']]]
];
export const CLAUDE_META_ALIASES=[['best','BEST','Uses the most capable model available on the account.'],['opusplan','OPUSPLAN','Opus in plan mode and Sonnet in execution.'],['opus[1m]','OPUS 1M','Opus with a 1-million-token context window.'],['sonnet[1m]','SONNET 1M','Sonnet with a 1-million-token context window.']];
export const EFFORT_INFO={'':['DEFAULT','Uses the model\'s default effort level.'],low:['LOW','Short, direct tasks with low latency.'],medium:['MEDIUM','Saves tokens by trading a bit of depth.'],high:['HIGH','Balanced cost and reasoning depth.'],xhigh:['XHIGH','Deeper reasoning, using more tokens.'],max:['MAX','Deepest reasoning; may have diminishing returns and overthink.']};
export const ADR_STATUS=['Proposed','Accepted','Rejected','Deprecated','Superseded'];
export function normalizeAdrStatus(s,fallback=''){
 const x=String(s||'').trim();if(ADR_STATUS.includes(x))return x;
 return({proposto:'Proposed',proposed:'Proposed',aceito:'Accepted',accepted:'Accepted',rejeitado:'Rejected',rejected:'Rejected',depreciado:'Deprecated',descartado:'Deprecated',deprecated:'Deprecated',substituido:'Superseded','substituído':'Superseded',superseded:'Superseded'})[x.toLowerCase()]||fallback;
}
export const AGENT_STAGES={discovery:{label:'Discovery',short:'IDEA'},identity:{label:'Identity',short:'IDENTITY'},prompt:{label:'Prompt & Tools',short:'PROMPT'},validation:{label:'Validation',short:'CHECK'},ready:{label:'Ready',short:'READY'}};
export const STAGE_ORDER=['discovery','identity','prompt','validation','ready'];
/* Every operation opens Sprint 01 with the project setup (F00, `setup: true`): the first feature of the first sprint and a dependency of
   every other feature, so nothing else runs before it is approved. It cannot be deleted nor leave the first sprint; ensureSetup keeps
   the rule on creation, on every save of a feature and on load/import (older operations get it in backlog). */
export const SETUP_FEATURE={title:'Project setup',scope:'setup',priority:'P0',
 description:'Prepare the project foundation inside the operation folder before any feature: folder structure, stack and dependencies defined in architecture and ADRs, lint, formatting and tests following the squad guidelines, build and run scripts, sample environment variables, and a README with step-by-step run instructions.',
 criteria:'The project installs and runs locally following the README.\nLint and tests pass, with at least one sample test.\nThe folder structure matches the architecture and ADRs.\nA .env.example exists with no secrets.\nNo feature business logic was implemented in this step.',
 tasks:'Create repository structure and install stack dependencies\nConfigure lint, formatting, and tests\nCreate build, run, and test scripts\nWrite README and .env.example'};
/* Ready-made agents for each position; picking one reuses the workspace agent with that codename or creates it. */
// Agent templates live in catalog/agents/**/*.md and are compiled into the bundle by scripts/build.mjs (scripts/catalog.mjs).
// Operator templates of one OP_CATEGORIES category; scripts/catalog.mjs also checks at build time that every category used here has templates.
const catalogOp=(key,allowEmpty=false)=>{const list=CATALOG.op[key]||[];if(!list.length&&!allowEmpty)throw new Error(`catalog/agents/op/${key}: no templates`);return list;};
export const AGENT_PRESETS={commander:CATALOG.commander,adr:CATALOG.adr,prd:CATALOG.prd,op:[]};
/* Operators are picked in two steps: category -> sub-specialist. The first preset of every category is its generalist. */
export const OP_CATEGORIES=[
 {key:'backend',label:'Backend',icon:'code',roles:['backend','node','java','dotnet'],description:'APIs, business rules, integrations, persistence, and BaaS.',presets:catalogOp('backend')},
 {key:'frontend',label:'Frontend',icon:'screen',roles:['frontend','react','angular'],description:'Interfaces, components, states, and accessibility.',presets:catalogOp('frontend')},
 {key:'dba',label:'Databases',icon:'database',roles:['dba'],description:'Modeling, migrations, queries, and data performance, from embedded SQLite to Supabase.',presets:catalogOp('dba')},
 {key:'devops',label:'DevOps / Cloud',icon:'server',roles:['devops'],description:'Builds, CI/CD, containers, infrastructure, and observability.',presets:catalogOp('devops')},
 {key:'qa',label:'QA / Testing',icon:'shield',roles:['qa'],description:'Review, testing, and acceptance criteria verification.',presets:catalogOp('qa')},
 {key:'mobile',label:'Mobile',icon:'phone',roles:['mobile'],description:'iOS and Android apps, offline mode, and device performance.',presets:catalogOp('mobile')},
 {key:'security',label:'Security',icon:'lock',roles:['security'],description:'Threats, vulnerabilities, authentication, and secrets.',presets:catalogOp('security')},
 {key:'data',label:'Data',icon:'chart',roles:['data'],description:'Pipelines, streaming, and data analytics.',presets:catalogOp('data')},
 {key:'design',label:'Design',icon:'palette',roles:['designer'],description:'Flows, wireframes, and accessible interfaces.',presets:catalogOp('design')},
 {key:'docs',label:'Documentation',icon:'book',roles:['docs'],description:'READMEs, guides, API docs, and changelogs.',presets:catalogOp('docs')},
 {key:'outros',label:'Other',icon:'sparkle',roles:['architect','po','pm','custom'],description:'Other workspace agents that can also operate.',presets:catalogOp('outros',true)}
];
AGENT_PRESETS.op=OP_CATEGORIES.flatMap(c=>c.presets);
export const opCategoryOf=role=>OP_CATEGORIES.find(c=>c.roles.includes(role))?.key||'outros';
// Portuguese (pt-BR) catalog texts paired by key with the English base above.
export const ROLES_PT=CATALOG.rolesPt;
export const SETUP_FEATURE_PT={title:'Setup do projeto',scope:'setup',priority:'P0',
 description:'Preparar a base do projeto na pasta da operação antes de qualquer feature: estrutura de pastas, stack e dependências definidas na arquitetura e nas ADRs, lint, formatação e testes conforme as diretrizes da squad, scripts de build e execução, variáveis de ambiente de exemplo e um README com o passo a passo para rodar.',
 criteria:'O projeto instala e roda localmente seguindo o README.\nLint e testes rodam com sucesso, com ao menos um teste de exemplo.\nA estrutura de pastas segue a arquitetura e as ADRs.\nExiste um .env.example sem segredos.\nNenhuma regra de negócio das features foi implementada nesta etapa.',
 tasks:'Criar a estrutura do repositório e instalar as dependências da stack\nConfigurar lint, formatação e testes\nCriar os scripts de build, execução e teste\nEscrever o README e o .env.example'};
export const PRESETS_PT=CATALOG.pt;
export function roleText(role,l=lang()){const r=ROLES[role]||ROLES.custom;return l==='pt-BR'&&ROLES_PT[role]?{...r,...ROLES_PT[role]}:r;}
export function roleDescription(role,l=lang()){return roleText(role,l).description;}
export function rolePrompt(role,l=lang()){return roleText(role,l).prompt;}
export function setupFeature(l=lang()){return l==='pt-BR'?SETUP_FEATURE_PT:SETUP_FEATURE;}
export function presetText(p,l=lang()){if(!p)return null;return l==='pt-BR'&&PRESETS_PT[p.name]?{...p,...PRESETS_PT[p.name]}:p;}
// Coding style lives in Guidelines (style-* subsets), never here.
export function presetPrompt(p,l=lang()){const pt=l==='pt-BR',lp=presetText(p,l),r=roleText(p.role,l);return r.prompt+(lp.style?' '+lp.style:'')+(lp.specialty?(pt?` Especialização: ${lp.specialty}. Prefira os padrões, as ferramentas e as boas práticas dessa stack.`:` Specialization: ${lp.specialty}. Prefer the standards, tools, and best practices of this stack.`):'');}
// SOUL of an agent: its template's soul (catalog codename), or the generic one.
export function soulKey(a){return AGENT_SOULS[a?.template]?a.template:AGENT_SOULS[a?.name]?a.name:'';}
export function defaultSoul(a,l=lang()){const cat=soulsFor(l),s=cat.agents[soulKey(a)];return s?{soul:s.soul,hellos:[...s.hellos]}:{soul:cat.generic.soul,hellos:genericHellos(a?.role,a?.specialty,l)};}
/* Template agents: the preset is found by the agent's `template` (kept across renames) or by its codename.
   Catalog presets first, then each specialty's default agent (e.g. PROPHET, the default architect). */
export function presetByName(n){
 if(!n)return null;
 const p=[...AGENT_PRESETS.commander,...AGENT_PRESETS.adr,...AGENT_PRESETS.prd,...AGENT_PRESETS.op].find(x=>x.name===n);if(p)return p;
 const e=Object.entries(ROLES).find(([,r])=>r.name===n);return e?{name:n,role:e[0]}:null;
}
export function agentTemplateOf(a){return presetByName(a?.template)||presetByName(a?.name);}
export function presetDefaults(p,l=lang()){
 const lp=presetText(p,l),r=roleText(p.role,l),d={name:p.name,role:p.role,specialty:lp.specialty||'',icon:p.icon||'',model:p.model||r.model,effort:p.effort||'',description:lp.description||r.description,prompt:presetPrompt(p,l),tools:['Read','Glob','Grep',...(['commander','architect','po','qa'].includes(p.role)?[]:['Edit','Write'])],image:'',template:p.name,...defaultSoul({name:p.name},l)};
 d.conventions=defaultConventions(d,p.conv,l);return d;
}
// "Restore default": refills the studio form with the template values; saving applies them, cancelling discards them.
export function restoreAgentDefaults(){
 const d=ui.draft;if(d?.kind!=='agent'||d.isNew)return;const p=agentTemplateOf(d.agent);if(!p)return;
 const def=presetDefaults(p),tab=$('.editor-tab.active')?.dataset.tab||'general';if(codenameTaken(def.name,d.agent.id))def.name=d.agent.name;
 openAgentEditor(d.agent.id,{draft:{...d.agent,...def}});editorTab(tab);
 toast(t('agent.restoreToast',{name:p.name}));
}
export function createPresetAgent(p,l=lang()){
 if(state.agents.length>=80){toast(t('agent.limitReached'),'error');return null;}
 const r=ROLES[p.role],a={id:id('agent'),...presetDefaults(p,l),nextId:'',productionStage:'ready',hex:null,linkId:'',desk:''};
 a.hex=nearestFreeHex(validHex(r.hex)?r.hex:{q:0,r:0},takenHexes(),0)||{q:0,r:0};a.desk=firstFreeDesk(takenDesks(),p.role);
 state.agents.push(a);log(t('log.agentRecruited',{name:a.name}),'agent',a.id);save();return a;
}
