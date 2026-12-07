# Flow

A modern CRM and business management platform built with Next.js, React, TypeScript, and Supabase.

## Features

- Customer management and customer insights
- Product and inventory management
- Order processing and tracking
- Supplier and purchase management
- Sales forecasting and reports
- Expense and profit/loss tracking
- Follow-up management and notifications
- Authentication and profile settings

## Tech Stack

- Next.js
- React
- TypeScript
- Tailwind CSS
- Supabase
- TanStack Table
- Turborepo
- shadcn/ui

## Project Structure

- `apps/web` – Main Next.js application
- `packages/ui` – Shared UI components
- `packages/eslint-config` – Shared ESLint configuration
- `packages/typescript-config` – Shared TypeScript configuration

## Using UI Components

Import shared UI components from the workspace package:

```tsx
import { Button } from "@workspace/ui/components/button";
```

## Getting Started

Install dependencies from the project root:

```bash
npm install
```

Start the development server using the appropriate workspace script:

```bash
npm run dev
```

Configure your Supabase project credentials using environment variables before running the application.

---

Built as a CRM and business management platform.