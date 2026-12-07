# Betoch product definition

## Audience and roles

- **Tenant:** find available homes, compare asking rents, save listings (later phase), request visits, manage profile, and track visit status.
- **Landlord:** create and manage only their own listings, set availability, review tenant visit requests, and see listing activity.
- **Admin:** activate/deactivate accounts, moderate listings, and view platform-level statistics and reports grouped by listing, visit, account, and contact status.

## Core workflows

1. A visitor searches available properties by neighborhood, rent, house type, bedrooms, landmark distance, sort order, and paginated results.
2. A tenant registers, views listing details and estimated market context, and requests a visit with a preferred time/message.
3. The property owner approves or rejects the request. Duplicate pending requests and overlapping approved visits for a property are rejected server-side.
4. A landlord creates, edits, marks rented, or reopens a property. Only its owner or an admin can change it. Marking a property rented rejects its outstanding pending visit requests.
5. Landlords see aggregate listing and visit counts, including visit activity per listing.
6. Visitors send a contact message; administrators review and resolve it from the admin inbox.
7. An administrator moderates listings and user account status.

## Non-functional requirements

- Responsive and accessible at mobile, tablet, and desktop sizes.
- Password hashing, expiring signed JWTs, role checks, ownership checks, request validation, safe error responses, and secret-free source control.
- REST API with centralized error handling and OpenAPI documentation.
- MongoDB indexes for common search fields and geospatial coordinates where useful.
- Clear loading, empty, and failure states; price estimates must never be presented as official valuations.

## Product decisions and assumptions

- Currency is Ethiopian birr (ETB); all rents are monthly asking prices.
- Neighborhood is required for each listing; landmarks are optional reference points.
- Coordinates and distance filtering use decimal latitude/longitude and straight-line Haversine distance.
- The price benchmark compares the same neighborhood and house type. Fewer than three comparable active listings means “Not enough data”; below 0.90 means “Below market”; 0.90–1.10 means “Fair price”; above 1.10 means “Above average”.
- Public registration permits tenant and landlord roles only. Admin accounts are provisioned out of band.
- Property photos are validated and stored in MongoDB GridFS; the API exposes immutable public image URLs.
- Saved properties are deferred until the essential search and visit lifecycle is complete.

## Initial visual direction

Warm ivory canvas, deep forest-green navigation and action color, terracotta accent, editorial serif headings paired with a neutral sans-serif body, and location-first search. The UI should feel locally grounded and calm, not like a generic global marketplace. Avoid fabricated testimonials, neighborhood statistics, and sample listings.
