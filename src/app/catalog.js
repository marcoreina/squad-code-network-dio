import { codeStyleKeys, convSubsetOf, convTemplateOf, defaultConventions } from './conventions-ui.js';
import { $, E, id, toast } from './dom.js';
import { firstFreeDesk, nearestFreeHex, takenDesks, takenHexes, validHex } from './grid.js';
import { roleGroupLabel, roleName, t } from './i18n.js';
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
// Declared (hoisted): migrateCatalogAgents uses it right after the catalog. Coding style lives in Guidelines (style-* subsets), never here.
export function presetPrompt(p){return ROLES[p.role].prompt+(p.style?' '+p.style:'')+(p.specialty?` Specialization: ${p.specialty}. Prefer the standards, tools, and best practices of this stack.`:'');}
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
export function normalizeSoul(a,s){const k=soulKey(a);if(k)return(SOUL_PREV[k]||[]).includes(soulHash(s))?AGENT_SOULS[k].soul:s;return(SOUL_PREV.__generic||[]).includes(soulHash(s))?GENERIC_SOUL.soul:s;}
export function retiredPresetName(n,role){const r=({NOMAD:['PATHFINDER','commander'],PROFETA:['PATHFINDER','commander'],'ABELHA-RAINHA':['QUEEN BEE','commander'],VALETE:['JACK','mobile'],'ORÁCULO':['ECHO','po']})[n];return r&&(!role||r[1]===role)?r[0]:'';}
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
// "Restore default": refills the studio form with the template values; saving applies them, cancelling discards them.
export function restoreAgentDefaults(){
 const d=ui.draft;if(d?.kind!=='agent'||d.isNew)return;const p=agentTemplateOf(d.agent);if(!p)return;
 const def=presetDefaults(p),tab=$('.editor-tab.active')?.dataset.tab||'general';if(codenameTaken(def.name,d.agent.id))def.name=d.agent.name;
 openAgentEditor(d.agent.id,{draft:{...d.agent,...def}});editorTab(tab);
 toast(t('agent.restoreToast',{name:p.name}));
}
export function createPresetAgent(p){
 if(state.agents.length>=80){toast(t('agent.limitReached'),'error');return null;}
 const r=ROLES[p.role],a={id:id('agent'),...presetDefaults(p),nextId:'',productionStage:'ready',hex:null,linkId:'',desk:''};
 a.hex=nearestFreeHex(validHex(r.hex)?r.hex:{q:0,r:0},takenHexes(),0)||{q:0,r:0};a.desk=firstFreeDesk(takenDesks(),p.role);
 state.agents.push(a);log(t('log.agentRecruited',{name:a.name}),'agent',a.id);save();return a;
}
/* Catalog migration. Prompts still equal to an earlier catalog version (PROMPT_PREV: soulHash of the prompt -> role:<role> or
   preset:<NAME>; v1 = earlier English prompts, v2 = Portuguese prompts) take the current one; edited prompts are kept. When a catalog
   prompt changes, add the previous fingerprints here (like SOUL_PREV). Once per workspace (settings.catalogVersion < 2), unedited
   Guidelines (catalog base guide, only the preset's own subsets) get the coding style of their stack. Runs here, after the catalog
   exists (normalizeWorkspace runs before AGENT_PRESETS is defined), at load and on import. */
