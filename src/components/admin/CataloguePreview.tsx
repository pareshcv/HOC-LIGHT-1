import React, { useEffect, useRef, useState } from 'react';

const PAGE_WIDTH_PX = 210 * 96 / 25.4;
const PAGE_HEIGHT_PX = 280 * 96 / 25.4;

export interface OffCanvasCatalogueElement {
  component: string;
  overflow: string;
  deltaXmm: number;
  deltaYmm: number;
}

export const CataloguePreview: React.FC<{
  pages: React.ReactNode[];
  pageSetKey: string;
  designMode?: boolean;
  zoomPercent?: number;
  onOffCanvasElementsChange?: (elements: OffCanvasCatalogueElement[]) => void;
}> = ({ pages, pageSetKey, designMode = false, zoomPercent = 100, onOffCanvasElementsChange }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const panDragRef = useRef<{pointerId:number; startX:number; startY:number; originX:number; originY:number} | null>(null);
  const [fitScale, setFitScale] = useState(0.45);
  const [pageIndex, setPageIndex] = useState(0);
  const [panOffset, setPanOffset] = useState({x:0,y:0});
  const [isPanning, setIsPanning] = useState(false);
  const scale = fitScale * zoomPercent / 100;

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      const widthScale = (width - 20) / PAGE_WIDTH_PX;
      const heightScale = (height - 20) / PAGE_HEIGHT_PX;
      // Fit the complete page in the available preview frame in every mode.
      // The explicit page zoom controls can then enlarge it beyond this fit.
      setFitScale(Math.max(0.05, Math.min(widthScale, heightScale, 1)));
    };
    const observer = new ResizeObserver(measure);
    const mobileQuery = window.matchMedia('(max-width: 900px)');
    mobileQuery.addEventListener('change', measure);
    observer.observe(element);
    measure();
    return () => { observer.disconnect(); mobileQuery.removeEventListener('change', measure); };
  }, [designMode]);

  useEffect(() => { setPageIndex(0); setPanOffset({x:0,y:0}); }, [pageSetKey]);
  useEffect(() => { if (pageIndex >= pages.length) setPageIndex(Math.max(0, pages.length - 1)); }, [pageIndex, pages.length]);

  const beginPreviewPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    const editable = target.closest<HTMLElement>('[data-catalogue-edit]');
    // Let every editable layer, including the full-page canvas, reach the
    // studio selection handler. Panning starts only on the surrounding stage.
    if (editable) return;
    event.stopPropagation();
    panDragRef.current = {pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,originX:panOffset.x,originY:panOffset.y};
    setIsPanning(true);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Pointer capture may be unavailable in older browsers. */ }
  };
  const movePreviewPan = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || drag.pointerId !== event.pointerId) return;
    const bounds = stage.getBoundingClientRect();
    const frameWidth = PAGE_WIDTH_PX * scale;
    const frameHeight = PAGE_HEIGHT_PX * scale;
    const centeredLeft = (bounds.width - frameWidth) / 2;
    const centeredTop = (bounds.height - frameHeight) / 2;
    const minX = 10 - centeredLeft - frameWidth;
    const maxX = bounds.width - 10 - centeredLeft;
    const minY = 10 - centeredTop - frameHeight;
    const maxY = bounds.height - 10 - centeredTop;
    setPanOffset({
      x:Math.max(minX,Math.min(maxX,drag.originX + event.clientX - drag.startX)),
      y:Math.max(minY,Math.min(maxY,drag.originY + event.clientY - drag.startY))
    });
  };
  const endPreviewPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (panDragRef.current?.pointerId !== event.pointerId) return;
    panDragRef.current = null;
    setIsPanning(false);
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* Pointer capture may already have ended. */ }
  };

  const currentPage = pages[pageIndex] || null;
  useEffect(() => {
    const measure = () => {
      if (!designMode) {
        onOffCanvasElementsChange?.([]);
        return;
      }
      const page = stageRef.current?.querySelector<HTMLElement>('[data-catalogue-page]');
      if (!page) {
        onOffCanvasElementsChange?.([]);
        return;
      }
      const pageBounds = page.getBoundingClientRect();
      if (!pageBounds.width || !pageBounds.height) return;
      const pxPerMm = pageBounds.width / 210;
      const elements: OffCanvasCatalogueElement[] = [];
      page.querySelectorAll<HTMLElement>('[data-catalogue-edit]').forEach(element => {
        const component = element.dataset.catalogueEdit || '';
        const bounds = element.getBoundingClientRect();
        const sides: string[] = [];
        if (bounds.left < pageBounds.left - 1) sides.push('left');
        if (bounds.right > pageBounds.right + 1) sides.push('right');
        if (bounds.top < pageBounds.top - 1) sides.push('above');
        if (bounds.bottom > pageBounds.bottom + 1) sides.push('below');
        if (!sides.length) return;
        const dx = bounds.left < pageBounds.left + 6 ? pageBounds.left + 6 - bounds.left
          : bounds.right > pageBounds.right - 6 ? pageBounds.right - 6 - bounds.right : 0;
        const dy = bounds.top < pageBounds.top + 6 ? pageBounds.top + 6 - bounds.top
          : bounds.bottom > pageBounds.bottom - 6 ? pageBounds.bottom - 6 - bounds.bottom : 0;
        elements.push({
          component,
          overflow: sides.join(', '),
          deltaXmm: Number((dx / pxPerMm).toFixed(1)),
          deltaYmm: Number((dy / pxPerMm).toFixed(1))
        });
      });
      onOffCanvasElementsChange?.(elements);
    };
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    const page = stage.querySelector<HTMLElement>('[data-catalogue-page]');
    if (page) observer.observe(page);
    measure();
    return () => observer.disconnect();
  }, [currentPage, designMode, onOffCanvasElementsChange, scale]);

  return <div className={'cs-preview-view'+(designMode?' cs-design-mode':'')}>
    {pages.length > 1 && <div className="cs-preview-pager">
      <button type="button" className="cs-btn" disabled={pageIndex <= 0} onClick={() => setPageIndex(value => Math.max(0, value - 1))}>Previous</button>
      <span>Page {pageIndex + 1} of {pages.length}</span>
      <button type="button" className="cs-btn" disabled={pageIndex >= pages.length - 1} onClick={() => setPageIndex(value => Math.min(pages.length - 1, value + 1))}>Next</button>
    </div>}
    <div className={'cs-preview-stage'+(designMode?' cs-preview-stage-design':'')+(isPanning?' cs-preview-panning':'')} ref={stageRef} onPointerDown={beginPreviewPan} onPointerMove={movePreviewPan} onPointerUp={endPreviewPan} onPointerCancel={endPreviewPan}>
      <div className="cs-preview-frame" style={{ width: PAGE_WIDTH_PX * scale, height: PAGE_HEIGHT_PX * scale, transform:`translate(${panOffset.x}px, ${panOffset.y}px)` }}>
        <div className="cs-preview-scaled-page" style={{ transform: 'scale(' + scale + ')' }}>{currentPage}</div>
      </div>
    </div>
  </div>;
};
