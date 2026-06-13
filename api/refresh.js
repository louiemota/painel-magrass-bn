// Serverless (Vercel) — cruza Meta Ads API + planilha da clínica e devolve o snapshot ao vivo.
// Mesmo schema de data/snapshot.json, para o front renderizar igual ao vivo ou offline.
//
// Variáveis de ambiente esperadas (Vercel → Settings → Environment Variables):
//   META_ACCESS_TOKEN   token de acesso do BM (longa duração)
//   META_AD_ACCOUNT_ID  conta sem o prefixo act_  (default: 26786449924318354 = Braço do Norte)
//   SHEET_ID            id da planilha de leads da BN (default abaixo)
//   SHEET_GID           gid da aba do mês (opcional)

const GRAPH = 'https://graph.facebook.com/v23.0';
const DEF_ACCOUNT = '26786449924318354';
const DEF_SHEET = '1ClvVEhRIc1JFtdEnG4SWojjfirDhblUISPDk-0zPx6M';

const TOKEN   = process.env.META_ACCESS_TOKEN;
const ACCOUNT = process.env.META_AD_ACCOUNT_ID || DEF_ACCOUNT;
const SHEET   = process.env.SHEET_ID || DEF_SHEET;
const GID     = process.env.SHEET_GID || '0';

function brToNum(s){
  if(s==null) return 0;
  const t = String(s).replace(/[R$\s %]/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',', '.');
  const n = parseFloat(t);
  return isNaN(n) ? 0 : n;
}

function monthRange(){
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const p = n => String(n).padStart(2,'0');
  const since = `${y}-${p(m+1)}-01`;
  const until = `${y}-${p(m+1)}-${p(now.getDate())}`;
  return { since, until };
}

async function getMedia(){
  const { since, until } = monthRange();
  const tr = encodeURIComponent(JSON.stringify({ since, until }));

  // diário (conta)
  const dayUrl = `${GRAPH}/act_${ACCOUNT}/insights?level=account&time_increment=1`
    + `&fields=spend,impressions,clicks,ctr,cpm,cpc,reach&time_range=${tr}&limit=200&access_token=${TOKEN}`;
  // por campanha (resultados)
  const campUrl = `${GRAPH}/act_${ACCOUNT}/insights?level=campaign`
    + `&fields=campaign_name,spend,objective,actions&time_range=${tr}&limit=200&access_token=${TOKEN}`;

  const [dayR, campR] = await Promise.all([fetch(dayUrl), fetch(campUrl)]);
  if(!dayR.ok) throw new Error('meta insights ' + dayR.status);
  const day = await dayR.json();
  const camp = campR.ok ? await campR.json() : { data: [] };

  const dows = ['dom','seg','ter','qua','qui','sex','sáb'];
  const diario = (day.data||[]).map(r=>({
    data: r.date_start,
    dow: dows[new Date(r.date_start+'T12:00:00').getDay()],
    spend: +(+r.spend||0).toFixed(2),
    impressoes: +r.impressions||0,
    cliques: +r.clicks||0,
    ctr: +(+r.ctr||0).toFixed(2),
    cpm: +(+r.cpm||0).toFixed(2),
    alcance: +r.reach||0
  }));

  const sum = k => diario.reduce((a,d)=>a+d[k],0);
  const spend = +sum('spend').toFixed(2);
  const impressoes = sum('impressoes');
  const cliques = sum('cliques');

  // conversas e leads a partir de actions por campanha
  let conversas=0, leads=0, thru=0;
  const campanhas = (camp.data||[]).map(c=>{
    const acts = c.actions||[];
    const find = t => { const a = acts.find(x=>x.action_type===t); return a?+a.value:0; };
    const conv = find('onsite_conversion.messaging_conversation_started_7d');
    const lead = find('leadgen.other') || find('lead');
    const tp = find('video_thruplay_watched_actions') || find('video_view');
    conversas += conv; leads += lead; thru += tp;
    let resultado = conv, unidade='conversas';
    if((c.objective||'').includes('LEADS') && lead){ resultado=lead; unidade='leads'; }
    return { nome:c.campaign_name, objetivo:c.objective||'', spend:+(+c.spend||0).toFixed(2),
      resultado, unidade_resultado:unidade, custo: resultado? +((+c.spend||0)/resultado).toFixed(2):null };
  }).sort((a,b)=>b.spend-a.spend);

  return {
    investimento_total: spend, impressoes, cliques,
    ctr_medio: impressoes? +((cliques/impressoes)*100).toFixed(2):0,
    cpm_medio: impressoes? +((spend/impressoes)*1000).toFixed(2):0,
    cpc_medio: cliques? +(spend/cliques).toFixed(2):0,
    conversas_whatsapp: conversas, leads_formulario: leads, thruplays_video: thru,
    custo_por_conversa: conversas? +(spend/conversas).toFixed(2):null,
    diario, campanhas
  };
}

