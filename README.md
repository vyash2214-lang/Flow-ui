# Flow — Business Management SaaS

A full-stack business management platform designed to help businesses manage customers, products, orders, inventory, suppliers, purchases, expenses, and business performance from one centralized workspace.

Flow combines operational management with analytics and reporting through a responsive, modern dashboard.

---

## Overview

Flow is a full-stack SaaS-style business management application built with Next.js, React, TypeScript, Supabase, and PostgreSQL.

The platform brings essential business operations together in one place. Users can manage customer relationships, track products and stock, process orders, record purchases and returns, monitor expenses, and analyze business performance.

The application also includes authentication, user-specific data access, inventory automation, notifications, and financial reporting.

## Features

### 1. Dashboard
- Centralized business overview.
- Key business performance metrics.
- Revenue and sales visualizations.
- Customer and order summaries.
- Quick access to important modules.

### 2. Customer Management
- Create, view, update, and delete customers.
- Customer profiles and information.
- Customer activity tracking.
- Customer notes and follow-ups.
- Customer insights and analytics.

### 3. Product Management
- Product creation and editing.
- SKU and product information management.
- Stock quantity tracking.
- Product search and organization.

### 4. Order Management
- Create and manage customer orders.
- Order item and quantity management.
- Order status tracking.
- Order history and detailed order views.
- Order status history.

### 5. Inventory Management
- Stock-in and stock-out operations.
- Inventory movement history.
- Stock adjustment functionality.
- Current stock level monitoring.
- Low-stock notifications.

### 6. Supplier Management
- Create and manage suppliers.
- Supplier information and status management.
- Supplier search and filtering.
- Supplier-related purchase tracking.

### 7. Purchase Management
- Record purchases from suppliers.
- Add multiple products to a purchase.
- Track purchase references and dates.
- Automatically update inventory through database functions.
- View purchase history and details.

### 8. Returns Management
- Process product returns.
- Track return records and statuses.
- Manage returned quantities.
- Integrate return processing with inventory.

### 9. Expense Management
- Record and manage business expenses.
- Categorize expenses.
- Filter and search expense records.
- View expense summaries.
- Export expense data.

### 10. Reports and Analytics
- Business performance reports.
- Customer insights.
- Sales forecasting.
- Sales goal tracking.
- Profit and Loss analysis.
- Product profitability analysis.
- Expense breakdowns.

### 11. Follow-up Management
- Create customer follow-ups.
- Track follow-up priorities and statuses.
- Manage due dates.
- View pending and completed follow-ups.

### 12. Notifications
- In-app notifications.
- Unread and read notification filters.
- Mark individual or all notifications as read.
- Delete notifications.
- Real-time notification updates through Supabase subscriptions.

### 13. Account and Settings
- User registration and login.
- Password reset functionality.
- Profile management.
- Profile avatar uploads.
- Email and password updates.
- Account deletion workflow.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js server-side functionality, Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Database Security | Row Level Security (RLS) |
| File Storage | Supabase Storage |
| Real-time | Supabase Realtime |
| Database Functions | PostgreSQL RPC functions |
| Deployment | Vercel |
| Version Control | Git and GitHub |

## Architecture

Flow follows a modern full-stack architecture.

```text
                 USER
                   |
                   v
          Next.js Application
                   |
          React + TypeScript
                   |
             Supabase Client
                   |
        +----------+-----------+
        |          |           |
        v          v           v
   Supabase    PostgreSQL   Supabase
     Auth       Database     Storage
                   |
             RLS Policies
                   |
          PostgreSQL Functions
                   |
        Business Logic and Data
```

### Database and Backend

The application uses PostgreSQL as its primary database.

Important database concepts implemented include:

- User-specific data ownership.
- Row Level Security policies.
- Relational database structures.
- Foreign key relationships.
- PostgreSQL functions and RPC operations.
- Inventory movement tracking.
- Transaction-related database operations.
- Scheduled notification generation.

Examples of database functions used in the application include:

- `adjust_product_inventory`
- `create_purchase_with_inventory`
- `create_order_with_items`
- `delete_order_with_inventory`
- `process_order_return`
- `generate_overdue_followup_notifications`

These functions support important business workflows and database-side operations.

## Security

Security is an important part of Flow's architecture.

Implemented security mechanisms include:

- Supabase authentication.
- PostgreSQL Row Level Security.
- User-specific data access policies.
- Protected workspace routes.
- Authenticated database operations.
- Server-side account deletion handling.
- Service-role operations restricted to server-side functionality.
- Validation of account deletion requests.

Sensitive environment variables and service-role credentials should never be exposed in client-side code or committed to the repository.

## Responsive Design

Flow is designed to work across different screen sizes.

The interface supports:

- Desktop layouts.
- Tablet layouts.
- Mobile-friendly navigation.
- Responsive dashboard cards.
- Horizontally scrollable data tables.
- Mobile-friendly forms and dialogs.
- Responsive page spacing and layouts.

## Project Structure

The main application is located inside `apps/web`.

```text
Flow/
│
├── apps/
│   └── web/
│       ├── app/
│       │   ├── (workspace)/
│       │   │   ├── customers/
│       │   │   ├── dashboard/
│       │   │   ├── expenses/
│       │   │   ├── follow-ups/
│       │   │   ├── forecast/
│       │   │   ├── inventory/
│       │   │   ├── notifications/
│       │   │   ├── orders/
│       │   │   ├── products/
│       │   │   ├── profit-loss/
│       │   │   ├── purchases/
│       │   │   ├── reports/
│       │   │   ├── returns/
│       │   │   ├── sales-goals/
│       │   │   ├── settings/
│       │   │   └── suppliers/
│       │   │
│       │   ├── api/
│       │   ├── components/
│       │   ├── forgot-password/
│       │   ├── reset-password/
│       │   ├── signup/
│       │   └── page.tsx
│       │
│       ├── lib/
│       ├── public/
│       ├── package.json
│       └── ...
│
├── package.json
├── turbo.json
└── README.md
```

*This is a simplified overview of the project structure.*

## Getting Started

Follow these instructions to run Flow locally.

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git
- A Supabase account

### 1. Clone the repository

```bash
git clone https://github.com/vyash2214-lang/Flow-ui.git
```

### 2. Navigate to the project

```bash
cd Flow-ui/apps/web
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env.local` file inside `apps/web`.

Add your Supabase project credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

If your server-side account deletion functionality requires a service-role credential, configure it as a server-only environment variable using the exact name expected by the API route.

Never expose a service-role key through a `NEXT_PUBLIC_` variable.

### 5. Configure Supabase

Create a Supabase project and configure the database schema, tables, relationships, Row Level Security policies, database functions, and storage bucket required by the application.

Configure authentication and the required redirect URLs for your local and production environments.

### 6. Start the development server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### 7. Create a production build

```bash
npm run build
```

---

## Deployment

Flow is designed for deployment using Vercel.

General deployment process:

1. Push the project to GitHub.
2. Import the repository into Vercel.
3. Configure the application root directory as `apps/web`.
4. Add the required environment variables.
5. Configure the Supabase production settings.
6. Deploy the application.

After deployment, verify authentication, database connectivity, storage, and the important business workflows.

## Development Highlights

Some of the key engineering concepts explored while building Flow include:

- Full-stack application development.
- Component-based frontend architecture.
- TypeScript interfaces and type safety.
- Relational database design.
- Authentication and authorization.
- PostgreSQL Row Level Security.
- Database functions and RPC integration.
- CRUD operations.
- Inventory and transaction workflows.
- Real-time data subscriptions.
- Data visualization and analytics.
- Responsive user interface development.
- Git-based version control and deployment workflows.

## Future Improvements

Potential areas for further development:

- Automated unit and integration testing.
- End-to-end testing of business workflows.
- Advanced role-based access control.
- Multi-business workspace support.
- Advanced business analytics.
- PDF invoice generation.
- Data import and export improvements.
- Performance monitoring and optimization.

## Live Application

**Live Demo:** [Add your deployed Vercel URL here]

**GitHub Repository:**  
https://github.com/vyash2214-lang/Flow-ui

---

## Author

**Vyash**

Computer Science and Engineering Student  
Interested in Backend Engineering, Full-Stack Development, and Software Engineering.

GitHub: https://github.com/vyash2214-lang

---

*Flow is an independently developed full-stack business management project built to explore real-world software engineering, database design, and business workflow automation.*
Built as a CRM and business management platform.