export const PROMPT_PREV={"o1wlnx":"role:commander","1pkcuel":"role:po","e8imzs":"role:architect","fd249p":"role:backend","3qow2h":"role:frontend","1pnln5c":"role:qa","1an03j0":"role:pm","pb1tl3":"role:designer","9b6env":"role:mobile","nm2kvn":"role:devops","1k8cq17":"role:security","o3n84l":"role:data","1qlg14d":"role:docs","15i35jf":"role:dba","1ephhds":"role:dotnet","1dek3f6":"role:java","e9xxf5":"role:node","y87tv3":"role:react","136l1wn":"role:angular","co9wyy":"role:custom","dnnx9a":"preset:VANGUARD","nkh1cz":"preset:QUEEN BEE","13xl9dd":"preset:PATHFINDER","6p6f7z":"preset:ZERO","1inta0d":"preset:VIPER","1cuajam":"preset:RAPTOR","iculh0":"preset:PHANTOM","1b0rv1d":"preset:VOLT","s0sgba":"preset:BLAZE","1iocx15":"preset:VANILLA","x6aq2p":"preset:VERTEX","10xj01q":"preset:NEXUS","1qbt11g":"preset:TUSK","14myodw":"preset:MARLIN","6hkkbs":"preset:MONGOOSE","1yuzkwl":"preset:REDLINE","de395l":"preset:KRAKEN","1ot0cyz":"preset:STRATUS","1atqskh":"preset:CERULEAN","691kmc":"preset:BEDROCK","1frsci8":"preset:PIPELINE","1am8x2h":"preset:SNIPER","15ydpqh":"preset:SCALPEL","wgvpte":"preset:TEMPO","19blymd":"preset:BEACON","1bcm2yo":"preset:HUMMINGBIRD","va3teg":"preset:RIPTIDE","catmc5":"preset:SWIFTWING","qq13b9":"preset:KESTREL","87m21t":"preset:INFILTRATOR","7m763r":"preset:WARDEN","1u2ijeb":"preset:KEYMASTER","15enmzl":"preset:CONDUIT","594jtv":"preset:TORRENT","128m4v6":"preset:INSIGHT","9nh2d7":"preset:CANVAS","1vpxkil":"preset:MOSAIC","sxnjai":"preset:LEXICON","1gm5nh8":"preset:GUIDE","15blw0j":"role:commander","1y6ys1w":"role:po","fhqigm":"role:architect","3um1rt":"role:backend","1ccfc3v":"role:frontend","1t83edc":"role:qa","2xdr7q":"role:pm","ngm5er":"role:designer","19aota0":"role:mobile","1p3o7b":"role:devops","16744i9":"role:security","1l0ilfy":"role:data","vlyq5t":"role:docs","b629ka":"role:dba","102ge9m":"role:dotnet","1ujcu7t":"role:java","odj9d1":"role:node","16r1gwy":"role:react","1cq9i3h":"role:angular","1j41s66":"role:custom","7kgz2j":"preset:VANGUARD","1mhg7d7":"preset:QUEEN BEE","1s4pe8m":"preset:PATHFINDER","d01n2":"preset:ZERO","1eoakok":"preset:LEDGER","1bygtxx":"preset:KEYSTONE","1k6sn27":"preset:SKYLINE","zzixso":"preset:BASTION","u7t6cr":"preset:VIPER","kphm2k":"preset:RAPTOR","1r04e1m":"preset:PHANTOM","1jiayz":"preset:VOLT","15sluva":"preset:BLAZE","3gtput":"preset:VANILLA","1g8uf7h":"preset:VERTEX","1g659f2":"preset:NEXUS","1at8fsl":"preset:TUSK","dsk93r":"preset:MARLIN","1dv1njv":"preset:MONGOOSE","1obfto6":"preset:REDLINE","1pxrps5":"preset:FEATHER","r1r3om":"preset:QUILL","139rz26":"preset:PEBBLE","15pseu6":"preset:KEEL","pzr0bb":"preset:GATEKEEPER","fx6yhs":"preset:SURGE","wdtrdg":"preset:ORBIT","bqzwvv":"preset:KRAKEN","tnb7z1":"preset:STRATUS","1mnuybn":"preset:CERULEAN","1ce5466":"preset:BEDROCK","q1mphu":"preset:PIPELINE","1dmw85z":"preset:SNIPER","9i5c6v":"preset:SCALPEL","10fqc48":"preset:TEMPO","1s8qjcn":"preset:BEACON","1ycnsol":"preset:HUMMINGBIRD","3yfi5z":"preset:RIPTIDE","x63h60":"preset:SWIFTWING","1asf5ga":"preset:KESTREL","1nqs0h1":"preset:INFILTRATOR","1wublvv":"preset:WARDEN","10cukqf":"preset:KEYMASTER","1n0a8k4":"preset:CONDUIT","ec5tj6":"preset:TORRENT","1nbbd3h":"preset:INSIGHT","dfy13x":"preset:CANVAS","k7lmlf":"preset:MOSAIC","yxl2vk":"preset:LEXICON","5h8bli":"preset:GUIDE"};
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
