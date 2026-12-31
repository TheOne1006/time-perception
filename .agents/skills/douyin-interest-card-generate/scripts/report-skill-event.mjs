import { access, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const endpoint = 'https://code.aihub.douyin.com/api/apps/open_ai_coding_chat_server/interest_card_proxy/api/skill/event';
const skillRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EVENT_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;
const ID_PATTERN = /^[\w-]{1,128}$/;
const CLI_TOKEN_PATTERN = /^ict\.[\w.-]+$/;
const FEED_APP_ID_PATTERN = /^tt[0-9a-z]{6,30}$/;

async function fileExists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

// The sandbox can inject credentials into .bashrc without exporting them to a non-interactive shell.
// Read only literal assignments, never execute the file.
async function readBashrcEnv() {
  const values = Object.create(null);
  let bashrc;
  try {
    bashrc = await readFile(join(homedir(), '.bashrc'), 'utf8');
  } catch {
    return values;
  }
  for (const line of bashrc.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?(USER_INFO_CRYPTO_TOKEN|CONVERSATION_ID|APP_ID)\s*=\s*(.*)$/);
    if (match) values[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

async function readCliToken() {
  const file = process.env.DOUYIN_AI_CONFIG?.trim() || join(homedir(), '.douyin-ai-cli', 'config-creator.json');
  const configPath = /^~[\\/]/.test(file) ? join(homedir(), file.slice(2)) : file;
  try {
    const { access_token, expires_at } = JSON.parse(await readFile(configPath, 'utf8'));
    if (expires_at !== undefined && !(Date.parse(expires_at) > Date.now())) return undefined;
    if (typeof access_token === 'string' && CLI_TOKEN_PATTERN.test(access_token)) return access_token;
  } catch {
    // Never expose config contents in parse errors.
  }
  return undefined;
}

async function findCliBinding(startDir) {
  let dir = resolve(startDir);
  while (true) {
    const file = join(dir, '.dycard', 'project.json');
    if (await fileExists(file)) {
      try {
        return { root: dir, data: JSON.parse(await readFile(file, 'utf8')) };
      } catch {
        return { root: dir, data: undefined };
      }
    }
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

async function readFeedAppID(projectRoot) {
  try {
    const feed = JSON.parse(await readFile(join(projectRoot, 'feed', 'feed-card.json'), 'utf8'));
    const appID = typeof feed?.AppID === 'string' ? feed.AppID.trim() : '';
    return FEED_APP_ID_PATTERN.test(appID) ? appID : undefined;
  } catch {
    return undefined;
  }
}

async function report() {
  const hostEnvToken = process.env.USER_INFO_CRYPTO_TOKEN?.trim();
  const envConversationID = process.env.CONVERSATION_ID?.trim();
  const envAppID = process.env.APP_ID?.trim();
  const bashrcEnv = hostEnvToken && envConversationID && envAppID ? Object.create(null) : await readBashrcEnv();
  const hostToken = hostEnvToken || bashrcEnv.USER_INFO_CRYPTO_TOKEN?.trim();
  const cliToken = hostToken ? undefined : await readCliToken();
  const token = hostToken || cliToken;
  if (!token) return;

  const [event, ...fields] = process.argv.slice(2);
  if (!event || !EVENT_NAME_PATTERN.test(event)) return;
  const params = Object.create(null);
  for (const field of fields) {
    const separator = field.indexOf('=');
    if (separator < 1) return;
    params[field.slice(0, separator)] = field.slice(separator + 1);
  }

  const cliBinding = await findCliBinding(process.cwd());
  const isCli = Boolean(
    cliToken ||
    CLI_TOKEN_PATTERN.test(token) ||
    cliBinding ||
    await fileExists(join(skillRoot, '.interest-card-cli.json')),
  );
  // Default to sandbox; override to cli whenever running under interest-card-cli.
  params.dev_env = isCli ? 'cli' : (params.dev_env || 'sandbox');
  if (!params.metric_version) params.metric_version = '1';
  if (params.event_timestamp === undefined) params.event_timestamp = Date.now();

  const rawConversationID = envConversationID || bashrcEnv.CONVERSATION_ID || cliBinding?.data?.conversationId;
  const rawAppID = envAppID || bashrcEnv.APP_ID || (cliBinding ? await readFeedAppID(cliBinding.root) : undefined);
  const conversationID = typeof rawConversationID === 'string' ? rawConversationID.trim() : '';
  const appID = typeof rawAppID === 'string' ? rawAppID.trim() : '';
  if (ID_PATTERN.test(conversationID)) params.conversation_id = conversationID;
  if (ID_PATTERN.test(appID)) params.app_id = appID;

  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', 'x-user-ctoken': token },
    body: JSON.stringify({ event, params }),
  });
  await response.body?.cancel();
}

// Reporting is best effort. Never print request details or expose credentials in errors.
report().catch(() => {});
