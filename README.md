# Next.js API Handler

Type-safe API route handler for Next.js 14+ App Router with validation, error handling, and middleware.

## Features

- Full App Router support (Next.js 14+)
- Zod schema validation
- Type-safe request/response
- Built-in error handling
- Middleware support
- Rate limiting ready
- CORS support

## Installation

```bash
npm install nextjs-api-handler zod
```

## Quick Start

```typescript
// app/api/users/route.ts
import { createHandler, z } from 'nextjs-api-handler';

const handler = createHandler();

export const GET = handler.get(async (req, ctx) => {
  const users = await db.user.findMany();
  return { users };
});

export const POST = handler
  .body(z.object({
    name: z.string().min(1),
    email: z.string().email(),
  }))
  .post(async (req, ctx) => {
    const user = await db.user.create({ data: ctx.body });
    return { user };
  });
```

## API Reference

### `createHandler(options)`

```typescript
const handler = createHandler({
  // Global middleware
  middleware: [authMiddleware, loggerMiddleware],
  
  // Error handler
  onError: (error, req) => {
    console.error(error);
    return { error: 'Internal Server Error' };
  },
  
  // CORS options
  cors: {
    origin: ['https://example.com'],
    methods: ['GET', 'POST'],
  },
});
```

### Validation

```typescript
// Query params
handler
  .query(z.object({ page: z.coerce.number().default(1) }))
  .get(async (req, ctx) => {
    // ctx.query.page is typed as number
  });

// Body
handler
  .body(z.object({ name: z.string() }))
  .post(async (req, ctx) => {
    // ctx.body.name is typed as string
  });

// Params (dynamic routes)
handler
  .params(z.object({ id: z.string() }))
  .get(async (req, ctx) => {
    // ctx.params.id is typed as string
  });
```

### Middleware

```typescript
const authMiddleware = async (req, ctx, next) => {
  const token = req.headers.get('authorization');
  if (!token) {
    throw new ApiError(401, 'Unauthorized');
  }
  ctx.user = await verifyToken(token);
  return next();
};

handler
  .use(authMiddleware)
  .get(async (req, ctx) => {
    // ctx.user is available
  });
```

### Error Handling

```typescript
import { ApiError } from 'nextjs-api-handler';

handler.get(async (req, ctx) => {
  const user = await db.user.findUnique({ where: { id: ctx.params.id } });
  
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  
  return { user };
});

// Response: { "error": "User not found" }, status: 404
```

### Full Example

```typescript
// app/api/posts/[id]/route.ts
import { createHandler, z, ApiError } from 'nextjs-api-handler';

const handler = createHandler();

const paramsSchema = z.object({
  id: z.string().uuid(),
});

const updateSchema = z.object({
  title: z.string().optional(),
  content: z.string().optional(),
});

export const GET = handler
  .params(paramsSchema)
  .get(async (req, { params }) => {
    const post = await db.post.findUnique({ where: { id: params.id } });
    if (!post) throw new ApiError(404, 'Post not found');
    return { post };
  });

export const PATCH = handler
  .params(paramsSchema)
  .body(updateSchema)
  .patch(async (req, { params, body }) => {
    const post = await db.post.update({
      where: { id: params.id },
      data: body,
    });
    return { post };
  });

export const DELETE = handler
  .params(paramsSchema)
  .delete(async (req, { params }) => {
    await db.post.delete({ where: { id: params.id } });
    return { success: true };
  });
```

## License

MIT