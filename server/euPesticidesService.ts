import fs from 'node:fs/promises';
import path from 'node:path';

export const EU_DATASET_PORTAL_URL = 'https://data.europa.eu/data/datasets/pesticides?locale=en';
export const EU_ACTIVE_SUBSTANCES_API_URL =
  'https://api.datalake.sante.service.ec.europa.eu/sante/pesticides/active-substances-download?format=json&api-version=v3.0';

export interface EuActiveSubstanceRecord {
  id: number;
  name: string;
  status: 'Approved' | 'Not approved' | 'Pending';
  cas?: string;
  approvalDate?: string;
  expiryDate?: string;
  category?: string;
  riskAssessment?: string;
  rms?: string;
  corms?: string;
  countries?: string[];
  adi?: string;
  arfd?: string;
  aoel?: string;
  aaoel?: string;
  clp?: string;
  basic?: boolean;
  lowRisk?: boolean;
  cfs?: boolean;
  cfsType?: string;
  micro?: boolean;
  isGroup?: boolean;
  legislation?: string;
  remark?: string;
  residues?: string[];
  mrlUrl?: string;
}

export interface EuActiveSubstancesPayload {
  sourceUrl: string;
  apiEndpoint: string;
  sourceMode: 'live' | 'snapshot';
  fetchedAt: string;
  count: number;
  items: EuActiveSubstanceRecord[];
}

interface RawEuRecord {
  substance_id?: unknown;
  substance_name?: unknown;
  as_cas_number?: unknown;
  substance_status?: unknown;
  approval_date?: unknown;
  expiry_date?: unknown;
  risk_assessment?: unknown;
  substance_category?: unknown;
  as_is_group?: unknown;
  as_micro_org?: unknown;
  rms?: unknown;
  corms?: unknown;
  remark?: unknown;
  legislations_actives?: unknown;
  tox_value_adi?: unknown;
  tox_value_arfd?: unknown;
  tox_value_aoel?: unknown;
  tox_value_aaoel?: unknown;
  authorisations_at_nat_level?: unknown;
  classification_reg_1272?: unknown;
  basic_substance?: unknown;
  low_risk_active_substance?: unknown;
  candidate_for_substitution?: unknown;
  candidate_for_substitution_type?: unknown;
  pesticide_residue_linked?: unknown;
  pest_res_mrl_webpage?: unknown;
}

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
let cachedPayload: EuActiveSubstancesPayload | null = null;
let cachedAtMs = 0;
let inflightPromise: Promise<EuActiveSubstancesPayload> | null = null;

function stripHtmlClean(raw: unknown, maxLen = 220): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeStatus(raw: unknown): 'Approved' | 'Not approved' | 'Pending' {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s === 'Approved') return 'Approved';
  if (s === 'Pending') return 'Pending';
  return 'Not approved';
}

