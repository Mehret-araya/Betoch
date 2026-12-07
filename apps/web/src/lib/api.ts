import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 10000 });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('betoch-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export interface Property {
  _id: string;
  title: string;
  description: string;
  rent: number;
  houseType: string;
  bedrooms: number;
  bathrooms?: number;
  neighborhood: { name: string; city: string } | string;
  landmarks?: Array<{ landmark: { _id: string; name: string } | string; distanceKm: number }>;
  images: string[];
  status: 'AVAILABLE' | 'RENTED' | 'PENDING' | 'REJECTED' | 'ARCHIVED';
  moderationNote?: string;
}

export function neighborhoodName(value: Property['neighborhood']): string {
  return typeof value === 'string' ? value : value.name;
}

export function formatHouseType(value: string): string {
  const labels: Record<string, string> = { APARTMENT: 'Apartment', HOUSE: 'House', STUDIO: 'Studio', VILLA: 'Villa', OTHER: 'Other' };
  return labels[value] || value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replace(/_/g, ' ');
}

export function formatStatus(value: string): string {
  const labels: Record<string, string> = {
    AVAILABLE: 'Available now',
    RENTED: 'Rented',
    PENDING: 'Pending',
    APPROVED: 'Approved',
    REJECTED: 'Declined',
    CANCELLED: 'Cancelled',
    ARCHIVED: 'Archived',
    NEW: 'New',
    REVIEWED: 'Reviewed',
    RESOLVED: 'Resolved',
  };
  return labels[value] || value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export function formatPriceLabel(value: string): string {
  const labels: Record<string, string> = {
    'BELOW MARKET': 'Below market',
    'FAIR PRICE': 'Fair price',
    'ABOVE AVERAGE': 'Above average',
    'NOT ENOUGH DATA': 'Not enough data',
  };
  return labels[value] || value;
}

export function statusTone(value: string): 'positive' | 'warm' | 'muted' {
  if (value === 'AVAILABLE' || value === 'APPROVED' || value === 'RESOLVED') return 'positive';
  if (value === 'PENDING' || value === 'NEW' || value === 'REVIEWED') return 'warm';
  return 'muted';
}

export function imageUrl(value: string): string {
  if (!value.startsWith('/api/')) return value;
  return `${String(api.defaults.baseURL || '/api').replace(/\/$/, '')}${value.slice(4)}`;
}
