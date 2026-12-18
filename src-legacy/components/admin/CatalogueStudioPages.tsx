import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { getCatalogueCoverPhotoTransform, normalizeCatalogueCoverPhotoFit, normalizeCatalogueWebsite, type CatalogueComponentLayout, type CatalogueDesignSettings, type CatalogueProductData, type CatalogueUserElement } from '../../utils/catalogueStudio';

export function CatalogueUserLayers({pageKey,design}:{pageKey:string;design:CatalogueDesignSettings}) {
  return <>{design.customElements.filter(item=>item.pageKey===pageKey).map(item=><div key={item.id} data-catalogue-edit={`layer_${item.id}`} data-catalogue-text={item.kind==='text'||item.kind==='ribbon'?'true':undefined} className={`cs-user-layer cs-user-layer-${item.kind}`} style={{left:`${item.x}mm`,top:`${item.y}mm`,width:`${item.width}mm`,height:`${item.height}mm`,color:item.color,backgroundColor:item.kind==='ribbon'?item.backgroundColor:'transparent'}}>{item.kind==='image'&&item.src?<img src={item.src} alt="Duplicated catalogue image"/>:item.kind==='table'&&item.cells?<table><tbody>{item.cells.map((row,index)=><tr key={index}>{row.map((cell,column)=><td key={column}>{cell}</td>)}</tr>)}</tbody></table>:item.content}</div>)}</>;
}

export function cataloguePageStyle(design: CatalogueDesignSettings): React.CSSProperties {
  return {
    '--cs-blue': design.themeColor,
    '--cs-ribbon-background': `linear-gradient(100deg,${design.ribbonGradientStart || design.themeColor},${design.ribbonGradientEnd || '#168ed0'})`,
    '--cs-background': `url(${design.canvasBackgroundUrl})`
  } as React.CSSProperties;
}

function colorWithOpacity(hexColor: string, opacity: number): string {
  const match = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hexColor || '');
  if (!match) return `rgba(18,59,98,${Math.min(1, Math.max(0, opacity))})`;
  const alpha = Math.min(1, Math.max(0, opacity));
  return `rgba(${parseInt(match[1], 16)},${parseInt(match[2], 16)},${parseInt(match[3], 16)},${alpha})`;
}

