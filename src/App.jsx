import React, {useEffect, useState} from 'react'
import {Activity, AreaChart as AreaIcon, AlertTriangle, BarChart3, CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, Download, FileSpreadsheet, GitBranch, LineChart as LineIcon, LogOut, Menu, Moon, PieChart as PieIcon, RefreshCw, ScatterChart as ScatterIcon, Search, Sparkles, Sun, Table2, Trash2, Upload, WandSparkles, X} from 'lucide-react'
import {Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis} from 'recharts'

const API=(import.meta.env.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
const COLORS=['#7488ff','#35c99a','#ffb45c','#e879f9','#4bbbe8','#ff7883','#a3d66f','#ad8cff']
const CHART_TYPES=[
  {id:'bar',label:'Bar',description:'Compare categories',Icon:BarChart3},
  {id:'line',label:'Line',description:'Follow a trend',Icon:LineIcon},
  {id:'area',label:'Area',description:'Show trend volume',Icon:AreaIcon},
  {id:'pie',label:'Pie',description:'Compare proportions',Icon:PieIcon},
  {id:'donut',label:'Donut',description:'Proportions with a ring',Icon:CircleHelp},
  {id:'histogram',label:'Histogram',description:'See numeric distribution',Icon:BarChart3},
  {id:'scatter',label:'Scatter',description:'Explore two numeric fields',Icon:ScatterIcon},
  {id:'box',label:'Box plot',description:'Compare spread and outliers',Icon:GitBranch},
  {id:'heatmap',label:'Correlation',description:'Compare numeric relationships',Icon:Activity},
]

const getToken=()=>sessionStorage.getItem('dv_workspace')
let workspacePromise
async function request(path,opts={}){
  const headers={...(opts.headers||{})}
  const token=getToken()
  if(token)headers['X-Workspace-Token']=token
  let res=await fetch(API+path,{...opts,headers})
  if(res.status===410&&path!=='/api/session'){
    headers['X-Workspace-Token']=await createWorkspace(true)
    res=await fetch(API+path,{...opts,headers})
  }
  if(!res.ok){
    let msg=`Request failed (${res.status})`
    try{
      const detail=(await res.json()).detail
      if(typeof detail==='string')msg=detail
      else if(Array.isArray(detail))msg=detail.map(item=>{
        const location=Array.isArray(item.loc)?item.loc.join('.'):''
        return location?`${location}: ${item.msg}`:item.msg
      }).join('; ')||msg
      else if(detail)msg=JSON.stringify(detail)
    }catch{}
    const error=new Error(msg)
    error.status=res.status
    throw error
  }
  const type=res.headers.get('content-type')||''
  return type.includes('application/json')?res.json():res.blob()
}
function createWorkspace(forceNew=false){
  if(!workspacePromise){
    const sessionRequest=forceNew
      ?fetch(API+'/api/session',{method:'POST'}).then(async response=>{
        if(!response.ok)throw new Error(`Could not create workspace (${response.status}).`)
        return response.json()
      })
      :request('/api/session',{method:'POST'})
    workspacePromise=sessionRequest.then(session=>{
      if(!session.workspace_id)throw new Error('The server did not create a workspace.')
      sessionStorage.setItem('dv_workspace',session.workspace_id)
      return session.workspace_id
    }).finally(()=>{workspacePromise=null})
  }
  return workspacePromise
}

function App(){
  const [token,setToken]=useState(getToken())
  const [datasets,setDatasets]=useState([])
  const [active,setActive]=useState('')
  const [overview,setOverview]=useState(null)
  const [preview,setPreview]=useState(null)
  const [charts,setCharts]=useState([])
  const [outliers,setOutliers]=useState([])
  const [profile,setProfile]=useState([])
  const [page,setPage]=useState(1)
  const [search,setSearch]=useState('')
  const [sort,setSort]=useState('')
  const [dark,setDark]=useState(localStorage.getItem('dv_theme')!=='light')
  const [section,setSection]=useState('Upload & Clean')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [mobileNav,setMobileNav]=useState(false)
  const [cleaning,setCleaning]=useState({})
  const [customValues,setCustomValues]=useState({})
  const [dup,setDup]=useState('keep')
  const [chartType,setChartType]=useState('bar')
  const [chartX,setChartX]=useState('')
  const [chartY,setChartY]=useState('')
  const [agg,setAgg]=useState('mean')
  const [customChart,setCustomChart]=useState(null)
  const current=datasets.find(d=>d.dataset_id===active)
  const numeric=overview?.numeric_columns||[]
  const categorical=overview?.categorical_columns||[]

  const call=async fn=>{
    setBusy(true);setError('')
    try{return await fn()}catch(e){setError(e.message);throw e}finally{setBusy(false)}
  }
  const refreshList=async()=>{
    const data=await request('/api/datasets')
    setDatasets(data)
    if(!active&&data.length)setActive(data[0].dataset_id)
    return data
  }
  const load=async id=>{
    if(!id)return
    const [o,p,c,pr,ol]=await Promise.all([
      request(`/api/eda?dataset_id=${encodeURIComponent(id)}`),
      request(`/api/preview?dataset_id=${encodeURIComponent(id)}&page=1&page_size=50`),
      request(`/api/charts?dataset_id=${encodeURIComponent(id)}`),
      request(`/api/profile?dataset_id=${encodeURIComponent(id)}`),
      request(`/api/outliers?dataset_id=${encodeURIComponent(id)}`)
    ])
    setOverview(o);setPreview(p);setCharts(c.charts||[]);setProfile(pr.profile||[]);setOutliers(ol.results||[])
    setPage(1)
    const numericColumns=o.numeric_columns||[]
    const categoricalColumns=o.categorical_columns||[]
    setChartX(chartType==='histogram'||chartType==='scatter'
      ?numericColumns[0]||p.columns?.[0]||''
      :chartType==='box'
        ?categoricalColumns[0]||p.columns?.[0]||''
        :categoricalColumns[0]||numericColumns[0]||'')
    setChartY(chartType==='scatter'||chartType==='box'
      ?numericColumns[1]||numericColumns[0]||''
      :numericColumns[0]||'')
  }

  useEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light'
    localStorage.setItem('dv_theme',dark?'dark':'light')
  },[dark])
  useEffect(()=>{
    (async()=>{
      try{
        if(!getToken()){
          const t=await createWorkspace()
          setToken(t)
        }
        await refreshList()
        setToken(getToken()||'')
      }catch(e){setError(e.message)}
    })()
  },[])
  useEffect(()=>{
    if(!token)return
    const id=setInterval(()=>request('/api/heartbeat',{method:'POST'}).catch(()=>{}),30000)
    return()=>clearInterval(id)
  },[token])
  useEffect(()=>{if(active)call(()=>load(active)).catch(()=>{})},[active])
  useEffect(()=>{
    if(!active)return
    const timer=setTimeout(()=>request(`/api/preview?dataset_id=${encodeURIComponent(active)}&page=${page}&page_size=50&search=${encodeURIComponent(search)}${sort?`&sort_by=${encodeURIComponent(sort)}`:''}`).then(setPreview).catch(e=>setError(e.message)),250)
    return()=>clearTimeout(timer)
  },[page,search,sort,active])

  const upload=async e=>{
    const files=[...e.target.files]
    if(!files.length)return
    try{
      await call(async()=>{
        let lastId=''
        for(const file of files){
          const form=new FormData();form.append('file',file)
          const result=await request('/api/upload',{method:'POST',body:form})
          lastId=result.dataset_id
        }
        await refreshList()
        setActive(lastId)
        setSection('Upload & Clean')
        setNotice(`${files.length===1?'Dataset':'Datasets'} uploaded. Review missing values before exploring charts.`)
      })
    }catch(error){
      setError(error.message)
    }finally{e.target.value=''}
  }
  const deleteDataset=async id=>{
    if(!confirm('Delete this dataset from the temporary workspace?'))return
    await call(async()=>{
      await request(`/api/datasets/${id}`,{method:'DELETE'})
      const left=datasets.filter(item=>item.dataset_id!==id)
      setDatasets(left)
      if(active===id){
        setActive(left[0]?.dataset_id||'');setOverview(null);setPreview(null);setCustomChart(null)
        if(!left.length)setSection('Upload & Clean')
      }
    })
  }
  const deleteAll=async()=>{
    if(!confirm('Delete every dataset in this workspace?'))return
    await call(async()=>{
      await request('/api/datasets',{method:'DELETE'})
      setDatasets([]);setActive('');setOverview(null);setPreview(null);setCharts([]);setCustomChart(null);setSection('Upload & Clean')
    })
  }
  const quit=async()=>{
    if(!confirm('Quit and permanently clear this temporary workspace?'))return
    try{await request('/api/quit',{method:'POST'})}catch{}
    sessionStorage.removeItem('dv_workspace');setToken('');setDatasets([]);setActive('');setOverview(null);setPreview(null);location.reload()
  }
  const clean=async()=>{
    const missing=Object.fromEntries(Object.entries(cleaning).filter(([,method])=>method))
    await call(async()=>{
      await request('/api/clean',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dataset_id:active,missing,duplicates:dup,custom_values:customValues})})
      await load(active);setNotice('Cleaning applied. Your original upload is still available with Undo.')
    })
  }
  const undo=async()=>{
    await call(async()=>{
      await request('/api/clean/undo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dataset_id:active})})
      await load(active);setNotice('The previous cleaning action was undone.')
    })
  }
  const buildChart=async()=>{
    await call(async()=>{
      const body={dataset_id:active,chart_type:chartType,x:chartX||preview?.columns?.[0],y:['bar','line','area','pie','donut','scatter','box'].includes(chartType)?chartY||null:null,aggregation:agg}
      const chart=await request('/api/charts/custom',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      setCustomChart(chart)
    })
  }
  const download=async kind=>call(async()=>{
    const endpoint=kind==='pdf'?'/api/report/pdf':`/api/export/${kind}`
    const file=await request(`${endpoint}?dataset_id=${encodeURIComponent(active)}`)
    const url=URL.createObjectURL(file)
    const a=document.createElement('a');a.href=url
    a.download=kind==='csv'?'cleaned_dataset.csv':kind==='excel'?'cleaned_dataset.xlsx':'eda_report.pdf'
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  })

  const nav=[['Upload & Clean',WandSparkles],['Visualization Studio',BarChart3],['Data Explorer',Table2],['Statistical Analysis',Activity],['Export Center',Download]]
  const stages=['Upload & Clean','Visualization Studio','Export Center']

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'open':''}`}>
      <div className="brand"><div className="brand-mark">D</div><span>DataVisluation</span><button className="icon-btn mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <div className="nav-list">{nav.map(([name,Icon])=><button key={name} className={`nav-item ${section===name?'selected':''}`} onClick={()=>{setSection(name);setMobileNav(false)}}><Icon size={18}/><span>{name}</span></button>)}</div>
      <div className="sidebar-bottom"><div className="temp-tag"><span className="pulse"/> Private temporary workspace</div><button className="nav-item quit" onClick={quit}><LogOut size={18}/> Quit workspace</button></div>
    </aside>
    {mobileNav&&<div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMobileNav(true)}><Menu/></button><div className="crumb">Workspace <span>/</span> {section}</div><div className="top-actions"><button className="icon-btn" title="Toggle theme" onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button><button className="btn btn-danger btn-small" onClick={deleteAll} disabled={!datasets.length}><Trash2 size={15}/> Clear data</button></div></header>
      <div className="content">
        <div className="workflow">
          {stages.map((step,index)=><button key={step} className={`workflow-step ${section===step?'current':''} ${stages.indexOf(section)>index?'complete':''}`} onClick={()=>{if(index===0||datasets.length)setSection(step)}} disabled={index>0&&!datasets.length}>
            <span className="workflow-number">{stages.indexOf(section)>index?'✓':`0${index+1}`}</span><span>{step}</span>
          </button>)}
        </div>
        <div className="page-heading"><div><div className="eyebrow">{section==='Upload & Clean'?'START WITH YOUR DATA':section==='Visualization Studio'?'FIND THE STORY IN YOUR DATA':'DATA WORKSPACE'}</div><h1>{section==='Upload & Clean'?'Upload & prepare':section}</h1><p>{section==='Upload & Clean'?'Upload a file, check for missing values, and get your data ready.':section==='Visualization Studio'?'Choose a chart, map your fields, and explore the patterns.':'Explore, understand, and export your dataset.'}</p></div>
          {datasets.length>0&&<div className="dataset-picker"><FileSpreadsheet size={16}/><select aria-label="Choose dataset" value={active} onChange={e=>{setActive(e.target.value);setCustomChart(null)}}>{datasets.map(d=><option value={d.dataset_id} key={d.dataset_id}>{d.filename}</option>)}</select><label className="btn btn-primary btn-small add-dataset"><Upload size={14}/>Add file<input type="file" accept=".csv,.xlsx,.xls,.xlsm" multiple onChange={upload} disabled={busy}/></label>{current&&<button className="icon-btn danger-icon" title="Delete selected dataset" onClick={()=>deleteDataset(active)}><Trash2 size={16}/></button>}</div>}
        </div>
        {error&&<div className="alert error"><AlertTriangle size={17}/>{error}<button onClick={()=>setError('')}>×</button></div>}
        {notice&&<div className="alert success"><CheckCircle2 size={17}/>{notice}<button onClick={()=>setNotice('')}>×</button></div>}

        {section==='Upload & Clean'&&<>{!datasets.length?<UploadLanding onUpload={upload} busy={busy}/>:<UploadAndClean
          overview={overview} profile={profile} preview={preview} cleaning={cleaning} setCleaning={setCleaning}
          customValues={customValues} setCustomValues={setCustomValues} dup={dup} setDup={setDup}
          onClean={clean} onUndo={undo} onContinue={()=>setSection('Visualization Studio')} busy={busy}
        />}</>}
        {section==='Visualization Studio'&&<>{!datasets.length?<NoDataset onUpload={upload} busy={busy}/>:<VisualizationStudio
          chartType={chartType} setChartType={setChartType} chartX={chartX} setChartX={setChartX}
          chartY={chartY} setChartY={setChartY} agg={agg} setAgg={setAgg}
          columns={preview?.columns||[]} numeric={numeric} categorical={categorical}
          customChart={customChart} charts={charts} onBuild={buildChart} busy={busy}
        />}</>}
        {section==='Data Explorer'&&<>{!datasets.length?<NoDataset onUpload={upload} busy={busy}/>:<DataExplorer preview={preview} page={page} setPage={setPage} search={search} setSearch={setSearch} sort={sort} setSort={setSort}/>}</>}
        {section==='Statistical Analysis'&&<>{!datasets.length?<NoDataset onUpload={upload} busy={busy}/>:<Statistics overview={overview} outliers={outliers} profile={profile}/>}</>}
        {section==='Export Center'&&<>{!datasets.length?<NoDataset onUpload={upload} busy={busy}/>:<ExportCenter onDownload={download} busy={busy}/>}</>}
        <footer>Temporary workspace · Your dataset stays in backend memory only</footer>
      </div>
    </main>
  </div>
}

function UploadLanding({onUpload,busy}){
  return <div className="upload-landing">
    <div className="upload-intro"><span className="upload-kicker"><Sparkles size={14}/> A clearer way to explore data</span><h2>Make your data<br/><span>make sense.</span></h2><p>Start with a CSV or Excel file. We’ll help you check data quality, handle missing values, and build charts that tell the story.</p>
      <label className={`btn btn-primary upload-cta ${busy?'disabled':''}`}><Upload size={18}/>{busy?'Uploading…':'Choose a dataset'}<input type="file" accept=".csv,.xlsx,.xls,.xlsm" multiple onChange={onUpload} disabled={busy}/></label>
      <small>CSV, XLSX, XLS · Up to 50 MB per file</small>
    </div>
    <div className="upload-art" aria-hidden="true"><div className="art-glow"/><div className="art-grid"><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/></div><div className="art-card art-card-top"><b>DATA QUALITY</b><strong>Ready to explore</strong><span><i/> Clean workspace</span></div><div className="art-card art-card-bottom"><div className="art-bars"><i/><i/><i/><i/><i/><i/><i/></div><small>YOUR NEXT BIG INSIGHT</small></div><div className="art-spark">✳</div></div>
    <div className="upload-benefits"><div><span>01</span><b>Check data quality</b><small>Find blanks and duplicates</small></div><div><span>02</span><b>Clean with confidence</b><small>Keep an undoable original</small></div><div><span>03</span><b>Explore every angle</b><small>Build nine chart styles</small></div></div>
  </div>
}

function NoDataset({onUpload,busy}){
  return <div className="empty-state"><div className="empty-icon"><Upload size={28}/></div><h2>Your workspace is ready</h2><p>Upload a dataset first. It will stay in this temporary workspace and won’t be saved to a database.</p><label className="btn btn-primary">{busy?'Uploading…':'Upload dataset'}<input type="file" accept=".csv,.xlsx,.xls,.xlsm" multiple onChange={onUpload}/></label></div>
}

function UploadAndClean({overview,profile,preview,cleaning,setCleaning,customValues,setCustomValues,dup,setDup,onClean,onUndo,onContinue,busy}){
  const missingTotal=overview?.missing_cells||0
  return <div className="clean-workflow">
    <div className="stats-grid compact-stats">{[['Rows',overview?.rows],['Columns',overview?.columns],['Missing values',missingTotal],['Duplicate rows',overview?.duplicate_rows]].map(([label,value])=><div className={`stat-card ${label==='Missing values'&&value>0?'stat-attention':''}`} key={label}><span>{label}</span><strong>{value??'—'}</strong></div>)}</div>
    <section className="panel clean-panel">
      <div className="panel-heading"><div><span className="panel-icon"><WandSparkles size={17}/></span><div><h2>{missingTotal?'Let’s handle the blanks':'Your data looks complete'}</h2><p>{missingTotal?'Pick a treatment for each column with missing values.':'No missing values found. You can still remove duplicate rows or continue.'}</p></div></div><span className={`quality-badge ${missingTotal?'needs-attention':'quality-good'}`}>{missingTotal?`${missingTotal.toLocaleString()} blanks found`:'Quality check complete'}</span></div>
      <div className="clean-list">{profile.map(item=><div className="clean-row" key={item.column}><div className="clean-column"><b>{item.column}</b><small><span className="type-pill">{item.dtype}</span><span className={item.missing?'missing-count':''}>{item.missing.toLocaleString()} missing · {item.missing_pct}%</span></small></div><select aria-label={`Missing value treatment for ${item.column}`} value={cleaning[item.column]||'leave'} onChange={e=>setCleaning({...cleaning,[item.column]:e.target.value==='leave'?'':e.target.value})}><option value="leave">Leave unchanged</option><option value="drop">Drop rows with blanks</option><option value="mode">Fill with most common value</option>{/int|float/i.test(item.dtype)&&<><option value="mean">Fill with mean</option><option value="median">Fill with median</option></>}<option value="custom">Fill with custom value</option></select>{cleaning[item.column]==='custom'&&<input className="custom-fill" aria-label={`Custom value for ${item.column}`} placeholder="Value to fill" value={customValues[item.column]??''} onChange={e=>setCustomValues({...customValues,[item.column]:e.target.value})}/>}</div>)}</div>
      <div className="form-row"><div><b>Duplicate rows</b><small>Choose whether exact repeats should stay in the dataset.</small></div><select value={dup} onChange={e=>setDup(e.target.value)}><option value="keep">Keep duplicates</option><option value="all">Remove exact duplicates</option></select></div>
      <div className="clean-actions"><button className="btn btn-primary" onClick={onClean} disabled={busy}><WandSparkles size={15}/>{busy?'Applying…':'Apply cleaning'}</button><button className="btn btn-outline" onClick={onUndo} disabled={busy}><RefreshCw size={15}/>Undo last change</button><button className="btn btn-next" onClick={onContinue}>Continue to charts <ChevronRight size={17}/></button></div>
    </section>
    <div className="preview-strip"><div><h3>Quick preview</h3><p>Your first few rows, after the latest changes.</p></div><DataTable preview={preview} compact/></div>
  </div>
}

function VisualizationStudio({chartType,setChartType,chartX,setChartX,chartY,setChartY,agg,setAgg,columns,numeric,categorical,customChart,charts,onBuild,busy}){
  const usesY=['bar','line','area','pie','donut','scatter','box'].includes(chartType)
  const usesAggregation=['bar','line','area','pie','donut'].includes(chartType)
  const xOptions=chartType==='histogram'||chartType==='scatter'?numeric:chartType==='box'?(categorical.length?categorical:columns):columns
  const needsNumericY=chartType==='scatter'||chartType==='box'
  const canBuild=columns.length>0&&
    (chartType!=='histogram'||numeric.length>0)&&
    (chartType!=='scatter'||numeric.length>1&&Boolean(chartY))&&
    (chartType!=='box'||numeric.length>0&&Boolean(chartY))&&
    (chartType!=='heatmap'||numeric.length>1)
  const changeChartType=type=>{
    setChartType(type)
    if(type==='histogram'||type==='scatter')setChartX(numeric[0]||columns[0]||'')
    else if(type==='box')setChartX(categorical[0]||columns[0]||'')
    if(type==='scatter'||type==='box')setChartY(numeric[1]||numeric[0]||'')
  }
  return <div className="visualization-workflow">
    <section className="panel chart-builder">
      <div className="panel-heading"><div><span className="panel-icon"><BarChart3 size={17}/></span><div><h2>What would you like to see?</h2><p>Pick a chart style. We’ll match it with compatible fields from your data.</p></div></div></div>
      <div className="chart-type-grid">{CHART_TYPES.map(({id,label,description,Icon})=><button key={id} className={`chart-type ${chartType===id?'chosen':''}`} onClick={()=>changeChartType(id)}><Icon size={19}/><b>{label}</b><small>{description}</small></button>)}</div>
      {chartType==='heatmap'?<div className="heatmap-help"><Activity size={17}/><span>We’ll automatically calculate correlations across all numeric columns.</span></div>:<div className="builder-grid">
        <label>{chartType==='histogram'?'Numeric column':chartType==='scatter'?'X-axis (numeric)':chartType==='box'?'Group by':'Category / X-axis'}<select value={chartX} onChange={e=>setChartX(e.target.value)}>{xOptions.map(column=><option key={column} value={column}>{column}</option>)}</select></label>
        {usesY&&chartType!=='histogram'&&<label>{needsNumericY?'Y-axis (numeric)':'Value / Y-axis'}<select value={chartY} onChange={e=>setChartY(e.target.value)}>{!needsNumericY&&<option value="">Count records</option>}{numeric.map(column=><option key={column} value={column}>{column}</option>)}</select></label>}
        {usesAggregation&&<label>How to combine values<select value={agg} onChange={e=>setAgg(e.target.value)}>{['mean','sum','count','median','min','max'].map(value=><option key={value} value={value}>{value[0].toUpperCase()+value.slice(1)}</option>)}</select></label>}
      </div>}
      <div className="chart-action-row"><span><span className="field-dot"/>{canBuild?'Chart preview uses your cleaned data':chartType==='heatmap'?'A correlation heatmap needs at least two numeric columns.':'Choose compatible numeric fields to build this chart.'}</span><button className="btn btn-primary" onClick={onBuild} disabled={busy||!canBuild}><Sparkles size={16}/>{busy?'Building…':'Build this chart'}</button></div>
    </section>
    {customChart&&<section className="result-chart"><div className="section-head"><div><h2>Your chart</h2><p>Change the chart type or fields above to explore another view.</p></div></div><ChartCard chart={customChart}/></section>}
    <section><div className="section-head"><div><h2>Suggested for this dataset</h2><p>Explore the chart types your columns support. Use the chart picker above for more views.</p></div></div><div className="charts-grid">{charts.map((item,index)=><ChartCard chart={item} key={`${item.title}-${index}`}/>)}</div></section>
  </div>
}

function ChartCard({chart}){
  if(chart.type==='heatmap')return <div className="chart-card"><div className="chart-title">{chart.title}</div><Heatmap data={chart.data}/></div>
  if(chart.type==='box')return <div className="chart-card"><div className="chart-title">{chart.title}</div><BoxPlot data={chart.data}/></div>
  return <div className="chart-card"><div className="chart-title">{chart.title}</div><ResponsiveContainer width="100%" height={260}>
    {chart.type==='pie'||chart.type==='donut'?<PieChart><Tooltip/><Pie data={chart.data} dataKey="value" nameKey="label" innerRadius={chart.type==='donut'?62:0} outerRadius={92} paddingAngle={chart.type==='donut'?3:1}>{chart.data.map((entry,index)=><Cell key={`${entry.label}-${index}`} fill={COLORS[index%COLORS.length]}/>)}</Pie></PieChart>
      :chart.type==='scatter'?<ScatterChart margin={{top:8,right:14,bottom:24,left:18}}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/><XAxis type="number" dataKey="x" name={chart.x||'X'} tick={{fontSize:10}} label={{value:chart.x||'X',position:'insideBottom',offset:-12,style:{fill:'var(--muted)',fontSize:10}}}/><YAxis type="number" dataKey="y" name={chart.y||'Y'} tick={{fontSize:10}} label={{value:chart.y||'Y',angle:-90,position:'insideLeft',style:{fill:'var(--muted)',fontSize:10}}}/><Tooltip cursor={{strokeDasharray:'3 3'}}/><Scatter data={chart.data} fill={COLORS[0]}/></ScatterChart>
      :chart.type==='area'?<AreaChart data={chart.data} margin={{top:8,right:14,bottom:24,left:18}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)"/><XAxis dataKey="label" tick={{fontSize:10}} label={{value:chart.x||'Category',position:'insideBottom',offset:-12,style:{fill:'var(--muted)',fontSize:10}}}/><YAxis allowDecimals={chart.y!=='Record count'&&chart.y!=='Frequency'} tick={{fontSize:10}} label={{value:chart.y||'Value',angle:-90,position:'insideLeft',style:{fill:'var(--muted)',fontSize:10}}}/><Tooltip/><Area type="monotone" dataKey="value" stroke={COLORS[0]} fill={`${COLORS[0]}55`} strokeWidth={2}/></AreaChart>
      :chart.type==='line'?<LineChart data={chart.data} margin={{top:8,right:14,bottom:24,left:18}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)"/><XAxis dataKey="label" tick={{fontSize:10}} label={{value:chart.x||'Category',position:'insideBottom',offset:-12,style:{fill:'var(--muted)',fontSize:10}}}/><YAxis allowDecimals={chart.y!=='Record count'&&chart.y!=='Frequency'} tick={{fontSize:10}} label={{value:chart.y||'Value',angle:-90,position:'insideLeft',style:{fill:'var(--muted)',fontSize:10}}}/><Tooltip/><Line type="monotone" dataKey="value" stroke={COLORS[0]} strokeWidth={2} dot={{r:3}}/></LineChart>
      :<BarChart data={chart.data} margin={{top:8,right:14,bottom:24,left:18}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)"/><XAxis dataKey="label" tick={{fontSize:10}} label={{value:chart.x||'Category',position:'insideBottom',offset:-12,style:{fill:'var(--muted)',fontSize:10}}}/><YAxis allowDecimals={chart.y!=='Record count'&&chart.y!=='Frequency'} tick={{fontSize:10}} label={{value:chart.y||'Value',angle:-90,position:'insideLeft',style:{fill:'var(--muted)',fontSize:10}}}/><Tooltip/><Bar dataKey="value" fill={COLORS[0]} radius={[5,5,0,0]}>{chart.type==='bar'&&chart.data.map((entry,index)=><Cell key={`${entry.label}-${index}`} fill={COLORS[index%COLORS.length]}/>)}</Bar></BarChart>}
  </ResponsiveContainer>{(chart.type==='pie'||chart.type==='donut')&&<div className="pie-legend">{chart.data.slice(0,8).map((item,index)=><span key={item.label}><i style={{background:COLORS[index%COLORS.length]}}/>{item.label}</span>)}</div>}</div>
}

function Heatmap({data}){
  const columns=Object.keys(data||{})
  if(!columns.length)return <div className="chart-empty">No correlation data available.</div>
  return <div className="heatmap-wrap"><table className="heatmap-table"><thead><tr><th></th>{columns.map(column=><th key={column}>{column}</th>)}</tr></thead><tbody>{columns.map(row=><tr key={row}><th>{row}</th>{columns.map(column=>{const value=Number(data[column]?.[row]??0);const strength=Math.min(Math.abs(value),1);return <td key={column} style={{background:value>=0?`rgba(53,201,154,${strength*.68})`:`rgba(248,112,130,${strength*.68})`}} title={`${row} × ${column}: ${value.toFixed(2)}`}>{value.toFixed(2)}</td>})}</tr>)}</tbody></table></div>
}

function BoxPlot({data}){
  const min=Math.min(...data.map(row=>row.min)),max=Math.max(...data.map(row=>row.max)),span=max-min||1
  return <div className="boxplot">{data.map(row=><div className="boxplot-row" key={row.label}><span className="boxplot-label" title={row.label}>{row.label}</span><div className="boxplot-track"><i className="box-whisker" style={{left:`${(row.min-min)/span*100}%`,width:`${(row.max-row.min)/span*100}%`}}/><i className="box-range" style={{left:`${(row.q1-min)/span*100}%`,width:`${Math.max((row.q3-row.q1)/span*100,1)}%`}}/><i className="box-median" style={{left:`${(row.median-min)/span*100}%`}}/></div><span className="boxplot-value">{row.median.toPrecision(3)}</span></div>)}</div>
}

function DataExplorer({preview,page,setPage,search,setSearch,sort,setSort}){
  return <><div className="toolbar"><div className="searchbox"><Search size={16}/><input placeholder="Search all columns..." value={search} onChange={e=>{setPage(1);setSearch(e.target.value)}}/></div><select value={sort} onChange={e=>setSort(e.target.value)}><option value="">Sort by column</option>{preview?.columns?.map(column=><option key={column}>{column}</option>)}</select></div><DataTable preview={preview}/><div className="pagination"><span>{preview?.total||0} matching rows</span><div><button className="btn btn-outline btn-small" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={15}/> Prev</button><span>Page {page}</span><button className="btn btn-outline btn-small" disabled={!preview||page*50>=preview.total} onClick={()=>setPage(page+1)}>Next <ChevronRight size={15}/></button></div></div></>
}
function DataTable({preview,compact=false}){
  return <div className={`table-wrap data-table ${compact?'compact-table':''}`}><table><thead><tr>{preview?.columns?.map(column=><th key={column}>{column}</th>)}</tr></thead><tbody>{preview?.rows?.slice(0,compact?6:undefined).map((row,index)=><tr key={index}>{preview.columns.map(column=><td key={column}>{row[column]===null?<span className="null">NULL</span>:String(row[column])}</td>)}</tr>)}</tbody></table>{!preview?.rows?.length&&<div className="chart-empty">No rows to display.</div>}</div>
}
function Statistics({overview,outliers,profile}){
  return <><div className="stats-grid">{[['Rows',overview?.rows],['Numeric columns',overview?.numeric_columns?.length],['Missing cells',overview?.missing_cells],['Outlier columns',outliers.filter(item=>item.count>0).length]].map(([label,value])=><div className="stat-card" key={label}><span>{label}</span><strong>{value??0}</strong></div>)}</div><div className="panel"><h2>Outlier detection</h2><p>IQR fences (1.5×IQR) and Z-scores (absolute score above 3). Outliers are flagged, never removed automatically.</p><div className="table-wrap"><table><thead><tr><th>Column</th><th>Outlier count</th><th>Lower fence</th><th>Upper fence</th></tr></thead><tbody>{outliers.map(item=><tr key={item.column}><td>{item.column}</td><td>{item.count}</td><td>{item.lower==null?'—':Number(item.lower).toFixed(3)}</td><td>{item.upper==null?'—':Number(item.upper).toFixed(3)}</td></tr>)}</tbody></table></div></div><ProfileTable profile={profile}/></>
}
function ProfileTable({profile}){
  return <div className="table-wrap"><table><thead><tr><th>Column</th><th>Data type</th><th>Missing</th><th>Missing %</th><th>Unique</th></tr></thead><tbody>{profile.map(item=><tr key={item.column}><td><b>{item.column}</b></td><td><span className="type-pill">{item.dtype}</span></td><td>{item.missing}</td><td>{item.missing_pct}%</td><td>{item.unique}</td></tr>)}</tbody></table></div>
}
function ExportCenter({onDownload,busy}){
  return <div className="export-grid">{[['CSV','Download cleaned CSV','csv'],['Excel','Download cleaned Excel workbook','excel'],['PDF report','Download EDA summary report','pdf']].map(([title,description,kind])=><div className="export-card" key={kind}><Download/><div><b>{title}</b><p>{description}</p></div><button className="btn btn-outline btn-small" onClick={()=>onDownload(kind)} disabled={busy}>Export</button></div>)}</div>
}
export default App
