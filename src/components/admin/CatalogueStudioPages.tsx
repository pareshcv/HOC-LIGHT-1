import React from 'react';
import type { CatalogueDesignSettings, CatalogueProductData } from '../../utils/catalogueStudio';

export function CatalogueLogoGroup({ selection, opacity, design }: {
  selection: 'hoc'|'secondary'|'both'|'none'; opacity: number; design: CatalogueDesignSettings;
}) {
  const logos = selection === 'none' ? [] : [
    ...(selection === 'hoc' || selection === 'both' ? [{ src: design.hocLogoUrl, alt: 'HOC Light' }] : []),
    ...(selection === 'secondary' || selection === 'both' ? [{ src: design.secondaryLogoUrl, alt: design.secondaryLogoLabel || 'Secondary brand' }] : [])
  ].filter(logo => Boolean(logo.src));
  return <div className="cs-logo-group" style={{ opacity, justifyContent: 'center' }}>
    {logos.map(logo => <img key={logo.src} src={logo.src} alt={logo.alt} />)}
  </div>;
}

export function CatalogueBrandHeader({ label, selection, opacity, position, design }: {
  label: string; selection: 'hoc'|'secondary'|'both'|'none'; opacity: number; position: 'left'|'center'|'right'; design: CatalogueDesignSettings;
}) {
  return <header className="cs-header" style={{"--cs-header-logo-scale":design.headerLogoScale} as React.CSSProperties}>
    <div className="cs-brand" style={{justifyContent: position === "left" ? "flex-start" : position === "right" ? "flex-end" : "center"}}>
      <CatalogueLogoGroup selection={selection} opacity={opacity} design={design}/>
      <i/><div><b>LED LIGHTING</b><small>{design.headerSubtitle || 'PRODUCT CATALOGUE'}</small></div>
    </div>
    <div className="cs-category">{label}</div>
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
  return <div className="cs-watermark" style={style}><CatalogueLogoGroup selection={selection} opacity={1} design={design}/></div>;
}

function displayWebsite(value: string): string {
  return value.replace(/^https?:\/\//i, '').replace(/\/$/, '') || 'www.hoclight.in';
}

function SocialLinks({ links }: { links: CatalogueDesignSettings['companySocialLinks'] }) {
  if (!links.length) return null;
  return <nav className="cs-social-links" aria-label="Company social links">{links.map(link => <a key={link.label + link.url} href={link.url}>{link.label}</a>)}</nav>;
}

function PageFooter({ pageNumber, website, links = [] }: { pageNumber: number; website: string; links?: CatalogueDesignSettings['companySocialLinks'] }) {
  return <footer className="cs-footer"><span>◎　{displayWebsite(website)}</span><SocialLinks links={links}/><span>Page {String(pageNumber).padStart(2, '0')}</span></footer>;
}

export const CatalogueCover: React.FC<{ productCount: number; pageNumber?: number; design: CatalogueDesignSettings }> = ({ productCount, pageNumber = 1, design }) => (
  <article className="cs-page cs-cover" style={{"--cs-blue":design.themeColor} as React.CSSProperties}>
    <CatalogueWatermark selection={design.watermarkSelection} opacity={design.watermarkOpacity} position={design.watermarkPosition} design={design}/>
    <div className="cs-top-wave" style={{opacity:design.backgroundWaveOpacity}}/>
    <CatalogueBrandHeader label="PRODUCT RANGE" selection={design.coverLogoSelection} opacity={design.coverLogoOpacity} position={design.coverLogoPosition} design={design}/>
    <div className="cs-cover-content">
      <h1>{design.coverTitle || 'PRODUCT CATALOGUE'}</h1>
      {design.coverSubtitle && <h2>{design.coverSubtitle}</h2>}
      <div className="cs-cover-rule"/>
      {design.coverIntroduction && <p className="cs-cover-intro">{design.coverIntroduction}</p>}
      <p>{productCount} product models</p>
      <SocialLinks links={design.companySocialLinks}/>
    </div>
    <PageFooter pageNumber={pageNumber} website={design.companyWebsite || 'https://hoclight.in'} links={design.companySocialLinks}/>
  </article>
);

export const CatalogueContents: React.FC<{
  products: CatalogueProductData[];
  startIndex: number;
  pageNumber: number;
  productStartPage: number;
  design: CatalogueDesignSettings;
}> = ({ products, startIndex, pageNumber, productStartPage, design }) => (
  <article className="cs-page cs-contents" style={{"--cs-blue":design.themeColor} as React.CSSProperties}>
    <CatalogueWatermark selection={design.watermarkSelection} opacity={design.watermarkOpacity} position={design.watermarkPosition} design={design}/>
    <div className="cs-top-wave"/>
    <CatalogueBrandHeader label="CONTENTS" selection={design.productLogoSelection} opacity={design.productLogoOpacity} position={design.productLogoPosition} design={design}/>
    <h1 className="cs-title">Table of Contents</h1>
    <div className="cs-toc-list">{products.map((product, index) => (
      <div className="cs-toc-row" key={product.id}>
        <span><b>{product.title}</b><small>{product.modelNumber}　·　{product.categoryName}</small></span>
        <b>{String(productStartPage + startIndex + index).padStart(2, '0')}</b>
      </div>
    ))}</div>
    <PageFooter pageNumber={pageNumber} website={design.companyWebsite || 'https://hoclight.in'}/>
  </article>
);

export const CatalogueBackCover: React.FC<{ pageNumber: number; design: CatalogueDesignSettings }> = ({ pageNumber, design }) => (
  <article className="cs-page cs-back-cover" style={{"--cs-blue":design.themeColor} as React.CSSProperties}>
    <CatalogueWatermark selection={design.watermarkSelection} opacity={design.watermarkOpacity} position={design.watermarkPosition} design={design}/>
    <div className="cs-top-wave"/>
    <CatalogueBrandHeader label="CONTACT" selection={design.backLogoSelection} opacity={design.backLogoOpacity} position={design.backLogoPosition} design={design}/>
    <main className="cs-back-content">
      <h1>{design.backTitle || 'CONTACT & COMPANY DETAILS'}</h1>
      {design.companyName && <h2>{design.companyName}</h2>}
      {design.backDescription && <p className="cs-back-description">{design.backDescription}</p>}
      <div className="cs-contact-card">
        {design.companyAddress && <section><b>Address</b><span>{design.companyAddress}</span></section>}
        {design.companyPhone && <section><b>Phone / WhatsApp</b><span>{design.companyPhone}</span></section>}
        {design.companyEmail && <section><b>Email</b><span>{design.companyEmail}</span></section>}
        {design.companyWebsite && <section><b>Website</b><span>{design.companyWebsite}</span></section>}
        {design.companySocialLinks.length > 0 && <section><b>Social</b><SocialLinks links={design.companySocialLinks}/></section>}
      </div>
    </main>
    <PageFooter pageNumber={pageNumber} website={design.companyWebsite || 'https://hoclight.in'}/>
  </article>
);
