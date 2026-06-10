# Loqta

Loqta is a production-minded MVP for a nearby deals marketplace. Customers discover merchants and offers, merchants manage products, inventory, branches, and orders, and platform staff manage the system from a Vue dashboard.

## Architecture

This repository is an npm workspace monorepo:

- `backend`: Express, TypeScript, MongoDB, Mongoose REST API.
- `dashboard`: Vue 3, Pinia, Vue Router, Axios dashboard for admins and merchants.
- `mobile`: Expo React Native customer app.

## Backend Features

- JWT access tokens and rotating hashed refresh tokens.
- Roles: `system_admin`, `admin`, `merchant`, `customer`.
- Last active `system_admin` cannot be deleted or deactivated.
- Merchant approval with `requiresBranches` and `fulfillmentMethods`.
- Dynamic merchant categories and product types.
- Merchant-level products with unified merchant/branch inventory.
- Multiple carts and one-cart checkout for MVP.
- MongoDB transaction stock reservation during checkout.
- Pickup order code and QR payload.
- Customer addresses, favorites, private ratings, reports.
- Device tokens, notification records, FCM-ready abstraction points.
- Audit logs restricted to `system_admin`.
- Event analytics for dashboards.
- Local file uploads with storage metadata.

## Setup

```bash
npm install
cp backend/.env.example backend/.env
npm run seed
```

Before running `npm run seed`, make sure MongoDB is running locally and reachable at the `MONGO_URI` in `backend/.env`:

```bash
mongodb://127.0.0.1:27017/loqta
```

Run services:

```bash
npm run dev:backend
npm run dev:dashboard
npm run dev:mobile
```

Default local URLs:

- API: `http://localhost:4000`
- Dashboard: `http://localhost:5173`
- Mobile: Expo development server output from `npm run dev:mobile`

## Default Seed Credentials

These are configurable in `backend/.env`.

- System admin: `owner@loqta.local` / `ChangeMe123!`
- Admin: `admin@loqta.local` / `ChangeMe123!`
- Customer: `customer@loqta.local` / `ChangeMe123!`
- Merchant sample: `fashion.merchant@loqta.local` / `ChangeMe123!`
- Merchant sample: `cafe.merchant@loqta.local` / `ChangeMe123!`

## Environment

Backend variables are documented in [backend/.env.example](backend/.env.example). Set strong secrets before deploying:

- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `MONGO_URI`
- `CORS_ORIGIN`
- `PUBLIC_BASE_URL`
- `FCM_SERVER_KEY` when push delivery is enabled

For mobile, set `EXPO_PUBLIC_API_URL` when testing on a physical device so it points to a reachable API host.

## API Overview

All endpoints are under `/api/v1`.

- Auth: `/auth/register/customer`, `/auth/register/merchant`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/me`
- Users: `/users`
- Merchants: `/merchants/me`, `/merchants`, `/merchants/:id/approve`, `/merchants/:id/reject`, `/merchants/:id/suspend`, `/merchants/public`
- Merchant categories: `/merchant-categories`
- Product types: `/product-types`
- Merchant product categories: `/categories`
- Products/offers: `/products`, `/products/browse`, `/products/admin`
- Branches: `/branches`, `/branches/merchant/:merchantId`
- Inventory: `/inventory`, `/inventory/available`
- Carts: `/carts`, `/carts/items`, `/carts/:cartId/checkout`
- Orders: `/orders/mine`, `/orders/merchant`, `/orders/admin`, `/orders/:id/status`, `/orders/verify-pickup`
- Addresses: `/addresses`
- Favorites: `/favorites`
- Ratings: `/ratings`
- Reports: `/reports`
- Notifications: `/notifications`
- Audit logs: `/audit-logs`
- Analytics: `/analytics/admin`, `/analytics/merchant`
- Uploads: `/uploads`

## VPS Deployment Notes

1. Provision a VPS with Node.js 22, npm, MongoDB, and a reverse proxy such as Nginx.
2. Copy the repository and create `backend/.env` with production values.
3. Start MongoDB as a managed service or system service, then run the backend with PM2:

```bash
npm install
npm run build
pm2 start backend/dist/server.js --name loqta-api
```

4. Serve `dashboard/dist` behind Nginx.
5. Point mobile builds at the public API URL.
6. Mount `backend/uploads` to persistent storage or replace the upload service with S3-compatible storage.

## Security Notes

- Change all seed passwords and JWT secrets before production.
- Restrict `CORS_ORIGIN` to dashboard and mobile web origins.
- Put the API behind HTTPS.
- Move private verification documents to private object storage before accepting real merchant documents.
- Add an email/SMS provider before enabling forgot password or phone OTP.
- Add FCM credentials before sending real push notifications.

## Future Improvements

- Online payment provider and refunds.
- Public reviews.
- Coupons and campaigns.
- Delivery assignment and live tracking.
- Checkout across all carts.
- Merchant staff UI for fine-grained permissions.
