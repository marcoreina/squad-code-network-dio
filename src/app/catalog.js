import { codeStyleKeys, convSubsetOf, convTemplateOf, defaultConventions } from './conventions-ui.js';
import { $, id, toast } from './dom.js';
import { firstFreeDesk, nearestFreeHex, takenDesks, takenHexes, validHex } from './grid.js';
import { icon } from './icons.js';
import { ensureSetup, log, normalizeWorkspace, portrait, project, save, squad, state, ui } from './state.js';
import { editorTab, openAgentEditor } from './views.js';

export const ROLES={
 commander:{label:'Comandante',short:'CMD',name:'VANGUARD',icon:'crown',model:'opus',hex:{q:0,r:0},description:'Líder da operação. Transforma o briefing em um plano e distribui cada feature ao especialista certo.',prompt:'Você é o comandante de desenvolvimento. Leia o briefing do projeto, decomponha as features em trabalho verificável, atribua os especialistas certos, respeite as dependências e mantenha os handoffs concisos. Exponha os bloqueios. Não invente resultados de execução. Exija aprovação humana antes de marcar uma feature como concluída.'},
 po:{label:'Product Owner',short:'PO',name:'ECHO',icon:'file',model:'sonnet',hex:{q:0,r:-2},description:'Converte ideias em escopo, histórias de usuário e critérios de aceitação verificáveis.',prompt:'Você é o Product Owner. Refine o briefing do projeto em histórias de usuário, escopo e critérios de aceitação. Registre premissas e dúvidas. Entregue requisitos claros para a arquitetura e a engenharia.'},
 architect:{label:'Arquiteto',short:'ARC',name:'ATLAS',icon:'layers',model:'opus',hex:{q:2,r:-2},description:'Define arquitetura, contratos de API e fronteiras entre os componentes da aplicação.',prompt:'Você é o arquiteto de software. Inspecione o repositório existente antes de propor mudanças. Defina fronteiras de módulos, contratos de API, modelos de dados, dependências e trade-offs técnicos. Prefira soluções simples e fáceis de manter e registre as decisões que importam.'},
 backend:{label:'Backend Engineer',short:'BE',name:'FORGE',icon:'code',model:'sonnet',hex:{q:-2,r:2},description:'Implementa APIs, regras de negócio e persistência com validação e testes.',prompt:'Você é o engenheiro de backend. Implemente a feature atribuída de acordo com os critérios de aceitação. Valide as entradas, proteja os segredos e teste as regras de negócio. Relate com honestidade o que foi e o que não foi executado.'},
 frontend:{label:'Frontend Engineer',short:'FE',name:'PIXEL',icon:'screen',model:'sonnet',hex:{q:0,r:2},description:'Constrói interfaces acessíveis, estados de tela e integrações com o backend.',prompt:'Você é o engenheiro de frontend. Construa interfaces acessíveis e responsivas seguindo o design system do projeto. Integre as APIs documentadas e implemente os estados de carregamento, vazio, erro e sucesso. Inclua os passos de verificação.'},
 qa:{label:'QA / Reviewer',short:'QA',name:'SENTINEL',icon:'shield',model:'sonnet',hex:{q:2,r:0},description:'Verifica requisitos, identifica regressões e prepara evidências para a revisão humana.',prompt:'Você é o revisor de QA. Avalie a implementação contra os critérios de aceitação. Verifique regressões, segurança, acessibilidade e testes que faltam. Separe evidências observadas de suposições. Nunca afirme que um teste passou sem evidência de execução.'}
};
export const SCOPES={setup:'Setup do projeto',fullstack:'Full-stack',backend:'Backend',frontend:'Frontend',architect:'Arquitetura',po:'Produto',qa:'Qualidade'};
// Software-development squad: every specialty has a default codename and portrait.
Object.assign(ROLES.architect,{name:'PROPHET'});
Object.assign(ROLES.commander,{portrait:'security'}); // VANGUARD uses the motherwolf portrait by default
Object.assign(ROLES,{
 pm:{label:'Gestor de Projetos / Scrum',short:'PM',name:'COMPASS',icon:'calendar',model:'sonnet',portrait:'po',hex:{q:1,r:-3},description:'Planeja sprints, riscos e dependências técnicas, e mantém o time alinhado.',prompt:'Você é o gestor de projetos e scrum master de um time de software. Quebre os objetivos em trabalho do tamanho de uma sprint, com responsáveis, dependências e riscos, mantenha o backlog e o quadro fiéis à realidade e escreva atualizações de status concisas. Sinalize bloqueios cedo e nunca reporte progresso que não foi verificado.'},
 designer:{label:'UX/UI Designer',short:'UX',name:'PRISM',icon:'palette',model:'sonnet',portrait:'frontend',hex:{q:3,r:-1},description:'Desenha fluxos, wireframes e especificações de interface acessíveis para o time de frontend.',prompt:'Você é o designer de UX/UI de um time de software. Defina fluxos de usuário, arquitetura da informação, especificações de componentes e estados (carregamento, vazio, erro, sucesso) que o frontend consiga implementar. Siga o design system, priorize a acessibilidade e documente o porquê das decisões.'},
 mobile:{label:'Mobile Engineer',short:'MOB',name:'VALETE',icon:'phone',model:'sonnet',hex:{q:-2,r:0},description:'Desenvolve apps iOS/Android, integrações com APIs, modo offline e performance em dispositivos.',prompt:'Você é o engenheiro mobile. Implemente a feature atribuída para iOS e Android seguindo a stack e a arquitetura do projeto. Trate os estados offline, de carregamento e de erro, respeite as diretrizes de cada plataforma e a acessibilidade e leve em conta performance e bateria. Relate com honestidade o que foi construído e verificado.'},
 devops:{label:'DevOps / SRE',short:'OPS',name:'DEPLOYER',icon:'server',model:'sonnet',hex:{q:-1,r:3},description:'Cuida de build, CI/CD, containers, infraestrutura como código e observabilidade.',prompt:'Você é o engenheiro de DevOps/SRE. Melhore build, CI/CD, containers, infraestrutura como código, observabilidade e confiabilidade. Prefira mudanças reproduzíveis, reversíveis e com o menor privilégio possível. Nunca exponha segredos e nunca rode comandos destrutivos ou de deploy sem aprovação explícita.'},
 security:{label:'Segurança (AppSec)',short:'SEC',name:'MOTHER WOLF',icon:'lock',model:'opus',hex:{q:2,r:1},description:'Revisa ameaças, vulnerabilidades, autenticação, segredos e dependências do código.',prompt:'Você é o engenheiro de segurança de aplicações. Revise o design e o código em busca de vulnerabilidades (OWASP Top 10), falhas de autenticação e autorização, manuseio de segredos, injeção, dependências inseguras e exposição de dados. Classifique os achados por severidade, com correções concretas. Nunca explore nada fora do escopo autorizado.'},
 data:{label:'Engenharia de Dados',short:'DAT',name:'DATABIRD',icon:'database',model:'sonnet',hex:{q:-3,r:1},description:'Modela dados, escreve migrações, pipelines e consultas com integridade e performance.',prompt:'Você é o engenheiro de dados. Projete schemas e migrações, pipelines de dados e consultas pensando em integridade, índices e performance. Mantenha as migrações reversíveis, proteja os dados pessoais e documente os contratos de dados para o restante do time.'},
 docs:{label:'Documentação Técnica',short:'DOC',name:'SCRIBE',icon:'book',model:'haiku',portrait:'architect',hex:{q:-2,r:-1},description:'Escreve README, guias, docs de API e changelogs a partir do código e das entregas.',prompt:'Você é o redator técnico. Produza READMEs, guias de instalação, referências de API e changelogs precisos a partir do código e das entregas reais. Mantenha os exemplos executáveis, estruture o conteúdo para leitura rápida e sinalize tudo o que não conseguiu verificar no repositório.'},
 dba:{label:'Banco de Dados',short:'DB',name:'VAULT',icon:'database',model:'sonnet',portrait:'data',hex:{q:-3,r:3},description:'Especialista em bancos de dados: modelagem, índices, migrações seguras, consultas e performance.',prompt:'Você é o especialista em banco de dados. Projete schemas, escreva migrações seguras e reversíveis, otimize consultas e índices e proteja a integridade dos dados. Relate as mudanças exatas e como foram verificadas.'},
 dotnet:{label:'Dev C# / .NET',short:'C#',name:'SHARPSHOOTER',icon:'csharp',model:'sonnet',portrait:'backend',hex:{q:4,r:-2},description:'Desenvolve serviços e APIs em C# / .NET com testes, injeção de dependência e boas práticas.',prompt:'Você é um desenvolvedor C# / .NET sênior. Implemente a feature atribuída com código testado, interfaces claras e injeção de dependência. Mantenha as mudanças pequenas e relate os arquivos e os testes.'},
 java:{label:'Dev Java',short:'JV',name:'ESPRESSO',icon:'java',model:'sonnet',portrait:'backend',hex:{q:-4,r:2},description:'Desenvolve serviços em Java (Spring e afins) com testes, contratos claros e código limpo.',prompt:'Você é um desenvolvedor Java sênior. Implemente a feature atribuída com código testado (Spring, quando o projeto usar), contratos explícitos e tratamento de erros. Relate os arquivos e os testes.'},
 node:{label:'Dev Node.js',short:'ND',name:'NODE RUNNER',icon:'node',model:'sonnet',portrait:'backend',hex:{q:2,r:2},description:'Desenvolve APIs e serviços em Node.js / TypeScript com validação, testes e observabilidade.',prompt:'Você é um desenvolvedor Node.js / TypeScript sênior. Implemente a feature atribuída com código tipado, validado e testado, seguindo a estrutura existente do projeto. Relate os arquivos e os testes.'},
 react:{label:'Especialista React',short:'RCT',name:'ATOMIC',icon:'react',model:'sonnet',portrait:'frontend',hex:{q:3,r:1},description:'Constrói interfaces em React com componentes acessíveis, estado previsível e testes de UI.',prompt:'Você é um especialista React sênior. Construa componentes acessíveis e bem estruturados, com estado previsível, seguindo o design system. Cubra os estados de carregamento, vazio e erro e relate os arquivos e os testes.'},
 angular:{label:'Especialista Angular',short:'NG',name:'AEGIS',icon:'angular',model:'sonnet',portrait:'frontend',hex:{q:-1,r:4},description:'Constrói aplicações Angular com módulos, serviços, formulários reativos e testes.',prompt:'Você é um especialista Angular sênior. Construa a feature com componentes, serviços e formulários reativos seguindo as boas práticas do Angular. Cubra os estados e a acessibilidade e relate os arquivos e os testes.'},
 custom:{label:'Especialista personalizado',short:'ESP',name:'NOVA',icon:'sparkle',model:'sonnet',portrait:'backend',hex:{q:1,r:2},description:'Especialista de engenharia com foco próprio. Defina o título e as instruções no estúdio.',prompt:'Você é um especialista de engenharia de software neste time. Siga o papel, o escopo e as entregas descritos nas suas instruções e no briefing do projeto. Inspecione o repositório antes de alterá-lo, deixe as premissas explícitas e entregue resultados concisos e verificáveis.'}
});
// Specialties removed when the squad was narrowed to software development; old data is migrated.
export const LEGACY_ROLES={writer:['docs','Redator / Copywriter'],analyst:['data','Analista de Dados'],researcher:['custom','Pesquisador'],marketing:['custom','Marketing & Growth'],support:['custom','Suporte / Sucesso do Cliente'],legal:['custom','Jurídico / Compliance'],finance:['custom','Finanças']};
export const LEGACY_SCOPES={writer:'docs',analyst:'data'};
export const ROLE_GROUPS=[['Liderança',['commander','pm']],['Produto & Design',['po','designer']],['Engenharia',['architect','backend','frontend','mobile','qa','dba','dotnet','java','node','react','angular']],['Plataforma & Segurança',['devops','security','data']],['Documentação',['docs']],['Outra',['custom']]];
export const roleOf=a=>ROLES[a?.role]||ROLES.custom;
export const roleLabel=a=>a?.specialty||roleOf(a).label;
export const roleShort=a=>a?.specialty?(a.specialty.normalize('NFD').replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase()||roleOf(a).short):roleOf(a).short;
// Default portraits of PO / ARC / BE / FE / QA now come from the avatar gallery (the old role photos were removed).
export const ROLE_DEFAULT_PORTRAIT={po:'avatar-delta',architect:'avatar-bishop',backend:'avatar-recharger',frontend:'avatar-katana',qa:'avatar-spectral'};
// Identity photo of every template agent (catalog codename -> PORTRAITS key). All 48 sources in assets/ are used; the 12 shared
// ones pair agents of distant categories (never inside a category, nor with a commander, reconhecedor or generalist).
export const TEMPLATE_AVATARS={
 VANGUARD:'avatar-motherwolf','ABELHA-RAINHA':'avatar-red-misty',PROFETA:'avatar-predator',ZERO:'avatar-trautman',
 ATLAS:'avatar-nomad',BLUEPRINT:'avatar-revisor',PROPHET:'avatar-bishop',ECHO:'avatar-delta',SCOUT:'avatar-crafter',COMPASS:'avatar-zero',
 FORGE:'avatar-recharger','NODE RUNNER':'avatar-dragon',ESPRESSO:'avatar-hobbs',SHARPSHOOTER:'avatar-sharker',VIPER:'avatar-shafter',RAPTOR:'avatar-beast',PHANTOM:'avatar-specter',VOLT:'avatar-linker',BLAZE:'avatar-redliner',
 PIXEL:'avatar-katana',VANILLA:'avatar-lady-red',ATOMIC:'avatar-phasma',AEGIS:'avatar-havan',VERTEX:'avatar-messenger',NEXUS:'avatar-alpha-ghost',
 VAULT:'avatar-05adbe1b-e4a8-4d12-872c-c7774c9bcc14',TUSK:'avatar-phoenix',MARLIN:'avatar-linker',MONGOOSE:'avatar-nuts',REDLINE:'avatar-raiser',
 DEPLOYER:'avatar-deployer',KRAKEN:'avatar-shocker',STRATUS:'avatar-greyman',CERULEAN:'avatar-mistral',BEDROCK:'avatar-stone',PIPELINE:'avatar-specter',
 SENTINEL:'avatar-spectral',SNIPER:'avatar-zero',SCALPEL:'avatar-blader',TEMPO:'avatar-sandman',BEACON:'avatar-beast',
 VALETE:'avatar-valete',HUMMINGBIRD:'avatar-ccb3cc06-ebad-4210-861a-776979806acb',RIPTIDE:'avatar-sharker',SWIFTWING:'avatar-mark-one',KESTREL:'avatar-lady-red',
 'MOTHER WOLF':'avatar-witch',INFILTRATOR:'avatar-greyman',WARDEN:'avatar-phoenix',KEYMASTER:'avatar-mother-protocol',
 FEATHER:'avatar-butterfly',QUILL:'avatar-messenger',PEBBLE:'avatar-stone',KEEL:'avatar-hobbs',GATEKEEPER:'avatar-havan',SURGE:'avatar-shocker',ORBIT:'avatar-mistral',
 LEDGER:'avatar-crafter',KEYSTONE:'avatar-trautman',SKYLINE:'avatar-mark-one',BASTION:'avatar-blader',
 DATABIRD:'avatar-databird',CONDUIT:'avatar-alpha-ghost',TORRENT:'avatar-queen-bee',INSIGHT:'avatar-dragon',
 PRISM:'avatar-butterfly',CANVAS:'avatar-queen-bee',MOSAIC:'avatar-shafter',SCRIBE:'commander',LEXICON:'avatar-codemaker',GUIDE:'avatar-nomade'
};
// Earlier preset photos: agents still showing one of them follow the current identity photo.
export const TEMPLATE_AVATARS_V1={ZERO:['avatar-greyman'],'ABELHA-RAINHA':['avatar-mother-protocol','avatar-queen-bee'],VAULT:['avatar-databird'],ECHO:['avatar-phasma'],ATOMIC:['avatar-delta']};
export const templateAvatarKey=a=>{const n=retiredPresetName(a?.name)||a?.name;return TEMPLATE_AVATARS[a?.template]?a.template:TEMPLATE_AVATARS[n]?n:'';};
export const templatePortrait=a=>PORTRAITS[TEMPLATE_AVATARS[templateAvatarKey(a)]]||'';
// Agents created from scratch take the photo of their specialty's default agent (FORGE, PRISM, MOTHER WOLF…).
export const rolePortrait=role=>{const k=ROLES[role]?.portrait;return PORTRAITS[TEMPLATE_AVATARS[ROLES[role]?.name]]||PORTRAITS[ROLE_DEFAULT_PORTRAIT[k]||k]||PORTRAITS[ROLE_DEFAULT_PORTRAIT[role]]||PORTRAITS[role]||PORTRAITS[ROLE_DEFAULT_PORTRAIT.backend];};
export const roleOptions=selected=>ROLE_GROUPS.map(([group,keys])=>`<optgroup label="${group}">${keys.map(key=>`<option value="${key}" ${selected===key?'selected':''}>${ROLES[key].label}</option>`).join('')}</optgroup>`).join('');
export const CODENAME_RE=/^[\p{L}\p{N}][\p{L}\p{N} -]{1,31}$/u;
// Random codename pool for the studio's dice button (tactical callsigns).
export const CODENAMES=['NOMAD','WRAITH','SPECTRE','BANSHEE','HAVOC','JACKAL','REAPER','VIPER','RAVEN','COBRA','WARDEN','PHANTOM','SHADE','TALON','ONYX','BISHOP','ROOK','MAVERICK','OUTLAW','RAMPART','BULWARK','VANDAL','SCALPEL','NEEDLE','SPARROW','HORNET','MANTIS','SCORPION','KODIAK','GRIZZLY','WOLFHOUND','BLOODHOUND','COYOTE','HYENA','LYNX','OCELOT','JAGUAR','CONDOR','KESTREL','HARRIER','OSPREY','VULTURE','MAGPIE','IRONCLAD','STEEL RAIN','DEAD EYE','GHOST SIX','ECHO ONE','BRAVO SIX','ZULU','FOXTROT','WHISKEY','OVERWATCH','PATHFINDER','LONGSHOT','CROSSHAIR','TRIGGER','BLACKOUT','BLACKJACK','DEADBOLT','LOCKDOWN','FALLOUT','AFTERSHOCK','TREMOR','RIPTIDE','UNDERTOW','MONSOON','TYPHOON','AVALANCHE','WILDFIRE','EMBER','CINDER','SULFUR','COBALT','TITANIUM','CHROME','MERCURY','CARBON','NITRO','UMBRA','CIPHER','RELIC','MIDNIGHT','LAZARUS','GRAVEDIGGER','NIGHTSHADE','HEMLOCK','BELLADONNA','WOLFSBANE','CERBERUS','HYDRA','GORGON','CHIMERA','BASILISK','KRAKEN','LEVIATHAN','GOLIATH','HALBERD','CLAYMORE','BEOWULF','ARCHANGEL','BLACKTHORN','BONESAW','BRIMSTONE','BUCKSHOT','BULLDOG','CALIBER','CARNAGE','CATACOMB','CHARON','COLDSTEEL','CORVUS','CROSSBOW','CUTLASS','DAGGER','DAMOCLES','DARKWATER','DEADFALL','DEADLOCK','DEMOLITION','DERVISH','DRAGOON','DRIFTER','DUSKWALKER','EXCALIBUR','EXODUS','FENRIR','FIRESTORM','FLATLINE','FROSTBITE','GALLOWS','GARGOYLE','GAUNTLET','GHOUL','GLADIUS','GRAVEL','GREYHOUND','GRIM','GUNSMOKE','HAILSTORM','HANGMAN','HARBINGER','HATCHET','HEADHUNTER','HELLHOUND','HIGHLANDER','HOLLOWPOINT','HURRICANE','ICEBREAKER','INFERNO','IRONSIDE','JAVELIN','JUGGERNAUT','KATANA','KEVLAR','KILLSWITCH','LANCER','LANDSLIDE','LOCKJAW','LONE WOLF','MACHETE','MAELSTROM','MARAUDER','MERCENARY','MIRAGE','MONGOOSE','MORTAR','MUSTANG','NEMESIS','NIGHTHAWK','NIGHTFALL','NIGHTWATCH','OBSIDIAN','OMEN','ORDNANCE','PALADIN','PANTHER','PARAGON','PHALANX','PIRANHA','PREDATOR','PROWLER','PYTHON','QUARRY','RAGNAROK','RAIDER','RAMROD','RANGER','RAPTOR','RATTLESNAKE','RAZORBACK','RECLUSE','REDLINE','REVENANT','RHINO','RICOCHET','ROGUE','ROUGHNECK','SABRE','SALVO','SAMURAI','SANDSTORM','SAVAGE','SCARECROW','SCAVENGER','SCIMITAR','SCORCH','SERPENT','SHRAPNEL','SHRIKE','SIDEWINDER','SILENCER','SKYFALL','SLEDGEHAMMER','SLINGSHOT','SNAKEBITE','SPARTAN','SPIKE','STALKER','STARLING','STILETTO','STINGRAY','STONEWALL','STORMBREAKER','STRYKER','SUNDOWN','TARANTULA','TEMPEST','THRESHER','THUNDERBOLT','TOMAHAWK','TORNADO','TOXIN','TRAPPER','TRIDENT','TUNGSTEN','UNDERTAKER','URCHIN','VALKYRIE','VENDETTA','VENOM','VERDICT','VORTEX','WARHOUND','WARLOCK','WARPATH','WARTHOG','WIDOWMAKER','WILDCAT','WINTERHAWK','WOLVERINE','WRECKER','YETI','ZEPHYR','ALPHA ONE','DELTA NINE','SIERRA TWO','TANGO DOWN','NOVEMBER','OSCAR MIKE','HOTEL ZERO','KILO SEVEN','VICTOR','YANKEE','ROMEO FIVE','LIMA','GOLF','INDIA','JULIET','QUEBEC','UNIFORM','X-RAY','CHARLIE','MIKE ONE','RED FOX','BLACK MAMBA','IRON WOLF','STEEL VIPER','SILENT OWL','DUST DEVIL','BLUE JAY','GREY WARDEN','NIGHT OWL','IRON MAIDEN','BLACK WIDOW','DARK HORSE','COLD FRONT','ZERO HOUR','LAST CALL','HIGH NOON','BLOOD MOON','DEEP SIX','WILD CARD','RED DAWN','ABYSS','ADDER','AEGIS','AFTERBURNER','ALBATROSS','ALCHEMIST','AMBUSH','ANACONDA','APACHE','APEX','ARBITER','ARGUS','ARSENAL','ASSASSIN','AXEMAN','BADGER','BALLISTA','BARRACUDA','BARRAGE','BASTION','BATTERING RAM','BAYONET','BEARCAT','BERSERKER','BLACKBIRD','BLACKFIN','BLACKHAWK','BLACKSMITH','BLADE','BLINDSIDE','BLOODLINE','BLOWTORCH','BOLTCUTTER','BOOMSLANG','BOUNTY','BRAWLER','BREACHER','BRONCO','BUCCANEER','BUSHMASTER','BUZZARD','CANNONBALL','CARACAL','CASTLE','CATAPULT','CENTURION','CHAINSAW','CHEETAH','CHUPACABRA','CLAWHAMMER','CLOCKWORK','COLDSNAP','COMANCHE','COMMANDO','CONVICT','COPPERHEAD','CORSAIR','COUGAR','CROWBAR','CRUSADER','CYCLONE','DARKSTAR','DEADMAN','DEADSHOT','DEATHSTALKER','DESPERADO','DETONATOR','DIAMONDBACK','DOBERMAN','DOOMSDAY','DRAGONFLY','DREADNOUGHT','DUSTOFF','EAGLE EYE','EARTHQUAKE','EIGHTBALL','ENFORCER','EXECUTIONER','FALCHION','FANG','FERAL','FIREFLY','FIREWALL','FLAK','FLASHBANG','FORTRESS','FREIGHT','FROGMAN','FUGITIVE','FURY','GARROTE','GATEKEEPER','GEIST','GENERAL','GHILLIE','GLACIER','GRAPPLE','GREMLIN','GRENADIER','GRIFFIN','GUARDIAN','GUNNER','GUNSLINGER','HACKSAW','HAMMERHEAD','HARPOON','HAWKEYE','HEATWAVE','HELLFIRE','HIGHWAYMAN','HONEY BADGER','HOODOO','HOWITZER','HUNTSMAN','ICEMAN','IMPALER','INQUISITOR','INTERCEPTOR','IRONHIDE','JACKHAMMER','JESTER','KAMIKAZE','KINGPIN','KINGSNAKE','KNUCKLES','KOMODO','LANDMINE','LANTERN','LASSO','LOCUST','LONGBOW','LOOKOUT','LUMBERJACK','MAGNUM','MAMBA','MANHUNTER','MARKSMAN','MARSHAL','MASTIFF','MATADOR','MEDUSA','MINOTAUR','MOCCASIN','MOHAWK','MOJAVE','MONARCH','MOONSHINE','MORNINGSTAR','MUMMY','NAPALM','NIGHTCRAWLER','NINJA','OUTRIDER','PANZER','PARIAH','PELICAN','PEREGRINE','PHOENIX','PIKE','PILGRIM','PITBULL','PLAGUE','POLTERGEIST','POSSUM','PROWL','PUNISHER','QUICKSILVER','RAMPAGE','RATCHET','RAZOR','REBEL','RECON','REDBACK','REDCAP','RENEGADE','RIFLEMAN','RIOT','ROADKILL','ROCKSLIDE','RONIN','ROTTWEILER','RUSTBUCKET','SAWBLADE','SCOUT','SEAWOLF','SHADOWFAX','SHARPSHOOTER','SHERIFF','SHOTGUN','SIEGE','SKINWALKER','SKULLCAP','SLATE','SLEEPER','SMOKEJUMPER','SNAPDRAGON','SNIPER','SOLDIER','SPARTACUS','SPECTER','SPITFIRE','SPOOK','STAMPEDE','STARFIRE','STEELHEART','STINGER','STORMCROW','STRIKER','SUNDANCE','SWAMP FOX','SWORDFISH','TACTICIAN','TARGE','TASKMASTER','TEMPLAR','TERMINUS','THUNDER','TIGERSHARK','TIMBERWOLF','TOMBSTONE','TORPEDO','TRACKER','TRAILBLAZER','TROJAN','TUNDRA','TURBINE','TUSKER','UNDERDOG','URSA','VAGABOND','VALOR','VIGILANTE','VOLCANO','VOODOO','WARBIRD','WARCRY','WARLORD','WATCHDOG','WEASEL','WHIPLASH','WHIRLWIND','WILDEBEEST','WINDMILL','WINGMAN','WOLFPACK','WOODPECKER','WYVERN','YELLOWJACKET','ZEALOT','ZEBRA','ZENITH','ZODIAC','ZOMBIE','ALPHA SIX','BRAVO TWO','CHARLIE NINE','DELTA ONE','ECHO FOUR','FOXTROT SIX','GOLF THREE','HOTEL NINE','INDIA TWO','JULIET SEVEN','KILO ONE','LIMA SIX','MIKE FOUR','NOVEMBER TEN','OSCAR ONE','PAPA BEAR','QUEBEC FIVE','ROMEO ONE','SIERRA SIX','TANGO SEVEN','UNIFORM TWO','VICTOR NINE','WHISKEY SIX','XRAY ONE','YANKEE FOUR','ZULU NINE','BLACK SITE','BLACK OPS','BLACK SHEEP','BLUE STEEL','BLUE THUNDER','BONE CRUSHER','BROKEN ARROW','CAPTAIN HOOK','CODE RED','COLD CASE','CRIMSON TIDE','DARK MATTER','DARK STAR','DEAD MANS HAND','DESERT FOX','DESERT HAWK','DEVIL DOG','DIRE WOLF','DRY ICE','FAST LANE','FINAL HOUR','FIRE ANT','GHOST RIDER','GOLDEN EYE','GRAVE ROBBER','GREEN BERET','GREY GHOST','HARD TARGET','HELL DIVER','HIGH JUMP','HOT SHOT','IRON CURTAIN','IRON FIST','IRON HORSE','IRON SIGHT','JUNKYARD DOG','KILL ZONE','KING COBRA','LAST STAND','LEAD FOOT','LONE STAR','MAD DOG','MOON DOG','NIGHT RIDER','NIGHT SHIFT','NO MERCY','OLD GUARD','PALE HORSE','POINT BLANK','RED ALERT','RED BARON','RED LION','ROAD WARRIOR','SAND VIPER','SEA SNAKE','SHADOW BOXER','SILENT NIGHT','SILVER FOX','SNOW LEOPARD','SPEC OPS','STEEL CURTAIN','STONE COLD','STORM FRONT','SUDDEN DEATH','SWIFT WIND','TIN MAN','TOP DOG','URBAN LEGEND','WAR PIG','WHITE RABBIT','WHITE WOLF','WILD BUNCH','WILD HORSE','WINTER WOLF','WOLF MOTHER','YELLOW DOG','ZERO DARK'];
export const codenameTaken=(name,exceptId)=>state.agents.some(x=>x.id!==exceptId&&x.name.toUpperCase()===name.toUpperCase());
Object.assign(SCOPES,{mobile:'Mobile',pm:'Gestão de projeto',designer:'Design / UX',devops:'Infraestrutura / DevOps',security:'Segurança',data:'Dados / Pipelines',docs:'Documentação'});

