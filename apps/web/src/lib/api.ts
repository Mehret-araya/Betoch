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

export function imageUrl(value: string): string {
  if (!value.startsWith('/api/')) return value;
  return `${String(api.defaults.baseURL || '/api').replace(/\/$/, '')}${value.slice(4)}`;
}
