import React, { useEffect, useMemo, useState } from 'react';
import { Download, RotateCcw, Save, Search } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { createPortal } from 'react-dom';
import { CataloguePreview } from './CataloguePreview';
import { DEFAULT_CATALOGUE_DESIGN, mapProductToCatalogue, type CatalogueDesignSettings, type CatalogueOverride, type CatalogueProductData } from '../../utils/catalogueStudio';
import { CatalogueBackCover, CatalogueBrandHeader, CatalogueContents, CatalogueCover, CatalogueWatermark } from './CatalogueStudioPages';

type SavedOverrides = Record<string, CatalogueOverride>;

const SectionRibbon: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="cs-ribbon">{children}</div>;

function cctTone(value: string): string { const temperature = Number(value.match(/\d{3,4}/)?.[0] || 0); return temperature < 3500 ? 'warm' : temperature < 4500 ? 'neutral' : temperature < 5800 ? 'daylight' : 'cool'; }
function cctLabel(value: string): string { const temperature = Number(value.match(/\\d{3,4}/)?.[0] || 0); return temperature < 3500 ? 'Warm White' : temperature < 4500 ? 'Neutral White' : temperature < 5800 ? 'Daylight White' : 'Cool White'; }

function CataloguePage({ data, pageNumber = 1, design }: { data: CatalogueProductData; pageNumber?: number; design: CatalogueDesignSettings }) {
  const visibleSpecs = data.visibleSections.specifications ? data.specifications.filter(row => row.name && row.value) : [];
  const columns = data.variantColumns;
  return <article className="cs-page"><CatalogueWatermark selection={data.watermarkSelection} opacity={data.watermarkOpacity} position={design.watermarkPosition} design={design}/>
    <div className="cs-top-wave" style={{opacity:design.backgroundWaveOpacity}} />
    <CatalogueBrandHeader label={data.categoryName || 'LED LIGHTING SERIES'} selection={data.logoSelection} opacity={data.logoOpacity} position={design.productLogoPosition} design={design}/> 
    <h1 className="cs-title">{data.title || 'Product Name'}</h1>
    <div className="cs-model">Model : {data.modelNumber}</div>
    <main className="cs-grid">
      <section className="cs-main-photo">
        {data.mainImage ? <img src={data.mainImage} alt={data.title} /> : <div className="cs-empty">Main product photo not available</div>}
      </section>
      <section className="cs-specs">
        {visibleSpecs.length > 0 && <>
          <SectionRibbon>{data.sectionLabels.specifications}</SectionRibbon>
          <div className="cs-spec-list">{visibleSpecs.map((row, index) => <div className="cs-spec" key={index}><b>{row.name}</b><span>:</span><span>{row.value}</span></div>)}</div>
        </>}
      </section>
      <section className="cs-photo-pair">{[0, 1].map(index => <div className="cs-extra-photo" key={index}>{data.additionalImages[index] ? <img src={data.additionalImages[index]} alt={data.title + ' detail ' + (index + 1)} /> : <div className="cs-empty">Additional photo {index + 1} not available</div>}</div>)}</section>
      <section className="cs-features">
        {data.visibleSections.features && data.features.length > 0 && <>
          <SectionRibbon>{data.sectionLabels.features}</SectionRibbon>
          <ul>{data.features.map((feature, index) => <li key={index}><span className="cs-feature-icon">◇</span>{feature}</li>)}</ul>
        </>}
        {data.applications.length > 0 && <p className="cs-applications"><b>Applications:</b> {data.applications.join(', ')}</p>}
      </section>
      <section className="cs-variants">
        {data.visibleSections.variants && data.variants.length > 0 && columns.length > 0 && <>
          <SectionRibbon>{data.sectionLabels.variants}</SectionRibbon>
          <div className="cs-table-wrap"><table><thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>
            {data.variants.map((variant, row) => <tr key={row}>{columns.map(column => <td key={column.key}>{String((variant as Record<string, unknown>)[column.key] ?? '')}</td>)}</tr>)}
          </tbody></table></div>
        </>}
      </section>
      <section className="cs-cct">
        {data.visibleSections.cct && data.cctOptions.length > 0 && <>
          <SectionRibbon>{data.sectionLabels.cct}</SectionRibbon>
          <div className="cs-cct-row">{data.cctOptions.map((cct, index) => <div className={'cs-cct-card cs-cct-' + cctTone(cct)} key={cct}><div className="cs-glow"><span /></div><b>{cct}</b><small>{cctLabel(cct)}</small></div>)}</div>
        </>}
      </section>
    </main>
    <footer className="cs-footer"><span>◎　www.hoclight.com</span><span>Page {String(pageNumber).padStart(2, '0')}</span></footer>
  </article>;
}