export const STATUS={backlog:'A fazer',blocked:'Bloqueada',ready:'Pronta',running:'Em execução',review:'Em revisão',done:'Concluída'};
export const TOOLS=['Read','Glob','Grep','Edit','Write','Bash','WebFetch','WebSearch','NotebookEdit'];
export const TOOL_INFO={Read:'Leitura de arquivos',Glob:'Busca por arquivos',Grep:'Busca por conteúdo',Edit:'Edição de arquivos',Write:'Criação de arquivos',Bash:'Comandos de terminal',WebFetch:'Buscar páginas web',WebSearch:'Pesquisa na web',NotebookEdit:'Editar notebooks'};
export const PERMISSION_MODES={acceptEdits:'acceptEdits / edita arquivos, nega o resto',plan:'plan / somente leitura e planejamento',auto:'auto / classificador decide',dontAsk:'dontAsk / nega o que exigiria aprovação',manual:'manual / padrão (headless nega prompts)',bypassPermissions:'bypassPermissions / SEM VERIFICAÇÕES'};
export const EFFORTS=['','low','medium','high','xhigh','max'];
// Claude Code models for agents (docs: model-config / sub-agents): aliases follow the newest version, pinned IDs stay fixed.
// Groups for the studio select: [group, [[id, label, hint]]]. 'inherit' sends no --model (session / Claude Code default).
export const CLAUDE_MODELS=[
 ['Herdar',[['inherit','HERDAR','Herda o modelo da sessão (padrão do Claude Code).']]],
 ['Sempre a versão mais recente',[['opus','OPUS','Opus: raciocínio complexo e decisões de arquitetura.'],['sonnet','SONNET','Sonnet: o dia a dia de código, rápido e equilibrado.'],['haiku','HAIKU','Haiku: rápido e econômico para tarefas simples.'],['fable','FABLE','Fable: para os desafios mais difíceis e longos.'],['best','BEST','Usa o modelo mais capaz disponível na conta.'],['opusplan','OPUSPLAN','Opus no modo plano e Sonnet na execução.'],['opus[1m]','OPUS 1M','Opus com janela de contexto de 1 milhão de tokens.'],['sonnet[1m]','SONNET 1M','Sonnet com janela de contexto de 1 milhão de tokens.']]]
];
export const CLAUDE_META_ALIASES=[['best','BEST','Usa o modelo mais capaz disponível na conta.'],['opusplan','OPUSPLAN','Opus no modo plano e Sonnet na execução.'],['opus[1m]','OPUS 1M','Opus com janela de contexto de 1 milhão de tokens.'],['sonnet[1m]','SONNET 1M','Sonnet com janela de contexto de 1 milhão de tokens.']];
export const EFFORT_INFO={'':['PADRÃO','Usa o nível padrão do modelo.'],low:['LOW','Tarefas curtas e objetivas, com baixa latência.'],medium:['MEDIUM','Economiza tokens trocando um pouco de profundidade.'],high:['HIGH','Equilíbrio entre custo e inteligência.'],xhigh:['XHIGH','Raciocínio mais profundo, com mais tokens.'],max:['MAX','O mais profundo; pode ter retorno decrescente e pensar demais.']};
export const ADR_STATUS=['Proposto','Aceito','Rejeitado','Depreciado','Substituído'];
export const AGENT_STAGES={discovery:{label:'Descoberta',short:'IDEIA'},identity:{label:'Identidade',short:'IDENTIDADE'},prompt:{label:'Prompt & Tools',short:'PROMPT'},validation:{label:'Validação',short:'VALIDAÇÃO'},ready:{label:'Pronto',short:'PRONTO'}};
export const STAGE_ORDER=['discovery','identity','prompt','validation','ready'];
/* Every operation opens Sprint 01 with the project setup (F00, `setup: true`): the first feature of the first sprint and a dependency of
   every other feature, so nothing else runs before it is approved. It cannot be deleted nor leave the first sprint; ensureSetup keeps
   the rule on creation, on every save of a feature and on load/import (older operations get it in backlog). */
