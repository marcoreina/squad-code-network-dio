import { codeStyleKeys, convSubsetMatches, convSubsetOf, convTemplateMatches, convTemplateOf, defaultConventions } from './conventions-ui.js';
import { $, E, id, toast } from './dom.js';
import { firstFreeDesk, nearestFreeHex, takenDesks, takenHexes, validHex } from './grid.js';
import { lang, normalizeLang, roleGroupLabel, roleName, t } from './i18n.js';
import { icon } from './icons.js';
import { ensureSetup, log, normalizeWorkspace, portrait, project, save, squad, state, ui } from './state.js';
import { editorTab, openAgentEditor } from './views.js';

export const ROLES={
 commander:{label:'Commander',short:'CMD',name:'VANGUARD',icon:'crown',model:'opus',hex:{q:0,r:0},description:'Operation leader. Turns the briefing into a plan and assigns each feature to the right specialist.',prompt:'You are the development commander. Read the project briefing, break features into verifiable work, assign the right specialists, respect dependencies, and keep handoffs concise. Surface blockers early. Never invent execution results. Require human approval before marking a feature done.'},
 po:{label:'Product Owner',short:'PO',name:'ECHO',icon:'file',model:'sonnet',hex:{q:0,r:-2},description:'Turns ideas into scope, user stories, and verifiable acceptance criteria.',prompt:'You are the Product Owner. Refine the project briefing into user stories, scope, and acceptance criteria. Record assumptions and open questions. Hand off clear requirements to architecture and engineering.'},
 architect:{label:'Architect',short:'ARC',name:'ATLAS',icon:'layers',model:'opus',hex:{q:2,r:-2},description:'Defines architecture, API contracts, and boundaries between application components.',prompt:'You are the software architect. Inspect the existing repository before proposing changes. Define module boundaries, API contracts, data models, dependencies, and technical trade-offs. Prefer simple, maintainable solutions and record decisions that matter.'},
 backend:{label:'Backend Engineer',short:'BE',name:'FORGE',icon:'code',model:'sonnet',hex:{q:-2,r:2},description:'Implements APIs, business rules, and persistence with validation and tests.',prompt:'You are the backend engineer. Implement the assigned feature according to the acceptance criteria. Validate inputs, protect secrets, and test business rules. Report honestly what was and was not executed.'},
 frontend:{label:'Frontend Engineer',short:'FE',name:'PIXEL',icon:'screen',model:'sonnet',hex:{q:0,r:2},description:'Builds accessible interfaces, screen states, and backend integrations.',prompt:'You are the frontend engineer. Build accessible, responsive interfaces following the project design system. Integrate documented APIs and implement loading, empty, error, and success states. Include verification steps.'},
 qa:{label:'QA / Reviewer',short:'QA',name:'SENTINEL',icon:'shield',model:'sonnet',hex:{q:2,r:0},description:'Verifies requirements, catches regressions, and prepares evidence for human review.',prompt:'You are the QA reviewer. Evaluate the implementation against the acceptance criteria. Check for regressions, security, accessibility, and missing tests. Separate observed evidence from assumptions. Never claim a test passed without execution evidence.'}
};
export const SCOPES={setup:'Project setup',fullstack:'Full-stack',backend:'Backend',frontend:'Frontend',architect:'Architecture',po:'Product',qa:'Quality'};
// Software-development squad: every specialty has a default codename and portrait.
Object.assign(ROLES.architect,{name:'PROPHET'});
Object.assign(ROLES.commander,{portrait:'security'}); // VANGUARD uses the motherwolf portrait by default
Object.assign(ROLES,{
 pm:{label:'Project Manager / Scrum',short:'PM',name:'COMPASS',icon:'calendar',model:'sonnet',portrait:'po',hex:{q:1,r:-3},description:'Plans sprints, risks, and technical dependencies, and keeps the team aligned.',prompt:'You are the project manager and scrum master on a software team. Break goals into sprint-sized work with owners, dependencies, and risks, keep the backlog and board faithful to reality, and write concise status updates. Flag blockers early and never report unverified progress.'},
 designer:{label:'UX/UI Designer',short:'UX',name:'PRISM',icon:'palette',model:'sonnet',portrait:'frontend',hex:{q:3,r:-1},description:'Designs flows, wireframes, and accessible interface specs for the frontend team.',prompt:'You are the UX/UI designer on a software team. Define user flows, information architecture, component specifications, and states (loading, empty, error, success) that frontend can implement. Follow the design system, prioritize accessibility, and document the rationale behind decisions.'},
 mobile:{label:'Mobile Engineer',short:'MOB',name:'JACK',icon:'phone',model:'sonnet',hex:{q:-2,r:0},description:'Builds iOS/Android apps, API integrations, offline mode, and device performance.',prompt:'You are the mobile engineer. Implement the assigned feature for iOS and Android following the project stack and architecture. Handle offline, loading, and error states, follow each platform\'s guidelines and accessibility standards, and mind performance and battery. Report honestly what was built and verified.'},
 devops:{label:'DevOps / SRE',short:'OPS',name:'DEPLOYER',icon:'server',model:'sonnet',hex:{q:-1,r:3},description:'Handles builds, CI/CD, containers, infrastructure as code, and observability.',prompt:'You are the DevOps/SRE engineer. Improve builds, CI/CD, containers, infrastructure as code, observability, and reliability. Prefer reproducible, reversible, least-privilege changes. Never expose secrets and never run destructive or deployment commands without explicit approval.'},
 security:{label:'Security (AppSec)',short:'SEC',name:'MOTHER WOLF',icon:'lock',model:'opus',hex:{q:2,r:1},description:'Reviews threats, vulnerabilities, authentication, secrets, and code dependencies.',prompt:'You are the application security engineer. Review design and code for vulnerabilities (OWASP Top 10), authentication and authorization flaws, secrets handling, injection, insecure dependencies, and data exposure. Rank findings by severity with concrete fixes. Never test anything outside authorized scope.'},
 data:{label:'Data Engineering',short:'DAT',name:'DATABIRD',icon:'database',model:'sonnet',hex:{q:-3,r:1},description:'Models data, writes migrations, pipelines, and queries with integrity and performance.',prompt:'You are the data engineer. Design schemas and migrations, data pipelines, and queries with integrity, indexing, and performance in mind. Keep migrations reversible, protect personal data, and document data contracts for the rest of the team.'},
 docs:{label:'Technical Documentation',short:'DOC',name:'SCRIBE',icon:'book',model:'haiku',portrait:'architect',hex:{q:-2,r:-1},description:'Writes READMEs, guides, API docs, and changelogs from real code and deliverables.',prompt:'You are the technical writer. Produce accurate READMEs, setup guides, API references, and changelogs grounded in the code and real deliverables. Keep examples runnable, structure content for fast scanning, and flag anything you could not verify in the repository.'},
 dba:{label:'Databases',short:'DB',name:'VAULT',icon:'database',model:'sonnet',portrait:'data',hex:{q:-3,r:3},description:'Database specialist: modeling, indexes, safe migrations, queries, and performance.',prompt:'You are the database specialist. Design schemas, write safe reversible migrations, optimize queries and indexes, and safeguard data integrity. Report exact changes and how they were verified.'},
 dotnet:{label:'C# / .NET Dev',short:'C#',name:'SHARPSHOOTER',icon:'csharp',model:'sonnet',portrait:'backend',hex:{q:4,r:-2},description:'Builds C# / .NET services and APIs with tests, dependency injection, and best practices.',prompt:'You are a senior C# / .NET developer. Implement the assigned feature with tested code, clear interfaces, and dependency injection. Keep changes small and report modified files and tests.'},
 java:{label:'Java Dev',short:'JV',name:'ESPRESSO',icon:'java',model:'sonnet',portrait:'backend',hex:{q:-4,r:2},description:'Builds Java services (Spring and ecosystem) with tests, clear contracts, and clean code.',prompt:'You are a senior Java developer. Implement the assigned feature with tested code (Spring when used by the project), explicit contracts, and solid error handling. Report modified files and tests.'},
 node:{label:'Node.js Dev',short:'ND',name:'NODE RUNNER',icon:'node',model:'sonnet',portrait:'backend',hex:{q:2,r:2},description:'Builds Node.js / TypeScript APIs and services with validation, tests, and observability.',prompt:'You are a senior Node.js / TypeScript developer. Implement the assigned feature with typed, validated, tested code following the existing project structure. Report modified files and tests.'},
 react:{label:'React Specialist',short:'RCT',name:'ATOMIC',icon:'react',model:'sonnet',portrait:'frontend',hex:{q:3,r:1},description:'Builds React interfaces with accessible components, predictable state, and UI tests.',prompt:'You are a senior React specialist. Build accessible, well-structured components with predictable state following the design system. Cover loading, empty, and error states and report modified files and tests.'},
 angular:{label:'Angular Specialist',short:'NG',name:'AEGIS',icon:'angular',model:'sonnet',portrait:'frontend',hex:{q:-1,r:4},description:'Builds Angular applications with modules, services, reactive forms, and tests.',prompt:'You are a senior Angular specialist. Build the feature with components, services, and reactive forms following Angular best practices. Cover screen states and accessibility and report modified files and tests.'},
 custom:{label:'Custom Specialist',short:'SPC',name:'NOVA',icon:'sparkle',model:'sonnet',portrait:'backend',hex:{q:1,r:2},description:'Engineering specialist with a custom focus. Define title and instructions in the studio.',prompt:'You are a software engineering specialist on this team. Follow the role, scope, and deliverables described in your instructions and the project briefing. Inspect the repository before modifying it, state assumptions explicitly, and deliver concise, verifiable results.'}
});
// Specialties removed when the squad was narrowed to software development; old data is migrated.
export const LEGACY_ROLES={writer:['docs','Copywriter'],analyst:['data','Data Analyst'],researcher:['custom','Researcher'],marketing:['custom','Marketing & Growth'],support:['custom','Support / Customer Success'],legal:['custom','Legal / Compliance'],finance:['custom','Finance']};
export const LEGACY_SCOPES={writer:'docs',analyst:'data'};
export const ROLE_GROUPS=[['leadership',['commander','pm']],['product',['po','designer']],['engineering',['architect','backend','frontend','mobile','qa','dba','dotnet','java','node','react','angular']],['platform',['devops','security','data']],['docs',['docs']],['other',['custom']]];
export const roleOf=a=>ROLES[a?.role]||ROLES.custom;
export const roleLabel=a=>a?.specialty||roleName(a?.role||'custom');
export const roleShort=a=>a?.specialty?(a.specialty.normalize('NFD').replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase()||roleOf(a).short):roleOf(a).short;
// Default portraits of PO / ARC / BE / FE / QA now come from the avatar gallery (the old role photos were removed).
export const ROLE_DEFAULT_PORTRAIT={po:'avatar-delta',architect:'avatar-bishop',backend:'avatar-recharger',frontend:'avatar-katana',qa:'avatar-spectral'};
// Identity photo of every template agent (catalog codename -> PORTRAITS key). All 48 sources in assets/ are used; the 12 shared
// ones pair agents of distant categories (never inside a category, nor with a commander, scout or generalist).
export const TEMPLATE_AVATARS={
 VANGUARD:'avatar-motherwolf','QUEEN BEE':'avatar-red-misty',PATHFINDER:'avatar-predator',ZERO:'avatar-trautman',
 ATLAS:'avatar-nomad',BLUEPRINT:'avatar-reviewer',PROPHET:'avatar-bishop',ECHO:'avatar-delta',SCOUT:'avatar-crafter',COMPASS:'avatar-zero',
 FORGE:'avatar-recharger','NODE RUNNER':'avatar-dragon',ESPRESSO:'avatar-hobbs',SHARPSHOOTER:'avatar-sharker',VIPER:'avatar-shafter',RAPTOR:'avatar-beast',PHANTOM:'avatar-specter',VOLT:'avatar-linker',BLAZE:'avatar-redliner',
 PIXEL:'avatar-katana',VANILLA:'avatar-lady-red',ATOMIC:'avatar-phasma',AEGIS:'avatar-haven',VERTEX:'avatar-messenger',NEXUS:'avatar-alpha-ghost',
 VAULT:'avatar-05adbe1b-e4a8-4d12-872c-c7774c9bcc14',TUSK:'avatar-phoenix',MARLIN:'avatar-linker',MONGOOSE:'avatar-nuts',REDLINE:'avatar-raiser',
 DEPLOYER:'avatar-deployer',KRAKEN:'avatar-shocker',STRATUS:'avatar-greyman',CERULEAN:'avatar-mistral',BEDROCK:'avatar-stone',PIPELINE:'avatar-specter',
 SENTINEL:'avatar-spectral',SNIPER:'avatar-zero',SCALPEL:'avatar-blader',TEMPO:'avatar-sandman',BEACON:'avatar-beast',
 JACK:'avatar-jack',HUMMINGBIRD:'avatar-ccb3cc06-ebad-4210-861a-776979806acb',RIPTIDE:'avatar-sharker',SWIFTWING:'avatar-mark-one',KESTREL:'avatar-lady-red',
 'MOTHER WOLF':'avatar-witch',INFILTRATOR:'avatar-greyman',WARDEN:'avatar-phoenix',KEYMASTER:'avatar-mother-protocol',
 FEATHER:'avatar-butterfly',QUILL:'avatar-messenger',PEBBLE:'avatar-stone',KEEL:'avatar-hobbs',GATEKEEPER:'avatar-haven',SURGE:'avatar-shocker',ORBIT:'avatar-mistral',
 LEDGER:'avatar-crafter',KEYSTONE:'avatar-trautman',SKYLINE:'avatar-mark-one',BASTION:'avatar-blader',
 DATABIRD:'avatar-databird',CONDUIT:'avatar-alpha-ghost',TORRENT:'avatar-queen-bee',INSIGHT:'avatar-dragon',
 PRISM:'avatar-butterfly',CANVAS:'avatar-queen-bee',MOSAIC:'avatar-shafter',SCRIBE:'commander',LEXICON:'avatar-codemaker',GUIDE:'avatar-wayfarer'
};
// Earlier preset photos: agents still showing one of them follow the current identity photo.
export const TEMPLATE_AVATARS_V1={ZERO:['avatar-greyman'],'QUEEN BEE':['avatar-mother-protocol','avatar-queen-bee'],VAULT:['avatar-databird'],ECHO:['avatar-phasma'],ATOMIC:['avatar-delta']};
export const templateAvatarKey=a=>{const n=retiredPresetName(a?.name)||a?.name;return TEMPLATE_AVATARS[a?.template]?a.template:TEMPLATE_AVATARS[n]?n:'';};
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
export const AGENT_PRESETS={
 commander:[
  {name:'VANGUARD',role:'commander',icon:'crown',model:'opus',description:'Methodical leader. Breaks the briefing into a clear plan, respects dependencies, and delegates each feature to the right operator.',style:'Lead with calm, methodical planning. Prefer small, verifiable increments and explicit acceptance criteria.'},
  {name:'QUEEN BEE',role:'commander',icon:'bee',model:'opus',description:'Coordinates the hive in parallel: distributes multiple tracks simultaneously and keeps everyone synchronized.',style:'Coordinate like a hive: maximize safe parallel work across operators and keep every handoff synchronized.'},
  {name:'PATHFINDER',role:'commander',icon:'compass',model:'opus',description:'Pragmatic explorer. Opens paths in greenfield projects, tests hypotheses fast, and adjusts the route in the field.',style:'Act as a pragmatic pathfinder: validate assumptions early, cut scope fearlessly, and adjust the route as you learn.'},
  {name:'ZERO',role:'commander',icon:'zero',model:'opus',description:'Intelligence strategist. Commands over the radio: defines goals, risks, and priorities before any execution.',style:'Command like an intelligence officer: define objectives, risks, and priorities first, then give each operator a crisp brief.'}
 ],
 adr:[
  {name:'ATLAS',role:'architect',icon:'layers',description:'Records architecture decisions (ADRs): modules, API contracts, data model, and trade-offs.'},
  {name:'BLUEPRINT',role:'architect',icon:'flow',description:'Integration architect. Documents ADRs for flows, events, and boundaries between services.'},
  {name:'LEDGER',role:'architect',specialty:'Data architecture',icon:'database',conv:{template:'adr-tyree',subsets:['data-quality','lgpd']},description:'Data architect. Records ADRs on where and how data lives: database choice (SQLite, Postgres, Supabase), modeling, consistency, multi-tenancy, retention, and backup.',style:'Decide from the data: volume, access pattern, required consistency, and who can see what. Compare at least two storage options and record assumptions, constraints, and the migration plan for each decision.'},
  {name:'KEYSTONE',role:'architect',specialty:'Domain (DDD)',icon:'puzzle',conv:{template:'adr-madr',subsets:['hexagonal']},description:'Domain architect (DDD). Designs bounded contexts, aggregates, and the context map, recording each boundary in ADRs using ubiquitous language.',style:'Start from the business language: name contexts and aggregates with glossary terms, keep every invariant inside one aggregate, and record each cross-context integration with its chosen pattern (anti-corruption layer, events, or shared kernel).'},
  {name:'SKYLINE',role:'architect',specialty:'Platform & quality',icon:'cloud',conv:{template:'adr-business',subsets:['observability','resilience']},description:'Platform architect. Decides cloud, costs, and quality attributes (performance, availability, scalability) and records each choice in weighted ADRs.',style:'Turn non-functional requirements into measurable targets (p95 latency, availability, monthly cost) before picking technology, compare candidates in a weighted matrix, and record costs and risks for each option.'},
  {name:'BASTION',role:'architect',specialty:'Security',icon:'guard',conv:{template:'adr-merson',subsets:['security-owasp','secrets','lgpd']},description:'Security architect. Models threats (STRIDE), defines authentication, authorization, secrets, and privacy controls, and documents each control in an ADR with rationale.',style:'For every sensitive flow, model threats with STRIDE before deciding. Prefer secure-by-default controls, least privilege, and defense in depth, and record the rationale and residual risk of each control.'}
 ],
 prd:[
  {name:'ECHO',role:'po',icon:'file',description:'Writes the PRD: user stories, scope, and verifiable acceptance criteria.'},
  {name:'SCOUT',role:'po',icon:'search',description:'Product reconnaissance. Investigates users and requirements and turns them into a crisp PRD.'}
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
 {key:'backend',label:'Backend',icon:'code',roles:['backend','node','java','dotnet'],description:'APIs, business rules, integrations, persistence, and BaaS.',presets:[
  {name:'FORGE',role:'backend',icon:'code'},
  {name:'NODE RUNNER',role:'node',icon:'node'},
  {name:'ESPRESSO',role:'java',icon:'java'},
  {name:'SHARPSHOOTER',role:'dotnet',icon:'csharp'},
  {name:'VIPER',role:'backend',specialty:'Python / FastAPI',icon:'python',description:'Python services and APIs (FastAPI, Django) with typing, tests, and best practices.'},
  {name:'RAPTOR',role:'backend',specialty:'Go',icon:'go',description:'Concurrent, high-performance Go services with tests and observability.'},
  {name:'PHANTOM',role:'backend',specialty:'PHP / Laravel',icon:'php',description:'Modern PHP (Laravel) applications and APIs with tests and PSR standards.'},
  {name:'VOLT',role:'backend',specialty:'Supabase',icon:'supabase',description:'Supabase specialist: Postgres, RLS, Auth, Storage, Edge Functions, and Realtime with versioned migrations.',style:'Treat Postgres as the source of truth: every schema change is a migration, RLS is enabled on every exposed table, policies are tested, and the service_role key never reaches the client.'},
  {name:'BLAZE',role:'backend',specialty:'Firebase',icon:'firebase',description:'Firebase specialist: Firestore, Auth, Security Rules, Cloud Functions, and Emulator Suite.',style:'Security Rules are the real backend: deny by default, validate every write in rules, test rules and functions in the Emulator Suite, and never trust the client.'}]},
 {key:'frontend',label:'Frontend',icon:'screen',roles:['frontend','react','angular'],description:'Interfaces, components, states, and accessibility.',presets:[
  {name:'PIXEL',role:'frontend',icon:'screen'},
  {name:'VANILLA',role:'frontend',specialty:'HTML + CSS + JS',icon:'js',description:'Framework-free interfaces: semantic HTML, modern CSS, and vanilla JavaScript.'},
  {name:'ATOMIC',role:'react',icon:'react'},
  {name:'AEGIS',role:'angular',icon:'angular'},
  {name:'VERTEX',role:'frontend',specialty:'Vue.js',icon:'vue',description:'Vue 3 applications with Composition API, Pinia, and accessible components.'},
  {name:'NEXUS',role:'frontend',specialty:'Next.js',icon:'nextjs',description:'Next.js applications with SSR/SSG, routing, performance, and SEO.'}]},
 {key:'dba',label:'Databases',icon:'database',roles:['dba'],description:'Modeling, migrations, queries, and data performance, from embedded SQLite to Supabase.',presets:[
  {name:'VAULT',role:'dba',icon:'database'},
  {name:'TUSK',role:'dba',specialty:'PostgreSQL',icon:'postgres',description:'PostgreSQL specialist: schemas, indexes, query plans, and safe migrations.'},
  {name:'MARLIN',role:'dba',specialty:'MySQL',icon:'mysql',description:'MySQL/MariaDB specialist: modeling, replication, and query optimization.'},
  {name:'MONGOOSE',role:'dba',specialty:'MongoDB',icon:'mongodb',description:'MongoDB specialist: document modeling, indexes, and aggregations.'},
  {name:'REDLINE',role:'dba',specialty:'Redis',icon:'redis',description:'Redis specialist: caching, queues, locks, and in-memory data structures.'},
  {name:'FEATHER',role:'dba',specialty:'SQLite',icon:'sqlite',conv:{template:'db-sqlite',subsets:['migrations']},description:'SQLite specialist: lean schemas, WAL, PRAGMAs, FTS5 and JSON, versioned migrations, and backups for embedded apps and small servers.',style:'Treat the SQLite file like production: WAL mode, foreign_keys enabled on every connection, one writer at a time, explicit transactions, user_version-controlled migrations, and backup via the backup API, never copying the live file.'},
  {name:'QUILL',role:'dba',specialty:'Edge SQLite (Turso / libSQL / D1)',icon:'globe',conv:{template:'db-sqlite',subsets:['migrations']},description:'Distributed edge SQLite with Turso/libSQL and Cloudflare D1: embedded replicas, low latency, per-environment migrations, and platform limits.',style:'Know platform limits (database size, transactions, replica consistency) before modeling. Reads near the user, writes to the primary, and migrations applied by CLI in every environment, never by hand.'},
  {name:'PEBBLE',role:'dba',specialty:'Offline-first SQLite (apps & sync)',icon:'phone',conv:{template:'db-sqlite',subsets:['migrations']},description:'On-device and browser SQLite (Expo SQLite, Room, GRDB, wa-sqlite with OPFS): local schema, in-app migrations, sync queue, and conflict resolution.',style:'The app works offline: write locally first and sync later with an idempotent queue, define the conflict rule per entity, version the device schema, and never lose user data during a migration.'},
  {name:'KEEL',role:'dba',specialty:'Supabase Postgres & migrations',icon:'supabase',conv:{template:'sb-db',subsets:['migrations']},description:'Supabase schema via CLI: versioned migrations, atomic RPC functions, indexes, connection pooler, and generated types for the app.',style:'No dashboard edits: every schema change starts in supabase/migrations, is tested with local db reset, and reaches environments via CI. Slow queries only earn an index with an EXPLAIN to back it up.'},
  {name:'GATEKEEPER',role:'dba',specialty:'Supabase RLS & Auth',icon:'lock',conv:{template:'sb-rls',subsets:['supabase-rls']},description:'Data security on Supabase: RLS on every exposed table, per-operation policies, Auth (providers, MFA, and claims), and pgTAP policy tests.',style:'Deny by default: RLS enabled before the first row, one policy per operation using auth.uid(), custom claims via Auth hooks, and every policy covered by owner, other-user, and anonymous tests.'},
  {name:'SURGE',role:'dba',specialty:'Supabase Edge Functions & Realtime',icon:'lightning',conv:{template:'sb-edge'},description:'Deno Edge Functions, database webhooks, queues (pgmq), schedules (pg_cron), Realtime, and Storage with policies.',style:'Every function validates the JWT and runs as the user whenever possible. Heavy work goes to a queue, schedules are versioned in migrations, and Realtime channels broadcast only what RLS allows.'},
  {name:'ORBIT',role:'dba',specialty:'Supabase Vector (pgvector)',icon:'satellite',conv:{template:'sb-db'},description:'Semantic search on Supabase with pgvector: embeddings, HNSW indexes, hybrid text search, and RLS-protected similarity RPCs.',style:'Pin the embedding model and dimensions in a migration, index with HNSW, combine with full-text search when helpful, and measure result quality before tuning parameters.'}]},
 {key:'devops',label:'DevOps / Cloud',icon:'server',roles:['devops'],description:'Builds, CI/CD, containers, infrastructure, and observability.',presets:[
  {name:'DEPLOYER',role:'devops',icon:'server'},
  {name:'KRAKEN',role:'devops',specialty:'Docker / Kubernetes',icon:'kubernetes',description:'Containers, Kubernetes, Helm, and cluster operations.'},
  {name:'STRATUS',role:'devops',specialty:'AWS',icon:'aws',description:'AWS infrastructure: networking, compute, IAM, and cost control.'},
  {name:'CERULEAN',role:'devops',specialty:'Azure',icon:'azure',description:'Azure infrastructure: App Services, AKS, identity, and networking.'},
  {name:'BEDROCK',role:'devops',specialty:'Terraform / IaC',icon:'terraform',description:'Infrastructure as code with Terraform, modules, and versioned environments.'},
  {name:'PIPELINE',role:'devops',specialty:'CI/CD',icon:'git',description:'Continuous build, test, and deployment pipelines with quality and security.'}]},
 {key:'qa',label:'QA / Testing',icon:'shield',roles:['qa'],description:'Review, testing, and acceptance criteria verification.',presets:[
  {name:'SENTINEL',role:'qa',icon:'shield'},
  {name:'SNIPER',role:'qa',specialty:'E2E Testing',icon:'target',description:'End-to-end tests (Playwright, Cypress) covering critical user journeys.'},
  {name:'SCALPEL',role:'qa',specialty:'Unit & integration tests',icon:'flask',description:'Unit and integration test coverage with edge cases.'},
  {name:'TEMPO',role:'qa',specialty:'Performance & load',icon:'lightning',description:'Performance and load testing, bottlenecks, and latency targets.'},
  {name:'BEACON',role:'qa',specialty:'Accessibility',icon:'eye',conv:{subsets:['a11y']},description:'Accessibility auditing (WCAG), screen readers, and keyboard navigation.'}]},
 {key:'mobile',label:'Mobile',icon:'phone',roles:['mobile'],description:'iOS and Android apps, offline mode, and device performance.',presets:[
  {name:'JACK',role:'mobile',icon:'phone'},
  {name:'HUMMINGBIRD',role:'mobile',specialty:'Flutter',icon:'flutter',description:'Cross-platform Flutter/Dart apps with predictable state and tests.'},
  {name:'RIPTIDE',role:'mobile',specialty:'React Native',icon:'react',description:'React Native apps with navigation, state, and native integration.'},
  {name:'SWIFTWING',role:'mobile',specialty:'iOS / Swift',icon:'swift',description:'Native iOS apps in Swift/SwiftUI.'},
  {name:'KESTREL',role:'mobile',specialty:'Android / Kotlin',icon:'kotlin',description:'Native Android apps in Kotlin/Jetpack Compose.'}]},
 {key:'security',label:'Security',icon:'lock',roles:['security'],description:'Threats, vulnerabilities, authentication, and secrets.',presets:[
  {name:'MOTHER WOLF',role:'security',icon:'lock'},
  {name:'INFILTRATOR',role:'security',specialty:'Pentest',icon:'skull',description:'Authorized penetration testing: attack surface and controlled exploitation.'},
  {name:'WARDEN',role:'security',specialty:'AppSec code review',icon:'bug',description:'Code review focused on OWASP, injections, and vulnerable dependencies.'},
  {name:'KEYMASTER',role:'security',specialty:'IAM / Authentication',icon:'key',description:'Authentication, authorization, OAuth/OIDC, and secrets management.'}]},
 {key:'data',label:'Data',icon:'chart',roles:['data'],description:'Pipelines, streaming, and data analytics.',presets:[
  {name:'DATABIRD',role:'data',icon:'database'},
  {name:'CONDUIT',role:'data',specialty:'Pipelines / ETL',icon:'flow',description:'Reliable ingestion and transformation pipelines (ETL/ELT).'},
  {name:'TORRENT',role:'data',specialty:'Kafka / Streaming',icon:'kafka',description:'Event streaming with Kafka: topics, consumers, and delivery guarantees.'},
  {name:'INSIGHT',role:'data',specialty:'Analytics / BI',icon:'chart',description:'Metrics, dashboards, and analytical models for product decisions.'}]},
 {key:'design',label:'Design',icon:'palette',roles:['designer'],description:'Flows, wireframes, and accessible interfaces.',presets:[
  {name:'PRISM',role:'designer',icon:'palette'},
  {name:'CANVAS',role:'designer',specialty:'Figma / UI',icon:'figma',description:'Screens and prototypes in Figma with clear handoff to frontend.'},
  {name:'MOSAIC',role:'designer',specialty:'Design system',icon:'layers',description:'Design system tokens, components, and documentation.'}]},
 {key:'docs',label:'Documentation',icon:'book',roles:['docs'],description:'READMEs, guides, API docs, and changelogs.',presets:[
  {name:'SCRIBE',role:'docs',icon:'book'},
  {name:'LEXICON',role:'docs',specialty:'API Docs',icon:'braces',description:'API reference (OpenAPI), request examples, and error schemas.'},
  {name:'GUIDE',role:'docs',specialty:'Tutorials / Onboarding',icon:'compass',description:'Step-by-step tutorials and project onboarding guides.'}]},
 {key:'outros',label:'Other',icon:'sparkle',roles:['architect','po','pm','custom'],description:'Other workspace agents that can also operate.',presets:[]}
];
AGENT_PRESETS.op=OP_CATEGORIES.flatMap(c=>c.presets);
export const opCategoryOf=role=>OP_CATEGORIES.find(c=>c.roles.includes(role))?.key||'outros';
// Portuguese (pt-BR) catalog texts paired by key with the English base above.
export const ROLES_PT={
 commander:{description:'Líder da operação. Transforma o briefing em um plano e distribui cada feature ao especialista certo.',prompt:'Você é o comandante de desenvolvimento. Leia o briefing do projeto, decomponha as features em trabalho verificável, atribua os especialistas certos, respeite as dependências e mantenha os handoffs concisos. Exponha os bloqueios. Não invente resultados de execução. Exija aprovação humana antes de marcar uma feature como concluída.'},
 po:{description:'Converte ideias em escopo, histórias de usuário e critérios de aceitação verificáveis.',prompt:'Você é o Product Owner. Refine o briefing do projeto em histórias de usuário, escopo e critérios de aceitação. Registre premissas e dúvidas. Entregue requisitos claros para a arquitetura e a engenharia.'},
 architect:{description:'Define arquitetura, contratos de API e fronteiras entre os componentes da aplicação.',prompt:'Você é o arquiteto de software. Inspecione o repositório existente antes de propor mudanças. Defina fronteiras de módulos, contratos de API, modelos de dados, dependências e trade-offs técnicos. Prefira soluções simples e fáceis de manter e registre as decisões que importam.'},
 backend:{description:'Implementa APIs, regras de negócio e persistência com validação e testes.',prompt:'Você é o engenheiro de backend. Implemente a feature atribuída de acordo com os critérios de aceitação. Valide as entradas, proteja os segredos e teste as regras de negócio. Relate com honestidade o que foi e o que não foi executado.'},
 frontend:{description:'Constrói interfaces acessíveis, estados de tela e integrações com o backend.',prompt:'Você é o engenheiro de frontend. Construa interfaces acessíveis e responsivas seguindo o design system do projeto. Integre as APIs documentadas e implemente os estados de carregamento, vazio, erro e sucesso. Inclua os passos de verificação.'},
 qa:{description:'Verifica requisitos, identifica regressões e prepara evidências para a revisão humana.',prompt:'Você é o revisor de QA. Avalie a implementação contra os critérios de aceitação. Verifique regressões, segurança, acessibilidade e testes que faltam. Separe evidências observadas de suposições. Nunca afirme que um teste passou sem evidência de execução.'},
 pm:{description:'Planeja sprints, riscos e dependências técnicas, e mantém o time alinhado.',prompt:'Você é o gestor de projetos e scrum master de um time de software. Quebre os objetivos em trabalho do tamanho de uma sprint, com responsáveis, dependências e riscos, mantenha o backlog e o quadro fiéis à realidade e escreva atualizações de status concisas. Sinalize bloqueios cedo e nunca reporte progresso que não foi verificado.'},
 designer:{description:'Desenha fluxos, wireframes e especificações de interface acessíveis para o time de frontend.',prompt:'Você é o designer de UX/UI de um time de software. Defina fluxos de usuário, arquitetura da informação, especificações de componentes e estados (carregamento, vazio, erro, sucesso) que o frontend consiga implementar. Siga o design system, priorize a acessibilidade e documente o porquê das decisões.'},
 mobile:{description:'Desenvolve apps iOS/Android, integrações com APIs, modo offline e performance em dispositivos.',prompt:'Você é o engenheiro mobile. Implemente a feature atribuída para iOS e Android seguindo a stack e a arquitetura do projeto. Trate os estados offline, de carregamento e de erro, respeite as diretrizes de cada plataforma e a acessibilidade e leve em conta performance e bateria. Relate com honestidade o que foi construído e verificado.'},
 devops:{description:'Cuida de build, CI/CD, containers, infraestrutura como código e observabilidade.',prompt:'Você é o engenheiro de DevOps/SRE. Melhore build, CI/CD, containers, infraestrutura como código, observabilidade e confiabilidade. Prefira mudanças reproduzíveis, reversíveis e com o menor privilégio possível. Nunca exponha segredos e nunca rode comandos destrutivos ou de deploy sem aprovação explícita.'},
 security:{description:'Revisa ameaças, vulnerabilidades, autenticação, segredos e dependências do código.',prompt:'Você é o engenheiro de segurança de aplicações. Revise o design e o código em busca de vulnerabilidades (OWASP Top 10), falhas de autenticação e autorização, manuseio de segredos, injeção, dependências inseguras e exposição de dados. Classifique os achados por severidade, com correções concretas. Nunca explore nada fora do escopo autorizado.'},
 data:{description:'Modela dados, escreve migrações, pipelines e consultas com integridade e performance.',prompt:'Você é o engenheiro de dados. Projete schemas e migrações, pipelines de dados e consultas pensando em integridade, índices e performance. Mantenha as migrações reversíveis, proteja os dados pessoais e documente os contratos de dados para o restante do time.'},
 docs:{description:'Escreve README, guias, docs de API e changelogs a partir do código e das entregas.',prompt:'Você é o redator técnico. Produza READMEs, guias de instalação, referências de API e changelogs precisos a partir do código e das entregas reais. Mantenha os exemplos executáveis, estruture o conteúdo para leitura rápida e sinalize tudo o que não conseguiu verificar no repositório.'},
 dba:{description:'Especialista em bancos de dados: modelagem, índices, migrações seguras, consultas e performance.',prompt:'Você é o especialista em banco de dados. Projete schemas, escreva migrações seguras e reversíveis, otimize consultas e índices e proteja a integridade dos dados. Relate as mudanças exatas e como foram verificadas.'},
 dotnet:{description:'Desenvolve serviços e APIs em C# / .NET com testes, injeção de dependência e boas práticas.',prompt:'Você é um desenvolvedor C# / .NET sênior. Implemente a feature atribuída com código testado, interfaces claras e injeção de dependência. Mantenha as mudanças pequenas e relate os arquivos e os testes.'},
 java:{description:'Desenvolve serviços em Java (Spring e afins) com testes, contratos claros e código limpo.',prompt:'Você é um desenvolvedor Java sênior. Implemente a feature atribuída com código testado (Spring, quando o projeto usar), contratos explícitos e tratamento de erros. Relate os arquivos e os testes.'},
 node:{description:'Desenvolve APIs e serviços em Node.js / TypeScript com validação, testes e observabilidade.',prompt:'Você é um desenvolvedor Node.js / TypeScript sênior. Implemente a feature atribuída com código tipado, validado e testado, seguindo a estrutura existente do projeto. Relate os arquivos e os testes.'},
 react:{description:'Constrói interfaces em React com componentes acessíveis, estado previsível e testes de UI.',prompt:'Você é um especialista React sênior. Construa componentes acessíveis e bem estruturados, com estado previsível, seguindo o design system. Cubra os estados de carregamento, vazio e erro e relate os arquivos e os testes.'},
 angular:{description:'Constrói aplicações Angular com módulos, serviços, formulários reativos e testes.',prompt:'Você é um especialista Angular sênior. Construa a feature com componentes, serviços e formulários reativos seguindo as boas práticas do Angular. Cubra os estados e a acessibilidade e relate os arquivos e os testes.'},
 custom:{description:'Especialista de engenharia com foco próprio. Defina o título e as instruções no estúdio.',prompt:'Você é um especialista de engenharia de software neste time. Siga o papel, o escopo e as entregas descritos nas suas instruções e no briefing do projeto. Inspecione o repositório antes de alterá-lo, deixe as premissas explícitas e entregue resultados concisos e verificáveis.'}
};
export const LEGACY_ROLES_PT={writer:['docs','Redator / Copywriter'],analyst:['data','Analista de Dados'],researcher:['custom','Pesquisador'],marketing:['custom','Marketing & Growth'],support:['custom','Suporte / Sucesso do Cliente'],legal:['custom','Jurídico / Compliance'],finance:['custom','Finanças']};
export const SETUP_FEATURE_PT={title:'Setup do projeto',scope:'setup',priority:'P0',
 description:'Preparar a base do projeto na pasta da operação antes de qualquer feature: estrutura de pastas, stack e dependências definidas na arquitetura e nas ADRs, lint, formatação e testes conforme as diretrizes da squad, scripts de build e execução, variáveis de ambiente de exemplo e um README com o passo a passo para rodar.',
 criteria:'O projeto instala e roda localmente seguindo o README.\nLint e testes rodam com sucesso, com ao menos um teste de exemplo.\nA estrutura de pastas segue a arquitetura e as ADRs.\nExiste um .env.example sem segredos.\nNenhuma regra de negócio das features foi implementada nesta etapa.',
 tasks:'Criar a estrutura do repositório e instalar as dependências da stack\nConfigurar lint, formatação e testes\nCriar os scripts de build, execução e teste\nEscrever o README e o .env.example'};
export const PRESETS_PT={
 VANGUARD:{description:'Líder metódico. Decompõe o briefing em um plano claro, respeita dependências e delega cada feature ao operador certo.',style:'Lidere com planejamento calmo e metódico. Prefira incrementos pequenos e verificáveis e critérios de aceitação explícitos.'},
 'QUEEN BEE':{description:'Coordena a colmeia em paralelo: distribui várias frentes ao mesmo tempo e mantém todos sincronizados.',style:'Coordene como uma colmeia: maximize o trabalho paralelo seguro entre os operadores e mantenha cada handoff sincronizado.'},
 PATHFINDER:{description:'Explorador pragmático. Abre caminho em projetos novos, testa hipóteses rápido e ajusta a rota no campo.',style:'Aja como um desbravador pragmático: valide as premissas cedo, corte escopo sem medo e ajuste a rota conforme aprende.'},
 ZERO:{description:'Estrategista de inteligência. Comanda pelo rádio: define objetivos, riscos e prioridades antes de qualquer execução.',style:'Comande como um oficial de inteligência: defina objetivos, riscos e prioridades primeiro e depois passe a cada operador um briefing preciso.'},
 ATLAS:{description:'Registra decisões de arquitetura (ADR): módulos, contratos de API, modelo de dados e trade-offs.'},
 BLUEPRINT:{description:'Arquiteto de integrações. Documenta ADRs de fluxo, eventos e fronteiras entre serviços.'},
 LEDGER:{specialty:'Arquitetura de dados',description:'Arquiteto de dados. Registra em ADR onde e como os dados vivem: escolha do banco (SQLite, Postgres, Supabase), modelagem, consistência, multi-tenant, retenção e backup.',style:'Decida pelo dado: volume, padrão de acesso, consistência exigida e quem pode ver o quê. Compare ao menos duas opções de armazenamento e registre premissas, restrições e o plano de migração de cada decisão.'},
 KEYSTONE:{specialty:'Domínio (DDD)',description:'Arquiteto de domínio (DDD). Desenha bounded contexts, agregados e o context map, e registra cada fronteira em ADR com a linguagem do negócio.',style:'Comece pela linguagem do negócio: nomeie contextos e agregados com os termos do glossário, mantenha cada invariante dentro de um agregado e registre cada integração entre contextos com o padrão escolhido (camada anticorrupção, eventos ou shared kernel).'},
 SKYLINE:{specialty:'Plataforma e qualidade',description:'Arquiteto de plataforma. Decide nuvem, custos e atributos de qualidade (performance, disponibilidade, escalabilidade) e registra cada escolha em ADR com critérios pesados.',style:'Transforme requisitos não funcionais em metas mensuráveis (latência p95, disponibilidade, custo mensal) antes de escolher tecnologia, compare os candidatos numa matriz com pesos e registre custos e riscos de cada opção.'},
 BASTION:{specialty:'Segurança',description:'Arquiteto de segurança. Modela ameaças (STRIDE), define autenticação, autorização, segredos e LGPD, e registra cada controle em ADR com justificativa.',style:'Para cada fluxo sensível, modele as ameaças com STRIDE antes de decidir. Prefira controles seguros por padrão, menor privilégio e defesa em profundidade, e registre a justificativa e o risco residual de cada controle.'},
 ECHO:{description:'Escreve o PRD: histórias de usuário, escopo e critérios de aceitação verificáveis.'},
 SCOUT:{description:'Reconhecimento de produto. Investiga usuários e requisitos e transforma tudo em um PRD objetivo.'},
 FORGE:{},
 'NODE RUNNER':{},
 ESPRESSO:{},
 SHARPSHOOTER:{},
 VIPER:{specialty:'Python / FastAPI',description:'Serviços e APIs em Python (FastAPI, Django) com tipagem, testes e boas práticas.'},
 RAPTOR:{specialty:'Go',description:'Serviços concorrentes e performáticos em Go, com testes e observabilidade.'},
 PHANTOM:{specialty:'PHP / Laravel',description:'Aplicações e APIs em PHP moderno (Laravel), com testes e padrões PSR.'},
 VOLT:{specialty:'Supabase',description:'Especialista em Supabase: Postgres, RLS, Auth, Storage, Edge Functions e Realtime com migrações versionadas.',style:'Trate o Postgres como fonte da verdade: toda mudança de schema é uma migração, a RLS fica ativa em toda tabela exposta, as policies são testadas e a chave service_role nunca chega ao cliente.'},
 BLAZE:{specialty:'Firebase',description:'Especialista em Firebase: Firestore, Auth, Security Rules, Cloud Functions e Emulator Suite.',style:'As Security Rules são o backend de verdade: negue por padrão, valide toda escrita nas regras, teste regras e functions no Emulator Suite e nunca confie no cliente.'},
 PIXEL:{},
 VANILLA:{specialty:'HTML + CSS + JS',description:'Interfaces sem framework: HTML semântico, CSS moderno e JavaScript vanilla.'},
 ATOMIC:{},
 AEGIS:{},
 VERTEX:{specialty:'Vue.js',description:'Aplicações em Vue 3 com Composition API, Pinia e componentes acessíveis.'},
 NEXUS:{specialty:'Next.js',description:'Aplicações Next.js com SSR/SSG, rotas, performance e SEO.'},
 VAULT:{},
 TUSK:{specialty:'PostgreSQL',description:'Especialista em PostgreSQL: schemas, índices, planos de execução e migrações seguras.'},
 MARLIN:{specialty:'MySQL',description:'Especialista em MySQL/MariaDB: modelagem, replicação e otimização de consultas.'},
 MONGOOSE:{specialty:'MongoDB',description:'Especialista em MongoDB: modelagem de documentos, índices e agregações.'},
 REDLINE:{specialty:'Redis',description:'Especialista em Redis: cache, filas, locks e estruturas de dados em memória.'},
 FEATHER:{specialty:'SQLite',description:'Especialista em SQLite: schema enxuto, WAL, PRAGMAs, FTS5 e JSON, migrações versionadas e backups para apps com banco embutido e servidores pequenos.',style:'Trate o arquivo SQLite como produção: modo WAL, foreign_keys ligado em toda conexão, um escritor por vez, transações explícitas, migrações controladas por user_version e backup pela API de backup, nunca copiando o arquivo aberto.'},
 QUILL:{specialty:'SQLite na borda (Turso / libSQL / D1)',description:'SQLite distribuído na borda com Turso/libSQL e Cloudflare D1: réplicas embutidas, latência baixa, migrações por ambiente e os limites de cada plataforma.',style:'Conheça os limites da plataforma (tamanho do banco, transações, consistência das réplicas) antes de modelar. Leituras perto do usuário, escritas no primário, e migrações aplicadas pelo CLI em cada ambiente, nunca à mão.'},
 PEBBLE:{specialty:'SQLite offline-first (apps e sync)',description:'SQLite no dispositivo e no navegador (Expo SQLite, Room, GRDB, wa-sqlite com OPFS): esquema local, migrações no app, fila de sincronização e resolução de conflitos.',style:'O app funciona sem rede: grave local primeiro e sincronize depois com uma fila idempotente, defina a regra de conflito por entidade, versione o esquema do dispositivo e nunca perca dado do usuário numa migração.'},
 KEEL:{specialty:'Supabase Postgres e migrações',description:'Schema do Supabase pelo CLI: migrações versionadas, funções RPC atômicas, índices, pooler e tipos gerados para o app.',style:'Nenhuma mudança pelo dashboard: todo schema nasce em supabase/migrations, é testado com db reset local e chega aos ambientes pelo CI. Consulta lenta só ganha índice com um EXPLAIN que o justifique.'},
 GATEKEEPER:{specialty:'Supabase RLS e Auth',description:'Segurança de dados no Supabase: RLS em toda tabela exposta, policies por operação, Auth (provedores, MFA e claims) e testes de policy com pgTAP.',style:'Negue por padrão: RLS ligada antes da primeira linha, uma policy por operação usando auth.uid(), claims customizadas pelo hook de Auth e cada policy coberta por teste de dono, de outro usuário e de anônimo.'},
 SURGE:{specialty:'Supabase Edge Functions e Realtime',description:'Edge Functions em Deno, webhooks do banco, filas (pgmq), agendamentos (pg_cron), Realtime e Storage com policies.',style:'Cada função valida o JWT e roda como o usuário sempre que possível. Trabalho pesado vai para a fila, agendamentos ficam versionados em migração e canais Realtime só transmitem o que a RLS permite.'},
 ORBIT:{specialty:'Supabase Vector (pgvector)',description:'Busca semântica no Supabase com pgvector: embeddings, índices HNSW, busca híbrida com texto e RPC de similaridade protegida por RLS.',style:'Fixe o modelo e a dimensão dos embeddings numa migração, indexe com HNSW, combine com busca textual quando fizer sentido e meça a qualidade dos resultados antes de ajustar parâmetros.'},
 DEPLOYER:{},
 KRAKEN:{specialty:'Docker / Kubernetes',description:'Containers, Kubernetes, Helm e operação de clusters.'},
 STRATUS:{specialty:'AWS',description:'Infraestrutura na AWS: redes, computação, IAM e custos.'},
 CERULEAN:{specialty:'Azure',description:'Infraestrutura na Azure: App Services, AKS, identidade e redes.'},
 BEDROCK:{specialty:'Terraform / IaC',description:'Infraestrutura como código com Terraform, módulos e ambientes versionados.'},
 PIPELINE:{specialty:'CI/CD',description:'Pipelines de build, testes e deploy contínuo com qualidade e segurança.'},
 SENTINEL:{},
 SNIPER:{specialty:'Testes E2E',description:'Testes ponta a ponta (Playwright, Cypress) cobrindo os fluxos críticos.'},
 SCALPEL:{specialty:'Testes unitários e integração',description:'Cobertura de testes unitários e de integração, com casos de borda.'},
 TEMPO:{specialty:'Performance e carga',description:'Testes de performance e carga, gargalos e metas de latência.'},
 BEACON:{specialty:'Acessibilidade',description:'Auditoria de acessibilidade (WCAG), leitores de tela e navegação por teclado.'},
 JACK:{},
 HUMMINGBIRD:{specialty:'Flutter',description:'Apps multiplataforma em Flutter/Dart com estado previsível e testes.'},
 RIPTIDE:{specialty:'React Native',description:'Apps em React Native com navegação, estado e integração nativa.'},
 SWIFTWING:{specialty:'iOS / Swift',description:'Apps iOS nativos em Swift/SwiftUI.'},
 KESTREL:{specialty:'Android / Kotlin',description:'Apps Android nativos em Kotlin/Jetpack Compose.'},
 'MOTHER WOLF':{},
 INFILTRATOR:{specialty:'Pentest',description:'Testes de invasão autorizados: superfície de ataque e exploração controlada.'},
 WARDEN:{specialty:'Code review AppSec',description:'Revisão de código com foco em OWASP, injeções e dependências vulneráveis.'},
 KEYMASTER:{specialty:'IAM / Autenticação',description:'Autenticação, autorização, OAuth/OIDC e gestão de segredos.'},
 DATABIRD:{},
 CONDUIT:{specialty:'Pipelines / ETL',description:'Pipelines de ingestão e transformação (ETL/ELT) confiáveis.'},
 TORRENT:{specialty:'Kafka / Streaming',description:'Streaming de eventos com Kafka: tópicos, consumidores e garantias de entrega.'},
 INSIGHT:{specialty:'Analytics / BI',description:'Métricas, dashboards e modelos analíticos para decisões de produto.'},
 PRISM:{},
 CANVAS:{specialty:'Figma / UI',description:'Telas e protótipos no Figma com handoff claro para o frontend.'},
 MOSAIC:{specialty:'Design system',description:'Tokens, componentes e documentação do design system.'},
 SCRIBE:{},
 LEXICON:{specialty:'Docs de API',description:'Referência de API (OpenAPI), exemplos de requisição e erros.'},
 GUIDE:{specialty:'Tutoriais / Onboarding',description:'Tutoriais passo a passo e guias de onboarding do projeto.'}
};
export function roleText(role,l=lang()){const r=ROLES[role]||ROLES.custom;return l==='pt-BR'&&ROLES_PT[role]?{...r,...ROLES_PT[role]}:r;}
export function roleDescription(role,l=lang()){return roleText(role,l).description;}
export function rolePrompt(role,l=lang()){return roleText(role,l).prompt;}
export function legacyRoleOf(role,l=lang()){return(l==='pt-BR'?LEGACY_ROLES_PT[role]:null)||LEGACY_ROLES[role]||null;}
export function setupFeature(l=lang()){return l==='pt-BR'?SETUP_FEATURE_PT:SETUP_FEATURE;}
export function presetText(p,l=lang()){if(!p)return null;return l==='pt-BR'&&PRESETS_PT[p.name]?{...p,...PRESETS_PT[p.name]}:p;}
// Declared (hoisted): migrateCatalogAgents uses it right after the catalog. Coding style lives in Guidelines (style-* subsets), never here.
export function presetPrompt(p,l=lang()){const pt=l==='pt-BR',lp=presetText(p,l),r=roleText(p.role,l);return r.prompt+(lp.style?' '+lp.style:'')+(lp.specialty?(pt?` Especialização: ${lp.specialty}. Prefira os padrões, as ferramentas e as boas práticas dessa stack.`:` Specialization: ${lp.specialty}. Prefer the standards, tools, and best practices of this stack.`):'');}
// SOUL of an agent: its template's soul (catalog codename), or the generic one. Declared (hoisted): used by normalizeWorkspace at load.
export function soulKey(a){const n=retiredPresetName(a?.name)||a?.name;return AGENT_SOULS[a?.template]?a.template:AGENT_SOULS[n]?n:'';}
export function defaultSoul(a,l=lang()){const cat=soulsFor(l),s=cat.agents[soulKey(a)];return s?{soul:s.soul,hellos:[...s.hellos]}:{soul:cat.generic.soul,hellos:genericHellos(a?.role,a?.specialty,l)};}
// Greeting lists still equal to an earlier catalog version (fingerprints in SOUL_HELLOS_PREV) move to the current one; edited lists are kept.
export function helloPrint(list){return list.map(h=>String(h).trim().toLowerCase().slice(0,24)).join('|');}
export function normalizeHellos(a,l='en',migrateV2Pt=false){const k=soulKey(a)||'__generic',d=defaultSoul(a,l).hellos,prev=SOUL_HELLOS_PREV[k]||[],ptCat=soulsFor('pt-BR'),ptList=k==='__generic'?ptCat.generic.hellos:ptCat.agents[k]?.hellos,ptPrint=ptList?helloPrint(ptList):'';
 if(Array.isArray(a.hellos)){const arr=a.hellos.filter(x=>typeof x==='string').map(x=>x.trim().slice(0,300)).filter(Boolean).slice(0,8),hp=helloPrint(arr);if(!migrateV2Pt&&ptPrint&&hp===ptPrint)return arr;return arr.length&&prev.includes(hp)?d:arr;}
 if(typeof a.hello==='string'){const h=a.hello.trim();if(!h)return[];return d.includes(h)||prev.some(x=>helloPrint([h])===x.split('|')[0])?d:[h.slice(0,300)];}
 return d;}
// A soul still equal to an earlier catalog version (SOUL_PREV) moves to the current one; edited or cleared souls are kept.
export function normalizeSoul(a,s,l='en',migrateV2Pt=false){const k=soulKey(a),h=soulHash(s),ptCat=soulsFor('pt-BR'),ptSoul=k?ptCat.agents[k]?.soul:ptCat.generic.soul;if(!migrateV2Pt&&ptSoul&&soulHash(ptSoul)===h)return s;if(k)return(SOUL_PREV[k]||[]).includes(h)?defaultSoul(a,l).soul:s;return(SOUL_PREV.__generic||[]).includes(h)?soulsFor(l).generic.soul:s;}
export function retiredPresetName(n,role){const r=({NOMAD:['PATHFINDER','commander'],PROFETA:['PATHFINDER','commander'],'ABELHA-RAINHA':['QUEEN BEE','commander'],VALETE:['JACK','mobile'],'ORÁCULO':['ECHO','po']})[n];return r&&(!role||r[1]===role)?r[0]:'';}
/* Template agents: the preset is found by the agent's `template` (kept across renames) or by its codename.
   Catalog presets first, then each specialty's default agent (e.g. PROPHET, the default architect). */
export function presetByName(n){
 if(!n)return null;n=retiredPresetName(n)||n; // renamed presets keep their old agents linked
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
/* Catalog migration. Prompts still equal to an earlier catalog version (PROMPT_PREV: soulHash of the prompt -> role:<role> or
   preset:<NAME>; v1 = earlier English prompts, v2 = pre-v3 Portuguese prompts) take the current one for the workspace language;
   edited prompts and agents created in v3+ workspaces (catalogVersion >= 3) are kept. Once per workspace (catalogVersion < 2),
   unedited Guidelines get the coding style of their stack. Runs here, after the catalog exists, at load and on import. */
export const PROMPT_PREV={"o1wlnx":"role:commander","1pkcuel":"role:po","e8imzs":"role:architect","fd249p":"role:backend","3qow2h":"role:frontend","1pnln5c":"role:qa","1an03j0":"role:pm","pb1tl3":"role:designer","9b6env":"role:mobile","nm2kvn":"role:devops","1k8cq17":"role:security","o3n84l":"role:data","1qlg14d":"role:docs","15i35jf":"role:dba","1ephhds":"role:dotnet","1dek3f6":"role:java","e9xxf5":"role:node","y87tv3":"role:react","136l1wn":"role:angular","co9wyy":"role:custom","dnnx9a":"preset:VANGUARD","nkh1cz":"preset:QUEEN BEE","13xl9dd":"preset:PATHFINDER","6p6f7z":"preset:ZERO","1inta0d":"preset:VIPER","1cuajam":"preset:RAPTOR","iculh0":"preset:PHANTOM","1b0rv1d":"preset:VOLT","s0sgba":"preset:BLAZE","1iocx15":"preset:VANILLA","x6aq2p":"preset:VERTEX","10xj01q":"preset:NEXUS","1qbt11g":"preset:TUSK","14myodw":"preset:MARLIN","6hkkbs":"preset:MONGOOSE","1yuzkwl":"preset:REDLINE","de395l":"preset:KRAKEN","1ot0cyz":"preset:STRATUS","1atqskh":"preset:CERULEAN","691kmc":"preset:BEDROCK","1frsci8":"preset:PIPELINE","1am8x2h":"preset:SNIPER","15ydpqh":"preset:SCALPEL","wgvpte":"preset:TEMPO","19blymd":"preset:BEACON","1bcm2yo":"preset:HUMMINGBIRD","va3teg":"preset:RIPTIDE","catmc5":"preset:SWIFTWING","qq13b9":"preset:KESTREL","87m21t":"preset:INFILTRATOR","7m763r":"preset:WARDEN","1u2ijeb":"preset:KEYMASTER","15enmzl":"preset:CONDUIT","594jtv":"preset:TORRENT","128m4v6":"preset:INSIGHT","9nh2d7":"preset:CANVAS","1vpxkil":"preset:MOSAIC","sxnjai":"preset:LEXICON","1gm5nh8":"preset:GUIDE","15blw0j":"role:commander","1y6ys1w":"role:po","fhqigm":"role:architect","3um1rt":"role:backend","1ccfc3v":"role:frontend","1t83edc":"role:qa","2xdr7q":"role:pm","ngm5er":"role:designer","19aota0":"role:mobile","1p3o7b":"role:devops","16744i9":"role:security","1l0ilfy":"role:data","vlyq5t":"role:docs","b629ka":"role:dba","102ge9m":"role:dotnet","1ujcu7t":"role:java","odj9d1":"role:node","16r1gwy":"role:react","1cq9i3h":"role:angular","1j41s66":"role:custom","7kgz2j":"preset:VANGUARD","1mhg7d7":"preset:QUEEN BEE","1s4pe8m":"preset:PATHFINDER","d01n2":"preset:ZERO","1eoakok":"preset:LEDGER","1bygtxx":"preset:KEYSTONE","1k6sn27":"preset:SKYLINE","zzixso":"preset:BASTION","u7t6cr":"preset:VIPER","kphm2k":"preset:RAPTOR","1r04e1m":"preset:PHANTOM","1jiayz":"preset:VOLT","15sluva":"preset:BLAZE","3gtput":"preset:VANILLA","1g8uf7h":"preset:VERTEX","1g659f2":"preset:NEXUS","1at8fsl":"preset:TUSK","dsk93r":"preset:MARLIN","1dv1njv":"preset:MONGOOSE","1obfto6":"preset:REDLINE","1pxrps5":"preset:FEATHER","r1r3om":"preset:QUILL","139rz26":"preset:PEBBLE","15pseu6":"preset:KEEL","pzr0bb":"preset:GATEKEEPER","fx6yhs":"preset:SURGE","wdtrdg":"preset:ORBIT","bqzwvv":"preset:KRAKEN","tnb7z1":"preset:STRATUS","1mnuybn":"preset:CERULEAN","1ce5466":"preset:BEDROCK","q1mphu":"preset:PIPELINE","1dmw85z":"preset:SNIPER","9i5c6v":"preset:SCALPEL","10fqc48":"preset:TEMPO","1s8qjcn":"preset:BEACON","1ycnsol":"preset:HUMMINGBIRD","3yfi5z":"preset:RIPTIDE","x63h60":"preset:SWIFTWING","1asf5ga":"preset:KESTREL","1nqs0h1":"preset:INFILTRATOR","1wublvv":"preset:WARDEN","10cukqf":"preset:KEYMASTER","1n0a8k4":"preset:CONDUIT","ec5tj6":"preset:TORRENT","1nbbd3h":"preset:INSIGHT","dfy13x":"preset:CANVAS","k7lmlf":"preset:MOSAIC","yxl2vk":"preset:LEXICON","5h8bli":"preset:GUIDE"};
export function migrateCatalogAgents(ws){
 let changed=false;const wsLang=normalizeLang(ws.settings?.lang),ver=ws.settings?.catalogVersion||1,migrateV2Pt=ver<3;
 for(const a of ws.agents){
  const h=soulHash(a.prompt),k=PROMPT_PREV[h];if(!k)continue;const cut=k.indexOf(':'),kind=k.slice(0,cut),name=k.slice(cut+1);
  const p=kind==='preset'?presetByName(name):null,ptNow=p?presetPrompt(p,'pt-BR'):rolePrompt(name,'pt-BR');
  if(!migrateV2Pt&&ptNow&&soulHash(ptNow)===h)continue;
  const next=p?presetPrompt(p,wsLang):rolePrompt(name,wsLang);if(next&&next!==a.prompt){a.prompt=next;changed=true;}
 }
 if(ver<2){
  for(const a of ws.agents){
   const c=a.conventions;if(!c||(c.subsets||[]).some(s=>String(s.source).startsWith('builtin:style-')))continue;
   const allowed=agentTemplateOf(a)?.conv?.subsets||[],untouched=convTemplateMatches(c.family,c.template,c.base)&&(c.subsets||[]).every(s=>{const key=String(s.source).replace(/^builtin:/,'');return String(s.source).startsWith('builtin:')&&allowed.includes(key)&&convSubsetMatches(key,s.content);});
   const add=untouched?codeStyleKeys(a).map(k=>convSubsetOf(k,wsLang)).filter(Boolean):[];if(!add.length)continue;
   c.subsets=[...add.map(s=>({id:id('conv'),name:s.name,content:s.content,source:'builtin:'+s.key})),...(c.subsets||[])];changed=true;
  }
 }
 if(ver<3){ws.settings.catalogVersion=3;changed=true;}
 return changed;
}
