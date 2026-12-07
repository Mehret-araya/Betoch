export type VisitStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type VisitAction = 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type VisitActorRole = 'TENANT' | 'LANDLORD' | 'ADMIN';

export function addisCalendarDay(date: Date): string {
  return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function visitTransitionError(current: VisitStatus, action: VisitAction, role: VisitActorRole, actorId: string, tenantId: string, landlordId: string): string | null {
  if (current !== 'PENDING') return 'This request has already been resolved';
  if (action === 'CANCELLED') return role === 'TENANT' && actorId === tenantId ? null : 'Only the requesting tenant can cancel this request';
  return role === 'ADMIN' || role === 'LANDLORD' && actorId === landlordId ? null : 'Only this home’s landlord can respond';
}