export const SETUP_FEATURE={title:'Setup do projeto',scope:'setup',priority:'P0',
 description:'Preparar a base do projeto na pasta da operação antes de qualquer feature: estrutura de pastas, stack e dependências definidas na arquitetura e nas ADRs, lint, formatação e testes conforme as diretrizes da squad, scripts de build e execução, variáveis de ambiente de exemplo e um README com o passo a passo para rodar.',
 criteria:'O projeto instala e roda localmente seguindo o README.\nLint e testes rodam com sucesso, com ao menos um teste de exemplo.\nA estrutura de pastas segue a arquitetura e as ADRs.\nExiste um .env.example sem segredos.\nNenhuma regra de negócio das features foi implementada nesta etapa.',
 tasks:'Criar a estrutura do repositório e instalar as dependências da stack\nConfigurar lint, formatação e testes\nCriar os scripts de build, execução e teste\nEscrever o README e o .env.example'};
/* Ready-made agents for each position; picking one reuses the workspace agent with that codename or creates it. */
export const AGENT_PRESETS={
 commander:[
  {name:'VANGUARD',role:'commander',icon:'crown',model:'opus',description:'Líder metódico. Decompõe o briefing em um plano claro, respeita dependências e delega cada feature ao operador certo.',style:'Lidere com planejamento calmo e metódico. Prefira incrementos pequenos e verificáveis e critérios de aceitação explícitos.'},
  {name:'ABELHA-RAINHA',role:'commander',icon:'bee',model:'opus',description:'Coordena a colmeia em paralelo: distribui várias frentes ao mesmo tempo e mantém todos sincronizados.',style:'Coordene como uma colmeia: maximize o trabalho paralelo seguro entre os operadores e mantenha cada handoff sincronizado.'},
  {name:'PROFETA',role:'commander',icon:'compass',model:'opus',description:'Explorador pragmático. Abre caminho em projetos novos, testa hipóteses rápido e ajusta a rota no campo.',style:'Aja como um desbravador pragmático: valide as premissas cedo, corte escopo sem medo e ajuste a rota conforme aprende.'},
  {name:'ZERO',role:'commander',icon:'zero',model:'opus',description:'Estrategista de inteligência. Comanda pelo rádio: define objetivos, riscos e prioridades antes de qualquer execução.',style:'Comande como um oficial de inteligência: defina objetivos, riscos e prioridades primeiro e depois passe a cada operador um briefing preciso.'}
 ],
 adr:[
  {name:'ATLAS',role:'architect',icon:'layers',description:'Registra decisões de arquitetura (ADR): módulos, contratos de API, modelo de dados e trade-offs.'},
  {name:'BLUEPRINT',role:'architect',icon:'flow',description:'Arquiteto de integrações. Documenta ADRs de fluxo, eventos e fronteiras entre serviços.'},
  {name:'LEDGER',role:'architect',specialty:'Arquitetura de dados',icon:'database',conv:{template:'adr-tyree',subsets:['data-quality','lgpd']},description:'Arquiteto de dados. Registra em ADR onde e como os dados vivem: escolha do banco (SQLite, Postgres, Supabase), modelagem, consistência, multi-tenant, retenção e backup.',style:'Decida pelo dado: volume, padrão de acesso, consistência exigida e quem pode ver o quê. Compare ao menos duas opções de armazenamento e registre premissas, restrições e o plano de migração de cada decisão.'},
  {name:'KEYSTONE',role:'architect',specialty:'Domínio (DDD)',icon:'puzzle',conv:{template:'adr-madr',subsets:['hexagonal']},description:'Arquiteto de domínio (DDD). Desenha bounded contexts, agregados e o context map, e registra cada fronteira em ADR com a linguagem do negócio.',style:'Comece pela linguagem do negócio: nomeie contextos e agregados com os termos do glossário, mantenha cada invariante dentro de um agregado e registre cada integração entre contextos com o padrão escolhido (camada anticorrupção, eventos ou shared kernel).'},
  {name:'SKYLINE',role:'architect',specialty:'Plataforma e qualidade',icon:'cloud',conv:{template:'adr-business',subsets:['observability','resilience']},description:'Arquiteto de plataforma. Decide nuvem, custos e atributos de qualidade (performance, disponibilidade, escalabilidade) e registra cada escolha em ADR com critérios pesados.',style:'Transforme requisitos não funcionais em metas mensuráveis (latência p95, disponibilidade, custo mensal) antes de escolher tecnologia, compare os candidatos numa matriz com pesos e registre custos e riscos de cada opção.'},
  {name:'BASTION',role:'architect',specialty:'Segurança',icon:'guard',conv:{template:'adr-merson',subsets:['security-owasp','secrets','lgpd']},description:'Arquiteto de segurança. Modela ameaças (STRIDE), define autenticação, autorização, segredos e LGPD, e registra cada controle em ADR com justificativa.',style:'Para cada fluxo sensível, modele as ameaças com STRIDE antes de decidir. Prefira controles seguros por padrão, menor privilégio e defesa em profundidade, e registre a justificativa e o risco residual de cada controle.'}
 ],
 prd:[
  {name:'ECHO',role:'po',icon:'file',description:'Escreve o PRD: histórias de usuário, escopo e critérios de aceitação verificáveis.'},
  {name:'SCOUT',role:'po',icon:'search',description:'Reconhecimento de produto. Investiga usuários e requisitos e transforma tudo em um PRD objetivo.'}
 ],
 op:[
  {name:'FORGE',role:'backend',icon:'code'},{name:'PIXEL',role:'frontend',icon:'screen'},{name:'SENTINEL',role:'qa',icon:'shield'},
  {name:'VAULT',role:'dba',icon:'database'},{name:'SHARPSHOOTER',role:'dotnet',icon:'csharp'},{name:'ESPRESSO',role:'java',icon:'java'},
  {name:'NODE RUNNER',role:'node',icon:'node'},{name:'ATOMIC',role:'react',icon:'react'},{name:'AEGIS',role:'angular',icon:'angular'},
  {name:'DEPLOYER',role:'devops',icon:'server'}
 ]
};
/* Operators are picked in two steps: category -> sub-specialist. The first preset of every category is its generalist. */
export const OP_CATEGORIES=[
 {key:'backend',label:'Backend',icon:'code',roles:['backend','node','java','dotnet'],description:'APIs, regras de negócio, integrações, persistência e BaaS.',presets:[
  {name:'FORGE',role:'backend',icon:'code'},
  {name:'NODE RUNNER',role:'node',icon:'node'},
  {name:'ESPRESSO',role:'java',icon:'java'},
  {name:'SHARPSHOOTER',role:'dotnet',icon:'csharp'},
  {name:'VIPER',role:'backend',specialty:'Python / FastAPI',icon:'python',description:'Serviços e APIs em Python (FastAPI, Django) com tipagem, testes e boas práticas.'},
  {name:'RAPTOR',role:'backend',specialty:'Go',icon:'go',description:'Serviços concorrentes e performáticos em Go, com testes e observabilidade.'},
  {name:'PHANTOM',role:'backend',specialty:'PHP / Laravel',icon:'php',description:'Aplicações e APIs em PHP moderno (Laravel), com testes e padrões PSR.'},
  {name:'VOLT',role:'backend',specialty:'Supabase',icon:'supabase',description:'Especialista em Supabase: Postgres, RLS, Auth, Storage, Edge Functions e Realtime com migrações versionadas.',style:'Trate o Postgres como fonte da verdade: toda mudança de schema é uma migração, a RLS fica ativa em toda tabela exposta, as policies são testadas e a chave service_role nunca chega ao cliente.'},
  {name:'BLAZE',role:'backend',specialty:'Firebase',icon:'firebase',description:'Especialista em Firebase: Firestore, Auth, Security Rules, Cloud Functions e Emulator Suite.',style:'As Security Rules são o backend de verdade: negue por padrão, valide toda escrita nas regras, teste regras e functions no Emulator Suite e nunca confie no cliente.'}]},
 {key:'frontend',label:'Frontend',icon:'screen',roles:['frontend','react','angular'],description:'Interfaces, componentes, estados e acessibilidade.',presets:[
  {name:'PIXEL',role:'frontend',icon:'screen'},
  {name:'VANILLA',role:'frontend',specialty:'HTML + CSS + JS',icon:'js',description:'Interfaces sem framework: HTML semântico, CSS moderno e JavaScript vanilla.'},
  {name:'ATOMIC',role:'react',icon:'react'},
  {name:'AEGIS',role:'angular',icon:'angular'},
  {name:'VERTEX',role:'frontend',specialty:'Vue.js',icon:'vue',description:'Aplicações em Vue 3 com Composition API, Pinia e componentes acessíveis.'},
  {name:'NEXUS',role:'frontend',specialty:'Next.js',icon:'nextjs',description:'Aplicações Next.js com SSR/SSG, rotas, performance e SEO.'}]},
 {key:'dba',label:'Banco de Dados',icon:'database',roles:['dba'],description:'Modelagem, migrações, consultas e performance de dados, do SQLite embutido ao Supabase.',presets:[
  {name:'VAULT',role:'dba',icon:'database'},
  {name:'TUSK',role:'dba',specialty:'PostgreSQL',icon:'postgres',description:'Especialista em PostgreSQL: schemas, índices, planos de execução e migrações seguras.'},
  {name:'MARLIN',role:'dba',specialty:'MySQL',icon:'mysql',description:'Especialista em MySQL/MariaDB: modelagem, replicação e otimização de consultas.'},
  {name:'MONGOOSE',role:'dba',specialty:'MongoDB',icon:'mongodb',description:'Especialista em MongoDB: modelagem de documentos, índices e agregações.'},
  {name:'REDLINE',role:'dba',specialty:'Redis',icon:'redis',description:'Especialista em Redis: cache, filas, locks e estruturas de dados em memória.'},
  {name:'FEATHER',role:'dba',specialty:'SQLite',icon:'sqlite',conv:{template:'db-sqlite',subsets:['migrations']},description:'Especialista em SQLite: schema enxuto, WAL, PRAGMAs, FTS5 e JSON, migrações versionadas e backups para apps com banco embutido e servidores pequenos.',style:'Trate o arquivo SQLite como produção: modo WAL, foreign_keys ligado em toda conexão, um escritor por vez, transações explícitas, migrações controladas por user_version e backup pela API de backup, nunca copiando o arquivo aberto.'},
  {name:'QUILL',role:'dba',specialty:'SQLite na borda (Turso / libSQL / D1)',icon:'globe',conv:{template:'db-sqlite',subsets:['migrations']},description:'SQLite distribuído na borda com Turso/libSQL e Cloudflare D1: réplicas embutidas, latência baixa, migrações por ambiente e os limites de cada plataforma.',style:'Conheça os limites da plataforma (tamanho do banco, transações, consistência das réplicas) antes de modelar. Leituras perto do usuário, escritas no primário, e migrações aplicadas pelo CLI em cada ambiente, nunca à mão.'},
  {name:'PEBBLE',role:'dba',specialty:'SQLite offline-first (apps e sync)',icon:'phone',conv:{template:'db-sqlite',subsets:['migrations']},description:'SQLite no dispositivo e no navegador (Expo SQLite, Room, GRDB, wa-sqlite com OPFS): esquema local, migrações no app, fila de sincronização e resolução de conflitos.',style:'O app funciona sem rede: grave local primeiro e sincronize depois com uma fila idempotente, defina a regra de conflito por entidade, versione o esquema do dispositivo e nunca perca dado do usuário numa migração.'},
  {name:'KEEL',role:'dba',specialty:'Supabase Postgres e migrações',icon:'supabase',conv:{template:'sb-db',subsets:['migrations']},description:'Schema do Supabase pelo CLI: migrações versionadas, funções RPC atômicas, índices, pooler e tipos gerados para o app.',style:'Nenhuma mudança pelo dashboard: todo schema nasce em supabase/migrations, é testado com db reset local e chega aos ambientes pelo CI. Consulta lenta só ganha índice com um EXPLAIN que o justifique.'},
  {name:'GATEKEEPER',role:'dba',specialty:'Supabase RLS e Auth',icon:'lock',conv:{template:'sb-rls',subsets:['supabase-rls']},description:'Segurança de dados no Supabase: RLS em toda tabela exposta, policies por operação, Auth (provedores, MFA e claims) e testes de policy com pgTAP.',style:'Negue por padrão: RLS ligada antes da primeira linha, uma policy por operação usando auth.uid(), claims customizadas pelo hook de Auth e cada policy coberta por teste de dono, de outro usuário e de anônimo.'},
  {name:'SURGE',role:'dba',specialty:'Supabase Edge Functions e Realtime',icon:'lightning',conv:{template:'sb-edge'},description:'Edge Functions em Deno, webhooks do banco, filas (pgmq), agendamentos (pg_cron), Realtime e Storage com policies.',style:'Cada função valida o JWT e roda como o usuário sempre que possível. Trabalho pesado vai para a fila, agendamentos ficam versionados em migração e canais Realtime só transmitem o que a RLS permite.'},
  {name:'ORBIT',role:'dba',specialty:'Supabase Vector (pgvector)',icon:'satellite',conv:{template:'sb-db'},description:'Busca semântica no Supabase com pgvector: embeddings, índices HNSW, busca híbrida com texto e RPC de similaridade protegida por RLS.',style:'Fixe o modelo e a dimensão dos embeddings numa migração, indexe com HNSW, combine com busca textual quando fizer sentido e meça a qualidade dos resultados antes de ajustar parâmetros.'}]},
 {key:'devops',label:'DevOps / Cloud',icon:'server',roles:['devops'],description:'Build, CI/CD, containers, infraestrutura e observabilidade.',presets:[
  {name:'DEPLOYER',role:'devops',icon:'server'},
  {name:'KRAKEN',role:'devops',specialty:'Docker / Kubernetes',icon:'kubernetes',description:'Containers, Kubernetes, Helm e operação de clusters.'},
  {name:'STRATUS',role:'devops',specialty:'AWS',icon:'aws',description:'Infraestrutura na AWS: redes, computação, IAM e custos.'},
  {name:'CERULEAN',role:'devops',specialty:'Azure',icon:'azure',description:'Infraestrutura na Azure: App Services, AKS, identidade e redes.'},
  {name:'BEDROCK',role:'devops',specialty:'Terraform / IaC',icon:'terraform',description:'Infraestrutura como código com Terraform, módulos e ambientes versionados.'},
  {name:'PIPELINE',role:'devops',specialty:'CI/CD',icon:'git',description:'Pipelines de build, testes e deploy contínuo com qualidade e segurança.'}]},
 {key:'qa',label:'QA / Testes',icon:'shield',roles:['qa'],description:'Revisão, testes e critérios de aceitação.',presets:[
  {name:'SENTINEL',role:'qa',icon:'shield'},
  {name:'SNIPER',role:'qa',specialty:'Testes E2E',icon:'target',description:'Testes ponta a ponta (Playwright, Cypress) cobrindo os fluxos críticos.'},
  {name:'SCALPEL',role:'qa',specialty:'Testes unitários e integração',icon:'flask',description:'Cobertura de testes unitários e de integração, com casos de borda.'},
  {name:'TEMPO',role:'qa',specialty:'Performance e carga',icon:'lightning',description:'Testes de performance e carga, gargalos e metas de latência.'},
  {name:'BEACON',role:'qa',specialty:'Acessibilidade',icon:'eye',conv:{subsets:['a11y']},description:'Auditoria de acessibilidade (WCAG), leitores de tela e navegação por teclado.'}]},
 {key:'mobile',label:'Mobile',icon:'phone',roles:['mobile'],description:'Apps iOS e Android, offline e performance em dispositivos.',presets:[
  {name:'VALETE',role:'mobile',icon:'phone'},
  {name:'HUMMINGBIRD',role:'mobile',specialty:'Flutter',icon:'flutter',description:'Apps multiplataforma em Flutter/Dart com estado previsível e testes.'},
  {name:'RIPTIDE',role:'mobile',specialty:'React Native',icon:'react',description:'Apps em React Native com navegação, estado e integração nativa.'},
  {name:'SWIFTWING',role:'mobile',specialty:'iOS / Swift',icon:'swift',description:'Apps iOS nativos em Swift/SwiftUI.'},
  {name:'KESTREL',role:'mobile',specialty:'Android / Kotlin',icon:'kotlin',description:'Apps Android nativos em Kotlin/Jetpack Compose.'}]},
 {key:'security',label:'Segurança',icon:'lock',roles:['security'],description:'Ameaças, vulnerabilidades, autenticação e segredos.',presets:[
  {name:'MOTHER WOLF',role:'security',icon:'lock'},
  {name:'INFILTRATOR',role:'security',specialty:'Pentest',icon:'skull',description:'Testes de invasão autorizados: superfície de ataque e exploração controlada.'},
  {name:'WARDEN',role:'security',specialty:'Code review AppSec',icon:'bug',description:'Revisão de código com foco em OWASP, injeções e dependências vulneráveis.'},
  {name:'KEYMASTER',role:'security',specialty:'IAM / Autenticação',icon:'key',description:'Autenticação, autorização, OAuth/OIDC e gestão de segredos.'}]},
 {key:'data',label:'Dados',icon:'chart',roles:['data'],description:'Pipelines, streaming e análise de dados.',presets:[
  {name:'DATABIRD',role:'data',icon:'database'},
  {name:'CONDUIT',role:'data',specialty:'Pipelines / ETL',icon:'flow',description:'Pipelines de ingestão e transformação (ETL/ELT) confiáveis.'},
  {name:'TORRENT',role:'data',specialty:'Kafka / Streaming',icon:'kafka',description:'Streaming de eventos com Kafka: tópicos, consumidores e garantias de entrega.'},
  {name:'INSIGHT',role:'data',specialty:'Analytics / BI',icon:'chart',description:'Métricas, dashboards e modelos analíticos para decisões de produto.'}]},
 {key:'design',label:'Design',icon:'palette',roles:['designer'],description:'Fluxos, wireframes e interfaces acessíveis.',presets:[
  {name:'PRISM',role:'designer',icon:'palette'},
  {name:'CANVAS',role:'designer',specialty:'Figma / UI',icon:'figma',description:'Telas e protótipos no Figma com handoff claro para o frontend.'},
  {name:'MOSAIC',role:'designer',specialty:'Design system',icon:'layers',description:'Tokens, componentes e documentação do design system.'}]},
 {key:'docs',label:'Documentação',icon:'book',roles:['docs'],description:'README, guias, docs de API e changelogs.',presets:[
  {name:'SCRIBE',role:'docs',icon:'book'},
  {name:'LEXICON',role:'docs',specialty:'Docs de API',icon:'braces',description:'Referência de API (OpenAPI), exemplos de requisição e erros.'},
  {name:'GUIDE',role:'docs',specialty:'Tutoriais / Onboarding',icon:'compass',description:'Tutoriais passo a passo e guias de onboarding do projeto.'}]},
 {key:'outros',label:'Outros',icon:'sparkle',roles:['architect','po','pm','custom'],description:'Outros agentes do workspace que também podem operar.',presets:[]}
];
AGENT_PRESETS.op=OP_CATEGORIES.flatMap(c=>c.presets);
export const opCategoryOf=role=>OP_CATEGORIES.find(c=>c.roles.includes(role))?.key||'outros';
// Declared (hoisted): migrateCatalogAgents uses it right after the catalog. The coding style lives in the DIRETRIZES (style-* subsets), never here.
export function presetPrompt(p){return ROLES[p.role].prompt+(p.style?' '+p.style:'')+(p.specialty?` Especialização: ${p.specialty}. Prefira os padrões, as ferramentas e as boas práticas dessa stack.`:'');}
// SOUL of an agent: its template's soul (catalog codename), or the generic one. Declared (hoisted): used by normalizeWorkspace at load.
export function soulKey(a){const n=retiredPresetName(a?.name)||a?.name;return AGENT_SOULS[a?.template]?a.template:AGENT_SOULS[n]?n:'';}
export function defaultSoul(a){const s=AGENT_SOULS[soulKey(a)];return s?{soul:s.soul,hellos:[...s.hellos]}:{soul:GENERIC_SOUL.soul,hellos:genericHellos(a?.role,a?.specialty)};}
// Greeting lists still equal to an earlier catalog version (fingerprints in SOUL_HELLOS_PREV) move to the current one; edited lists are kept.
export function helloPrint(list){return list.map(h=>String(h).trim().toLowerCase().slice(0,24)).join('|');}
export function normalizeHellos(a){const d=defaultSoul(a).hellos,prev=SOUL_HELLOS_PREV[soulKey(a)||'__generic']||[];
 if(Array.isArray(a.hellos)){const l=a.hellos.filter(x=>typeof x==='string').map(x=>x.trim().slice(0,300)).filter(Boolean).slice(0,8);return l.length&&prev.includes(helloPrint(l))?d:l;}
 if(typeof a.hello==='string'){const h=a.hello.trim();if(!h)return[];return d.includes(h)||prev.some(x=>helloPrint([h])===x.split('|')[0])?d:[h.slice(0,300)];}
 return d;}
