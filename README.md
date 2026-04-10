# GraphQL + Zod + Prisma 7 — Cars API

A GraphQL API built with **Apollo Server**, **Prisma 7**, and **Zod** for runtime input validation. Uses PostgreSQL as the database via the `@prisma/adapter-pg` driver adapter.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Setup & Installation](#setup--installation)
- [Building Each Source File](#building-each-source-file)
  - [1. prisma/schema.prisma](#1-prismaschemaprisma)
  - [2. prisma.config.ts](#2-prismaconfigts)
  - [3. src/lib/prisma.ts](#3-srclibprismats)
  - [4. src/schemas/carSchema.ts](#4-srcschemacarschema)
  - [5. src/lib/zodErrorHandler.ts](#5-srclibzodErrorHandler)
  - [6. src/services/carService.ts](#6-srcservicescarService)
  - [7. src/data/schema.ts](#7-srcdataschema)
  - [8. src/resolvers/carResolvers.ts](#8-srcresolverscarResolvers)
  - [9. src/server.ts](#9-srcserverts)
- [Available Scripts](#available-scripts)
- [GraphQL Operations](#graphql-operations)
- [Why Zod over Plain ORM Validation](#why-zod-over-plain-orm-validation)

---

## Tech Stack

| Package | Version | Purpose |
|---|---|---|
| `@apollo/server` | ^5 | GraphQL server |
| `prisma` | ^7 | Database ORM & migrations CLI |
| `@prisma/client` | ^7 | Type-safe database client |
| `@prisma/adapter-pg` | ^7 | PostgreSQL driver adapter (required in Prisma 7) |
| `zod` | ^4 | Runtime schema validation & TypeScript type inference |
| `dotenv` | ^17 | Environment variable loading |
| `ts-node` + `nodemon` | — | Dev server with hot reload |

---

## Project Structure

```
graphql-zod-cars/
├── prisma/
│   └── schema.prisma          # Prisma data model
├── src/
│   ├── data/
│   │   └── schema.ts          # GraphQL type definitions (SDL)
│   ├── lib/
│   │   ├── prisma.ts          # Singleton PrismaClient with adapter
│   │   └── zodErrorHandler.ts # Converts ZodErrors to GraphQLErrors
│   ├── resolvers/
│   │   └── carResolvers.ts    # GraphQL resolver functions
│   ├── schemas/
│   │   └── carSchema.ts       # Zod schemas + inferred TypeScript types
│   ├── services/
│   │   └── carService.ts      # Business logic / DB calls
│   └── server.ts              # Apollo Server entry point
├── prisma.config.ts            # Prisma 7 datasource configuration
├── .env                        # Environment variables (not committed)
└── package.json
```

---

## Setup & Installation

### Prerequisites

- Node.js 18+
- A running PostgreSQL instance

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd graphql-zod-cars
npm install
```

### 2. Create the `.env` file

```bash
cp .env.example .env   # or create it manually
```

Set your database connection string:

```
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/cars_db"
```

### 3. Push the schema to the database

```bash
npm run db:push
```

This creates the `Car` table in your PostgreSQL database based on `prisma/schema.prisma`.

### 4. Generate the Prisma Client

```bash
npm run db:generate
```

### 5. (Optional) Seed the database

```bash
npm run db:init
```

### 6. Start the dev server

```bash
npm run dev
```

The GraphQL playground is available at `http://localhost:4010`.

---

## Building Each Source File

Follow these steps in order if you are creating the project from scratch.

---

### 1. `prisma/schema.prisma`

Define the Prisma data model. In Prisma 7, the `url` field is **not** in this file — it lives in `prisma.config.ts`.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  // No url here — see prisma.config.ts
}

model Car {
  id    Int    @id @default(autoincrement())
  make  String
  model String
  year  Int
}
```

The `Car` model maps to a `Car` table. `id` is an auto-incrementing primary key.

---

### 2. `prisma.config.ts`

**New in Prisma 7.** The database URL is no longer read from `schema.prisma`. It must be declared here so the Prisma CLI (migrations, `db push`, `db pull`) knows how to connect.

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
```

This file is consumed by the **CLI only**. The running application uses the adapter (see next step).

---

### 3. `src/lib/prisma.ts`

The singleton `PrismaClient` instance used throughout the app. Prisma 7 requires a **driver adapter** instead of the old query engine binary.

```ts
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

const prisma = new PrismaClient({
  adapter,
  log: ["warn", "error"],
});

export default prisma;
```

`PrismaPg` wraps the native `pg` driver and is passed directly to `PrismaClient`. This replaces the old Rust-based query engine.

---

### 4. `src/schemas/carSchema.ts`

This is the **single source of truth** for what a Car looks like in the application layer. Zod schemas are defined once, and TypeScript types are **inferred from them** — you never write interfaces manually.

```ts
import { z } from "zod";

// Full car shape including id
export const carSchema = z.object({
  id: z.number().int().positive(),
  make: z.string().min(1, "Make is required").max(100),
  model: z.string().min(1, "Model is required").max(100),
  year: z.number().min(1886).max(new Date().getFullYear() + 1),
});

// Input for creating a car — id is omitted (auto-generated by DB)
export const createCarInputSchema = carSchema.omit({ id: true });

// Input for updating a car — all fields optional for partial updates
export const updateCarInputSchema = carSchema.omit({ id: true }).partial();

// Inferred TypeScript types — no duplicate interface declarations needed
export type Car = z.infer<typeof carSchema>;
export type CreateCarInput = z.infer<typeof createCarInputSchema>;
export type UpdateCarInput = z.infer<typeof updateCarInputSchema>;
```

Key Zod utilities used here:

| Method | What it does |
|---|---|
| `.omit({ id: true })` | Creates a new schema without the `id` field |
| `.partial()` | Makes all fields optional (for PATCH-style updates) |
| `z.infer<typeof schema>` | Extracts the TypeScript type from the schema |

---

### 5. `src/lib/zodErrorHandler.ts`

Converts a `ZodError` (thrown when `.parse()` fails) into a `GraphQLError` that Apollo Server can return to the client in a structured format.

```ts
import { ZodError } from "zod";
import { GraphQLError } from "graphql";

export function handleZodError(error: ZodError): GraphQLError {
  const errorMessage = error.issues
    .map((err) => `${err.path.join(".")}: ${err.message}`)
    .join("; ");
  return new GraphQLError(`Validation Error: ${errorMessage}`);
}
```

`error.issues` is an array of individual field failures. Each issue has a `path` (which field failed) and a `message` (why it failed). These are joined into a single readable string.

---

### 6. `src/services/carService.ts`

Contains all database operations. Zod validation runs here before any data is written to the database.

```ts
import prisma from "../lib/prisma";
import { Car } from "@prisma/client";
import { createCarInputSchema, updateCarInputSchema, CreateCarInput, UpdateCarInput } from "../schemas/carSchema";
import { handleZodError } from "../lib/zodErrorHandler";
import { ZodError } from "zod";

export const getAllCars = (): Promise<Car[]> => {
  return prisma.car.findMany({ orderBy: { id: "asc" } });
};

export const getCarById = (carid: string): Promise<Car | null> => {
  return prisma.car.findUnique({ where: { id: parseInt(carid, 10) } });
};

export const createCar = (input: CreateCarInput): Promise<Car> => {
  try {
    const validatedInput = createCarInputSchema.parse(input);
    return prisma.car.create({ data: validatedInput });
  } catch (error) {
    if (error instanceof ZodError) throw handleZodError(error);
    throw error;
  }
};

export const updateCar = (carid: string, input: UpdateCarInput): Promise<Car> => {
  try {
    const validatedInput = updateCarInputSchema.parse(input);
    return prisma.car.update({ where: { id: parseInt(carid, 10) }, data: validatedInput });
  } catch (error) {
    if (error instanceof ZodError) throw handleZodError(error);
    throw error;
  }
};

export const deleteCar = (carid: string): Promise<boolean> => {
  return prisma.car.delete({ where: { id: parseInt(carid, 10) } })
    .then(() => true)
    .catch(() => false);
};
```

---

### 7. `src/data/schema.ts`

The GraphQL SDL (Schema Definition Language) — defines types, queries, and mutations exposed over the API.

```ts
import { gql } from "graphql-tag";

export const schema = gql`
  type Car {
    id: ID!
    make: String!
    model: String!
    year: Int!
  }

  input CreateCarInput {
    make: String!
    model: String!
    year: Int!
  }

  input UpdateCarInput {
    make: String
    model: String
    year: Int
  }

  type Query {
    cars: [Car!]!
    car(id: ID!): Car
  }

  type Mutation {
    createCar(input: CreateCarInput!): Car!
    updateCar(id: ID!, input: UpdateCarInput!): Car!
    deleteCar(id: ID!): Boolean!
  }
`;
```

Note that `UpdateCarInput` fields are nullable — this mirrors the `.partial()` Zod schema and allows clients to send only the fields they want to change.

---

### 8. `src/resolvers/carResolvers.ts`

Maps each GraphQL operation to its service function. Resolvers are kept thin — no business logic here.

```ts
import { getAllCars, getCarById, createCar, updateCar, deleteCar } from "../services/carService";
import { CreateCarInput, UpdateCarInput } from "../schemas/carSchema";

const carResolvers = {
  Query: {
    cars: () => getAllCars(),
    car: (_: any, args: { id: string }) => getCarById(args.id),
  },
  Mutation: {
    createCar: (_: any, args: { input: CreateCarInput }) => createCar(args.input),
    updateCar: (_: any, args: { id: string; input: UpdateCarInput }) => updateCar(args.id, args.input),
    deleteCar: (_: any, args: { id: string }) => deleteCar(args.id),
  },
};

export default carResolvers;
```

The first argument `_` is the GraphQL `root` / `parent` object, unused at the top level.

---

### 9. `src/server.ts`

The application entry point. `"dotenv/config"` must be the **first import** so that `DATABASE_URL` is available before any other module (especially `prisma.ts`) is loaded.

```ts
import "dotenv/config";   // must be first
import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { schema } from "./data/schema";
import carResolvers from "./resolvers/carResolvers";

async function startServer() {
  const server = new ApolloServer({
    typeDefs: schema,
    resolvers: [carResolvers],
  });

  const { url } = await startStandaloneServer(server, {
    listen: { port: 4010 },
  });

  console.log(`Server ready at ${url}`);
}

startServer().catch((error) => {
  console.error("Error starting server:", error);
  process.exit(1);
});
```

---

## Available Scripts

| Script | Command | Description |
|---|---|---|
| `npm run dev` | `nodemon --watch src/**/*.ts --exec ts-node src/server.ts` | Start dev server with hot reload |
| `npm run build` | `tsc` | Compile TypeScript to `dist/` |
| `npm run start` | `node dist/server.js` | Run compiled production build |
| `npm run db:generate` | `prisma generate` | Regenerate Prisma Client after schema changes |
| `npm run db:push` | `prisma db push` | Push schema changes to the database (no migration files) |
| `npm run db:studio` | `prisma studio` | Open Prisma Studio GUI to browse data |
| `npm run db:init` | `ts-node scripts/initDb.ts` | Seed the database with initial data |

---

## GraphQL Operations

### Query — Get all cars

```graphql
query {
  cars {
    id
    make
    model
    year
  }
}
```

### Query — Get car by ID

```graphql
query {
  car(id: "1") {
    id
    make
    model
    year
  }
}
```

### Mutation — Create a car

```graphql
mutation {
  createCar(input: { make: "Toyota", model: "Supra", year: 1994 }) {
    id
    make
    model
    year
  }
}
```

### Mutation — Update a car

```graphql
mutation {
  updateCar(id: "1", input: { year: 1995 }) {
    id
    make
    model
    year
  }
}
```

### Mutation — Delete a car

```graphql
mutation {
  deleteCar(id: "1")
}
```

---

## Why Zod over Plain ORM Validation

### The problem with relying on Prisma alone

Prisma enforces types at the **database level** — strings, ints, required fields. But it cannot enforce:

- Minimum/maximum string length (`make` must not be empty)
- Value ranges (`year` must be between 1886 and next year)
- Business rules (`model` max 100 characters)
- Custom error messages

Without Zod, invalid data either silently passes through to the database or throws a raw Prisma/DB error that is hard to interpret on the client side.

### What Zod adds

| Concern | Prisma alone | With Zod |
|---|---|---|
| Required fields | Yes (schema-level) | Yes (schema-level + runtime message) |
| String length limits | No | Yes — `.min()`, `.max()` |
| Number ranges | No | Yes — `.min()`, `.max()` |
| Custom error messages | No | Yes — per field |
| TypeScript types | Generated from schema | **Inferred from the same schema** — single source of truth |
| Partial updates | Manual null checks | `.partial()` — one line |
| Derived input shapes | Not supported | `.omit()`, `.pick()`, `.extend()` |

### Single source of truth

Without Zod you typically maintain three separate things:

```
Prisma model  →  TypeScript interface  →  Validation logic
```

These can easily drift out of sync. With Zod you maintain one:

```
Zod schema  →  TypeScript type (inferred)  →  Runtime validation (same schema)
```

`createCarInputSchema` is defined once by calling `.omit({ id: true })` on `carSchema`. The TypeScript type `CreateCarInput` is derived from it with `z.infer<>`. If you add a field to `carSchema`, the input schema, type, and validation all update automatically.

### Validation runs before the database

Zod validates inside the service layer, before any Prisma call. This means:

- Invalid requests never reach the database
- Error messages are structured and readable for the client
- The `handleZodError` utility maps `ZodError.issues` into a `GraphQLError` with field-level detail

### Example: what the client sees

Without Zod, a missing `make` field might surface as a generic database constraint error. With Zod it becomes:

```json
{
  "errors": [
    {
      "message": "Validation Error: make: Make is required"
    }
  ]
}
```