const printStyles = `
@page { size: A4 portrait; margin: 0; }
.cs-print-root { display:none; }
@media print {
  html, body { width:210mm !important; min-width:210mm !important; margin:0 !important; padding:0 !important; background:#fff !important; overflow:visible !important; }
  #root { display:none !important; }
  body > .cs-print-root { display:block !important; position:static !important; width:210mm !important; margin:0 !important; padding:0 !important; }
  .cs-print-root .cs-page { display:block !important; box-sizing:border-box !important; width:210mm !important; height:297mm !important; min-height:297mm !important; max-height:297mm !important; margin:0 !important; box-shadow:none !important; overflow:hidden !important; page-break-inside:avoid; break-inside:avoid; page-break-after:always; break-after:page; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .cs-print-root .cs-page:last-child { page-break-after:auto; break-after:auto; }
}

.cs-logo-group { display:flex; align-items:center; gap:3mm; width:48mm; min-width:0; }.cs-logo-group img { width:42mm; height:21mm; object-fit:contain; }.cs-header .cs-brand { flex:1; }.cs-watermark { display:flex; align-items:center; justify-content:center; width:105mm; height:65mm; }.cs-watermark .cs-logo-group { width:100%; height:100%; }.cs-watermark .cs-logo-group img { width:100%; height:100%; object-fit:contain; }.cs-cover-content { position:relative; z-index:1; margin:43mm auto 0; width:150mm; text-align:center; color:#174f82; }.cs-cover-content h1 { font:700 30pt Georgia,serif; margin:10mm 0; }.cs-cover-content h2 { font:700 20pt Georgia,serif; }.cs-cover-content p { font-size:14pt; white-space:pre-line; }.cs-cover-rule { width:70mm; height:2mm; margin:0 auto; background:linear-gradient(90deg,#075a9c,#39a9df); }.cs-contents .cs-toc-list { position:relative; z-index:1; margin-top:10mm; }.cs-toc-row { display:flex; align-items:center; justify-content:space-between; gap:8mm; border-bottom:1px solid #d5e5f1; padding:4mm 2mm; font-size:10pt; }.cs-toc-row small { display:block; color:#61768c; margin-top:1mm; }.cs-back-content { position:relative; z-index:1; max-width:155mm; margin:30mm auto 0; color:#174f82; }.cs-back-content h1 { font:700 24pt Georgia,serif; text-align:center; margin-bottom:12mm; }.cs-back-content h2 { font:700 17pt Georgia,serif; text-align:center; }.cs-back-description { white-space:pre-line; text-align:center; font-size:12pt; line-height:1.6; }.cs-contact-card { margin:14mm auto; padding:8mm; border:1px solid #bad5e9; border-radius:4mm; background:#f7fbfe; }.cs-contact-card section { display:grid; grid-template-columns:35mm 1fr; gap:4mm; padding:4mm 0; border-bottom:1px solid #d9e6ef; font-size:11pt; white-space:pre-line; }.cs-contact-card section:last-child { border-bottom:0; }
.cs-studio { min-height: 100%; padding: 20px; color: #18314e; background: #f2f7fc; }
.cs-head { display:flex; justify-content:space-between; align-items:center; gap:16px; margin:0 auto 16px; max-width:1500px; }
.cs-head h1 { font-size:25px; font-weight:800; color:#123b67; margin:0; }.cs-head p { color:#66788b; margin:4px 0 0; }
.cs-controls { display:flex; gap:8px; flex-wrap:wrap; }.cs-btn { display:inline-flex; align-items:center; gap:7px; border:1px solid #c8d9e9; border-radius:9px; background:white; padding:9px 12px; font-weight:700; cursor:pointer; }.cs-btn-primary { color:white; background:#0876c9; border-color:#0876c9; }
.cs-workspace { display:grid; grid-template-columns:minmax(280px,370px) minmax(0,1fr); gap:16px; max-width:1500px; margin:auto; }.cs-editor { padding:16px; background:white; border:1px solid #dce8f2; border-radius:14px; height:calc(100dvh - 150px); overflow:auto; } .cs-editor label { display:block; font-size:13px; font-weight:700; color:#344e67 !important; opacity:1 !important; margin:12px 0 5px; }}.cs-editor input,.cs-editor textarea,.cs-editor select { box-sizing:border-box; width:100%; border:1px solid #cfdae5; border-radius:8px; padding:9px; color:#152f49; background:#fff; }.cs-editor textarea { min-height:90px; resize:vertical; }.cs-picker { position:relative; margin-bottom:9px; }.cs-picker input { padding-left:34px; }.cs-picker svg { position:absolute; left:10px; top:11px; color:#7790a7; }.cs-product-list { max-height:200px; overflow:auto; border:1px solid #dae5ee; border-radius:8px; } .cs-product-list button { display:block; width:100%; text-align:left; padding:10px 12px; border:0; border-bottom:1px solid #dce6ee; background:#fff !important; color:#243c53 !important; -webkit-text-fill-color:#243c53 !important; opacity:1 !important; filter:none !important; font-size:14px; font-weight:600; line-height:1.35; cursor:pointer; }.cs-product-list button *, .cs-product-list button small { color:#516a80 !important; -webkit-text-fill-color:#516a80 !important; opacity:1 !important; }.cs-product-list button.active { background:#eaf5ff !important; color:#075ca2 !important; -webkit-text-fill-color:#075ca2 !important; font-weight:700; }.cs-product-list button.active * { color:#075ca2 !important; -webkit-text-fill-color:#075ca2 !important; }}.cs-check { display:flex !important; gap:8px; align-items:center; }.cs-check input { width:auto !important; }.cs-settings { margin:12px 0; border:1px solid #c9d9e7; border-radius:9px; padding:10px; background:#f7fbff; }.cs-settings summary { font-weight:800; color:#145487; cursor:pointer; }.cs-settings-note { font-size:11px; color:#687d91; }.cs-settings input[type=range] { padding:0; }
.cs-warning { padding:10px; border-radius:8px; background:#fff4d8; color:#79530b; font-size:13px; } .cs-preview { min-width:0; height:calc(100dvh - 180px); min-height:500px; overflow:hidden; padding:10px; background:#dce7f0; border-radius:14px; display:flex; flex-direction:column; }.cs-preview-view { display:flex; flex:1; min-height:0; flex-direction:column; }.cs-preview-bar { margin:0 0 6px; color:#435c72; font-size:12px; flex:none; }.cs-preview-pager { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px; flex:none; }.cs-preview-pager .cs-btn { padding:5px 9px; font-size:12px; }.cs-preview-pager button:disabled { opacity:.45; cursor:default; }.cs-preview-stage { display:flex; flex:1; min-height:0; align-items:center; justify-content:center; overflow:hidden; }.cs-preview-frame { position:relative; flex:none; overflow:hidden; }.cs-preview-scaled-page { position:absolute; left:0; top:0; width:210mm; height:297mm; transform-origin:top left; }.cs-preview-scaled-page .cs-page { margin:0; }.cs-page { position:relative; width:210mm; height:297mm; box-sizing:border-box; padding:9mm 9mm 12mm; margin:0 auto 16px; overflow:hidden; color:#172332; background:radial-gradient(ellipse at 102% 48%,#eaf5fc 0,transparent 45%),radial-gradient(ellipse at 0% 70%,#eff7fc 0,transparent 40%),#fff; box-shadow:0 4px 22px #6b829633; font-family:Arial,sans-serif; }
.cs-page:after { content:''; position:absolute; left:-20mm; bottom:12mm; width:250mm; height:34mm; border-top:1px solid #e2f0fa; border-radius:50%; box-shadow:0 -7px 0 -6px #e2f0fa,0 -14px 0 -13px #eaf4fb; pointer-events:none; }
.cs-cover-content { position:relative; z-index:1; margin:43mm auto 0; width:150mm; text-align:center; color:#174f82; }.cs-cover-content p { font-size:14pt; letter-spacing:3px; }.cs-cover-content h1 { font:700 30pt Georgia,serif; margin:10mm 0; }.cs-cover-content h2 { font:700 20pt Georgia,serif; }.cs-cover-rule { width:70mm; height:2mm; margin:0 auto; background:linear-gradient(90deg,#075a9c,#39a9df); }.cs-toc-list { position:relative; z-index:1; margin-top:10mm; }.cs-toc-row { display:flex; align-items:center; justify-content:space-between; gap:8mm; border-bottom:1px solid #d5e5f1; padding:4mm 2mm; font-size:10pt; }.cs-toc-row small { display:block; color:#61768c; margin-top:1mm; }.cs-top-wave { position:absolute; top:0; right:0; width:70mm; height:19mm; background:linear-gradient(130deg,transparent 24%,#1979be 25%,#0765ad 100%); border-radius:0 0 0 65%; }.cs-header { display:flex; justify-content:space-between; align-items:center; height:29mm; position:relative; z-index:1; }.cs-brand { display:flex; align-items:center; gap:6mm; }.cs-logo-img { width:44mm; height:22mm; object-fit:contain; }.cs-watermark { position:absolute; z-index:0; width:105mm; height:65mm; object-fit:contain; left:34mm; top:83mm; opacity:.10; pointer-events:none; }.cs-brand i { height:15mm; width:1px; background:#1b4c7e; }.cs-brand div { display:grid; gap:2mm; color:#174f82; }.cs-brand div b { font-size:16pt; }.cs-brand small { letter-spacing:3px; font-size:8pt; }.cs-category { color:white; background:linear-gradient(100deg,#1596d8,#07569a); padding:3mm 8mm 3mm 6mm; font-weight:700; font-size:11pt; clip-path:polygon(9% 0,100% 0,100% 100%,0 100%); max-width:70mm; overflow:hidden; white-space:nowrap; }
.cs-title { position:relative; z-index:1; color:#124d83; font:700 25pt Georgia,serif; margin:8mm 0 2mm; }.cs-model { width:max-content; max-width:70%; padding:2mm 9mm 2mm 5mm; color:#fff; background:linear-gradient(100deg,#07589a,#1e9bda 85%,transparent 85%); font-weight:700; font-size:11pt; clip-path:polygon(5% 0,100% 0,88% 100%,0 100%); }
.cs-grid { position:relative; z-index:1; display:grid; grid-template-columns:62% 38%; grid-template-rows:71mm 38mm 26mm 24mm 27mm; gap:3mm 2mm; margin-top:5mm; }.cs-main-photo { grid-column:1; grid-row:1; display:flex; align-items:center; justify-content:center; overflow:hidden; }.cs-main-photo img { max-width:100%; max-height:100%; object-fit:contain; }.cs-empty { display:grid; place-items:center; width:100%; height:100%; color:#7e91a3; border:1px dashed #aac5da; border-radius:10px; text-align:center; font-size:10pt; }
.cs-ribbon { background:linear-gradient(100deg,#075a9c,#168ed0); color:white; font-weight:700; font-size:11pt; padding:2mm 5mm; margin:0 0 2mm; clip-path:polygon(5% 0,100% 0,95% 100%,0 100%); }.cs-specs { grid-column:2; grid-row:1; min-width:0; }.cs-spec-list { background:#f7fbfe; border:1px solid #d5e5f1; border-radius:4mm; padding:2mm 3mm; }.cs-spec { display:grid; grid-template-columns:34% 4% 1fr; gap:1.2mm; align-items:start; padding:2mm 0; border-bottom:1px solid #d9e4ec; font-size:8.4pt; line-height:1.2; }.cs-spec:last-child { border-bottom:0; }.cs-spec b { font-weight:700; }.cs-photo-pair { grid-column:1; grid-row:2; display:grid; grid-template-columns:1fr 1fr; gap:3mm; }.cs-extra-photo { border:1px solid #a7cde8; border-radius:4mm; overflow:hidden; display:flex; align-items:center; justify-content:center; }.cs-extra-photo img { width:100%; height:100%; object-fit:contain; }
.cs-features { grid-column:2; grid-row:2 / span 2; min-width:0; }.cs-features ul { list-style:none; padding:0; margin:0; }.cs-features li { display:flex; align-items:flex-start; gap:2mm; padding:2mm 0; font-size:9pt; line-height:1.2; }.cs-feature-icon { color:#1475b8; font-size:15pt; line-height:1; }.cs-applications { font-size:8pt; line-height:1.3; }.cs-variants { grid-column:1; grid-row:3 / span 2; min-width:0; }.cs-table-wrap { border:1px solid #bad0e2; border-radius:3mm; overflow:hidden; }.cs-table-wrap table { width:100%; border-collapse:collapse; font-size:7.2pt; }.cs-table-wrap th { color:white; background:#176eaa; padding:2mm 1mm; }.cs-table-wrap td { text-align:center; border:1px solid #d8e1e9; padding:2mm 1mm; overflow-wrap:anywhere; }.cs-table-wrap tr:nth-child(even) td { background:#f2f7fb; }
.cs-cct { grid-column:1 / -1; grid-row:5; margin-top:1mm; }.cs-cct-row { display:grid; grid-template-columns:repeat(4,1fr); gap:1mm; background:#eaf4fb; padding:3mm; border-radius:4mm; }.cs-cct-card { text-align:center; background:#fff; overflow:hidden; }.cs-glow { height:18mm; display:grid; place-items:start center; padding-top:2mm; background:radial-gradient(ellipse at 50% 100%,#fff 0,#fff8df 23%,#f3d5a3 52%,#b69a78 100%); }.cs-cct-neutral .cs-glow { background:radial-gradient(ellipse at 50% 100%,#fff 0,#fff 25%,#ece4d6 52%,#938f89 100%); }.cs-cct-daylight .cs-glow { background:radial-gradient(ellipse at 50% 100%,#fff 0,#fff 26%,#dadada 54%,#777 100%); }.cs-cct-cool .cs-glow { background:radial-gradient(ellipse at 50% 100%,#fff 0,#f5faff 28%,#d2deeb 58%,#688299 100%); }.cs-glow span { width:14mm; height:5mm; border-radius:50%; background:radial-gradient(ellipse,#fff 20%,#fff4d9 70%,#9e9a8c); box-shadow:0 2mm 8mm 3mm #fff; }.cs-cct-card b,.cs-cct-card small { display:block; padding:1mm; }.cs-cct-card b { font-size:10pt; }.cs-cct-card small { font-size:8pt; }.cs-footer { position:absolute; z-index:2; bottom:0; left:0; right:0; height:12mm; display:flex; justify-content:space-between; align-items:center; padding:0 10mm; color:white; font-size:9pt; background:linear-gradient(7deg,#0862a5,#0a77bf); clip-path:polygon(0 15%,100% 0,100% 100%,0 100%); }
@media (max-width:900px) { .cs-studio { padding:10px; }.cs-head { align-items:flex-start; flex-direction:column; gap:8px; }.cs-workspace { display:flex; flex-direction:column; gap:10px; }.cs-preview { order:-1; height:72dvh; min-height:450px; padding:8px; }.cs-editor { order:1; height:auto; max-height:55dvh; }.cs-controls { width:100%; }.cs-btn { min-height:40px; }.cs-preview-stage { min-height:0; } }
`;

