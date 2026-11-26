import { CustomerReview } from '../types';

export const initialCustomerReviews: CustomerReview[] = [
  {
    id: 'rev-1',
    name: 'Rajesh Shah',
    role: 'Principal Architect & Partner',
    location: 'Mumbai, Maharashtra',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    rating: 5,
    reviewText: 'We specified HOC Light COB downlights and magnetic track systems for a 12,000 sq.ft commercial showroom in Lower Parel. The 130 lm/W light output and 4KV surge driver protection are top notch. Zero driver failures even during heavy monsoon voltage swings!',
    projectName: 'Commercial Showroom • Lower Parel',
    verifiedCustomer: true,
    displayOrder: 1,
    visible: true,
    createdAt: '2026-01-15T10:00:00.000Z'
  },
  {
    id: 'rev-2',
    name: 'Priya Sharma',
    role: 'Lead Interior Consultant',
    location: 'Ahmedabad, Gujarat',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    rating: 5,
    reviewText: "Lacto Enterprise's SKD housing components and aluminium die-cast bodies have superior heat dissipation. Our workshop assembled 400+ custom surface cylinders with 98% CRI chips seamlessly. Fast dispatch from Surat works!",
    projectName: 'Luxury Residential Villa • SG Highway',
    verifiedCustomer: true,
    displayOrder: 2,
    visible: true,
    createdAt: '2026-02-01T11:30:00.000Z'
  },
  {
    id: 'rev-3',
    name: 'Amit Patel',
    role: 'Managing Director, Patel Electricals',
    location: 'Surat, Gujarat',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    rating: 5,
    reviewText: 'Being a dealer in Surat, we rely heavily on HOC Light\'s instant WhatsApp B2B quotations and ready stock availability. Their architectural fixtures match European aesthetics at genuine Indian factory prices.',
    projectName: 'B2B Trade Dealer Network • Surat',
    verifiedCustomer: true,
    displayOrder: 3,
    visible: true,
    createdAt: '2026-02-18T14:15:00.000Z'
  },
  {
    id: 'rev-4',
    name: 'Suresh Verma',
    role: 'Senior Electrical Contractor',
    location: 'Delhi NCR',
    avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
    rating: 5,
    reviewText: 'The cut-out precision on HOC architectural recessed downlights is spot on. Installation time was reduced by 30% for our hotel banquet hall project in Gurgaon. Excellent driver compatibility with Philips & B.A.G drivers.',
    projectName: 'Hotel Banquet Hall • Gurgaon',
    verifiedCustomer: true,
    displayOrder: 4,
    visible: true,
    createdAt: '2026-03-05T09:45:00.000Z'
  },
  {
    id: 'rev-5',
    name: 'Ananya Desai',
    role: 'Architectural Lighting Designer',
    location: 'Bengaluru, Karnataka',
    avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
    rating: 5,
    reviewText: 'Extremely impressed with the optical reflector efficiency and deep anti-glare design. The 3000K warm white CCT consistency across 500+ installed fixtures was flawless. Highly recommended B2B lighting partner!',
    projectName: 'IT Park Corporate Office • Whitefield',
    verifiedCustomer: true,
    displayOrder: 5,
    visible: true,
    createdAt: '2026-03-22T16:20:00.000Z'
  },
  {
    id: 'rev-6',
    name: 'Vikram Singh',
    role: 'OEM Lighting Assembly Partner',
    location: 'Jaipur, Rajasthan',
    avatarUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80',
    rating: 5,
    reviewText: 'Lacto Enterprise is our primary raw material supplier for SKD housing kits, heat sinks, and optics. Their die-casting powder coating finish is smooth, durable, and highly reliable for bulk manufacturing.',
    projectName: 'OEM Assembly Supply Chain • Jaipur',
    verifiedCustomer: true,
    displayOrder: 6,
    visible: true,
    createdAt: '2026-04-10T12:10:00.000Z'
  }
];
