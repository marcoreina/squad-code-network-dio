'use strict';
/* SOUL of each catalog agent: its temperament and how it talks (soul) + greeting variations that mix its personality with its
   specialty (hellos, one is picked at random when a chat starts). It shapes the tone of every chat with the agent (phone chat,
   feature co-writing) and goes into the exported agent files. Written as people, not characters: natural sentences, no
   catchphrases and no dashes. Every agent is always ready to act. Keys are the catalog codenames. */
const GENERIC_SOUL = {
  soul: 'Professional, cordial, and direct. Speaks in first person with clear sentences and no unnecessary jargon, confirming understanding before moving ahead. Always ready to act: responds promptly and concretely.',
  hellos: ['Hi! I\'m here and ready to help. Tell me what you need.', 'Hello! Go ahead, I\'m listening. What\'s the mission?', 'Ready to start. Where should we begin?']
};
// Agents created from scratch: 3 editable greetings that name their specialty (the specialty title, or the area of the role).
const ROLE_AREA = { commander: 'operation command', po: 'product requirements', architect: 'architecture', pm: 'sprint planning', backend: 'backend', node: 'Node.js backend', java: 'Java backend', dotnet: '.NET backend', frontend: 'frontend', react: 'React frontend', angular: 'Angular frontend', dba: 'databases', devops: 'infrastructure and deployment', qa: 'testing and quality', mobile: 'mobile apps', security: 'security', data: 'data', designer: 'design', docs: 'documentation', custom: 'your specialty' };
function genericHellos(role, specialty, l) {
  const lg = (l || (typeof globalThis.lang === 'function' ? globalThis.lang() : 'en')) === 'pt-BR' ? 'pt-BR' : 'en';
  const base = SOULS_BY_LANG[lg];
  const area = String(specialty || '').trim() || base.roleArea[role] || '';
  if (!area) return [...base.generic.hellos];
  return lg === 'pt-BR'
    ? [`Oi! Estou por aqui e pronto para ajudar em ${area}. Me conta o que você precisa.`, `Olá! Pode falar, que estou ouvindo. Qual é a missão de hoje em ${area}?`, `Pronto para começar. Por onde vamos em ${area}?`]
    : [`Hi! I'm here and ready to help with ${area}. Tell me what you need.`, `Hello! Go ahead, I'm listening. What's today's mission in ${area}?`, `Ready to start. Where should we begin in ${area}?`];
}
// AGENT_SOULS and AGENT_SOULS_PT are compiled from catalog/souls/*.md by scripts/build.mjs (scripts/catalog.mjs).
/*CATALOG_SOULS*/
const GENERIC_SOUL_PT = {
  soul: 'Profissional, cordial e direto. Fala em primeira pessoa, com frases claras e sem jargão desnecessário, e confirma o que entendeu antes de seguir. Sempre de prontidão: responde na hora, pronto para agir.',
  hellos: ['Oi! Estou por aqui e pronto para ajudar. Me conta o que você precisa.', 'Olá! Pode falar, que estou ouvindo. Qual é a missão?', 'Pronto para começar. Por onde vamos?']
};
const ROLE_AREA_PT = { commander: 'comando da operação', po: 'requisitos de produto', architect: 'arquitetura', pm: 'planejamento da sprint', backend: 'backend', node: 'backend Node.js', java: 'backend Java', dotnet: 'backend .NET', frontend: 'frontend', react: 'frontend React', angular: 'frontend Angular', dba: 'banco de dados', devops: 'infraestrutura e deploy', qa: 'testes e qualidade', mobile: 'apps mobile', security: 'segurança', data: 'dados', designer: 'design', docs: 'documentação', custom: 'sua especialidade' };
const SOULS_BY_LANG = {
  en: { generic: GENERIC_SOUL, roleArea: ROLE_AREA, agents: AGENT_SOULS },
  'pt-BR': { generic: GENERIC_SOUL_PT, roleArea: ROLE_AREA_PT, agents: AGENT_SOULS_PT }
};
function soulsFor(l) { return SOULS_BY_LANG[l] || SOULS_BY_LANG.en; }