function normalizeStr(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

function parseConcatenatedJsonObjects(rawText: string): EuActiveSubstanceRecord[] {
  const map = new Map<number, EuActiveSubstanceRecord & { _res: Set<string> }>();
  let i = 0;
  const len = rawText.length;

  while (i < len) {
    while (i < len && rawText[i] !== '{') i++;
    if (i >= len) break;

    let depth = 0;
    let inStr = false;
    let esc = false;
    const start = i;

    for (; i < len; i++) {
      const ch = rawText[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
      }
    }

    if (depth !== 0) break;

    let r: RawEuRecord;
    try {
      r = JSON.parse(rawText.slice(start, i)) as RawEuRecord;
    } catch {
      continue;
    }

    const id = typeof r.substance_id === 'number' ? r.substance_id : Number(r.substance_id);
    const name = normalizeStr(r.substance_name);
    if (!Number.isFinite(id) || !name) continue;

    const existing = map.get(id);
    if (!existing) {
      const item: EuActiveSubstanceRecord & { _res: Set<string> } = {
        id,
        name,
        status: normalizeStatus(r.substance_status),
        _res: new Set<string>(),
      };

      const cas = normalizeStr(r.as_cas_number);
      if (cas && cas !== 'No CAS allocated') item.cas = cas;

      const approvalDate = normalizeStr(r.approval_date);
      if (approvalDate) item.approvalDate = approvalDate;

      const expiryDate = normalizeStr(r.expiry_date);
      if (expiryDate) item.expiryDate = expiryDate;

      const category = normalizeStr(r.substance_category);
      if (category) item.category = category;

      const riskAssessment = normalizeStr(r.risk_assessment);
      if (riskAssessment) item.riskAssessment = riskAssessment;

      const rms = normalizeStr(r.rms);
      if (rms) item.rms = rms;

      const corms = normalizeStr(r.corms);
      if (corms) item.corms = corms;

      const nat = normalizeStr(r.authorisations_at_nat_level);
      if (nat) {
        item.countries = nat
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);
      }

      const adi = normalizeStr(r.tox_value_adi);
      if (adi) item.adi = adi;

      const arfd = normalizeStr(r.tox_value_arfd);
      if (arfd) item.arfd = arfd;

      const aoel = normalizeStr(r.tox_value_aoel);
      if (aoel) item.aoel = aoel;

      const aaoel = normalizeStr(r.tox_value_aaoel);
      if (aaoel) item.aaoel = aaoel;

      const clp = normalizeStr(r.classification_reg_1272);
      if (clp) item.clp = clp;

      if (r.basic_substance === 'Yes') item.basic = true;
      if (r.low_risk_active_substance === 'Yes') item.lowRisk = true;
      if (r.candidate_for_substitution === 'Yes') item.cfs = true;

      const cfsType = normalizeStr(r.candidate_for_substitution_type);
      if (cfsType) item.cfsType = cfsType;

      if (r.as_micro_org === 'Yes') item.micro = true;
      if (r.as_is_group === 'Yes') item.isGroup = true;

      const legislation = stripHtmlClean(r.legislations_actives, 220);
      if (legislation) item.legislation = legislation;

      const remark = stripHtmlClean(r.remark, 220);
      if (remark) item.remark = remark;

      const residue = normalizeStr(r.pesticide_residue_linked);
      if (residue) item._res.add(residue);

      const mrlUrl = normalizeStr(r.pest_res_mrl_webpage);
      if (mrlUrl && mrlUrl.startsWith('https://')) item.mrlUrl = mrlUrl;

      map.set(id, item);
    } else {
      const residue = normalizeStr(r.pesticide_residue_linked);
      if (residue) existing._res.add(residue);

      const mrlUrl = normalizeStr(r.pest_res_mrl_webpage);
      if (!existing.mrlUrl && mrlUrl && mrlUrl.startsWith('https://')) {
        existing.mrlUrl = mrlUrl;
      }
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      const { _res, ...rest } = entry;
      const residues = Array.from(_res).slice(0, 4);
      if (residues.length > 0) {
        rest.residues = residues;
      }
      return rest;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

async function readSnapshotFallback(): Promise<EuActiveSubstancesPayload> {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'eu_active_substances.json'),
    path.resolve(process.cwd(), 'dist', 'assets', 'aistudio', 'eu_active_substances.json'),
  ];

  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        sourceUrl?: string;
        apiEndpoint?: string;
        fetchedAt?: string;
        items?: EuActiveSubstanceRecord[];
      };
      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        return {
          sourceUrl: parsed.sourceUrl || EU_DATASET_PORTAL_URL,
          apiEndpoint: parsed.apiEndpoint || EU_ACTIVE_SUBSTANCES_API_URL,
          sourceMode: 'snapshot',
          fetchedAt: parsed.fetchedAt || new Date().toISOString(),
          count: parsed.items.length,
          items: parsed.items,
        };
      }
    } catch {
      // Try next path
    }
  }

  throw new Error('Локальний кеш бази активних речовин ЄС недоступний.');
}

async function fetchLiveFromEuDataLake(): Promise<EuActiveSubstancesPayload> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);

  try {
    const response = await fetch(EU_ACTIVE_SUBSTANCES_API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/x-ndjson, application/json, text/plain',
        'User-Agent': 'AgroAdvisor-EU-Pesticides-Integration/1.0',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`DG SANTE EU API повернув HTTP ${response.status}.`);
    }

    const MAX_EU_API_BYTES = 20 * 1024 * 1024;
    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_EU_API_BYTES) {
      throw new Error('Відповідь EU Pesticides API перевищує допустимий розмір.');
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_EU_API_BYTES) {
      throw new Error('Відповідь EU Pesticides API перевищує допустимий розмір.');
    }
    const rawText = new TextDecoder('utf-8').decode(buffer);
    const items = parseConcatenatedJsonObjects(rawText);
    if (items.length < 100) {
      throw new Error('Отримано некоректну або порожню відповідь від EU Pesticides API.');
    }

    return {
      sourceUrl: EU_DATASET_PORTAL_URL,
      apiEndpoint: EU_ACTIVE_SUBSTANCES_API_URL,
      sourceMode: 'live',
      fetchedAt: new Date().toISOString(),
      count: items.length,
      items,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getEuActiveSubstancesDataset(
  forceRefresh = false
): Promise<EuActiveSubstancesPayload> {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && now - cachedAtMs < CACHE_TTL_MS) {
    return cachedPayload;
  }

  if (inflightPromise && !forceRefresh) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const live = await fetchLiveFromEuDataLake();
      cachedPayload = live;
      cachedAtMs = Date.now();
      return live;
    } catch (liveErr) {
      if (forceRefresh) {
        // Fallback to cache or snapshot only if non-forced, or rethrow clear message?
        // Actually fallback gracefully if snapshot exists, or include liveErr if refresh was requested
        try {
          const snapshot = await readSnapshotFallback();
          cachedPayload = snapshot;
          cachedAtMs = Date.now();
          return snapshot;
        } catch {
          throw liveErr;
        }
      }
      const snapshot = await readSnapshotFallback();
      cachedPayload = snapshot;
      cachedAtMs = Date.now();
      return snapshot;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}