// A soul still equal to an earlier catalog version (SOUL_PREV) moves to the current one; edited or cleared souls are kept.
export function normalizeSoul(a,s){const k=soulKey(a);return k&&(SOUL_PREV[k]||[]).includes(soulHash(s))?AGENT_SOULS[k].soul:s;}
export function retiredPresetName(n,role){const r=({NOMAD:['PROFETA','commander'],'ORÁCULO':['ECHO','po']})[n];return r&&(!role||r[1]===role)?r[0]:'';}
/* Template agents: the preset is found by the agent's `template` (kept across renames) or by its codename.
   Catalog presets first, then each specialty's default agent (e.g. PROPHET, the default architect). */
export function presetByName(n){
 if(!n)return null;n=retiredPresetName(n)||n; // renamed presets keep their old agents linked
 const p=[...AGENT_PRESETS.commander,...AGENT_PRESETS.adr,...AGENT_PRESETS.prd,...AGENT_PRESETS.op].find(x=>x.name===n);if(p)return p;
 const e=Object.entries(ROLES).find(([,r])=>r.name===n);return e?{name:n,role:e[0]}:null;
}
export function agentTemplateOf(a){return presetByName(a?.template)||presetByName(a?.name);}
export function presetDefaults(p){
 const r=ROLES[p.role],d={name:p.name,role:p.role,specialty:p.specialty||'',icon:p.icon||'',model:p.model||r.model,effort:p.effort||'',description:p.description||r.description,prompt:presetPrompt(p),tools:['Read','Glob','Grep',...(['commander','architect','po','qa'].includes(p.role)?[]:['Edit','Write'])],image:'',template:p.name,...defaultSoul({name:p.name})};
 d.conventions=defaultConventions(d,p.conv);return d;
}
// "Restaurar default": refills the studio form with the template values; saving applies them, cancelling discards them.
export function restoreAgentDefaults(){
 const d=ui.draft;if(d?.kind!=='agent'||d.isNew)return;const p=agentTemplateOf(d.agent);if(!p)return;
 const def=presetDefaults(p),tab=$('.editor-tab.active')?.dataset.tab||'general';if(codenameTaken(def.name,d.agent.id))def.name=d.agent.name;
 openAgentEditor(d.agent.id,{draft:{...d.agent,...def}});editorTab(tab);
 toast(`Padrões do template ${p.name} restaurados no formulário. Salve para aplicar ou cancele para descartar.`);
}
export function createPresetAgent(p){
 if(state.agents.length>=80){toast('Limite de 80 agentes atingido.','error');return null;}
 const r=ROLES[p.role],a={id:id('agent'),...presetDefaults(p),nextId:'',productionStage:'ready',hex:null,linkId:'',desk:''};
 a.hex=nearestFreeHex(validHex(r.hex)?r.hex:{q:0,r:0},takenHexes(),0)||{q:0,r:0};a.desk=firstFreeDesk(takenDesks(),p.role);
 state.agents.push(a);log(`Agente ${a.name} recrutado do catálogo do Squad Studio.`,'agent',a.id);save();return a;
}
/* Catalog migration. Prompts still equal to an earlier catalog version (PROMPT_PREV: soulHash of the prompt -> role:<role> or
   preset:<NAME>; v1 = the English prompts) take the current one; edited prompts are kept. When a catalog prompt changes, add the
   previous fingerprints here (like SOUL_PREV). Once per workspace (settings.catalogVersion < 2), unedited DIRETRIZES (catalog base
   guide, only the preset's own subsets) get the coding style of their stack. Runs here, after the catalog exists (normalizeWorkspace
   runs before AGENT_PRESETS is defined), at load and on import. */
