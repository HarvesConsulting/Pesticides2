import React, {useEffect, useMemo, useState} from 'react';
import {activityDay, dayBefore, fetchAdminActivityProfiles, fetchAdminCropActivity, MODULES, SOURCES, type ProfileRow, type ActivityRow} from '../services/cropActivityService';

const moduleUk: Record<string,string> = {landing:'Головна',fields:'Поля',crops:'Культури',about:'Про програму',chat:'Спільнота',builder:'Конструктор',operational:'Оперативний план',weeklySchedules:'Тижневі графіки',systemsAnalytics:'Аналіз систем',savedSystems:'Збережені системи',templates:'Шаблони',stockDb:'Склад',compatibilityDb:'Сумісність',priceDb:'Ціни',productDb:'Препарати',pestsDb:'Шкідники',diseasesDb:'Хвороби',weedsDb:'Бур’яни',threatsDb:'Загрози',stateRegistryDb:'Держреєстр',euRegistryDb:'Реєстр ЄС',forecaster:'Прогноз хвороб'};
const moduleEn: Record<string,string> = {landing:'Home',fields:'Fields',crops:'Crops',about:'About',chat:'Community',builder:'Builder',operational:'Operational plan',weeklySchedules:'Weekly schedules',systemsAnalytics:'System analytics',savedSystems:'Saved systems',templates:'Templates',stockDb:'Stock',compatibilityDb:'Compatibility',priceDb:'Prices',productDb:'Products',pestsDb:'Pests',diseasesDb:'Diseases',weedsDb:'Weeds',threatsDb:'Threats',stateRegistryDb:'State registry',euRegistryDb:'EU registry',forecaster:'Disease forecast'};
const sources: Record<string,[string,string]> = {tiktok:['TikTok','TikTok'],instagram:['Instagram','Instagram'],facebook:['Facebook','Facebook'],google:['Google','Google'],harvest:['Harvest Consulting','Harvest Consulting'],direct:['Прямий / невідомий','Direct / unknown'],other:['Інші','Other']};
type Props={language:string; onClose:()=>void};
export default function AdminActivityModal({language,onClose}:Props) {
  const uk=language==='uk';
  const t=(a:string,b:string)=>uk?a:b;
  const [period,setPeriod]=useState(30);
  const [refresh,setRefresh]=useState(0);
  const [profiles,setProfiles]=useState<ProfileRow[]|null>(null);
  const [rows,setRows]=useState<ActivityRow[]|null>(null);
  const [truncated,setTruncated]=useState(false);
  const [profileError,setProfileError]=useState(false);
  const [activityError,setActivityError]=useState(false);
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(0);
  const today=activityDay();
  const start=period?dayBefore(today,period-1):null;
  useEffect(()=>{
    let live=true;
    setProfiles(null);setProfileError(false);
    fetchAdminActivityProfiles().then(p=>{if(live)setProfiles(p)}).catch(()=>{if(live)setProfileError(true)});
    return ()=>{live=false};
  },[refresh]);
  useEffect(()=>{
    let live=true;
    setRows(null);setActivityError(false);setTruncated(false);
    fetchAdminCropActivity(start).then(r=>{if(live){setRows(r.rows);setTruncated(r.truncated)}}).catch(()=>{if(live)setActivityError(true)});
    return ()=>{live=false};
  },[start,refresh]);
  useEffect(()=>{const close=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[onClose]);
  useEffect(()=>{setPage(0)},[search,period,refresh]);
  const stats=useMemo(()=>{
    const byUser=new Map<string,{visits:number;last:number;days:Set<string>;source:string;country:string;first:string}>();
    const modules=new Map<string,Set<string>>();
    for(const r of rows||[]){
      let u=byUser.get(r.uid);
      if(!u){u={visits:0,last:0,days:new Set(),source:r.source,country:r.country,first:r.day};byUser.set(r.uid,u)}
      u.visits+=r.visits;u.days.add(r.day);
      if(r.day<u.first){u.first=r.day;u.source=r.source}
      if(r.lastSeen>=u.last){u.last=r.lastSeen;u.country=r.country}
      for(const m of r.modules){if(!modules.has(m))modules.set(m,new Set());modules.get(m)!.add(r.uid)}
    }
    const sourceCounts=new Map<string,number>(), countryCounts=new Map<string,number>();
    for(const u of byUser.values()){sourceCounts.set(u.source,(sourceCounts.get(u.source)||0)+1);countryCounts.set(u.country,(countryCounts.get(u.country)||0)+1)}
    return {byUser,modules,sourceCounts,countryCounts,visits:[...byUser.values()].reduce((n,u)=>n+u.visits,0)};
  },[rows]);
  const filtered=useMemo(()=>(profiles||[]).filter(p=>[p.name,p.email,p.farm,p.region].join(' ').toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>(stats.byUser.get(b.uid)?.last||b.lastLogin)-(stats.byUser.get(a.uid)?.last||a.lastLogin)),[profiles,search,stats]);
  const displayDate=(n:number)=>n?new Date(n).toLocaleString(uk?'uk-UA':'en-US',{timeZone:'Europe/Kyiv',dateStyle:'short',timeStyle:'short'}):'—';
  const displayCountry=(c:string)=>{if(c==='ZZ')return t('Невідомо','Unknown');try{return new Intl.DisplayNames([uk?'uk':'en'],{type:'region'}).of(c)||c}catch{return c}};
  const n=(v:number|null)=>v===null?'—':v.toLocaleString(uk?'uk-UA':'en-US');
  const newProfiles=profiles?.filter(p=>p.created&&(!start||activityDay(p.created)>=start)).length??null;
  const chartDays=Array.from({length:Math.min(period||14,14)},(_,i)=>dayBefore(today,Math.min(period||14,14)-1-i));
  const chart=chartDays.map(day=>({day,count:profiles?.filter(p=>p.created&&activityDay(p.created)===day).length||0}));
  const chartMax=Math.max(1,...chart.map(x=>x.count));
  const box='rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 sm:p-4';
  const button='rounded-lg px-3 py-2 text-sm border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-emerald-600';
  const bar=(label:string,value:number,total:number)=><div key={label} className="space-y-1"><div className="flex justify-between gap-2 text-sm"><span>{label}</span><span className="tabular-nums font-semibold">{value} · {total?Math.round(value/total*100):0}%</span></div><div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden"><div className="h-full rounded-full bg-emerald-500" style={{width:(total?value/total*100:0)+'%'}}/></div></div>;
  return <div className="fixed inset-0 z-[100] bg-slate-950/55 flex items-center justify-center p-2 sm:p-6" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-labelledby="crop-admin-title" className="w-full max-w-6xl max-h-[92dvh] overflow-auto rounded-2xl bg-slate-50 dark:bg-[#101827] text-slate-900 dark:text-slate-100 shadow-2xl" onClick={e=>e.stopPropagation()}>
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 p-4 sm:p-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700">
        <div><h2 id="crop-admin-title" className="text-lg sm:text-2xl font-bold">{t('Статистика користувачів','User statistics')}</h2><p className="text-xs text-slate-500 dark:text-slate-400">Crop Protection · {t('Адміністратор · час Києва','Admin · Kyiv time')}</p></div>
        <div className="flex gap-2"><button className={button} onClick={()=>setRefresh(x=>x+1)}>{t('Оновити','Refresh')}</button><button autoFocus className={button} aria-label={t('Закрити','Close')} onClick={onClose}>✕</button></div>
      </header>
      <div className="p-3 sm:p-5 space-y-4">
        <div className="flex flex-wrap gap-2">{[[1,'Сьогодні','Today'],[7,'7 днів','7 days'],[30,'30 днів','30 days'],[0,'Весь час','All time']].map(([v,u,e])=><button key={v} aria-pressed={period===v} className={button+(period===v?' bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700':'')} onClick={()=>setPeriod(Number(v))}>{t(String(u),String(e))}</button>)}</div>
        {(profileError||activityError)&&<p role="alert" className="rounded-lg bg-red-100 dark:bg-red-900/40 p-3 text-red-800 dark:text-red-200 text-sm">{t('Не вдалося завантажити частину статистики. Перевірте правила Firestore та повторіть спробу.','Some statistics could not be loaded. Check Firestore rules and retry.')}</p>}
        {truncated&&<p className="text-sm text-amber-700 dark:text-amber-300">{t('Показано останні 5000 записів активності. Оберіть коротший період для повних показників.','Showing the latest 5,000 activity records. Select a shorter period for complete metrics.')}</p>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">{[[t('Профілі у спільній БД','Profiles in shared DB'),profiles?.length??null],[t('Нові профілі за період','New profiles in period'),newProfiles],[t('Активні у Crop Protection','Active in Crop Protection'),rows?stats.byUser.size:null],[t('Сеанси за період','Sessions in period'),rows?stats.visits:null]].map(([label,value])=><div key={String(label)} className={box}><div className="text-xs text-slate-500 dark:text-slate-400">{label}</div><div className="text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{n(value as number|null)}</div></div>)}</div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Активність збирається лише з моменту оновлення. Сеанс — новий день або вхід/дія після 30 хвилин без зафіксованої активності. Анонімні відвідування та адміністратор не враховуються.','Activity is collected only after this update. A session is a new day or an interaction after 30 minutes without recorded activity. Anonymous visitors and the admin are excluded.')}</p>
        {profiles&&<div className={box}><h3 className="font-semibold mb-3">{t('Динаміка реєстрацій (останні дні)','Registration trend (recent days)')}</h3><div className="flex gap-1 items-end h-28">{chart.map(x=><div className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1" key={x.day}><span className="text-[10px] tabular-nums">{x.count}</span><div title={x.day+': '+x.count} className="bg-emerald-500 rounded-t w-full max-w-10" style={{height:Math.max(2,x.count/chartMax*70)+'%'}}/><span className="text-[9px] text-slate-500">{x.day.slice(8)}</span></div>)}</div></div>}
        {rows&&<div className="grid md:grid-cols-3 gap-3"><div className={box+' space-y-3'}><h3 className="font-semibold">{t('Популярні модулі','Popular modules')}</h3>{[...MODULES].sort((a,b)=>(stats.modules.get(b)?.size||0)-(stats.modules.get(a)?.size||0)).filter(m=>stats.modules.has(m)).map(m=>bar((uk?moduleUk:moduleEn)[m]||m,stats.modules.get(m)!.size,stats.byUser.size))}{!stats.modules.size&&<p className="text-sm text-slate-500">{t('Даних ще немає','No activity yet')}</p>}</div><div className={box+' space-y-3'}><h3 className="font-semibold">{t('Джерела переходів','Traffic sources')}</h3><p className="text-xs text-slate-500">{t('Перше зафіксоване джерело користувача за період','First recorded source per user in period')}</p>{SOURCES.filter(s=>stats.sourceCounts.has(s)).map(s=>bar(sources[s][uk?0:1],stats.sourceCounts.get(s)!,stats.byUser.size))}</div><div className={box+' space-y-3'}><h3 className="font-semibold">{t('Країни','Countries')}</h3><p className="text-xs text-slate-500">{t('Приблизна країна мережі, якщо доступна','Approximate network country, when available')}</p>{[...stats.countryCounts].sort((a,b)=>b[1]-a[1]).map(([c,v])=>bar(displayCountry(c),v,stats.byUser.size))}</div></div>}
        <div className={box+' space-y-3'}><div className="flex flex-wrap gap-2 justify-between items-center"><h3 className="font-semibold">{t('Профілі користувачів','User profiles')}</h3><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t('Ім’я, пошта, господарство…','Name, email, farm…')} className="rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent px-3 py-2 text-sm max-w-full"/></div>
        {!profiles&&!profileError&&<p>{t('Завантаження…','Loading…')}</p>}
        {profiles&&<><div className="overflow-x-auto"><table className="w-full text-sm text-left whitespace-nowrap"><thead className="text-xs text-slate-500 border-b dark:border-slate-700"><tr>{[t('Користувач','User'),t('Господарство / регіон','Farm / region'),t('Реєстрація','Registered'),t('Останній вхід (профіль)','Last login (profile)'),t('Активність Crop Protection','Crop Protection activity'),t('Сеанси','Sessions'),t('Країна','Country')].map(s=><th key={s} className="p-2">{s}</th>)}</tr></thead><tbody>{filtered.slice(page*25,page*25+25).map(p=>{const u=stats.byUser.get(p.uid);return <tr key={p.uid} className="border-b border-slate-100 dark:border-slate-700"><td className="p-2"><div className="font-medium">{p.name||'—'}</div><div className="text-xs text-slate-500">{p.email}</div></td><td className="p-2">{p.farm||'—'}<div className="text-xs text-slate-500">{p.region}</div></td><td className="p-2">{displayDate(p.created)}</td><td className="p-2">{displayDate(p.lastLogin)}</td><td className="p-2">{displayDate(u?.last||0)}</td><td className="p-2">{rows?(u?.visits||0):'—'}</td><td className="p-2">{u?displayCountry(u.country):'—'}</td></tr>})}</tbody></table></div><div className="flex justify-between items-center gap-2 text-sm"><span>{filtered.length} {t('профілів','profiles')}</span><div className="flex gap-2"><button disabled={!page} className={button+' disabled:opacity-40'} onClick={()=>setPage(p=>p-1)}>←</button><button disabled={(page+1)*25>=filtered.length} className={button+' disabled:opacity-40'} onClick={()=>setPage(p=>p+1)}>→</button></div></div></>}
        </div>
      </div>
    </section>
  </div>;
}
