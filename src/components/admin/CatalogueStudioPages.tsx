import React from 'react';
import type { CatalogueProductData } from '../../utils/catalogueStudio';

function BrandHeader({ label }: { label: string }) {
  return <header className="cs-header">
    <div className="cs-brand"><img className="cs-logo-img" src="/logos/hoc-light.jpg" alt="HOC Light"/><i/><div><b>LED LIGHTING</b><small>PRODUCT CATALOGUE</small></div></div>
    <div className="cs-category">{label}</div>
  </header>;
}

function PageFooter({ pageNumber }: { pageNumber: number }) {
  return <footer className="cs-footer"><span>◎　www.hoclight.com</span><span>Page {String(pageNumber).padStart(2, '0')}</span></footer>;
}

export const CatalogueCover: React.FC<{ productCount: number }> = ({ productCount }) => (
  <article className="cs-page cs-cover">
    <img className="cs-watermark" src="/logos/hoc-light.jpg" alt=""/>
    <div className="cs-top-wave"/>
    <BrandHeader label="PRODUCT RANGE"/>
    <div className="cs-cover-content">
      <p>HOC LIGHT</p>
      <h1>PRODUCT CATALOGUE</h1>
      <div className="cs-cover-rule"/>
      <h2>Premium Lighting Solutions</h2>
      <p>{productCount} product models</p>
    </div>
    <PageFooter pageNumber={1}/>
  </article>
);

export const CatalogueContents: React.FC<{
  products: CatalogueProductData[];
  startIndex: number;
  pageNumber: number;
  productStartPage: number;
}> = ({ products, startIndex, pageNumber, productStartPage }) => (
  <article className="cs-page cs-contents">
    <img className="cs-watermark" src="/logos/hoc-light.jpg" alt=""/>
    <div className="cs-top-wave"/>
    <BrandHeader label="CONTENTS"/>
    <h1 className="cs-title">Table of Contents</h1>
    <div className="cs-toc-list">{products.map((product, index) => (
      <div className="cs-toc-row" key={product.id}>
        <span><b>{product.title}</b><small>{product.modelNumber}　·　{product.categoryName}</small></span>
        <b>{String(productStartPage + startIndex + index).padStart(2, '0')}</b>
      </div>
    ))}</div>
    <PageFooter pageNumber={pageNumber}/>
  </article>
);
