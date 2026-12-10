import React, { useEffect, useRef, useState } from 'react';

const PAGE_WIDTH_PX = 210 * 96 / 25.4;
const PAGE_HEIGHT_PX = 280 * 96 / 25.4;

export const CataloguePreview: React.FC<{ pages: React.ReactNode[]; pageSetKey: string; designMode?: boolean }> = ({ pages, pageSetKey, designMode = false }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.45);
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      const nextScale = Math.min((width - 20) / PAGE_WIDTH_PX, (height - 20) / PAGE_HEIGHT_PX, 1);
      setScale(Math.max(0.2, nextScale));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => { setPageIndex(0); }, [pageSetKey]);
  useEffect(() => { if (pageIndex >= pages.length) setPageIndex(Math.max(0, pages.length - 1)); }, [pageIndex, pages.length]);

  const currentPage = pages[pageIndex] || null;
  return <div className={'cs-preview-view'+(designMode?' cs-design-mode':'')}>
    <div className="cs-preview-bar">{designMode?'Design mode · click a component to edit; drag to move':'Live 3:4 preview'} · {pages.length} page{pages.length === 1 ? '' : 's'} · Commercial fields are excluded</div>
    <div className="cs-preview-pager">
      <button type="button" className="cs-btn" disabled={pageIndex <= 0} onClick={() => setPageIndex(value => Math.max(0, value - 1))}>Previous</button>
      <span>Page {pages.length ? pageIndex + 1 : 0} of {pages.length}</span>
      <button type="button" className="cs-btn" disabled={pageIndex >= pages.length - 1} onClick={() => setPageIndex(value => Math.min(pages.length - 1, value + 1))}>Next</button>
    </div>
    <div className="cs-preview-stage" ref={stageRef}>
      <div className="cs-preview-frame" style={{ width: PAGE_WIDTH_PX * scale, height: PAGE_HEIGHT_PX * scale }}>
        <div className="cs-preview-scaled-page" style={{ transform: 'scale(' + scale + ')' }}>{currentPage}</div>
      </div>
    </div>
  </div>;
};
