import "server-only";
export declare const cordyServer: {
    handler: () => {
        GET: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        POST: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        PUT: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        PATCH: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        DELETE: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        OPTIONS: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        HEAD: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
    };
    session: (request: Request) => Promise<import("@cordystackx/cordy_minikit/server").ConsResult>;
    challenge: (request: Request) => Promise<import("@cordystackx/cordy_minikit/server").ConsResult>;
    verify: (request: Request) => Promise<import("@cordystackx/cordy_minikit/server").ConsResult>;
    disconnect: (request: Request) => Promise<import("@cordystackx/cordy_minikit/server").ConsResult>;
};
//# sourceMappingURL=cordy-server.d.ts.map