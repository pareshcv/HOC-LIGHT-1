import React, { useEffect, useMemo, useState } from 'react';
import { toCanvas } from 'html-to-image';
import { PDFDocument } from 'pdf-lib';
import { Activity, CircleHelp, CircleOff, Download, Grid2X2, Layers, Palette, RotateCcw, Save, Search, ShieldCheck, Star, Thermometer, Triangle, Waves, Wrench, Zap } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { createPortal } from 'react-dom';
import { CataloguePreview } from './CataloguePreview';
import { CATALOGUE_PAGE_PIXEL_HEIGHT, CATALOGUE_PAGE_PIXEL_WIDTH, CATALOGUE_PDF_PAGE_HEIGHT_PT, CATALOGUE_PDF_PAGE_WIDTH_PT, DEFAULT_CATALOGUE_DESIGN, getCatalogueExportFormat, mapProductToCatalogue, patchCatalogueDraft, resolveCatalogueDraft, type CatalogueDesignSettings, type CatalogueOverride, type CatalogueProductData } from '../../utils/catalogueStudio';
import { CatalogueBackCover, CatalogueBrandHeader, CatalogueContents, CatalogueCover, CatalogueWatermark } from './CatalogueStudioPages';
import './CatalogueStudio.css';

type SavedOverrides = Record<string, CatalogueOverride>;

const SectionRibbon: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="cs-ribbon">{children}</div>;

function displayCatalogueWebsite(value: string): string {
  const normalized = value.trim().replace('https://', '').replace('http://', '');
  return normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
}
function SpecificationIcon({ label }: { label: string }) {
  const key = label.toLowerCase();
  const Icon = /watt|power/.test(key) ? Zap
    : /cct|colour|color/.test(key) ? Thermometer
      : /beam/.test(key) ? Triangle
        : /material/.test(key) ? Layers
          : /body|reflector/.test(key) ? Palette
            : /cutout|diameter|size/.test(key) ? CircleOff
              : /application/.test(key) ? Grid2X2
                : /cri|brightness|efficien/.test(key) ? Activity
                  : CircleHelp;
  return <Icon size={14} strokeWidth={1.8}/>;
}

const FeatureIcons = [Star, Thermometer, Triangle, Waves, Wrench, ShieldCheck];

function cctTone(value: string): string { const temperature = Number(value.match(/\d{3,4}/)?.[0] || 0); return temperature < 3500 ? 'warm' : temperature < 4500 ? 'neutral' : temperature < 5800 ? 'daylight' : 'cool'; }
function cctLabel(value: string): string { const temperature = Number(value.match(/\d{3,4}/)?.[0] || 0); return temperature < 3500 ? 'Warm White' : temperature < 4500 ? 'Neutral White' : temperature < 5800 ? 'Daylight White' : 'Cool White'; }