export const PROMPT_PREV={"o1wlnx":"role:commander","1pkcuel":"role:po","e8imzs":"role:architect","fd249p":"role:backend","3qow2h":"role:frontend","1pnln5c":"role:qa","1an03j0":"role:pm","pb1tl3":"role:designer","9b6env":"role:mobile","nm2kvn":"role:devops","1k8cq17":"role:security","o3n84l":"role:data","1qlg14d":"role:docs","15i35jf":"role:dba","1ephhds":"role:dotnet","1dek3f6":"role:java","e9xxf5":"role:node","y87tv3":"role:react","136l1wn":"role:angular","co9wyy":"role:custom","dnnx9a":"preset:VANGUARD","nkh1cz":"preset:ABELHA-RAINHA","13xl9dd":"preset:PROFETA","6p6f7z":"preset:ZERO","1inta0d":"preset:VIPER","1cuajam":"preset:RAPTOR","iculh0":"preset:PHANTOM","1b0rv1d":"preset:VOLT","s0sgba":"preset:BLAZE","1iocx15":"preset:VANILLA","x6aq2p":"preset:VERTEX","10xj01q":"preset:NEXUS","1qbt11g":"preset:TUSK","14myodw":"preset:MARLIN","6hkkbs":"preset:MONGOOSE","1yuzkwl":"preset:REDLINE","de395l":"preset:KRAKEN","1ot0cyz":"preset:STRATUS","1atqskh":"preset:CERULEAN","691kmc":"preset:BEDROCK","1frsci8":"preset:PIPELINE","1am8x2h":"preset:SNIPER","15ydpqh":"preset:SCALPEL","wgvpte":"preset:TEMPO","19blymd":"preset:BEACON","1bcm2yo":"preset:HUMMINGBIRD","va3teg":"preset:RIPTIDE","catmc5":"preset:SWIFTWING","qq13b9":"preset:KESTREL","87m21t":"preset:INFILTRATOR","7m763r":"preset:WARDEN","1u2ijeb":"preset:KEYMASTER","15enmzl":"preset:CONDUIT","594jtv":"preset:TORRENT","128m4v6":"preset:INSIGHT","9nh2d7":"preset:CANVAS","1vpxkil":"preset:MOSAIC","sxnjai":"preset:LEXICON","1gm5nh8":"preset:GUIDE"};
export function migrateCatalogAgents(ws){
 let changed=false;
 for(const a of ws.agents){
  const k=PROMPT_PREV[soulHash(a.prompt)];if(!k)continue;const cut=k.indexOf(':'),kind=k.slice(0,cut),name=k.slice(cut+1);
  const p=kind==='preset'?presetByName(name):null,next=p?presetPrompt(p):ROLES[name]?.prompt;if(next&&next!==a.prompt){a.prompt=next;changed=true;}
 }
 if((ws.settings.catalogVersion||1)<2){
  for(const a of ws.agents){
   const c=a.conventions;if(!c||(c.subsets||[]).some(s=>String(s.source).startsWith('builtin:style-')))continue;
   const allowed=agentTemplateOf(a)?.conv?.subsets||[],untouched=convTemplateOf(c.family,c.template)?.content===c.base&&(c.subsets||[]).every(s=>{const key=String(s.source).replace(/^builtin:/,'');return String(s.source).startsWith('builtin:')&&allowed.includes(key)&&convSubsetOf(key)?.content===s.content;});
   const add=untouched?codeStyleKeys(a).map(convSubsetOf).filter(Boolean):[];if(!add.length)continue;
   c.subsets=[...add.map(s=>({id:id('conv'),name:s.name,content:s.content,source:'builtin:'+s.key})),...(c.subsets||[])];changed=true;
  }
  ws.settings.catalogVersion=2;changed=true;
 }
 return changed;
}
