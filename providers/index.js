'use strict';
/*
 * Registry of provider adapters. The bridge (server.js) owns what is common to every run: project folder and git isolation,
 * concurrency, timeout, cancel and shutdown, events, history and SSE. An adapter owns what is specific to one agent CLI.
 *
 * createAdapter({ root, home, getTmpDir }) returns:
 *   id, label, command       registry key, product name and executable name (both used in messages)
 *   defaultBin               executable used when the UI does not set one
 *   version(bin)             -> { resolved, version, error }
 *   models(bin, {refresh})   -> { ok, models, account, cached, resolved, error }
 *   validateOptions(o)       whitelisted run options of this CLI; throws on an invalid one
 *   prepareRun({ id, prompt, systemPrompt, opts })
 *                            -> { args, displayArgs, env, stdin, files }; displayArgs hides temp paths, `files` are removed when the run ends
 *   parseEvent(line)         one stdout line as an event of the app (Claude Code's stream-json format)
 *   isResult(event)          whether the event closes the run
 *   readResult(event|null)   -> { isError, error, text, costUsd, durationMs, numTurns, sessionId }
 *
 * To add a provider, create its file here and list it in FACTORIES. Claude Code is the only one today, so every run uses it.
 */
const FACTORIES = { claude: require('./claude.js').createAdapter };
const DEFAULT_PROVIDER = 'claude';

/** Builds every adapter once and returns the lookup `getProvider(id)`. */
function createProviders(context) {
  const adapters = new Map(Object.entries(FACTORIES).map(([id, create]) => [id, create(context)]));
  return (id = DEFAULT_PROVIDER) => {
    const adapter = adapters.get(id);
    if (!adapter) throw new Error(`Unknown provider: ${id}`);
    return adapter;
  };
}

module.exports = { createProviders };
