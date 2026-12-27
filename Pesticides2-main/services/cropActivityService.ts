import { collection, doc, getDocsFromServer, limit, orderBy, query, runTransaction, serverTimestamp, Timestamp, where } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import type { AppSection } from '../types';
import { ADMIN_EMAIL, isAdminFirebaseUser } from './userProfileDbService';

const ACTIVITY = 'crop_protection_activity';
const SESSION_MS = 30 * 60 * 1000;
export const SOURCES = ['tiktok', 'instagram', 'facebook', 'google', 'harvest', 'direct', 'other'] as const;
export type Source = typeof SOURCES[number];
export const MODULES = ['landing','fields','crops','about','chat','builder','operational','weeklySchedules','systemsAnalytics','savedSystems','templates','stockDb','compatibilityDb','priceDb','productDb','pestsDb','diseasesDb','weedsDb','threatsDb','stateRegistryDb','euRegistryDb','forecaster'] as const;
export type Module = typeof MODULES[number];
const dayFormat = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Kyiv', year:'numeric', month:'2-digit', day:'2-digit'});
export function activityDay(time = Date.now()): string {
  const p = dayFormat.formatToParts(time);
  return ['year','month','day'].map(k => p.find(x => x.type === k)?.value).join('-');
}
export function dayBefore(day: string, days: number): string {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0,10);
}
export function classifySource(label: string): Source {
  const s = label.toLowerCase();
  if (!s) return 'direct';
  if (/(^|[. /_-])tiktok([. /_-]|$)/.test(s)) return 'tiktok';
  if (/(^|[. /_-])(instagram|ig)([. /_-]|$)/.test(s)) return 'instagram';
  if (/(^|[. /_-])(facebook|fb)([. /_-]|$)/.test(s)) return 'facebook';
  if (/(^|[. /_-])google([. /_-]|$)/.test(s)) return 'google';
  if (/(harvest|knowinqiris5)/.test(s)) return 'harvest';
  return 'other';
}
function captureSource(): Source {
  if (typeof window === 'undefined') return 'direct';
  try {
    const key = 'crop_protection_source_v1';
    const utm = new URL(location.href).searchParams.get('utm_source');
    let host = '';
    try { const ref = new URL(document.referrer); if (ref.origin !== location.origin && ref.hostname !== 'accounts.google.com') host = ref.hostname; } catch { /* empty referrer */ }
    const source = utm || host;
    if (source) { const value = classifySource(source); sessionStorage.setItem(key, value); return value; }
    const prior = sessionStorage.getItem(key);
    return SOURCES.includes(prior as Source) ? prior as Source : 'direct';
  } catch { return 'direct'; }
}
const initialSource = captureSource();
let countryPromise: Promise<string> | undefined;
function country(): Promise<string> {
  if (!countryPromise) countryPromise = fetch('/api/analytics/country', {cache:'no-store'})
    .then(r => r.ok ? r.json() : null)
    .then(r => typeof r?.country === 'string' && /^[A-Z]{2}$/.test(r.country) ? r.country : 'ZZ')
    .catch(() => 'ZZ');
  return countryPromise;
}

const recent = new Map<string,{time:number; modules:Set<Module>}>();
let pending: Promise<void> = Promise.resolve();
export function recordCropActivity(user: User | null, section: AppSection | 'forecaster'): Promise<void> {
  if (!user?.emailVerified || isAdminFirebaseUser(user) || user.email?.toLowerCase() === ADMIN_EMAIL || !MODULES.includes(section)) return Promise.resolve();
  const module = section as Module;
  const task = async () => {
    const now = Date.now(), day = activityDay(now), key = user.uid + '_' + day;
    const previous = recent.get(key);
    if (previous && previous.modules.has(module) && now - previous.time < SESSION_MS) return;
    const ref = doc(db, ACTIVITY, key);
    const code = await country();
    const stored = await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {uid:user.uid,day,firstSeenAt:serverTimestamp(),lastSeenAt:serverTimestamp(),visits:1,modules:[module],source:initialSource,country:code});
        return [module];
      }
      const data = snap.data();
      const modules: Module[] = Array.isArray(data.modules) ? data.modules : [];
      const newModule = !modules.includes(module);
      const last = data.lastSeenAt instanceof Timestamp ? data.lastSeenAt.toMillis() : 0;
      const newVisit = now - last >= SESSION_MS;
      if (newModule || newVisit) tx.update(ref, {lastSeenAt:serverTimestamp(),visits:data.visits + (newVisit ? 1 : 0),modules:newModule ? [...modules,module] : modules});
      return newModule ? [...modules,module] : modules;
    });
    recent.clear();
    recent.set(key,{time:now,modules:new Set(stored)});
  };
  const result = pending.then(task);
  pending = result.catch(() => undefined);
  return result;
}
export interface ProfileRow { uid:string; name:string; email:string; farm:string; region:string; created:number; lastLogin:number; }
export interface ActivityRow { uid:string; day:string; visits:number; modules:Module[]; source:Source; country:string; lastSeen:number; }
const ms = (v:unknown) => v instanceof Timestamp ? v.toMillis() : 0;
const str = (v:unknown) => typeof v === 'string' ? v : '';
export async function fetchAdminActivityProfiles(): Promise<ProfileRow[]> {
  const snap = await getDocsFromServer(collection(db,'users'));
  return snap.docs.filter(d => str(d.data().email).trim().toLowerCase() !== ADMIN_EMAIL).map(d => {
    const x=d.data();
    return {uid:d.id,name:str(x.displayName),email:str(x.email),farm:str(x.farmName),region:str(x.region),created:ms(x.createdAt),lastLogin:ms(x.lastLoginAt)};
  });
}
export async function fetchAdminCropActivity(start: string | null): Promise<{rows:ActivityRow[]; truncated:boolean}> {
  const ref=collection(db,ACTIVITY);
  const q=start ? query(ref,where('day','>=',start),orderBy('day','desc'),limit(5001)) : query(ref,orderBy('day','desc'),limit(5001));
  const snap=await getDocsFromServer(q);
  const rows=snap.docs.slice(0,5000).map(d => {
    const x=d.data();
    return {uid:str(x.uid),day:str(x.day),visits:typeof x.visits==='number'?x.visits:0,modules:Array.isArray(x.modules)?x.modules.filter((m:Module)=>MODULES.includes(m)):[],source:SOURCES.includes(x.source)?x.source as Source:'other',country:/^[A-Z]{2}$/.test(str(x.country))?x.country:'ZZ',lastSeen:ms(x.lastSeenAt)};
  });
  return {rows,truncated:snap.size>5000};
}
