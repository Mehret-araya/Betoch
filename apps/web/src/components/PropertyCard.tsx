import { BedDouble, MapPin, MoveUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Property } from '../lib/api';
import { imageUrl, neighborhoodName } from '../lib/api';

export function PropertyCard({ property, priceLabel, distanceKm }: { property: Property; priceLabel?: string; distanceKm?: number }) {
  const cover = property.images?.[0];
  return <article className="property-card">
    <div className="property-image" style={cover ? { backgroundImage: `url("${imageUrl(cover)}")` } : undefined}>
      {!cover && <span className="image-placeholder">A home in Addis</span>}
      <span className="available-tag">Available</span>
      <Link className="card-arrow" to={`/properties/${property._id}`} aria-label={`View ${property.title}`}><MoveUpRight size={18} /></Link>
    </div>
    <div className="property-info">
      <div className="property-place"><MapPin size={14} /> {neighborhoodName(property.neighborhood)}, Addis Ababa</div>
      <h3>{property.title}</h3>
      <div className="property-meta"><span>{property.houseType}</span><span className="meta-divider" /><span><BedDouble size={15} /> {property.bedrooms} bedrooms</span>{distanceKm !== undefined && <><span className="meta-divider" /><span>{distanceKm} km away</span></>}</div>
      <div className="property-price"><strong>{property.rent.toLocaleString()} <small>ETB</small></strong><span>/ month</span></div>
      {priceLabel && <div className="price-label">{priceLabel}</div>}
    </div>
  </article>;
}
