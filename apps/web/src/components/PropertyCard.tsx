import { Bath, BedDouble, MapPin, MoveUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Property } from '../lib/api';
import { formatHouseType, formatPriceLabel, formatStatus, imageUrl, neighborhoodName } from '../lib/api';

export function PropertyCard({ property, priceLabel, distanceKm }: { property: Property; priceLabel?: string; distanceKm?: number }) {
  const cover = property.images?.[0];
  const neighborhood = neighborhoodName(property.neighborhood);

  return <article className="property-card">
    <Link className="property-card-link" to={`/properties/${property._id}`}>
      <div className="property-image">
        {cover
          ? <img className="property-photo" src={imageUrl(cover)} alt={`Photo of ${property.title}`} loading="lazy" />
          : <div className="image-placeholder" role="img" aria-label="No property photo available"><span className="placeholder-mark" aria-hidden="true">b.</span><span>Photo coming soon</span></div>}
        <span className="available-tag"><i aria-hidden="true" />{formatStatus(property.status)}</span>
        <span className="card-arrow" aria-hidden="true"><MoveUpRight size={18} /></span>
      </div>
      <div className="property-info">
        <div className="property-place"><MapPin size={14} aria-hidden="true" /> <span>{neighborhood}, Addis Ababa</span></div>
        <h3>{property.title}</h3>
        <div className="property-meta">
          <span>{formatHouseType(property.houseType)}</span>
          <span className="meta-divider" aria-hidden="true" />
          <span><BedDouble size={15} aria-hidden="true" /> {property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} bd`}</span>
          {property.bathrooms !== undefined && <span><Bath size={14} aria-hidden="true" /> {property.bathrooms} ba</span>}
          {distanceKm !== undefined && <><span className="meta-divider" aria-hidden="true" /><span>{distanceKm} km away</span></>}
        </div>
        <div className="property-card-footer">
          <div className="property-price"><strong>{property.rent.toLocaleString()} <small>ETB</small></strong><span>/ month</span></div>
          <span className="property-view">View home <MoveUpRight size={15} aria-hidden="true" /></span>
        </div>
        {priceLabel && <div className="price-label">{formatPriceLabel(priceLabel)}</div>}
      </div>
    </Link>
  </article>;
}