export const CatalogueStudio: React.FC = () => {
  const { products, categories } = useCatalogue();
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [overrides, setOverrides] = useState<SavedOverrides>({});
  const [designDraft, setDesignDraft] = useState<CatalogueDesignSettings>(DEFAULT_CATALOGUE_DESIGN);
  const [fullCatalogueMode, setFullCatalogueMode] = useState(false);
  const [draft, setDraft] = useState<CatalogueOverride>({});
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');

  useEffect(() => {
    let active = true;
    fetch('/api/catalogue-studio/overrides').then(async response => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || 'Could not load saved catalogue overrides.');
      return payload;
    }).then(data => { if (active) { const saved = data.overrides || {}; setOverrides(Object.fromEntries(Object.entries(saved).filter(([id]) => id !== '_master')) as SavedOverrides); setDesignDraft({...DEFAULT_CATALOGUE_DESIGN, ...(saved._master?.designSettings || {})}); } })
      .catch(error => { if (active) setStatus(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => products.filter(product =>
    (category === 'all' || product.categoryId === category) &&
    (String(product.name + ' ' + product.modelNumber + ' ' + product.categoryName).toLowerCase().includes(query.toLowerCase()))
  ), [products, category, query]);
  const product = products.find(item => item.id === currentId) || filtered[0] || products[0];
  const data = product ? mapProductToCatalogue(product, draft, designDraft) : null;
  const selected = selectedIds.flatMap(id => { const match = products.find(item => item.id === id); return match ? [match] : []; });
  const printData = selected.length ? selected.map(item => mapProductToCatalogue(item, item.id === product?.id ? draft : overrides[item.id], designDraft)) : data ? [data] : [];
  const includeCovers = fullCatalogueMode || selected.length > 1;
  const contentsPageCount = Math.max(1, Math.ceil(printData.length / 18));
  const cataloguePages: React.ReactNode[] = [];
  if (includeCovers) {
    cataloguePages.push(<CatalogueCover key='cover' productCount={printData.length} design={designDraft}/>);
    for (let pageIndex=0; pageIndex<contentsPageCount; pageIndex++) cataloguePages.push(<CatalogueContents key={'contents-'+pageIndex} products={printData.slice(pageIndex*18,(pageIndex+1)*18)} startIndex={pageIndex*18} pageNumber={pageIndex+2} productStartPage={contentsPageCount+2} design={designDraft}/>);
  }
  printData.forEach((item,index) => cataloguePages.push(<CataloguePage key={'product-'+item.id} data={item} design={designDraft} pageNumber={includeCovers ? index+contentsPageCount+2 : 1}/>));
  if (includeCovers) cataloguePages.push(<CatalogueBackCover key='back-cover' pageNumber={printData.length+contentsPageCount+2} design={designDraft}/>);

  useEffect(() => { if (product && product.id !== currentId) { setCurrentId(product.id); setDraft(overrides[product.id] || {}); } }, [product?.id, currentId, overrides]);

  const update = (patch: Partial<CatalogueOverride>) => setDraft(value => ({ ...value, ...patch }));
  const updateDesign = (patch: Partial<CatalogueDesignSettings>) => setDesignDraft(value => ({...value, ...patch}));
  const save = async () => {
    if (!product) return;
    setStatus('Saving catalogue overrides…');
    try {
      const response = await fetch('/api/catalogue-studio/overrides/' + encodeURIComponent(product.id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not save catalogue overrides.');
      setOverrides(value => ({ ...value, [product.id]: draft }));
      setStatus('Draft saved.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save catalogue overrides.'); }
  };
  const reset = async () => {
    if (!product) return;
    setDraft({});
    setStatus('Resetting product overrides…');
    try {
      const response = await fetch('/api/catalogue-studio/overrides/' + encodeURIComponent(product.id), { method: 'DELETE' });
      if (!response.ok) throw new Error('Could not reset this product.');
      setOverrides(value => { const next = { ...value }; delete next[product.id]; return next; });
      setStatus('Product restored to inherited Product Settings values.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not reset this product.'); }
  };
  const saveDesign = async () => { setStatus('Saving master design settings…'); try { const response = await fetch('/api/catalogue-studio/overrides/_master',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({designSettings:designDraft})}); const result=await response.json(); if(!response.ok) throw new Error(result.message || 'Could not save master design settings.'); setStatus('Master design settings saved.'); } catch(error) { setStatus(error instanceof Error ? error.message : 'Could not save master design settings.'); } };
  const print = () => { setFullCatalogueMode(false); setStatus('Choose Save as PDF in the print dialog.'); window.setTimeout(() => window.print(), 160); };
  const printFullCatalogue = () => { setFullCatalogueMode(true); setSelectedIds(products.map(item => item.id)); setStatus('Preparing the full catalogue with front and back covers…'); window.setTimeout(() => window.print(), 160); };
  const specsText = (data?.specifications || []).map(row => row.name + ' | ' + row.value).join('\n');
  const featuresText = (data?.features || []).join('\n');

  if (!products.length) return <div className="cs-studio"><div className="cs-warning">Product data is not available yet. Catalogue Studio reads the existing authenticated product catalogue.</div></div>;
  return <div className="cs-studio">
    <style>{printStyles}</style>
    {createPortal(<div className="cs-print-root">{cataloguePages}</div>, document.body)}
    <div className="cs-head"><div><h1>Catalogue Studio</h1><p>Build reference-based, price-free A4 product catalogue pages.</p></div>
      <div className="cs-controls"><button className="cs-btn" onClick={() => setSelectedIds(selectedIds.length ? [] : filtered.map(item => item.id))}>{selectedIds.length ? 'Clear selection' : 'Select visible products'}</button><button className="cs-btn" onClick={reset}><RotateCcw size={16}/>Reset Product</button><button className="cs-btn cs-btn-primary" onClick={save}><Save size={16}/>Save Draft</button><button className="cs-btn cs-btn-primary" onClick={print}><Download size={16}/>{selected.length ? "Export Selected PDF" : "Export Individual PDF"}</button><button className="cs-btn" onClick={printFullCatalogue}><Download size={16}/>Full Catalogue PDF</button></div>
    </div>
    <div className="cs-workspace">
      <aside className="cs-editor">
        <div className="cs-picker"><Search size={16}/><input aria-label="Search products" placeholder="Search products or models" value={query} onChange={event => setQuery(event.target.value)}/></div>
        <label>Category</label><select value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <div className="cs-product-list">{filtered.map(item => <button key={item.id} className={item.id === product?.id ? 'active' : ''} onClick={() => { setCurrentId(item.id); setDraft(overrides[item.id] || {}); }}><span>{item.name}</span><small style={{display:'block',opacity:.7}}>{item.modelNumber} · {item.categoryName}</small></button>)}</div>
        <label className="cs-check"><input type="checkbox" checked={product ? selectedIds.includes(product.id) : false} onChange={() => { setFullCatalogueMode(false); if (product) setSelectedIds(ids => ids.includes(product.id) ? ids.filter(id => id !== product.id) : [...ids, product.id]); }}/>Include in selected PDF</label>
        {loading && <p>Loading saved overrides…</p>}{status && <p className="cs-warning" role="status">{status}</p>}
        <details className="cs-settings">
          <summary>Master Design Settings · front & back covers</summary>
          <p className="cs-settings-note">These controls apply to catalogue pages and cover pages. The approved page layout remains shared across products.</p>
          <label>HOC Light logo URL</label><input value={designDraft.hocLogoUrl} onChange={event=>updateDesign({hocLogoUrl:event.target.value})}/>
          <label>Secondary / Electro logo URL</label><input value={designDraft.secondaryLogoUrl} onChange={event=>updateDesign({secondaryLogoUrl:event.target.value})}/>
          <label>Secondary logo name</label><input value={designDraft.secondaryLogoLabel} onChange={event=>updateDesign({secondaryLogoLabel:event.target.value})}/>
          <label>Header subtitle</label><input value={designDraft.headerSubtitle} onChange={event=>updateDesign({headerSubtitle:event.target.value})}/>
          <label>Product page logos</label><select value={designDraft.productLogoSelection} onChange={event=>updateDesign({productLogoSelection:event.target.value as CatalogueDesignSettings['productLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Product logo position</label><select value={designDraft.productLogoPosition} onChange={event=>updateDesign({productLogoPosition:event.target.value as CatalogueDesignSettings['productLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Product logo opacity · {Math.round(designDraft.productLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.productLogoOpacity} onChange={event=>updateDesign({productLogoOpacity:Number(event.target.value)})}/>
          <label>Watermark logo</label><select value={designDraft.watermarkSelection} onChange={event=>updateDesign({watermarkSelection:event.target.value as CatalogueDesignSettings['watermarkSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No watermark</option></select>
          <label>Watermark position</label><select value={designDraft.watermarkPosition} onChange={event=>updateDesign({watermarkPosition:event.target.value as CatalogueDesignSettings['watermarkPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Watermark opacity · {Math.round(designDraft.watermarkOpacity*100)}%</label><input type="range" min="0" max="0.3" step="0.01" value={designDraft.watermarkOpacity} onChange={event=>updateDesign({watermarkOpacity:Number(event.target.value)})}/>
          <label>Background wave visibility · {Math.round(designDraft.backgroundWaveOpacity*100)}%</label><input type="range" min="0" max="0.1" step="0.01" value={designDraft.backgroundWaveOpacity} onChange={event=>updateDesign({backgroundWaveOpacity:Number(event.target.value)})}/>
          <label>Front cover title</label><input value={designDraft.coverTitle} onChange={event=>updateDesign({coverTitle:event.target.value})}/>
          <label>Front cover subtitle</label><input value={designDraft.coverSubtitle} onChange={event=>updateDesign({coverSubtitle:event.target.value})}/>
          <label>Front cover introduction</label><textarea value={designDraft.coverIntroduction} onChange={event=>updateDesign({coverIntroduction:event.target.value})}/>
          <label>Front cover logos</label><select value={designDraft.coverLogoSelection} onChange={event=>updateDesign({coverLogoSelection:event.target.value as CatalogueDesignSettings['coverLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Front cover logo position</label><select value={designDraft.coverLogoPosition} onChange={event=>updateDesign({coverLogoPosition:event.target.value as CatalogueDesignSettings['coverLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Front cover logo opacity · {Math.round(designDraft.coverLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.coverLogoOpacity} onChange={event=>updateDesign({coverLogoOpacity:Number(event.target.value)})}/>
          <label>Back cover title</label><input value={designDraft.backTitle} onChange={event=>updateDesign({backTitle:event.target.value})}/>
          <label>Company name</label><input value={designDraft.companyName} onChange={event=>updateDesign({companyName:event.target.value})}/>
          <label>Company address</label><textarea value={designDraft.companyAddress} onChange={event=>updateDesign({companyAddress:event.target.value})}/>
          <label>Phone / WhatsApp contacts</label><textarea value={designDraft.companyPhone} onChange={event=>updateDesign({companyPhone:event.target.value})}/>
          <label>Company email</label><input value={designDraft.companyEmail} onChange={event=>updateDesign({companyEmail:event.target.value})}/>
          <label>Company website</label><input value={designDraft.companyWebsite} onChange={event=>updateDesign({companyWebsite:event.target.value})}/>
          <label>Back cover description</label><textarea value={designDraft.backDescription} onChange={event=>updateDesign({backDescription:event.target.value})}/>
          <label>Back cover logos</label><select value={designDraft.backLogoSelection} onChange={event=>updateDesign({backLogoSelection:event.target.value as CatalogueDesignSettings['backLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Back cover logo position</label><select value={designDraft.backLogoPosition} onChange={event=>updateDesign({backLogoPosition:event.target.value as CatalogueDesignSettings['backLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Back cover logo opacity · {Math.round(designDraft.backLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.backLogoOpacity} onChange={event=>updateDesign({backLogoOpacity:Number(event.target.value)})}/>
          <button className="cs-btn cs-btn-primary" style={{marginTop:10}} onClick={saveDesign}><Save size={16}/>Save Master Design</button>
        </details>

        <label>Product title</label><input value={draft.title ?? data?.title ?? ''} onChange={event => update({title:event.target.value})}/>
        <label>Subtitle</label><input value={draft.subtitle ?? data?.subtitle ?? ''} onChange={event => update({subtitle:event.target.value})}/>
        <label>Model / series</label><input value={draft.modelNumber ?? data?.modelNumber ?? ''} onChange={event => update({modelNumber:event.target.value})}/>
        <label>Category ribbon</label><input value={draft.categoryName ?? data?.categoryName ?? ''} onChange={event => update({categoryName:event.target.value})}/>
        <label>Specifications (one label | value per line)</label><textarea value={specsText} onChange={event => update({specifications:event.target.value.split('\n').map(line => { const [name,...rest] = line.split('|'); return {name:name.trim(),value:rest.join('|').trim()}; }).filter(row => row.name && row.value)})}/>
        <label>Features (one feature per line)</label><textarea value={featuresText} onChange={event => update({features:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean)})}/>
        <label>Main image URL override</label><input value={data?.mainImage || ''} onChange={event => update({mainImage:event.target.value})}/>
        <label>Additional image URLs (up to two, one per line)</label><textarea value={(data?.additionalImages || []).join('\n')} onChange={event => update({additionalImages:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean).slice(0,2)})}/>
        <label>Applications (one per line)</label><textarea value={(data?.applications || []).join('\n')} onChange={event=>update({applications:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean)})}/>
        <label>CCT options (one supported value per line)</label><textarea value={(data?.cctOptions || []).join('\n')} onChange={event=>update({cctOptions:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean), visibleSections:{...draft.visibleSections,cct:event.target.value.split('\n').some(Boolean)}})}/>
        <label>Variant columns (JSON)</label><textarea value={JSON.stringify(data?.variantColumns || [], null, 2)} onChange={event=>{try{update({variantColumns:JSON.parse(event.target.value)});}catch{setStatus('Variant columns must be valid JSON.');}}}/>
        <label>Variant rows (JSON)</label><textarea value={JSON.stringify(data?.variants || [], null, 2)} onChange={event=>{try{update({variants:JSON.parse(event.target.value)});}catch{setStatus('Variant rows must be valid JSON.');}}}/>
        <label>Product page logo override</label><select value={draft.logoSelection ?? data?.logoSelection ?? 'hoc'} onChange={event=>update({logoSelection:event.target.value as CatalogueOverride['logoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
        <label>Product logo opacity</label><input type="range" min="0" max="1" step="0.05" value={draft.logoOpacity ?? data?.logoOpacity ?? 1} onChange={event=>update({logoOpacity:Number(event.target.value)})}/>
        <label>Product watermark logo</label><select value={draft.watermarkSelection ?? data?.watermarkSelection ?? 'hoc'} onChange={event=>update({watermarkSelection:event.target.value as CatalogueOverride['watermarkSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No watermark</option></select>
        <label>Product watermark opacity</label><input type="range" min="0" max="0.3" step="0.01" value={draft.watermarkOpacity ?? data?.watermarkOpacity ?? 0.1} onChange={event=>update({watermarkOpacity:Number(event.target.value)})}/>
        <label>Section labels</label>
        {(['specifications','features','variants','cct'] as const).map(key => <input key={key} style={{marginBottom:6}} aria-label={key+' section title'} value={draft.sectionLabels?.[key] ?? data?.sectionLabels[key] ?? ''} onChange={event=>update({sectionLabels:{...draft.sectionLabels,[key]:event.target.value}})}/>)}
        <label>Section visibility</label>
        {(['specifications','features','variants','cct'] as const).map(key => <label key={key} className="cs-check"><input type="checkbox" checked={draft.visibleSections?.[key] ?? data?.visibleSections[key] ?? false} onChange={event=>update({visibleSections:{...draft.visibleSections,[key]:event.target.checked}})}/>{key}</label>)}
        {(!data?.mainImage || data.additionalImages.length < 2) && <p className="cs-warning">This product has fewer than three distinct photos. Empty frames are shown; no images are fabricated or duplicated.</p>}
        <p style={{fontSize:11,color:'#718398'}}>Inherited values update from Product Settings until overridden. Catalogue Studio never writes to Product Settings.</p>
      </aside>
      <section className="cs-preview">
        <CataloguePreview pages={cataloguePages} pageSetKey={currentId+'|'+selectedIds.join(',')+'|'+includeCovers}/>
      </section>
    </div>
  </div>;
};
