import { Types } from 'mongoose';

export interface CountGroup { _id: { toString(): string } | string | null; count: number }
export interface PropertyVisitGroup { _id: { property: { toString(): string } | string; status: string }; count: number }

export function landlordAggregateMatch(role: string, userId: string | Types.ObjectId): Record<string, unknown> {
  // Aggregate pipelines do not apply Mongoose's normal string-to-ObjectId casting.
  return role === 'ADMIN' ? {} : { landlord: new Types.ObjectId(userId.toString()) };
}

export function buildLandlordStats(propertyGroups: CountGroup[], visitGroups: CountGroup[], perProperty: PropertyVisitGroup[]) {
  const properties = Object.fromEntries(propertyGroups.map(({ _id, count }) => [String(_id).toLowerCase(), count]));
  properties.total = propertyGroups.reduce((total, item) => total + item.count, 0);
  const visits = Object.fromEntries(visitGroups.map(({ _id, count }) => [String(_id).toLowerCase(), count]));
  visits.total = visitGroups.reduce((total, item) => total + item.count, 0);
  const byProperty: Record<string, Record<string, number>> = {};
  for (const item of perProperty) {
    const propertyId = String(item._id.property);
    byProperty[propertyId] ??= {};
    byProperty[propertyId][item._id.status.toLowerCase()] = item.count;
    byProperty[propertyId].total = (byProperty[propertyId].total ?? 0) + item.count;
  }
  return { properties, visits, byProperty };
}
