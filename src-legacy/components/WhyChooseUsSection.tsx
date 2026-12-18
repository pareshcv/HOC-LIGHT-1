import React from 'react';
import { 
  Calendar, 
  Truck, 
  ShieldCheck, 
  Headphones, 
  Briefcase, 
  Receipt,
  ArrowRight,
  CheckCircle2,
  Factory,
  Sparkles,
  Zap,
  Award,
  Star,
  Layers,
  HelpCircle
} from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { WhyChooseFeatureItem } from '../types';

interface FeatureCardProps {
  iconNode: React.ReactNode;
  title: string;
  badge?: string;
  description: string;
  highlight?: string;
}

const getFeatureIcon = (iconName?: string) => {
  switch (iconName?.toLowerCase()) {
    case 'calendar': return <Calendar className="w-6 h-6" />;
    case 'truck': return <Truck className="w-6 h-6" />;
    case 'shield': return <ShieldCheck className="w-6 h-6" />;
    case 'headphones': return <Headphones className="w-6 h-6" />;
    case 'briefcase': return <Briefcase className="w-6 h-6" />;
    case 'receipt': return <Receipt className="w-6 h-6" />;
    case 'factory': return <Factory className="w-6 h-6" />;
    case 'sparkles': return <Sparkles className="w-6 h-6" />;
    case 'zap': return <Zap className="w-6 h-6" />;
    case 'award': return <Award className="w-6 h-6" />;
    case 'star': return <Star className="w-6 h-6" />;
    case 'layers': return <Layers className="w-6 h-6" />;
    default: return <ShieldCheck className="w-6 h-6" />;
  }
};

const FeatureCard: React.FC<FeatureCardProps> = ({ iconNode, title, badge, description, highlight }) => (
  <div data-theme-surface-level="2" className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 hover:border-amber-400 hover:shadow-lg transition-all duration-300 flex flex-col justify-between group">
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="w-12 h-12 rounded-xl bg-blue-50 group-hover:bg-amber-50 text-blue-700 group-hover:text-amber-700 border border-blue-100 group-hover:border-amber-200 flex items-center justify-center transition-colors shadow-2xs">
          {iconNode}
        </div>
        {badge && (
          <span className="px-2.5 py-1 bg-slate-100 text-slate-700 text-[11px] font-bold rounded-lg border border-slate-200">
            {badge}
          </span>
        )}
      </div>

      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 group-hover:text-amber-700 transition-colors">
        {title}
      </h3>

      <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
        {description}
      </p>
    </div>

    {highlight && (
      <div className="pt-4 mt-3 border-t border-slate-100 flex items-center gap-1.5 text-xs font-bold text-blue-900">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>{highlight}</span>
      </div>
    )}
  </div>
);

