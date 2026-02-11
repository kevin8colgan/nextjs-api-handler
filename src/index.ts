import { NextRequest, NextResponse } from 'next/server';
import { z, ZodType } from 'zod';

export { z };

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: any
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Handler<T = any> = (req: NextRequest, ctx: T) => Promise<any> | any;
type Middleware<T = any> = (req: NextRequest, ctx: T, next: () => Promise<any>) => Promise<any>;

interface HandlerOptions {
  middleware?: Middleware[];
  onError?: (error: Error, req: NextRequest) => any;
  cors?: {
    origin?: string | string[];
    methods?: string[];
    headers?: string[];
  };
}

interface Context {
  params?: Record<string, string>;
  query?: Record<string, any>;
  body?: any;
  [key: string]: any;
}

class HandlerBuilder<TContext extends Context = Context> {
  private paramsSchema?: ZodType;
  private querySchema?: ZodType;
  private bodySchema?: ZodType;
  private middlewares: Middleware[] = [];
  private options: HandlerOptions;

  constructor(options: HandlerOptions = {}) {
    this.options = options;
    this.middlewares = options.middleware || [];
  }

  params<T extends ZodType>(schema: T): HandlerBuilder<TContext & { params: z.infer<T> }> {
    this.paramsSchema = schema;
    return this as any;
  }

  query<T extends ZodType>(schema: T): HandlerBuilder<TContext & { query: z.infer<T> }> {
    this.querySchema = schema;
    return this as any;
  }

  body<T extends ZodType>(schema: T): HandlerBuilder<TContext & { body: z.infer<T> }> {
    this.bodySchema = schema;
    return this as any;
  }

  use(middleware: Middleware<TContext>): this {
    this.middlewares.push(middleware);
    return this;
  }

  private createHandler(handler: Handler<TContext>): (req: NextRequest, context?: { params?: Promise<Record<string, string>> }) => Promise<NextResponse> {
    return async (req: NextRequest, routeContext?: { params?: Promise<Record<string, string>> }) => {
      try {
        const ctx: Context = {};

        // Parse params
        if (routeContext?.params) {
          const params = await routeContext.params;
          ctx.params = this.paramsSchema ? this.paramsSchema.parse(params) : params;
        }

        // Parse query
        const url = new URL(req.url);
        const queryObj = Object.fromEntries(url.searchParams);
        ctx.query = this.querySchema ? this.querySchema.parse(queryObj) : queryObj;

        // Parse body
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          try {
            const body = await req.json();
            ctx.body = this.bodySchema ? this.bodySchema.parse(body) : body;
          } catch {
            if (this.bodySchema) {
              throw new ApiError(400, 'Invalid JSON body');
            }
          }
        }

        // Run middlewares
        let index = 0;
        const runMiddleware = async (): Promise<any> => {
          if (index < this.middlewares.length) {
            return this.middlewares[index++](req, ctx as TContext, runMiddleware);
          }
          return handler(req, ctx as TContext);
        };

        const result = await runMiddleware();

        if (result instanceof NextResponse) {
          return result;
        }

        return NextResponse.json(result);
      } catch (error) {
        return this.handleError(error as Error, req);
      }
    };
  }

  private handleError(error: Error, req: NextRequest): NextResponse {
    if (this.options.onError) {
      const result = this.options.onError(error, req);
      return NextResponse.json(result, { status: 500 });
    }

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.errors },
        { status: 400 }
      );
    }

    console.error('API Error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }

  get(handler: Handler<TContext>) { return this.createHandler(handler); }
  post(handler: Handler<TContext>) { return this.createHandler(handler); }
  put(handler: Handler<TContext>) { return this.createHandler(handler); }
  patch(handler: Handler<TContext>) { return this.createHandler(handler); }
  delete(handler: Handler<TContext>) { return this.createHandler(handler); }
}

export function createHandler(options: HandlerOptions = {}): HandlerBuilder {
  return new HandlerBuilder(options);
}

export default createHandler;