export function CatalogueLayoutStyles({ pageType, design, productId, productLayouts = {} }: { pageType: 'cover'|'introduction'|'product'|'back'|'custom'|'contents'; design: CatalogueDesignSettings; productId?: string; productLayouts?: Record<string, CatalogueComponentLayout> }) {
  const styleRule = (selector: string, layout: CatalogueComponentLayout, useLayoutColor = true) => {
    const shadowRgb = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(layout.textShadowColor || '#173c5c');
    const shadowColor = shadowRgb ? `rgba(${parseInt(shadowRgb[1],16)},${parseInt(shadowRgb[2],16)},${parseInt(shadowRgb[3],16)},${layout.textShadowOpacity ?? 0.6})` : 'rgba(23,60,92,.6)';
    const typography = [
      layout.fontFamily ? `font-family:${layout.fontFamily}!important;` : '',
      typeof layout.bold === 'boolean' ? `font-weight:${layout.bold ? 700 : 400}!important;` : '',
      typeof layout.italic === 'boolean' ? `font-style:${layout.italic ? 'italic' : 'normal'}!important;` : '',
      typeof layout.underline === 'boolean' ? `text-decoration:${layout.underline ? 'underline' : 'none'}!important;` : '',
      layout.textAlign ? `text-align:${layout.textAlign}!important;` : '',
      useLayoutColor && layout.color ? `color:${layout.color}!important;-webkit-text-fill-color:${layout.color}!important;` : '',
      layout.backgroundColor ? `background-color:${layout.backgroundColor}!important;` : '',
      layout.textOutlineColor && layout.textOutlineWidth ? `-webkit-text-stroke:${layout.textOutlineWidth}px ${layout.textOutlineColor}!important;` : '',
      layout.textShadowColor && layout.textShadowBlur ? `text-shadow:${layout.textShadowOffsetX ?? 0}px ${layout.textShadowOffsetY ?? 2}px ${layout.textShadowBlur}px ${shadowColor}!important;` : ''
    ].join('');
    // Keep scaling out of flow so resizing one section never moves adjacent content.
    return `${selector}{transform:translate(${layout.x}mm,${layout.y}mm) rotate(${Number(layout.rotation || 0)}deg) scale(${layout.scale})!important;transform-origin:top left!important;opacity:${Number.isFinite(layout.opacity) ? layout.opacity : 1}!important;${layout.fontSize > 0 ? `font-size:${layout.fontSize}px!important;` : ''}${typography}}`;
  };
  const sharedRules = Object.entries(design.componentLayouts).filter(([key]) => key.startsWith(pageType + ':') || key.startsWith('global:')).map(([key, layout]) => {
    const isGlobal = key.startsWith('global:');
    const scopeLength = isGlobal ? 'global:'.length : pageType.length + 1;
    const target = key.slice(scopeLength).replace(/[^a-zA-Z0-9_.-]/g, '');
    const selector = isGlobal
      ? `.cs-page [data-catalogue-edit="${target}"]`
      : `.cs-page[data-catalogue-page="${pageType}"] [data-catalogue-edit="${target}"]`;
    return styleRule(selector, layout, !(pageType === 'cover' && target === 'title'));
  }).join('\n');
  const safeProductId = String(productId || '').replace(/[^a-zA-Z0-9_.-]/g, '');
  const productRules = pageType === 'product' && safeProductId
    ? Object.entries(productLayouts).map(([component, layout]) => {
      const target = component.replace(/[^a-zA-Z0-9_.-]/g, '');
      if (!target) return '';
      return styleRule(`.cs-page[data-catalogue-page="product"][data-catalogue-product-id="${safeProductId}"] [data-catalogue-edit="${target}"]`, layout);
    }).join('\n')
    : '';
  const rules = `${sharedRules}\n${productRules}`;
  if (!rules || typeof document === 'undefined') return null;
  return createPortal(<style data-catalogue-layout-style={pageType}>{rules}</style>, document.head);
}

export function CatalogueLogoGroup({ selection, opacity, design, editable = true }: {
  selection: 'hoc'|'secondary'|'both'|'none'; opacity: number; design: CatalogueDesignSettings; editable?: boolean;
}) {
  const logos = selection === 'none' ? [] : [
    ...(selection === 'hoc' || selection === 'both' ? [{ component: 'logo-hoc', src: design.hocLogoUrl, alt: 'HOC Light' }] : []),
    ...(selection === 'secondary' || selection === 'both' ? [{ component: 'logo-secondary', src: design.secondaryLogoUrl, alt: design.secondaryLogoLabel || 'Secondary brand' }] : [])
  ].filter(logo => Boolean(logo.src));
  return <div className="cs-logo-group" style={{ opacity, justifyContent: 'center', flexDirection: 'row', flexWrap: 'nowrap' }}>
    {logos.map(logo => <img key={logo.component} data-catalogue-edit={editable ? logo.component : undefined} draggable={false} src={logo.src} alt={logo.alt} />)}
  </div>;
}

export function CatalogueBrandHeader({ label, selection, opacity, position, design }: {
  label: string; selection: 'hoc'|'secondary'|'both'|'none'; opacity: number; position: 'left'|'center'|'right'; design: CatalogueDesignSettings;
}) {
  return <header className="cs-header" style={{"--cs-header-logo-scale":design.headerLogoScale} as React.CSSProperties}>
    <div className="cs-brand" style={{justifyContent: position === "left" ? "flex-start" : position === "right" ? "flex-end" : "center"}}>
      <CatalogueLogoGroup selection={selection} opacity={opacity} design={design}/>
    </div>
    {label && <div className="cs-category" data-catalogue-edit="category" data-catalogue-text="true">{label}</div>}
  </header>;
}

