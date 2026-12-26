# Equipment Rental & Booking Platform

A starter full-stack assessment project with a React Native (Expo) client, Express REST API and SQLite database.
## Live Backend Deployment

Backend URL: https://equipment-rental-backend-lmry.onrender.com

Equipment API: https://equipment-rental-backend-lmry.onrender.com/api/equipment

Deployment Platform: Render

## Requirements
- Node.js 20+
- npm
- Git (for source control)
- VS Code

## Project structure
- `frontend/` - React Native + Expo app (also supports browser preview)
- `backend/` - Express API and SQLite database (`rental.db` is created automatically)

## 1. Start backend
Open a terminal:
```bash
cd backend
npm install
npm start
```
API runs at `http://localhost:4000`. Open that address in a browser to see the API welcome message.

## 2. Start frontend
Open a second terminal:
```bash
cd frontend
npm install
npx expo start --web
```
Expo opens a browser preview. If web dependencies are missing, run `npx expo install react-dom react-native-web @expo/metro-runtime` and retry.

For Android emulator, change `API` in `frontend/App.js` to `http://10.0.2.2:4000`. For a physical phone, use your computer's local network IP address and ensure both devices are on the same Wi-Fi.

## Demo data
- Owner: owner@example.com (owner id 1)
- Customer: customer@example.com (customer id 2)
- Categories: Tools (1), Electronics (2), Construction (3), Garden (4)

This assessment demo intentionally omits password-based authentication. Demo roles/IDs are used to focus on equipment and booking flows.

## API endpoints
- `GET /` - health check
- `GET /api/categories`
- `GET /api/equipment?category=Tools&location=Hyderabad`
- `POST /api/equipment` - add listing
- `POST /api/equipment/:id/unavailable` - add maintenance/unavailable period
- `POST /api/bookings` - create booking
- `GET /api/bookings`
- `GET /api/bookings?customer_id=2`
- `PATCH /api/bookings/:id/status`
- `PATCH /api/bookings/:id/tracking`

### Example booking request
```json
{
  "equipment_id": 1,
  "customer_id": 2,
  "start_date": "2026-12-27",
  "end_date": "2026-12-28"
}
```
The backend calculates the inclusive rental duration and total price. Dates use `YYYY-MM-DD`.

## Booking overlap rule
Two date ranges overlap when `existing.start_date <= requested.end_date` AND `existing.end_date >= requested.start_date`. The API rejects overlapping confirmed/pending bookings and maintenance periods with HTTP 409. The check and insert are performed synchronously in one SQLite process and rechecked inside `BEGIN IMMEDIATE`. A production multi-instance service should use a database transaction/locking strategy (or a PostgreSQL exclusion constraint) and authenticated user identity.

## Database
Tables: `users`, `categories`, `equipment`, `bookings`, `unavailable_periods`.
- One owner can list many equipment items.
- Each equipment item belongs to one category.
- One equipment item can have many bookings and unavailable periods.
- Each booking belongs to one equipment item and one customer.
- ## Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ EQUIPMENT : owns
    USERS ||--o{ BOOKINGS : creates
    CATEGORIES ||--o{ EQUIPMENT : contains
    EQUIPMENT ||--o{ BOOKINGS : receives
    EQUIPMENT ||--o{ UNAVAILABLE_PERIODS : has

    USERS {
        int id PK
        string name
        string email
        string role
    }

    CATEGORIES {
        int id PK
        string name
    }

    EQUIPMENT {
        int id PK
        int owner_id FK
        int category_id FK
        string name
        string location
        float daily_rate
    }

    BOOKINGS {
        int id PK
        int equipment_id FK
        int customer_id FK
        date start_date
        date end_date
        string status
    }

    UNAVAILABLE_PERIODS {
        int id PK
        int equipment_id FK
        date start_date
        date end_date
    }
    
### Step 4: Commit changes

- Commit message: `Add database ER diagram`
- Select **Commit directly to the main branch**.
- Click **Commit changes**.

Send me **Done** when completed. Then we'll organize your application screenshots.

## Important limitations / honest disclosure
- This is an MVP/demo, not a production-ready marketplace.
- No password authentication, payment gateway, image upload, maps, or push notifications.
- Owner UI can add equipment and view bookings; full edit/delete and approve/reject UI can be added.
- Deployment requires creating accounts and setting environment variables on a hosting provider. Do not commit secrets.
- The SQLite file is created at runtime and should be backed up if the app is hosted on ephemeral storage.

## GitHub
From the project root:
```bash
git init
git add .
git commit -m "Build equipment rental booking MVP"
```
Create an empty GitHub repository, then follow GitHub's instructions to add its remote and push.
## Application Screenshots

### 1. Equipment Browsing
![Equipment Browsing](screenshots/1-browse-equipment.png)

### 2. Booking Confirmation
![Booking Confirmation](screenshots/2-booking-confirmation.png)

### 3. Booking Conflict Detection
![Booking Conflict](screenshots/3-booking-conflict.png)

### 4. My Bookings
![My Bookings](screenshots/4-my-bookings.png)