function CataloguePage({ data, pageNumber = 1, design }: { data: CatalogueProductData; pageNumber?: number; design: CatalogueDesignSettings }) {
  const visibleSpecs = data.visibleSections.specifications ? data.specifications.filter(row => row.name && row.value) : [];
  const columns = data.variantColumns;
  return <article className="cs-page" style={{'--cs-photo-shadow-opacity': design.photoShadowOpacity, '--cs-blue': design.themeColor} as React.CSSProperties}><CatalogueWatermark selection={data.watermarkSelection} opacity={data.watermarkOpacity} position={design.watermarkPosition} design={design}/>
    <div className="cs-top-wave" style={{opacity:design.backgroundWaveOpacity}} />
    <CatalogueBrandHeader label={data.categoryName || 'LED LIGHTING SERIES'} selection={data.logoSelection} opacity={data.logoOpacity} position={design.productLogoPosition} design={design}/> 
    <h1 className="cs-title">{data.title || 'Product Name'}</h1>
    <div className="cs-model">Model : {data.modelNumber}</div>
    <main className="cs-grid">
      <section className="cs-main-photo">
        {data.mainImage ? <img className={data.mainImageHasTransparency ? 'cs-cutout' : undefined} src={data.mainImage} alt={data.title} /> : <div className="cs-empty">Main product photo not available</div>}
      </section>
      <section className="cs-specs">
        {visibleSpecs.length > 0 && <>
          <SectionRibbon>{data.sectionLabels.specifications}</SectionRibbon>
          <div className="cs-spec-list">{visibleSpecs.map((row, index) => <div className="cs-spec" key={index}><span className="cs-spec-icon"><SpecificationIcon label={row.name}/></span><b>{row.name}</b><span>:</span><span>{row.value}</span></div>)}</div>
        </>}
      </section>
      <section className="cs-photo-pair">{[0, 1].map(index => <div className="cs-extra-photo" key={index}>{data.additionalImages[index] ? <img className={data.additionalImageTransparency[index] ? 'cs-cutout' : undefined} src={data.additionalImages[index]} alt={data.title + ' detail ' + (index + 1)} /> : <div className="cs-empty">Additional photo {index + 1} not available</div>}</div>)}</section>
      <section className="cs-features">
        {data.visibleSections.features && data.features.length > 0 && <>
          <SectionRibbon>{data.sectionLabels.features}</SectionRibbon>
          <ul>{data.features.map((feature, index) => { const Icon=FeatureIcons[index % FeatureIcons.length]; return <li key={index}><span className="cs-feature-icon"><Icon size={17} strokeWidth={1.7}/></span>{feature}</li>; })}</ul>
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
          <div className="cs-cct-row" style={{"--cs-cct-count":data.cctOptions.length} as React.CSSProperties}>{data.cctOptions.map((cct, index) => <div className={'cs-cct-card cs-cct-' + cctTone(cct)} key={cct}><div className="cs-glow"><span /></div><b>{cct}</b><small>{cctLabel(cct)}</small></div>)}</div>
        </>}
      </section>
    </main>
    <footer className="cs-footer"><span>◎　{displayCatalogueWebsite(design.companyWebsite || 'https://hoclight.in')}</span><span>Page {String(pageNumber).padStart(2, '0')}</span></footer>
  </article>;
}