export function CatalogueWatermark({ selection, opacity, position, design }: {
  selection: 'hoc'|'secondary'|'both'|'none'; opacity: number; position: 'left'|'center'|'right'; design: CatalogueDesignSettings;
}) {
  const translate = position === 'left' || position === 'right'
    ? `translateY(${design.watermarkY}mm)`
    : `translate(calc(-50% + ${design.watermarkX}mm), ${design.watermarkY}mm)`;
  const style: React.CSSProperties = {
    opacity,
    ...(position === 'left' ? { left: '15mm', right: 'auto' } :
      position === 'right' ? { left: 'auto', right: '15mm' } :
      { left: '50%', right: 'auto' }),
    transform: `${translate} rotate(${design.watermarkRotation}deg) scale(${design.watermarkScale})`
  };
  return <div className="cs-watermark" style={style}><CatalogueLogoGroup selection={selection} opacity={1} design={design} editable={false}/></div>;
}

function displayWebsite(value: string): string {
  return normalizeCatalogueWebsite(value);
}

function SocialLinks({ links }: { links: CatalogueDesignSettings['companySocialLinks'] }) {
  const visibleLinks = links.filter(link => link.label.trim() && link.url.trim());
  if (!visibleLinks.length) return null;
  return <nav className="cs-social-links" aria-label="Company social links">{visibleLinks.map(link => <a key={link.label + link.url} href={link.url}>{link.label}</a>)}</nav>;
}

function PageFooter({ pageNumber, website, links = [] }: { pageNumber: number | null; website: string; links?: CatalogueDesignSettings['companySocialLinks'] }) {
  return <footer className="cs-footer"><span className="cs-footer-website" data-catalogue-edit="footerWebsite" data-catalogue-text="true">{displayWebsite(website)}</span><SocialLinks links={links}/>{pageNumber !== null && <span data-catalogue-edit="footerPageNumber">Page {String(pageNumber).padStart(2, '0')}</span>}</footer>;
}

type OctagonPoint = readonly [number, number];

const COVER_OCTAGON_OUTER_POINTS: OctagonPoint[] = [
  [29.2893, 0], [70.7107, 0], [100, 29.2893], [100, 70.7107],
  [70.7107, 100], [29.2893, 100], [0, 70.7107], [0, 29.2893],
];
const COVER_OCTAGON_INNER_POINTS: OctagonPoint[] = [
  [32.598, 8], [67.402, 8], [92, 32.598], [92, 67.402],
  [67.402, 92], [32.598, 92], [8, 67.402], [8, 32.598],
];

function coverOctagonPath(progress: number): string {
  const points = COVER_OCTAGON_INNER_POINTS.map(([innerX, innerY], index) => {
    const [outerX, outerY] = COVER_OCTAGON_OUTER_POINTS[index]!;
    const x = innerX + (outerX - innerX) * progress;
    const y = innerY + (outerY - innerY) * progress;
    return `${x.toFixed(3)} ${y.toFixed(3)}`;
  });
  return `M ${points.join(' L ')} Z`;
}

function coverOctagonBandPath(innerProgress: number, outerProgress: number): string {
  return `${coverOctagonPath(outerProgress)} ${coverOctagonPath(innerProgress)}`;
}

