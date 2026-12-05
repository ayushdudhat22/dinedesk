# DineDesk — Restaurant Management System

Dine-in restaurant management: floor plan, POS ordering, live kitchen display, billing with GST, reservations, inventory, staff and sales reports.

**Stack:** Node.js · Express · MongoDB (Mongoose) · vanilla JS front-end (no build step) · Server-Sent Events for live updates.

## Run it

1. Install Node 18+ and MongoDB (local) or create a free MongoDB Atlas cluster.
2. In this folder:
   ```bash
   npm install
   cp .env.example .env      
   ```
3. Open `.env` and set `MONGODB_URI` (local default: `mongodb://127.0.0.1:27017/dinedesk`, or your Atlas string) and a long random `JWT_SECRET`.
4. Load demo data (menu, 12 tables, 7 days of sales, staff):
   ```bash
   npm run seed          
   npm start
   ```
5. Open http://localhost:3000

| Role | Username | Password | Can do |
| --- | --- | --- | --- |
| Admin | admin | admin123 | everything, dashboard, staff, discounts |
| Waiter | waiter | waiter123 | open tables, take orders, bill, reservations, mark served |
| Chef | chef | chef123 | kitchen board, mark sold out, inventory |

Change these passwords from the Staff screen after first login.

## How an order flows
Floor → open table → add dishes on POS → **Send to kitchen** → chef: *Start cooking → Mark ready* → waiter: *Mark served* → pay (cash/UPI/card) → table becomes free and the bill can be printed.
Prices are always read from the database on the server, never trusted from the browser.

## Structure
```
server.js              app entry
src/models/            User, MenuItem, Table, Order, Reservation, Ingredient, Counter
src/routes/            auth, menu, tables, orders, reservations, inventory, staff, reports
src/middleware/        JWT auth + role guard, error handler
src/events.js          live updates (SSE)
scripts/seed.js        demo data
public/                index.html, css/app.css, js/app.js (the whole UI)
```

## API (all under `/api`, JWT `Authorization: Bearer <token>`)
`POST /auth/login` · `GET/POST/PUT/DELETE /menu` · `GET/POST /tables` · `POST /orders` · `POST /orders/:id/items` · `PATCH /orders/:id/items/:lineId/advance` · `POST /orders/:id/pay` · `GET /orders/kitchen/board` · `/reservations` · `/inventory` · `/staff` · `GET /reports/summary`

GST % and restaurant name are set in `.env` (`GST_PERCENT`, `RESTAURANT_NAME`).