export const CatalogueStudio: React.FC = () => {
  const { products, categories } = useCatalogue();
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [overrides, setOverrides] = useState<SavedOverrides>({});
  const [designDraft, setDesignDraft] = useState<CatalogueDesignSettings>(DEFAULT_CATALOGUE_DESIGN);
  const [fullCatalogueMode, setFullCatalogueMode] = useState(false);
  const [productDrafts, setProductDrafts] = useState<SavedOverrides>({});
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [imageUploadBusy, setImageUploadBusy] = useState(false);
  const [previewMode, setPreviewMode] = useState<'product'|'cover'|'back'>('product');

  useEffect(() => {
    let active = true;
    fetch('/api/catalogue-studio/overrides').then(async response => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || 'Could not load saved catalogue overrides.');
      return payload;
    }).then(data => { if (active) { const saved = data.overrides || {}; const productOverrides = Object.fromEntries(Object.entries(saved).filter(([id]) => id !== '_master')) as SavedOverrides; setOverrides(productOverrides); setProductDrafts(productOverrides); setDesignDraft({...DEFAULT_CATALOGUE_DESIGN, ...(saved._master?.designSettings || {})}); } })
      .catch(error => { if (active) setStatus(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => products.filter(product =>
    (category === 'all' || product.categoryId === category) &&
    (String(product.name + ' ' + product.modelNumber + ' ' + product.categoryName).toLowerCase().includes(query.toLowerCase()))
  ), [products, category, query]);
  const product = products.find(item => item.id === currentId) || filtered[0] || products[0];
  const activeDraft = product ? resolveCatalogueDraft(product.id, productDrafts, overrides) : {};
  const data = product ? mapProductToCatalogue(product, activeDraft, designDraft) : null;
  const selected = selectedIds.flatMap(id => { const match = products.find(item => item.id === id); return match ? [match] : []; });
  const printData = selected.length ? selected.map(item => mapProductToCatalogue(item, productDrafts[item.id] ?? overrides[item.id], designDraft)) : data ? [data] : [];
  const includeCovers = fullCatalogueMode || selected.length > 1;
  const contentsPageCount = Math.max(1, Math.ceil(printData.length / 18));
  const cataloguePages: React.ReactNode[] = [];
  if (includeCovers) {
    cataloguePages.push(<CatalogueCover key='cover' productCount={printData.length} design={designDraft}/>);
    for (let pageIndex=0; pageIndex<contentsPageCount; pageIndex++) cataloguePages.push(<CatalogueContents key={'contents-'+pageIndex} products={printData.slice(pageIndex*18,(pageIndex+1)*18)} startIndex={pageIndex*18} pageNumber={pageIndex+2} productStartPage={contentsPageCount+2} design={designDraft}/>);
  }
  printData.forEach((item,index) => cataloguePages.push(<CataloguePage key={'product-'+item.id} data={item} design={designDraft} pageNumber={includeCovers ? index+contentsPageCount+2 : 1}/>));
  if (includeCovers) cataloguePages.push(<CatalogueBackCover key='back-cover' pageNumber={printData.length+contentsPageCount+2} design={designDraft}/>);

  const update = (patch: Partial<CatalogueOverride>) => {
    if (!product) return;
    setProductDrafts(value => patchCatalogueDraft(product.id, patch, value, overrides));
  };
  const uploadCatalogueImage = async (file: File, slot: 'main' | 'additional', index = 0) => {
    if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type)) {
      setStatus('Choose a PNG, WebP, or JPEG catalogue image.');
      return;
    }
    setImageUploadBusy(true);
    setStatus('Uploading catalogue-only image…');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read this image.'));
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read this image.'));
        reader.readAsDataURL(file);
      });
      const response = await fetch('/api/catalogue-studio/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || 'Could not upload catalogue image.');
      if (slot === 'main') {
        update({ mainImage: result.url, mainImageHasTransparency: Boolean(result.hasTransparency) });
      } else {
        const images = [...(data?.additionalImages || [])];
        const transparency = [...(data?.additionalImageTransparency || [])];
        images[index] = result.url;
        transparency[index] = Boolean(result.hasTransparency);
        update({ additionalImages: images.slice(0, 2), additionalImageTransparency: transparency.slice(0, 2) });
      }
      setStatus(result.hasTransparency ? 'Transparent catalogue image uploaded. A soft product shadow is enabled.' : 'Catalogue image uploaded.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not upload catalogue image.');
    } finally {
      setImageUploadBusy(false);
    }
  };
  const updateDesign = (patch: Partial<CatalogueDesignSettings>) => setDesignDraft(value => ({...value, ...patch}));
  const save = async () => {
    if (!product) return;
    setStatus('Saving catalogue overrides…');
    try {
      const response = await fetch('/api/catalogue-studio/overrides/' + encodeURIComponent(product.id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(activeDraft)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not save catalogue overrides.');
      setOverrides(value => ({ ...value, [product.id]: activeDraft }));
      setProductDrafts(value => ({ ...value, [product.id]: activeDraft }));
      setStatus('Draft saved.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save catalogue overrides.'); }
  };
  const reset = async () => {
    if (!product) return;
    setStatus('Resetting product overrides…');
    try {
      const response = await fetch('/api/catalogue-studio/overrides/' + encodeURIComponent(product.id), { method: 'DELETE' });
      if (!response.ok) throw new Error('Could not reset this product.');
      setOverrides(value => { const next = { ...value }; delete next[product.id]; return next; });
      setProductDrafts(value => { const next = { ...value }; delete next[product.id]; return next; });
      setStatus('Product restored to inherited Product Settings values.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not reset this product.'); }
  };
  const saveDesign = async () => { setStatus('Saving master design settings…'); try { const response = await fetch('/api/catalogue-studio/overrides/_master',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({designSettings:designDraft})}); const result=await response.json(); if(!response.ok) throw new Error(result.message || 'Could not save master design settings.'); setStatus('Master design settings saved.'); } catch(error) { setStatus(error instanceof Error ? error.message : 'Could not save master design settings.'); } };
  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const exportRenderedPages = async (includeAllProducts: boolean) => {
    const root = document.querySelector('.cs-print-root') as HTMLElement | null;
    if (!root) { setStatus('The catalogue pages are not ready. Please try again.'); return; }
    root.classList.add('cs-rasterizing');
    try {
      await new Promise<void>(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      try { await document.fonts.ready; } catch { /* Continue when the browser does not expose font readiness. */ }
      await Promise.all(Array.from(root.querySelectorAll('img')).map(image => image.decode().catch(() => undefined)));
      const pageNodes = Array.from(root.querySelectorAll<HTMLElement>('.cs-page'));
      if (!pageNodes.length) throw new Error('No catalogue pages are available to export.');
      const format = getCatalogueExportFormat(pageNodes.length);
      const filename = (includeAllProducts ? 'HOC-Light-Full-Catalogue' : (printData[0]?.modelNumber || printData[0]?.title || 'HOC-Light-Catalogue').replace(/[^a-z0-9-]+/gi,'-'));
      const pdf = format === 'pdf' ? await PDFDocument.create() : null;
      let singleJpeg: Blob | null = null;
      for (let index = 0; index < pageNodes.length; index++) {
        setStatus(`Rendering page ${index + 1} of ${pageNodes.length} at 3000 × 4000…`);
        const canvas = await toCanvas(pageNodes[index], {
          canvasWidth: CATALOGUE_PAGE_PIXEL_WIDTH,
          canvasHeight: CATALOGUE_PAGE_PIXEL_HEIGHT,
          pixelRatio: 1,
          cacheBust: true,
          backgroundColor: '#ffffff'
        });
        if (canvas.width !== CATALOGUE_PAGE_PIXEL_WIDTH || canvas.height !== CATALOGUE_PAGE_PIXEL_HEIGHT) {
          throw new Error('The renderer did not produce the required 3000 × 4000 page.');
        }
        const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
        if (format === 'jpeg') {
          const response = await fetch(dataUrl);
          singleJpeg = await response.blob();
        } else if (pdf) {
          const imageBytes = Uint8Array.from(atob(dataUrl.split(',')[1]), character => character.charCodeAt(0));
          const embedded = await pdf.embedJpg(imageBytes);
          const page = pdf.addPage([CATALOGUE_PDF_PAGE_WIDTH_PT, CATALOGUE_PDF_PAGE_HEIGHT_PT]);
          page.drawImage(embedded, {x:0,y:0,width:CATALOGUE_PDF_PAGE_WIDTH_PT,height:CATALOGUE_PDF_PAGE_HEIGHT_PT});
        }
        canvas.width = 1;
        canvas.height = 1;
      }
      if (format === 'jpeg' && singleJpeg) saveBlob(singleJpeg, filename + '.jpg');
      else if (pdf) { const pdfBytes = await pdf.save(); const pdfBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer; saveBlob(new Blob([pdfBuffer], {type:'application/pdf'}), filename + '.pdf'); }
      setStatus(format === 'jpeg' ? 'Single product JPEG downloaded at 3000 × 4000.' : `PDF downloaded with ${pageNodes.length} 3:4 pages at 3000 × 4000 each.`);
    } catch (error) {
      setStatus(error instanceof Error ? 'Export failed: ' + error.message : 'Catalogue export failed.');
    } finally {
      root.classList.remove('cs-rasterizing');
    }
  };
  const exportCurrent = () => { setFullCatalogueMode(false); setStatus('Preparing catalogue export…'); window.setTimeout(() => void exportRenderedPages(false), 120); };
  const exportFullCatalogue = () => { setFullCatalogueMode(true); setSelectedIds(products.map(item => item.id)); setStatus('Preparing the full catalogue with front and back covers…'); window.setTimeout(() => void exportRenderedPages(true), 180); };
  const specsText = (data?.specifications || []).map(row => row.name + ' | ' + row.value).join('\n');
  const featuresText = (data?.features || []).join('\n');

  if (!products.length) return <div className="cs-studio"><div className="cs-warning">Product data is not available yet. Catalogue Studio reads the existing authenticated product catalogue.</div></div>;
  return <div className="cs-studio">
    {createPortal(<div className="cs-print-root">{cataloguePages}</div>, document.body)}
    <div className="cs-head"><div><h1>Catalogue Studio</h1><p>Build reference-based, price-free 3:4 product catalogue pages.</p></div>
      <div className="cs-controls"><button className="cs-btn" onClick={() => setSelectedIds(selectedIds.length ? [] : filtered.map(item => item.id))}>{selectedIds.length ? 'Clear selection' : 'Select visible products'}</button><button className="cs-btn" onClick={reset}><RotateCcw size={16}/>Reset Product</button><button className="cs-btn cs-btn-primary" onClick={save}><Save size={16}/>Save Draft</button><button className="cs-btn cs-btn-primary" onClick={exportCurrent}><Download size={16}/>{selected.length > 1 ? "Export Selected PDF" : "Download Single JPEG"}</button><button className="cs-btn" onClick={exportFullCatalogue}><Download size={16}/>Full Catalogue PDF</button></div>
    </div>
    <div className="cs-workspace">
      <aside className="cs-editor">
        <div className="cs-picker"><Search size={16}/><input aria-label="Search products" placeholder="Search products or models" value={query} onChange={event => setQuery(event.target.value)}/></div>
        <label>Category</label><select value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <div className="cs-product-list">{filtered.map(item => <button key={item.id} className={item.id === product?.id ? 'active' : ''} onClick={() => { setCurrentId(item.id);  }}><span>{item.name}</span><small style={{display:'block',opacity:.7}}>{item.modelNumber} · {item.categoryName}</small></button>)}</div>
        <label className="cs-check"><input type="checkbox" checked={product ? selectedIds.includes(product.id) : false} onChange={() => { setFullCatalogueMode(false); if (product) setSelectedIds(ids => ids.includes(product.id) ? ids.filter(id => id !== product.id) : [...ids, product.id]); }}/>Include in selected PDF</label>
        {loading && <p>Loading saved overrides…</p>}{status && <p className="cs-warning" role="status">{status}</p>}
        <details className="cs-settings">
          <summary>Master Design Settings · front & back covers</summary>
          <p className="cs-settings-note">These controls apply to catalogue pages and cover pages. The approved page layout remains shared across products.</p>
          <label>HOC Light logo URL</label><input value={designDraft.hocLogoUrl} onChange={event=>updateDesign({hocLogoUrl:event.target.value})}/>
          <label>Secondary brand logo URL</label><input value={designDraft.secondaryLogoUrl} onChange={event=>updateDesign({secondaryLogoUrl:event.target.value})}/>
          <label>Secondary logo name</label><input value={designDraft.secondaryLogoLabel} onChange={event=>updateDesign({secondaryLogoLabel:event.target.value})}/>
          <label>Header subtitle</label><input value={designDraft.headerSubtitle} onChange={event=>updateDesign({headerSubtitle:event.target.value})}/>
          <label>Header logo size · {Math.round(designDraft.headerLogoScale*100)}%</label><input type="range" min="0.6" max="1.5" step="0.05" value={designDraft.headerLogoScale} onChange={event=>updateDesign({headerLogoScale:Number(event.target.value)})}/>
          <label>Product page logos</label><select value={designDraft.productLogoSelection} onChange={event=>updateDesign({productLogoSelection:event.target.value as CatalogueDesignSettings['productLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Product logo position</label><select value={designDraft.productLogoPosition} onChange={event=>updateDesign({productLogoPosition:event.target.value as CatalogueDesignSettings['productLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Product logo opacity · {Math.round(designDraft.productLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.productLogoOpacity} onChange={event=>updateDesign({productLogoOpacity:Number(event.target.value)})}/>
          <label>Cutout photo shadow · {Math.round(designDraft.photoShadowOpacity*100)}%</label><input type="range" min="0" max="0.5" step="0.01" value={designDraft.photoShadowOpacity} onChange={event=>updateDesign({photoShadowOpacity:Number(event.target.value)})}/>
          <label>Watermark logo</label><select value={designDraft.watermarkSelection} onChange={event=>updateDesign({watermarkSelection:event.target.value as CatalogueDesignSettings['watermarkSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No watermark</option></select>
          <label>Watermark position</label><select value={designDraft.watermarkPosition} onChange={event=>updateDesign({watermarkPosition:event.target.value as CatalogueDesignSettings['watermarkPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Watermark size · {Math.round(designDraft.watermarkScale*100)}%</label><input type="range" min="0.45" max="1.8" step="0.05" value={designDraft.watermarkScale} onChange={event=>updateDesign({watermarkScale:Number(event.target.value)})}/>
          <label>Watermark rotation · {designDraft.watermarkRotation}°</label><input type="range" min="-45" max="45" step="1" value={designDraft.watermarkRotation} onChange={event=>updateDesign({watermarkRotation:Number(event.target.value)})}/>
          <label>Watermark horizontal offset · {designDraft.watermarkX} mm</label><input type="range" min="-60" max="60" step="1" value={designDraft.watermarkX} onChange={event=>updateDesign({watermarkX:Number(event.target.value)})}/>
          <label>Watermark vertical offset · {designDraft.watermarkY} mm</label><input type="range" min="-60" max="60" step="1" value={designDraft.watermarkY} onChange={event=>updateDesign({watermarkY:Number(event.target.value)})}/>
          <label>Master blue colour</label><input type="color" value={designDraft.themeColor} onChange={event=>updateDesign({themeColor:event.target.value})}/>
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
          <label>Company website / product-page footer link</label><input value={designDraft.companyWebsite} onChange={event=>updateDesign({companyWebsite:event.target.value})}/>
          <label>Social links (one label | HTTPS URL per line)</label><textarea value={designDraft.companySocialLinks.map(link=>link.label+' | '+link.url).join('\n')} onChange={event=>updateDesign({companySocialLinks:event.target.value.split('\n').map(line=>{const [label,...parts]=line.split('|');return {label:label.trim(),url:parts.join('|').trim()};}).filter(link=>link.label&&link.url)})}/>
          <label>Back cover description</label><textarea value={designDraft.backDescription} onChange={event=>updateDesign({backDescription:event.target.value})}/>
          <label>Back cover logos</label><select value={designDraft.backLogoSelection} onChange={event=>updateDesign({backLogoSelection:event.target.value as CatalogueDesignSettings['backLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Back cover logo position</label><select value={designDraft.backLogoPosition} onChange={event=>updateDesign({backLogoPosition:event.target.value as CatalogueDesignSettings['backLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Back cover logo opacity · {Math.round(designDraft.backLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.backLogoOpacity} onChange={event=>updateDesign({backLogoOpacity:Number(event.target.value)})}/>
          <button className="cs-btn cs-btn-primary" style={{marginTop:10}} onClick={saveDesign}><Save size={16}/>Save Master Design</button>
        </details>

        <label>Product title</label><input value={activeDraft.title ?? data?.title ?? ''} onChange={event => update({title:event.target.value})}/>
        <label>Subtitle</label><input value={activeDraft.subtitle ?? data?.subtitle ?? ''} onChange={event => update({subtitle:event.target.value})}/>
        <label>Model / series</label><input value={activeDraft.modelNumber ?? data?.modelNumber ?? ''} onChange={event => update({modelNumber:event.target.value})}/>
        <label>Category ribbon</label><input value={activeDraft.categoryName ?? data?.categoryName ?? ''} onChange={event => update({categoryName:event.target.value})}/>
        <label>Specifications (one label | value per line)</label><textarea value={specsText} onChange={event => update({specifications:event.target.value.split('\n').map(line => { const [name,...rest] = line.split('|'); return {name:name.trim(),value:rest.join('|').trim()}; }).filter(row => row.name && row.value)})}/>
        <label>Features (one feature per line)</label><textarea value={featuresText} onChange={event => update({features:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean)})}/>
        <label>Main image URL override</label><input value={data?.mainImage || ''} onChange={event => update({mainImage:event.target.value, mainImageHasTransparency:false})}/>
        <label>Main product photo · catalogue-only upload</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event => { const file=event.target.files?.[0]; if(file) void uploadCatalogueImage(file,'main'); event.currentTarget.value=''; }}/>
        <p className="cs-settings-note">Upload a transparent PNG/WebP for a backgroundless product cutout. The original Product Settings image stays unchanged.</p>
        <label>Additional image URLs (up to two, one per line)</label><textarea value={(data?.additionalImages || []).join('\n')} onChange={event => update({additionalImages:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean).slice(0,2), additionalImageTransparency:[]})}/>
        {[0,1].map(index => <React.Fragment key={index}><label>Additional photo {index+1} · catalogue-only upload</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event => { const file=event.target.files?.[0]; if(file) void uploadCatalogueImage(file,'additional',index); event.currentTarget.value=''; }}/></React.Fragment>)}
        <label>Applications (one per line)</label><textarea value={(data?.applications || []).join('\n')} onChange={event=>update({applications:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean)})}/>
        <label>CCT options (one supported value per line)</label><textarea value={(data?.cctOptions || []).join('\n')} onChange={event=>update({cctOptions:event.target.value.split('\n').map(value=>value.trim()).filter(Boolean), visibleSections:{...activeDraft.visibleSections,cct:event.target.value.split('\n').some(Boolean)}})}/>
        <label>Variant columns (JSON)</label><textarea value={JSON.stringify(data?.variantColumns || [], null, 2)} onChange={event=>{try{update({variantColumns:JSON.parse(event.target.value)});}catch{setStatus('Variant columns must be valid JSON.');}}}/>
        <label>Variant rows (JSON)</label><textarea value={JSON.stringify(data?.variants || [], null, 2)} onChange={event=>{try{update({variants:JSON.parse(event.target.value)});}catch{setStatus('Variant rows must be valid JSON.');}}}/>
        <label>Product page logo override</label><select value={activeDraft.logoSelection ?? data?.logoSelection ?? 'hoc'} onChange={event=>update({logoSelection:event.target.value as CatalogueOverride['logoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
        <label>Product logo opacity</label><input type="range" min="0" max="1" step="0.05" value={activeDraft.logoOpacity ?? data?.logoOpacity ?? 1} onChange={event=>update({logoOpacity:Number(event.target.value)})}/>
        <label>Product watermark logo</label><select value={activeDraft.watermarkSelection ?? data?.watermarkSelection ?? 'hoc'} onChange={event=>update({watermarkSelection:event.target.value as CatalogueOverride['watermarkSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No watermark</option></select>
        <label>Product watermark opacity</label><input type="range" min="0" max="0.3" step="0.01" value={activeDraft.watermarkOpacity ?? data?.watermarkOpacity ?? 0.1} onChange={event=>update({watermarkOpacity:Number(event.target.value)})}/>
        <label>Section labels</label>
        {(['specifications','features','variants','cct'] as const).map(key => <input key={key} style={{marginBottom:6}} aria-label={key+' section title'} value={activeDraft.sectionLabels?.[key] ?? data?.sectionLabels[key] ?? ''} onChange={event=>update({sectionLabels:{...activeDraft.sectionLabels,[key]:event.target.value}})}/>)}
        <label>Section visibility</label>
        {(['specifications','features','variants','cct'] as const).map(key => <label key={key} className="cs-check"><input type="checkbox" checked={activeDraft.visibleSections?.[key] ?? data?.visibleSections[key] ?? false} onChange={event=>update({visibleSections:{...activeDraft.visibleSections,[key]:event.target.checked}})}/>{key}</label>)}
        {(!data?.mainImage || data.additionalImages.length < 2) && <p className="cs-warning">This product has fewer than three distinct photos. Empty frames are shown; no images are fabricated or duplicated.</p>}
        <p style={{fontSize:11,color:'#718398'}}>Inherited values update from Product Settings until overridden. Catalogue Studio never writes to Product Settings.</p>
      </aside>
      <section className="cs-preview">
        <div className="cs-preview-modes" role="group" aria-label="Catalogue page preview">
          <button type="button" className={previewMode==='product'?'active':''} onClick={()=>setPreviewMode('product')}>Product page</button>
          <button type="button" className={previewMode==='cover'?'active':''} onClick={()=>setPreviewMode('cover')}>Front cover</button>
          <button type="button" className={previewMode==='back'?'active':''} onClick={()=>setPreviewMode('back')}>Back cover</button>
        </div>
        <CataloguePreview pages={previewMode==='cover'?[<CatalogueCover key="preview-cover" productCount={printData.length} design={designDraft}/>]:previewMode==='back'?[<CatalogueBackCover key="preview-back" pageNumber={printData.length+contentsPageCount+2} design={designDraft}/>]:data?[<CataloguePage key={'preview-product-'+data.id} data={data} design={designDraft} pageNumber={1}/>]:cataloguePages} pageSetKey={currentId+'|'+previewMode}/>
      </section>
    </div>
  </div>;
};