export const CatalogueCover: React.FC<{ productCount: number; pageNumber?: number; design: CatalogueDesignSettings; featuredImages?: string[] }> = ({ productCount, pageNumber = 1, design, featuredImages = [] }) => {
  const maskId = `cover-hero-mask-${useId().replace(/:/g, '')}`;
  const titleBackground = design.coverTitleUseGradient
    ? `linear-gradient(180deg,${design.coverTitleGradientStart} 0%,${design.coverTitleGradientMiddle} 52%,${design.coverTitleGradientEnd} 100%)`
    : 'none';
  const titleShadow = design.coverTitleShadowEnabled
    ? `${design.coverTitleShadowOffsetX}px ${design.coverTitleShadowOffsetY}px ${design.coverTitleShadowBlur}px ${colorWithOpacity(design.coverTitleShadowColor, design.coverTitleShadowOpacity)}`
    : 'none';
  const titleStyle = {
    '--cs-cover-title-color': design.coverTitleColor,
    '--cs-cover-title-background-image': titleBackground,
    '--cs-cover-title-fill': design.coverTitleUseGradient ? 'transparent' : design.coverTitleColor,
    '--cs-cover-title-outline': `${design.coverTitleOutlineWidth}px ${design.coverTitleOutlineColor}`,
    '--cs-cover-title-shadow': titleShadow
  } as React.CSSProperties;
  return (
  <article className="cs-page cs-cover" data-catalogue-page="cover" style={cataloguePageStyle(design)}>
    <CatalogueLayoutStyles pageType="cover" design={design}/>
    <div data-catalogue-edit="canvas" className="cs-canvas-layer" aria-label="Master catalogue canvas"/><CatalogueUserLayers pageKey="front-cover" design={design}/>
    <div className="cs-top-wave" style={{opacity:design.backgroundWaveOpacity}}/>
    <CatalogueBrandHeader label="" selection={design.coverLogoSelection} opacity={design.coverLogoOpacity} position={design.coverLogoPosition} design={design}/>
    <div className="cs-cover-content">
      <h1 data-catalogue-edit="title" data-catalogue-text="true" style={titleStyle}>{design.coverTitle || 'PRODUCT CATALOGUE'}</h1>
      {design.coverSubtitle && <h2 data-catalogue-edit="subtitle" data-catalogue-text="true">{design.coverSubtitle}</h2>}
      <div data-catalogue-edit="coverRule" className="cs-cover-rule" aria-label="Product catalogue title accent bar"/>
      <svg data-catalogue-edit="scene" className="cs-cover-hero" role="img" aria-label="HOC Light showroom lighting scene" viewBox="0 0 180 104" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id={`${maskId}-x`} x1="0" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="black"/><stop offset="9.6%" stopColor="white"/><stop offset="90.4%" stopColor="white"/><stop offset="100%" stopColor="black"/></linearGradient>
          <linearGradient id={`${maskId}-y`} x1="0" y1="0" x2="0" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="black"/><stop offset="10.8%" stopColor="white"/><stop offset="85.6%" stopColor="white"/><stop offset="100%" stopColor="black"/></linearGradient>
          <mask id={`${maskId}-mx`} maskUnits="userSpaceOnUse" x="0" y="0" width="180" height="104"><rect width="180" height="104" fill={`url(#${maskId}-x)`}/></mask>
          <mask id={`${maskId}-my`} maskUnits="userSpaceOnUse" x="0" y="0" width="180" height="104"><rect width="180" height="104" fill={`url(#${maskId}-y)`}/></mask>
        </defs>
        <g mask={`url(#${maskId}-mx)`}><image href={design.coverHeroImageUrl || '/catalogue/office-scene.jpg'} x="0" y="0" width="180" height="104" preserveAspectRatio="xMidYMid meet" mask={`url(#${maskId}-my)`}/></g>
      </svg>
      <div className="cs-cover-products">{design.coverProductImages.map((src,index)=>{const image=src||featuredImages[index]||'';const crop=normalizeCatalogueCoverPhotoFit(design.coverProductImageCrops[index]);return <div data-catalogue-edit={`coverProduct-${index}`} className="cs-cover-product-slot" key={index}>
          <svg aria-hidden="true" focusable="false" className="cs-cover-product-background" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon points="32.598,8 67.402,8 92,32.598 92,67.402 67.402,92 32.598,92 8,67.402 8,32.598" fill="#000" fillOpacity="0.2"/>
          </svg>
          {image&&<img data-catalogue-edit={`coverProductImage-${index}`} draggable={false} src={image} alt={`Featured product ${index+1}`} style={{transform:getCatalogueCoverPhotoTransform(crop)}}/>}
          <svg aria-hidden="true" focusable="false" className="cs-cover-product-outline" viewBox="0 0 100 100" preserveAspectRatio="none">
            {Array.from({length:10},(_,fadeStep)=><path
              key={fadeStep}
              d={coverOctagonBandPath(fadeStep/10,(fadeStep+1)/10)}
              fill="#000"
              fillRule="evenodd"
              fillOpacity={1-(fadeStep/10)}
            />)}
          </svg>
        </div>;})}</div>
      <p data-catalogue-edit="introduction" data-catalogue-text="true" className="cs-cover-intro">{design.coverIntroduction || `${productCount} product models`}</p>
      <SocialLinks links={design.companySocialLinks}/>
    </div>
    <PageFooter pageNumber={null} website={design.companyWebsite} links={design.companySocialLinks}/>
  </article>
  );
};