export const WhyChooseUsSection: React.FC = () => {
  const { settings, openEnquiryModal } = useCatalogue();

  if (settings.showWhyChooseSection === false) {
    return null;
  }

  const defaultFeatures: WhyChooseFeatureItem[] = [
    {
      id: 'feat-1',
      title: 'Trusted Since 2016',
      badge: 'Est. 2016',
      description: 'Over 8+ years of dedicated manufacturing pedigree in Surat. Established as a reliable pillar in architectural LED lighting, commercial housings & SKD engineering.',
      highlight: '8+ Years Market Presence',
      icon: 'calendar',
      visible: true
    },
    {
      id: 'feat-2',
      title: 'Pan India Delivery',
      badge: 'All States & Cities',
      description: 'Reliable dispatch across all states and union territories. We offer flexible transport options, dispatching orders through your preferred transport carrier or logistics partner.',
      highlight: 'Customer Choice Transport',
      icon: 'truck',
      visible: true
    },
    {
      id: 'feat-3',
      title: 'Genuine Products',
      badge: '100% Quality Assured',
      description: 'Engineered using high-grade aluminium die-casting, precision reflectors, and genuine high-lumen optical components with stringent QA testing before dispatch.',
      highlight: 'Aluminium Die-Casting',
      icon: 'shield',
      visible: true
    },
    {
      id: 'feat-4',
      title: 'Dedicated Support',
      badge: 'Direct Engineering Desk',
      description: 'Fast technical consultation, CAD dimension clarification, and quick quotation turnarounds directly from our Surat factory desk via phone or WhatsApp.',
      highlight: 'Instant WhatsApp Assistance',
      icon: 'headphones',
      visible: true
    },
    {
      id: 'feat-5',
      title: 'Business Features',
      badge: 'OEM & Wholesale',
      description: 'Flexible tiered pricing for electrical dealers, contractors, and luminaire assemblers. Complete SKD raw housings or pre-assembled finished luminaires.',
      highlight: 'SKD & Finished Luminaires',
      icon: 'briefcase',
      visible: true
    },
    {
      id: 'feat-6',
      title: 'GST Invoice',
      badge: '100% Tax Compliant',
      description: 'Clear B2B billing with verified 18% GST tax invoices, official e-way bills, and commercial documentation for seamless tax credit and institutional audits.',
      highlight: '18% Input Tax Credit Ready',
      icon: 'receipt',
      visible: true
    }
  ];

  const featuresToDisplay = (settings.whyChooseFeatures && settings.whyChooseFeatures.length > 0 
    ? settings.whyChooseFeatures 
    : defaultFeatures).filter(f => f.visible !== false);

  return (
    <section data-theme-surface-level="1" className="py-12 sm:py-16 border-y border-slate-200/80" id="why-choose-us-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
          {settings.whyChooseBadge !== '' && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-900 border border-blue-200 text-xs font-extrabold uppercase tracking-wider mb-3">
              <span>{settings.whyChooseBadge || 'B2B Reliability & Infrastructure'}</span>
            </div>
          )}

          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {settings.whyChooseTitle || 'Why customers choose'}{' '}
            <span className="text-blue-700 bg-gradient-to-r from-blue-700 to-indigo-700 bg-clip-text text-transparent">
              {settings.whyChooseHighlight || 'LACTO ENTERPRISE?'}
            </span>
          </h2>

          {settings.whyChooseDescription && (
            <p className="text-sm sm:text-base text-slate-600 mt-2.5 leading-relaxed">
              {settings.whyChooseDescription}
            </p>
          )}
        </div>

        {/* Dynamic Cards Responsive Grid */}
        {featuresToDisplay.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {featuresToDisplay.map((feature, idx) => (
              <FeatureCard 
                key={feature.id || idx}
                iconNode={getFeatureIcon(feature.icon)}
                title={feature.title}
                badge={feature.badge}
                description={feature.description}
                highlight={feature.highlight}
              />
            ))}
          </div>
        )}

        {/* Customer Transport Arrangement / Contact Sales Desk Callout Strip */}
        {settings.showTransportCallout !== false && (
          <div data-theme-surface-level="2" className="mt-10 sm:mt-12 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4" id="transport-callout-strip">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shrink-0 mt-1 sm:mt-0" />
              <div>
                <span className="text-xs sm:text-sm font-bold text-slate-800 block">
                  {settings.transportCalloutText || 'Need custom transport arrangement or special SKD lot pricing?'}
                </span>
                {settings.transportCalloutExtraText && (
                  <span className="text-[11px] sm:text-xs text-slate-500 block mt-0.5">
                    {settings.transportCalloutExtraText}
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => openEnquiryModal({
                id: 'transport-inquiry',
                name: 'Custom Transport Arrangement & SKD Lot Pricing',
                modelNumber: 'LOGISTICS-DISPATCH-DESK'
              } as any)}
              data-theme-button="primary"
              className="w-full sm:w-auto px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer shrink-0"
              id="transport-sales-desk-btn"
            >
              <span>{settings.transportCalloutBtnText || 'Contact Sales Desk'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