// CSV simples (tolerante a aspas) -> matriz
function parseCSV(text){
  const rows=[]; let row=[], cell='', q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){cell+='"';i++;} else q=false; } else cell+=c; }
    else { if(c==='"') q=true; else if(c===','){row.push(cell);cell='';} else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';} else if(c!=='\r') cell+=c; }
  }
  if(cell.length||row.length){row.push(cell);rows.push(row);}
  return rows;
}

async function getFunnel(){
  const url = `https://docs.google.com/spreadsheets/d/${SHEET}/export?format=csv&gid=${GID}`;
  const r = await fetch(url);
  const text = await r.text();
  if(!r.ok || text.trim().startsWith('<')) throw new Error('planilha sem acesso público');
  const rows = parseCSV(text);
  const findRow = label => rows.find(rw => (rw[0]||'').trim().toUpperCase().startsWith(label));
  const cell = (rw,i)=> rw? brToNum(rw[i]) : 0;

  const resumo = {
    leads: cell(findRow('LEADS'),1),
    agendamentos: cell(findRow('AGENDAMENTO'),1),
    comparecidos: cell(findRow('COMPARECIDO'),1),
    fechamentos: cell(findRow('FECHAMENTO'),1),
    valor_fechamento: cell(findRow('VALOR FECHAMENTO'),1),
    investimento_ads_registrado: cell(findRow('INVESTIMENTO'),1),
    cpl_registrado: cell(findRow('CPL'),1),
    roas_registrado: cell(findRow('ROAS'),1)
  };
  // bloco diário: linha TOTAL GERAL (5 etapas) ou TOTAL diário
  const tg = rows.find(rw => (rw[0]||'').trim().toUpperCase()==='TOTAL GERAL') || [];
  const diario_registrado = {
    leads: brToNum(tg[1]), agendamentos: brToNum(tg[2]),
    comparecimentos: brToNum(tg[3]), fechamentos: brToNum(tg[4]), valor: brToNum(tg[5]),
    dias_preenchidos: rows.filter(rw=>/\d{2}\s*\/\s*\d{2}/.test(rw[0]||'') && rw.slice(1).some(c=>brToNum(c)>0)).length,
    dias_no_periodo: new Date().getDate()
  };
  return { preenchido_por:'SDR da clínica (manual)', resumo_topo:resumo, diario_registrado };
}

export default async function handler(req, res){
  res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=600');
  try{
    if(!TOKEN) throw new Error('META_ACCESS_TOKEN ausente');
    const base = await import('node:fs/promises')
      .then(fs=>fs.readFile(new URL('../data/snapshot.json',import.meta.url),'utf8'))
      .then(JSON.parse).catch(()=>null);

    const midia_api = await getMedia();
    let funil_planilha = base?.funil_planilha, sheetLive=false;
    try{ funil_planilha = await getFunnel(); sheetLive=true; }catch(e){ /* mantém snapshot do funil */ }

    const out = {
      ...(base||{}),
      meta: { ...(base?.meta||{}), capturado_em: new Date().toISOString(),
              fonte: `Meta Ads API (ao vivo) + Google Sheets (${sheetLive?'ao vivo':'snapshot'})` },
      midia_api,
      funil_planilha,
      _fontes: { midia:'live', funil: sheetLive?'live':'snapshot' }
    };
    res.status(200).json(out);
  }catch(err){
    res.status(502).json({ error:String(err.message||err) });
  }
}