export const CatalogueIntroduction: React.FC<{ pageNumber: number | null; design: CatalogueDesignSettings; hocImages?: string[]; lactoImages?: string[] }> = ({ pageNumber, design, hocImages = [], lactoImages = [] }) => (
  <article className="cs-page cs-introduction" data-catalogue-page="introduction" style={cataloguePageStyle(design)}>
    <CatalogueLayoutStyles pageType="introduction" design={design}/><div data-catalogue-edit="canvas" className="cs-canvas-layer" aria-label="Master catalogue canvas"/><CatalogueUserLayers pageKey="introduction" design={design}/><div className="cs-top-wave"/><CatalogueBrandHeader label="" selection="both" opacity={1} position="left" design={design}/>
    <main className="cs-intro-content"><h1 data-catalogue-edit="title" data-catalogue-text="true">{design.introTitle}</h1><p data-catalogue-edit="summary" data-catalogue-text="true" className="cs-intro-summary">{design.introSummary}</p>
      <section data-catalogue-edit="hocPanel"><h2 data-catalogue-edit="hocTitle">HOC LIGHT</h2><p data-catalogue-edit="hocText" data-catalogue-text="true">{design.hocIntroduction}</p><div className="cs-intro-images">{design.introProductImages.slice(0,4).map((src,i)=>{const image=src||hocImages[i]||'';return <div data-catalogue-edit={`hocPhoto-${i}`} key={i}>{image&&<img src={image} alt={`HOC Light product ${i+1}`}/>}</div>;})}</div></section>
      <section data-catalogue-edit="lactoPanel"><h2 data-catalogue-edit="lactoTitle">LACTO ENTERPRISE</h2><p data-catalogue-edit="lactoText" data-catalogue-text="true">{design.lactoIntroduction}</p><div className="cs-intro-images">{design.introProductImages.slice(4,8).map((src,i)=>{const image=src||lactoImages[i]||'';return <div data-catalogue-edit={`lactoPhoto-${i}`} key={i}>{image&&<img src={image} alt={`Lacto Enterprise product ${i+1}`}/>}</div>;})}</div></section>
      <section data-catalogue-edit="approachPanel" className="cs-approach"><h2 data-catalogue-edit="approachTitle">OUR APPROACH</h2><p data-catalogue-edit="approachText" data-catalogue-text="true">{design.approachText}</p></section>
    </main><PageFooter pageNumber={pageNumber} website={design.companyWebsite}/>
  </article>
);

export const CatalogueContents: React.FC<{
  products: CatalogueProductData[];
  startIndex: number;
  pageNumber: number;
  productStartPage: number;
  design: CatalogueDesignSettings;
}> = ({ products, startIndex, pageNumber, productStartPage, design }) => (
  <article className="cs-page cs-contents" data-catalogue-page="contents" style={cataloguePageStyle(design)}>
    <CatalogueLayoutStyles pageType="contents" design={design}/>
    <div data-catalogue-edit="canvas" className="cs-canvas-layer" aria-label="Master catalogue canvas"/><CatalogueUserLayers pageKey="contents" design={design}/>
    <div className="cs-top-wave"/>
    <CatalogueBrandHeader label="CONTENTS" selection={design.productLogoSelection} opacity={design.productLogoOpacity} position={design.productLogoPosition} design={design}/>
    <h1 className="cs-title">Table of Contents</h1>
    <div className="cs-toc-list">{products.map((product, index) => (
      <div className="cs-toc-row" key={product.id}>
        <span><b>{product.title}</b><small>{product.modelNumber}　·　{product.categoryName}</small></span>
        <b>{String(productStartPage + startIndex + index).padStart(2, '0')}</b>
      </div>
    ))}</div>
    <PageFooter pageNumber={pageNumber} website={design.companyWebsite}/>
  </article>
);

export const CatalogueBackCover: React.FC<{ pageNumber: number | null; design: CatalogueDesignSettings }> = ({ pageNumber, design }) => (
  <article className="cs-page cs-back-cover" data-catalogue-page="back" style={cataloguePageStyle(design)}>
    <CatalogueLayoutStyles pageType="back" design={design}/><div data-catalogue-edit="canvas" className="cs-canvas-layer" aria-label="Master catalogue canvas"/><CatalogueUserLayers pageKey="back-cover" design={design}/><div className="cs-top-wave"/>
    <CatalogueBrandHeader label="" selection={design.backLogoSelection} opacity={design.backLogoOpacity} position={design.backLogoPosition} design={design}/>
    <main className="cs-back-content">
      <h1 data-catalogue-edit="title" data-catalogue-text="true">{design.backThankYou || 'Thank You'}</h1><p data-catalogue-edit="message" data-catalogue-text="true" className="cs-back-thanks">{design.backMessage}</p>
      <div data-catalogue-edit="contactTitle" data-catalogue-text="true" className="cs-contact-ribbon">{design.backTitle || 'GET IN TOUCH'}</div>
      {design.backDescription && <p className="cs-back-description">{design.backDescription}</p>}
      <div data-catalogue-edit="contactPanel" className="cs-contact-card"><div data-catalogue-edit="contactDetails" className="cs-contact-details">
        {design.companyAddress && <section><b>Address</b><span data-catalogue-edit="address" data-catalogue-text="true">{design.companyAddress}</span></section>}
        {design.companyPhone && <section><b>Phone / WhatsApp</b><span data-catalogue-edit="phone" data-catalogue-text="true">{design.companyPhone}</span></section>}
        {design.companyEmail && <section><b>Email</b><span data-catalogue-edit="email" data-catalogue-text="true">{design.companyEmail}</span></section>}
        {design.companyWebsite && <section><b>Website</b><span data-catalogue-edit="website" data-catalogue-text="true">{displayWebsite(design.companyWebsite)}</span></section>}
      </div><div className="cs-contact-qr" data-catalogue-edit="qrPanel"><img data-catalogue-edit="qr" className="cs-qr" src={design.backQrUrl || '/catalogue/hoclight-qr.png'} alt="Company QR code"/><b>Scan to visit</b></div></div>
      <div data-catalogue-edit="social" className="cs-connect"><b>Connect with Us</b>{design.companySocialLinks.length > 0 ? <SocialLinks links={design.companySocialLinks}/> : <div className="cs-social-placeholders" aria-label="Social media link slots"><span>in</span><span>▶</span><span>◎</span><span>f</span></div>}</div>
    </main>
    <PageFooter pageNumber={pageNumber} website={design.companyWebsite}/>
  </article>
);

export const CatalogueCustomPage: React.FC<{ pageKey:string; pageNumber: number | null; design: CatalogueDesignSettings; title: string; body: string; images: string[] }> = ({ pageKey, pageNumber, design, title, body, images }) => (
  <article className="cs-page cs-custom-page" data-catalogue-page="custom" style={cataloguePageStyle(design)}>
    <CatalogueLayoutStyles pageType="custom" design={design}/><div data-catalogue-edit="canvas" className="cs-canvas-layer" aria-label="Master catalogue canvas"/><CatalogueUserLayers pageKey={pageKey} design={design}/><div className="cs-top-wave"/><CatalogueBrandHeader label="" selection="both" opacity={1} position="left" design={design}/>
    <main className="cs-custom-content"><h1 data-catalogue-edit="title" data-catalogue-text="true">{title || 'Catalogue Page'}</h1>{body && <p data-catalogue-edit="body" data-catalogue-text="true">{body}</p>}<div data-catalogue-edit="images" className="cs-custom-images">{images.slice(0,4).map((url,index)=><div key={index}>{url && <img src={url} alt={`Catalogue image ${index+1}`}/>}</div>)}</div></main>
    <PageFooter pageNumber={pageNumber} website={design.companyWebsite}/>
  </article>
);
